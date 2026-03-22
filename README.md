# 게임덱스 RAG PoC Demo

**ThinkingData** x 게임덱스 — 사내 문서 벡터 검색 & AI 답변 시연용 PoC

---

## 빠른 시작

### 1. Backend

```bash
cd backend
pip install -r requirements.txt
cp .env.example .env
# .env 파일에 OPENAI_API_KEY 입력
uvicorn main:app --reload --port 8000
```

서버 시작 시 샘플 데이터 8건이 자동으로 ChromaDB에 인덱싱됩니다.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
# http://localhost:5173 접속
```

---

## 기술 스택

| 영역 | 기술 |
|------|------|
| Backend | FastAPI, ChromaDB (로컬), LangChain |
| AI | OpenAI text-embedding-3-small, GPT-4o-mini |
| Frontend | Vite + React 18 + TypeScript + Tailwind CSS |
| 문서 파싱 | pypdf, python-docx, openpyxl, csv |

---

## 주요 기능

### 화면 1 — 문서 관리
- PDF / XLSX / CSV / DOCX / TXT / MD 파일 드래그앤드롭 업로드
- 부서 & 문서 유형 메타데이터 태깅
- 청킹(500자, overlap 100) 후 벡터 인덱싱
- 인덱싱 결과 요약 (파일명, 청크 수, 소요 시간)

### 화면 2 — 시맨틱 검색
- 한국어/영어 자연어 검색
- 부서 / 문서 유형 필터 (복수 선택)
- Top-K 슬라이더 (3~10)
- 유사도 점수 & 검색어 하이라이트

### 화면 3 — AI 채팅
- RAG 기반 GPT-4o-mini 답변
- 참조 문서 목록 (출처, 유사도, 원문 미리보기)
- 채팅 히스토리 유지

---

## 미팅 시연 시나리오

1. **검색 탭** → "서버 장애 대응 절차" 검색 (유사도 점수 확인)
2. "마케팅 예산 승인" 검색 → 마케팅팀 필터 적용
3. **AI 채팅 탭** → "환불 정책이 어떻게 되나요?" 질문
4. "4분기 매출은 얼마였어?" 질문 (수치 기반 답변)
5. **문서 업로드 탭** → 새 파일 실시간 업로드 후 즉시 검색

---

## API 엔드포인트

| Method | Path | 설명 |
|--------|------|------|
| POST | `/api/upload` | 파일 업로드 + 인덱싱 |
| GET | `/api/documents` | 인덱싱된 문서 목록 |
| POST | `/api/search` | 시맨틱 검색 |
| POST | `/api/chat` | RAG 기반 AI 답변 |
| DELETE | `/api/documents/{source_file}` | 문서 삭제 |
| GET | `/api/stats` | 전체 통계 |
| GET | `/health` | 헬스 체크 |

---

## 환경변수

| 변수 | 설명 |
|------|------|
| `OPENAI_API_KEY` | OpenAI API 키 (필수) |

> **API 키 없이도 부분 동작**: 키가 없으면 ChromaDB 기본 임베딩으로 검색은 가능하며, AI 답변은 안내 메시지로 대체됩니다.

---

## 프로젝트 구조

```
gamedex-rag-poc/
├── backend/
│   ├── main.py              # FastAPI 앱 (CORS, 엔드포인트, 시드 데이터)
│   ├── services/
│   │   ├── document_loader.py   # 파일 파싱 & 청킹
│   │   ├── vector_store.py      # ChromaDB 연동
│   │   ├── search.py            # 검색 로직 (필터 포함)
│   │   └── rag.py               # RAG 답변 생성
│   ├── models/
│   │   └── schemas.py           # Pydantic 모델
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── components/
│   │   │   ├── Layout.tsx       # 사이드바 + 메인 레이아웃
│   │   │   ├── UploadPage.tsx   # 화면 1: 문서 업로드
│   │   │   ├── SearchPage.tsx   # 화면 2: 시맨틱 검색
│   │   │   └── ChatPage.tsx     # 화면 3: AI 채팅
│   │   └── api/
│   │       └── client.ts        # Axios 인스턴스 + API 함수
│   ├── package.json
│   └── vite.config.ts
└── README.md
```
