import logging
import os
import tempfile
import time
import uuid
from datetime import datetime, timezone
from urllib.parse import unquote

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

# Load environment variables as early as possible so that services can read them
load_dotenv()

from models.schemas import (
    ChatRequest,
    ChatResponse,
    ChunkResult,
    DocumentInfo,
    SearchRequest,
    SearchResponse,
    StatsResponse,
    UploadResponse,
    UploadResult,
)
from services.document_loader import DocumentLoaderService
from services.rag import RAGService
from services.search import SearchService
from services.vector_store import VectorStoreService

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Sample documents for seeding
# ---------------------------------------------------------------------------
NOW = datetime.now(timezone.utc).isoformat()

SAMPLE_DOCUMENTS: list[dict] = [
    # 1. HR – 휴가 정책
    {
        "id": "sample-001",
        "text": (
            "게임덱스 휴가 정책\n\n"
            "연차 휴가: 입사 1년 미만은 월 1일씩 최대 11일, 1년 이상은 15일 부여.\n"
            "연차는 입사일 기준으로 발생하며, 미사용 연차는 다음 해로 이월되지 않습니다.\n"
            "반차 사용 가능(오전/오후). 병가는 연간 최대 5일 유급 처리.\n"
            "경조사 휴가: 결혼 5일, 배우자 출산 10일, 부모/배우자 상 5일, 자녀 상 3일.\n"
            "휴가 신청은 최소 3일 전 HR 시스템을 통해 신청하고 팀장 승인을 받아야 합니다."
        ),
        "metadata": {
            "source_file": "휴가정책_2024.txt",
            "department": "HR",
            "category": "정책",
            "page": None,
            "chunk_index": 0,
            "indexed_at": NOW,
        },
    },
    # 2. HR – 복리후생 안내
    {
        "id": "sample-002",
        "text": (
            "게임덱스 복리후생 안내\n\n"
            "건강보험: 4대 보험 완비. 임직원 건강검진 연 1회 지원(배우자 포함).\n"
            "식사 지원: 점심 식대 월 10만 원 지원, 야근 시 저녁 식대 별도 지급.\n"
            "교육 지원: 연간 직무교육비 100만 원, 어학 수강료 50만 원 지원.\n"
            "사내 카페테리아 이용 가능, 스낵바 무료 운영.\n"
            "경조사비 지급: 본인결혼 50만 원, 부모상 30만 원, 배우자 출산 50만 원.\n"
            "사택 지원 불가, 주택자금 대출 이자 보전 제도 운영(근속 2년 이상)."
        ),
        "metadata": {
            "source_file": "복리후생_안내서.txt",
            "department": "HR",
            "category": "안내",
            "page": None,
            "chunk_index": 0,
            "indexed_at": NOW,
        },
    },
    # 3. 개발팀 – 코드 리뷰 가이드
    {
        "id": "sample-003",
        "text": (
            "게임덱스 코드 리뷰 가이드라인\n\n"
            "모든 PR은 최소 1인 이상의 리뷰어 승인이 필요합니다.\n"
            "리뷰어는 기능 정확성, 코드 가독성, 테스트 커버리지, 보안 이슈를 검토합니다.\n"
            "PR 크기: 변경 파일 10개 이하, 변경 라인 500줄 이하를 권장합니다.\n"
            "리뷰 응답 SLA: 영업일 기준 1일 이내.\n"
            "LGTM(Looks Good To Me) 코멘트 후 머지 가능.\n"
            "자동화 CI 파이프라인(빌드, 단위 테스트, 린트)이 모두 통과해야 합니다.\n"
            "머지 전략: Squash and Merge를 기본으로 사용합니다."
        ),
        "metadata": {
            "source_file": "코드리뷰_가이드라인.md",
            "department": "개발팀",
            "category": "가이드",
            "page": None,
            "chunk_index": 0,
            "indexed_at": NOW,
        },
    },
    # 4. 개발팀 – 온보딩 체크리스트
    {
        "id": "sample-004",
        "text": (
            "신규 개발자 온보딩 체크리스트\n\n"
            "1주차:\n"
            "- 노트북 및 개발 환경 세팅 (IT팀 지원)\n"
            "- GitHub 조직 초대 및 접근 권한 설정\n"
            "- Jira / Confluence 계정 생성\n"
            "- 팀 슬랙 채널 참여\n"
            "- 보안 서약서 및 NDA 서명\n\n"
            "2주차:\n"
            "- 코드베이스 구조 파악 (아키텍처 문서 읽기)\n"
            "- 로컬 개발 환경에서 서비스 실행 확인\n"
            "- 첫 번째 Good First Issue 처리\n\n"
            "3~4주차:\n"
            "- 첫 기능 개발 및 PR 제출\n"
            "- 코드 리뷰 참여\n"
            "- 팀 회고 및 스프린트 계획 참여"
        ),
        "metadata": {
            "source_file": "온보딩_체크리스트.txt",
            "department": "개발팀",
            "category": "가이드",
            "page": None,
            "chunk_index": 0,
            "indexed_at": NOW,
        },
    },
    # 5. 마케팅 – 브랜드 가이드
    {
        "id": "sample-005",
        "text": (
            "게임덱스 브랜드 가이드라인 요약\n\n"
            "로고: 게임덱스 로고는 항상 지정된 여백(clear space)을 유지해야 하며 변형, 회전, 색상 변경이 금지됩니다.\n"
            "색상: 메인 컬러 #1A73E8(브랜드 블루), 보조 컬러 #34A853(그린), #EA4335(레드), #FBBC05(옐로우).\n"
            "서체: 영문 'Noto Sans', 한글 'Noto Sans KR'. 최소 폰트 크기 10pt.\n"
            "톤 앤 매너: 친근하고 전문적인 어조 사용. 과장 표현 및 비교 광고 지양.\n"
            "SNS 해시태그: #게임덱스 #GameDex #게임의모든것을덱스에서\n"
            "모든 외부 발행물은 마케팅팀 검수 후 배포."
        ),
        "metadata": {
            "source_file": "브랜드_가이드라인.pdf",
            "department": "마케팅",
            "category": "가이드",
            "page": 1,
            "chunk_index": 0,
            "indexed_at": NOW,
        },
    },
    # 6. 마케팅 – Q3 캠페인 계획
    {
        "id": "sample-006",
        "text": (
            "2024 Q3 마케팅 캠페인 계획\n\n"
            "캠페인명: '게임덱스와 함께하는 여름'\n"
            "기간: 2024년 7월 1일 ~ 9월 30일\n"
            "목표: 신규 MAU 20만 명 달성, 앱 다운로드 50만 건\n\n"
            "채널별 전략:\n"
            "- 유튜브: 게임 리뷰 인플루언서 10명 협업, 15~30초 광고 집행\n"
            "- 인스타그램: 릴스 주 3회 업로드, 사용자 참여 이벤트 진행\n"
            "- 구글 UAC: 일 예산 500만 원, CPI 목표 2,000원 이하\n"
            "- 제휴 마케팅: 게임 커뮤니티 5개소 배너 광고\n\n"
            "총 예산: 3억 원 (디지털 광고 50%, 인플루언서 30%, 제작비 20%)"
        ),
        "metadata": {
            "source_file": "Q3_캠페인_계획서.docx",
            "department": "마케팅",
            "category": "계획",
            "page": None,
            "chunk_index": 0,
            "indexed_at": NOW,
        },
    },
    # 7. 재무팀 – 비용 처리 규정
    {
        "id": "sample-007",
        "text": (
            "게임덱스 비용 처리 규정\n\n"
            "법인카드 사용 원칙:\n"
            "- 업무 목적 지출에 한하며 개인 용도 사용 엄금.\n"
            "- 식대: 1인당 3만 원 이하(접대비 포함 시 10만 원 이하).\n"
            "- 교통비: 출장 시 영수증 첨부 필수, KTX 이상 이동 시 사전 승인.\n\n"
            "지출 결의 절차:\n"
            "1. ERP 시스템에 지출 내역 입력\n"
            "2. 영수증 스캔 첨부\n"
            "3. 팀장 → 재무팀 순서로 전자결재\n"
            "4. 결재 완료 후 5영업일 이내 지급\n\n"
            "연간 예산 초과 시 CFO 승인 필요."
        ),
        "metadata": {
            "source_file": "비용처리_규정.pdf",
            "department": "재무팀",
            "category": "정책",
            "page": 1,
            "chunk_index": 0,
            "indexed_at": NOW,
        },
    },
    # 8. 재무팀 – 2024 예산 계획
    {
        "id": "sample-008",
        "text": (
            "2024년 부서별 예산 계획 요약\n\n"
            "총 예산: 120억 원\n\n"
            "부서별 배분:\n"
            "- 개발팀: 45억 원 (37.5%) — 인건비, 서버 인프라, 외주 개발\n"
            "- 마케팅: 30억 원 (25%) — 광고, 이벤트, 콘텐츠 제작\n"
            "- HR / 운영: 20억 원 (16.7%) — 채용, 교육, 사무실 운영\n"
            "- 재무 / 법무: 10억 원 (8.3%) — 감사, 법률 자문\n"
            "- 기타 / 예비비: 15억 원 (12.5%)\n\n"
            "분기별 집행 계획: Q1 25%, Q2 25%, Q3 30%(성수기 마케팅), Q4 20%.\n"
            "예산 변경 요청은 분기 시작 2주 전 재무팀에 제출."
        ),
        "metadata": {
            "source_file": "2024_예산계획.xlsx",
            "department": "재무팀",
            "category": "계획",
            "page": None,
            "chunk_index": 0,
            "indexed_at": NOW,
        },
    },
]

# ---------------------------------------------------------------------------
# Service singletons
# ---------------------------------------------------------------------------
vector_store_service = VectorStoreService()
document_loader_service = DocumentLoaderService()
search_service = SearchService(vector_store=vector_store_service)
rag_service = RAGService(search_service=search_service)

# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------
app = FastAPI(
    title="GameDex RAG PoC API",
    description="Retrieval-Augmented Generation demo for internal GameDex documents.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Startup event
# ---------------------------------------------------------------------------

@app.on_event("startup")
async def startup_event() -> None:
    """Seed the vector store with sample documents on first run."""
    seeded = vector_store_service.seed_sample_data(SAMPLE_DOCUMENTS)
    if seeded:
        logger.info("Sample data seeded successfully.")
    else:
        logger.info("Sample data already present — skipping seed.")

# ---------------------------------------------------------------------------
# Health check
# ---------------------------------------------------------------------------

@app.get("/health", tags=["Health"])
async def health_check() -> dict:
    return {"status": "ok", "service": "gamedex-rag-poc"}

# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.post("/api/upload", response_model=UploadResponse, tags=["Documents"])
async def upload_documents(
    files: list[UploadFile] = File(...),
    department: str = Form(...),
    category: str = Form(...),
) -> UploadResponse:
    """Upload one or more documents and index them into the vector store."""
    if not files:
        raise HTTPException(status_code=400, detail="No files provided.")

    results: list[UploadResult] = []
    total_chunks = 0

    for upload_file in files:
        filename = upload_file.filename or f"upload_{uuid.uuid4()}"
        start_time = time.time()

        # Save to a temporary file so loaders can read it from disk
        suffix = os.path.splitext(filename)[1]
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp_path = tmp.name
            content = await upload_file.read()
            tmp.write(content)

        try:
            chunks = document_loader_service.load_and_chunk(
                file_path=tmp_path,
                filename=filename,
                department=department,
                category=category,
            )

            # Attach indexed_at timestamp to each chunk's metadata
            indexed_at = datetime.now(timezone.utc).isoformat()
            for chunk in chunks:
                chunk["metadata"]["indexed_at"] = indexed_at

            if chunks:
                vector_store_service.add_documents(chunks)

            elapsed = time.time() - start_time
            results.append(
                UploadResult(
                    filename=filename,
                    chunk_count=len(chunks),
                    elapsed_seconds=round(elapsed, 3),
                )
            )
            total_chunks += len(chunks)
        except Exception as e:
            logger.error(f"Failed to process '{filename}': {e}")
            raise HTTPException(
                status_code=500,
                detail=f"Failed to process file '{filename}': {e}",
            )
        finally:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass

    return UploadResponse(results=results, total_chunks=total_chunks)


@app.get("/api/documents", response_model=list[DocumentInfo], tags=["Documents"])
async def list_documents() -> list[DocumentInfo]:
    """Return metadata for all indexed documents."""
    raw_docs = vector_store_service.get_all_documents()
    return [
        DocumentInfo(
            id=doc["id"],
            source_file=doc["source_file"],
            department=doc["department"],
            category=doc["category"],
            chunk_count=doc["chunk_count"],
            indexed_at=doc.get("indexed_at", ""),
        )
        for doc in raw_docs
    ]


@app.post("/api/search", response_model=SearchResponse, tags=["Search"])
async def search_documents(request: SearchRequest) -> SearchResponse:
    """Perform a semantic search over indexed documents."""
    filters: dict = {}
    if request.filters:
        filters = request.filters.model_dump()

    try:
        raw_results = search_service.search(
            query=request.query,
            top_k=request.top_k,
            filters=filters,
        )
    except Exception as e:
        logger.error(f"Search error: {e}")
        raise HTTPException(status_code=500, detail=f"Search failed: {e}")

    chunk_results = [
        ChunkResult(
            id=r["id"],
            text=r["text"],
            score=r["score"],
            source_file=r["source_file"],
            department=r["department"],
            category=r["category"],
            page=r.get("page"),
        )
        for r in raw_results
    ]

    return SearchResponse(
        results=chunk_results,
        total=len(chunk_results),
        query=request.query,
    )


@app.post("/api/chat", response_model=ChatResponse, tags=["Chat"])
async def chat(request: ChatRequest) -> ChatResponse:
    """Generate a RAG-based answer for the given query."""
    filters: dict = {}
    if request.filters:
        filters = request.filters.model_dump()

    try:
        result = rag_service.chat(query=request.query, filters=filters)
    except Exception as e:
        logger.error(f"Chat error: {e}")
        raise HTTPException(status_code=500, detail=f"Chat failed: {e}")

    sources = [
        ChunkResult(
            id=src["id"],
            text=src["text"],
            score=src["score"],
            source_file=src["source_file"],
            department=src["department"],
            category=src["category"],
            page=src.get("page"),
        )
        for src in result.get("sources", [])
    ]

    return ChatResponse(
        answer=result["answer"],
        sources=sources,
        query=request.query,
    )


@app.delete("/api/documents/{source_file}", tags=["Documents"])
async def delete_document(source_file: str) -> dict:
    """Delete all chunks for the specified document (URL-encoded source_file)."""
    decoded_source_file = unquote(source_file)
    try:
        vector_store_service.delete_document(decoded_source_file)
    except Exception as e:
        logger.error(f"Delete error for '{decoded_source_file}': {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to delete document '{decoded_source_file}': {e}",
        )
    return {"message": f"Document '{decoded_source_file}' deleted successfully."}


@app.get("/api/stats", response_model=StatsResponse, tags=["Stats"])
async def get_stats() -> StatsResponse:
    """Return aggregate statistics about the vector store."""
    try:
        raw_stats = vector_store_service.get_stats()
        all_docs = vector_store_service.get_all_documents()
    except Exception as e:
        logger.error(f"Stats error: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to retrieve stats: {e}")

    return StatsResponse(
        total_documents=len(all_docs),
        total_chunks=raw_stats["total_chunks"],
        department_distribution=raw_stats["department_distribution"],
        category_distribution=raw_stats["category_distribution"],
    )
