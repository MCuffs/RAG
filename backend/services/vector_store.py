import os
import uuid
import logging
from typing import Optional

import chromadb
from chromadb.utils import embedding_functions

logger = logging.getLogger(__name__)


class _OpenAIEmbeddingFunction(chromadb.EmbeddingFunction):
    """Custom OpenAI embedding function compatible with openai >= 1.0."""

    def __init__(self, api_key: str, model_name: str = "text-embedding-3-small"):
        from openai import OpenAI
        base_url = os.getenv("OPENAI_BASE_URL") or None
        self._client = OpenAI(api_key=api_key, base_url=base_url)
        self._model = model_name

    def __call__(self, input: list) -> list:
        response = self._client.embeddings.create(input=input, model=self._model)
        return [item.embedding for item in response.data]


class VectorStoreService:
    COLLECTION_NAME = "gamedex_docs"
    PERSIST_DIR = "./chroma_db"

    def __init__(self):
        self.client = chromadb.PersistentClient(path=self.PERSIST_DIR)

        openai_api_key = os.getenv("OPENAI_API_KEY")
        if openai_api_key and openai_api_key != "your-openai-api-key-here":
            try:
                self.embedding_fn = _OpenAIEmbeddingFunction(
                    api_key=openai_api_key,
                    model_name="text-embedding-3-small",
                )
                logger.info("Using OpenAI embedding function (text-embedding-3-small).")
            except Exception as e:
                logger.warning(f"Failed to initialize OpenAI embedding function: {e}. Falling back to default.")
                self.embedding_fn = embedding_functions.DefaultEmbeddingFunction()
        else:
            logger.warning("OPENAI_API_KEY not set. Using DefaultEmbeddingFunction as fallback.")
            self.embedding_fn = embedding_functions.DefaultEmbeddingFunction()

        self.collection = self.client.get_or_create_collection(
            name=self.COLLECTION_NAME,
            embedding_function=self.embedding_fn,
            metadata={"hnsw:space": "cosine"},
        )

    # ------------------------------------------------------------------
    # Public methods
    # ------------------------------------------------------------------

    def add_documents(self, chunks: list[dict]) -> None:
        """Add a list of chunk dicts to the collection.

        Each chunk must have:
            - 'text'     (str)  : the chunk content
            - 'metadata' (dict) : arbitrary metadata
        Optionally:
            - 'id'       (str)  : unique identifier (auto-generated if absent)
        """
        if not chunks:
            return

        ids = []
        documents = []
        metadatas = []

        for chunk in chunks:
            chunk_id = chunk.get("id") or str(uuid.uuid4())
            ids.append(chunk_id)
            documents.append(chunk["text"])
            # ChromaDB only accepts str, int, float, bool — strip None values
            raw_meta = chunk.get("metadata", {}) or {}
            clean_meta = {k: v for k, v in raw_meta.items() if v is not None}
            metadatas.append(clean_meta)

        self.collection.add(
            ids=ids,
            documents=documents,
            metadatas=metadatas,
        )
        logger.info(f"Added {len(chunks)} chunks to the collection.")

    def query(self, query_text: str, top_k: int = 5, where: Optional[dict] = None) -> list[dict]:
        """Query the collection and return formatted results.

        Returns a list of dicts with keys: id, text, score, metadata.
        """
        query_params: dict = {
            "query_texts": [query_text],
            "n_results": top_k,
            "include": ["documents", "metadatas", "distances"],
        }
        if where:
            query_params["where"] = where

        try:
            results = self.collection.query(**query_params)
        except Exception as e:
            logger.error(f"Query failed: {e}")
            return []

        formatted: list[dict] = []
        ids = results.get("ids", [[]])[0]
        documents = results.get("documents", [[]])[0]
        metadatas = results.get("metadatas", [[]])[0]
        distances = results.get("distances", [[]])[0]

        for chunk_id, text, meta, distance in zip(ids, documents, metadatas, distances):
            # ChromaDB cosine distance: score = 1 - distance
            score = float(1.0 - distance)
            formatted.append(
                {
                    "id": chunk_id,
                    "text": text,
                    "score": score,
                    "metadata": meta,
                }
            )

        return formatted

    def get_all_documents(self) -> list[dict]:
        """Return a list of unique documents (deduplicated by source_file)."""
        try:
            result = self.collection.get(include=["metadatas"])
        except Exception as e:
            logger.error(f"get_all_documents failed: {e}")
            return []

        ids = result.get("ids", [])
        metadatas = result.get("metadatas", [])

        # Build a map: source_file -> representative doc info
        doc_map: dict[str, dict] = {}
        chunk_counts: dict[str, int] = {}

        for chunk_id, meta in zip(ids, metadatas):
            source_file = meta.get("source_file", "unknown")
            chunk_counts[source_file] = chunk_counts.get(source_file, 0) + 1

            if source_file not in doc_map:
                doc_map[source_file] = {
                    "id": chunk_id,
                    "source_file": source_file,
                    "department": meta.get("department", ""),
                    "category": meta.get("category", ""),
                    "indexed_at": meta.get("indexed_at", ""),
                }

        documents: list[dict] = []
        for source_file, info in doc_map.items():
            info["chunk_count"] = chunk_counts[source_file]
            documents.append(info)

        return documents

    def delete_document(self, source_file: str) -> None:
        """Delete all chunks belonging to *source_file*."""
        try:
            result = self.collection.get(
                where={"source_file": source_file},
                include=[],
            )
            ids_to_delete = result.get("ids", [])
            if ids_to_delete:
                self.collection.delete(ids=ids_to_delete)
                logger.info(f"Deleted {len(ids_to_delete)} chunks for source_file='{source_file}'.")
            else:
                logger.info(f"No chunks found for source_file='{source_file}'.")
        except Exception as e:
            logger.error(f"delete_document failed: {e}")
            raise

    def get_stats(self) -> dict:
        """Return aggregate statistics about the collection."""
        try:
            result = self.collection.get(include=["metadatas"])
        except Exception as e:
            logger.error(f"get_stats failed: {e}")
            return {
                "total_chunks": 0,
                "department_distribution": {},
                "category_distribution": {},
            }

        metadatas = result.get("metadatas", [])
        total_chunks = len(metadatas)

        department_distribution: dict[str, int] = {}
        category_distribution: dict[str, int] = {}

        for meta in metadatas:
            dept = meta.get("department", "unknown")
            cat = meta.get("category", "unknown")
            department_distribution[dept] = department_distribution.get(dept, 0) + 1
            category_distribution[cat] = category_distribution.get(cat, 0) + 1

        return {
            "total_chunks": total_chunks,
            "department_distribution": department_distribution,
            "category_distribution": category_distribution,
        }

    def seed_sample_data(self, sample_docs: list[dict]) -> bool:
        """Seed the collection with sample documents.

        Returns True if data was seeded, False if the collection already
        contains documents (skipping to avoid duplicates).
        """
        existing_count = self.collection.count()
        if existing_count > 0:
            logger.info(f"Collection already has {existing_count} chunks — skipping seed.")
            return False

        if not sample_docs:
            return False

        self.add_documents(sample_docs)
        logger.info(f"Seeded {len(sample_docs)} sample chunks.")
        return True
