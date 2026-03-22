import logging
import os
from typing import Optional

from services.search import SearchService

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = (
    "당신은 게임덱스의 사내 문서를 기반으로 답변하는 AI 어시스턴트입니다.\n"
    "제공된 컨텍스트에 있는 정보만을 사용하여 답변하세요.\n"
    "컨텍스트에 관련 정보가 없으면 '제공된 문서에서 관련 정보를 찾을 수 없습니다'라고 답변하세요.\n"
    "답변 시 출처 문서를 명시하세요."
)


class RAGService:
    def __init__(self, search_service: SearchService):
        self.search_service = search_service

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def chat(self, query: str, filters: Optional[dict] = None) -> dict:
        """Retrieve relevant chunks and generate an answer using GPT-4o-mini.

        Args:
            query:   User question.
            filters: Optional filter dict (departments, categories).

        Returns:
            Dict with keys:
                answer  (str)        : LLM-generated answer
                sources (list[dict]) : chunks used as context
        """
        sources = self.search_service.search(query=query, top_k=5, filters=filters or {})

        openai_api_key = os.getenv("OPENAI_API_KEY")
        if not openai_api_key:
            logger.warning("OPENAI_API_KEY is not set — returning dummy response.")
            return {
                "answer": (
                    "[경고] OPENAI_API_KEY가 설정되지 않아 실제 답변을 생성할 수 없습니다. "
                    "백엔드의 .env 파일에 유효한 API 키를 설정해 주세요."
                ),
                "sources": sources,
            }

        context = self._build_context(sources)
        answer = self._call_llm(query=query, context=context)

        return {
            "answer": answer,
            "sources": sources,
        }

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    def _build_context(self, sources: list[dict]) -> str:
        if not sources:
            return "관련 문서를 찾을 수 없습니다."

        parts: list[str] = []
        for i, src in enumerate(sources, start=1):
            source_label = src.get("source_file", "unknown")
            page = src.get("page")
            if page:
                source_label += f" (p.{page})"
            parts.append(f"[출처 {i}: {source_label}]\n{src['text']}")

        return "\n\n".join(parts)

    def _call_llm(self, query: str, context: str) -> str:
        try:
            from openai import OpenAI
        except ImportError:
            logger.error("openai package is not installed.")
            return "OpenAI 패키지가 설치되어 있지 않습니다."

        base_url = os.getenv("OPENAI_BASE_URL") or None
        client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"), base_url=base_url)

        user_message = f"컨텍스트:\n{context}\n\n질문: {query}"

        try:
            response = client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_message},
                ],
                temperature=0.2,
                max_tokens=1024,
            )
            answer: str = response.choices[0].message.content or ""
            return answer.strip()
        except Exception as e:
            logger.error(f"LLM call failed: {e}")
            return f"LLM 호출 중 오류가 발생했습니다: {e}"
