from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class SearchFilter(BaseModel):
    departments: List[str] = Field(default_factory=list)
    categories: List[str] = Field(default_factory=list)


class SearchRequest(BaseModel):
    query: str
    top_k: int = 5
    filters: Optional[SearchFilter] = None


class ChunkResult(BaseModel):
    id: str
    text: str
    score: float
    source_file: str
    department: str
    category: str
    page: Optional[int] = None


class SearchResponse(BaseModel):
    results: List[ChunkResult]
    total: int
    query: str


class ChatRequest(BaseModel):
    query: str
    filters: Optional[SearchFilter] = None


class ChatResponse(BaseModel):
    answer: str
    sources: List[ChunkResult]
    query: str


class DocumentInfo(BaseModel):
    id: str
    source_file: str
    department: str
    category: str
    chunk_count: int
    indexed_at: str


class UploadResult(BaseModel):
    filename: str
    chunk_count: int
    elapsed_seconds: float


class UploadResponse(BaseModel):
    results: List[UploadResult]
    total_chunks: int


class StatsResponse(BaseModel):
    total_documents: int
    total_chunks: int
    department_distribution: Dict[str, Any]
    category_distribution: Dict[str, Any]
