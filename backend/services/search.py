import logging
from typing import Optional

from services.vector_store import VectorStoreService

logger = logging.getLogger(__name__)


class SearchService:
    def __init__(self, vector_store: VectorStoreService):
        self.vector_store = vector_store

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def search(self, query: str, top_k: int = 5, filters: Optional[dict] = None) -> list[dict]:
        """Search the vector store and return formatted results.

        Args:
            query:   Natural-language search query.
            top_k:   Maximum number of results to return.
            filters: Optional dict with optional keys:
                         'departments' (list[str])
                         'categories'  (list[str])

        Returns:
            List of dicts with keys:
                id, text, score, source_file, department, category, page
        """
        where_clause = self._build_where_clause(filters or {})

        raw_results = self.vector_store.query(
            query_text=query,
            top_k=top_k,
            where=where_clause,
        )

        formatted: list[dict] = []
        for item in raw_results:
            meta = item.get("metadata", {})
            formatted.append(
                {
                    "id": item["id"],
                    "text": item["text"],
                    "score": item["score"],
                    "source_file": meta.get("source_file", ""),
                    "department": meta.get("department", ""),
                    "category": meta.get("category", ""),
                    "page": meta.get("page"),
                }
            )

        return formatted

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    def _build_where_clause(self, filters: dict) -> Optional[dict]:
        """Convert a filters dict to a ChromaDB *where* clause.

        Supports:
            - Single department filter    → {"department": {"$eq": value}}
            - Multiple departments        → {"department": {"$in": [...]}}
            - Single category filter      → {"category": {"$eq": value}}
            - Multiple categories         → {"category": {"$in": [...]}}
            - Both departments + categories → {"$and": [...]}
        """
        departments: list[str] = filters.get("departments") or []
        categories: list[str] = filters.get("categories") or []

        dept_clause: Optional[dict] = None
        cat_clause: Optional[dict] = None

        if len(departments) == 1:
            dept_clause = {"department": {"$eq": departments[0]}}
        elif len(departments) > 1:
            dept_clause = {"department": {"$in": departments}}

        if len(categories) == 1:
            cat_clause = {"category": {"$eq": categories[0]}}
        elif len(categories) > 1:
            cat_clause = {"category": {"$in": categories}}

        if dept_clause and cat_clause:
            return {"$and": [dept_clause, cat_clause]}
        if dept_clause:
            return dept_clause
        if cat_clause:
            return cat_clause
        return None
