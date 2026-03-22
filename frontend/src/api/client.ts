import axios from 'axios'

// ------------------------------------------------------------------ //
// TypeScript interfaces matching the backend schemas                   //
// ------------------------------------------------------------------ //

export interface SearchFilter {
  department?: string[]
  category?: string[]
}

export interface SearchRequest {
  query: string
  top_k?: number
  filters?: SearchFilter
}

export interface ChunkResult {
  id: string
  text: string
  source_file: string
  chunk_index: number
  score: number
  department?: string
  category?: string
  page_number?: number
  metadata?: Record<string, unknown>
}

export interface SearchResponse {
  query: string
  results: ChunkResult[]
  total: number
  elapsed_ms: number
}

export interface ChatRequest {
  query: string
  filters?: SearchFilter
  top_k?: number
}

export interface ChatResponse {
  answer: string
  sources: ChunkResult[]
  elapsed_ms: number
}

export interface DocumentInfo {
  source_file: string
  chunk_count: number
  department?: string
  category?: string
  indexed_at?: string
  file_size_bytes?: number
}

export interface UploadResult {
  filename: string
  chunk_count: number
  elapsed_ms: number
  status: 'success' | 'error'
  error?: string
}

export interface UploadResponse {
  results: UploadResult[]
  total_chunks: number
  total_elapsed_ms: number
}

export interface StatsResponse {
  total_documents: number
  total_chunks: number
  departments: Record<string, number>
  categories: Record<string, number>
  index_size_bytes?: number
}

// ------------------------------------------------------------------ //
// Axios instance                                                       //
// ------------------------------------------------------------------ //

const apiClient = axios.create({
  baseURL: '/api',
  timeout: 120_000, // 2 minutes – embedding can be slow
  headers: {
    'Content-Type': 'application/json',
  },
})

// Response interceptor for uniform error handling
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const message: string =
      error.response?.data?.detail ??
      error.response?.data?.message ??
      error.message ??
      '알 수 없는 오류가 발생했습니다.'
    return Promise.reject(new Error(message))
  },
)

// ------------------------------------------------------------------ //
// Typed API functions                                                  //
// ------------------------------------------------------------------ //

/**
 * Upload one or more documents for indexing.
 */
export async function uploadDocuments(
  files: File[],
  department: string,
  category: string,
): Promise<UploadResponse> {
  const formData = new FormData()
  files.forEach((file) => formData.append('files', file))
  formData.append('department', department)
  formData.append('category', category)

  const { data } = await apiClient.post<UploadResponse>('/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data
}

/**
 * Semantic vector search.
 */
export async function searchDocuments(
  query: string,
  topK: number,
  filters: SearchFilter,
): Promise<SearchResponse> {
  const body: SearchRequest = { query, top_k: topK, filters }
  const { data } = await apiClient.post<SearchResponse>('/search', body)
  return data
}

/**
 * RAG chat – returns an answer with source citations.
 */
export async function chat(
  query: string,
  filters?: SearchFilter,
): Promise<ChatResponse> {
  const body: ChatRequest = { query, filters, top_k: 5 }
  const { data } = await apiClient.post<ChatResponse>('/chat', body)
  return data
}

/**
 * List all indexed documents.
 */
export async function getDocuments(): Promise<DocumentInfo[]> {
  const { data } = await apiClient.get<DocumentInfo[]>('/documents')
  return data
}

/**
 * Delete a document and its chunks by source filename.
 */
export async function deleteDocument(sourceFile: string): Promise<void> {
  await apiClient.delete(`/documents/${encodeURIComponent(sourceFile)}`)
}

/**
 * Retrieve index-level statistics.
 */
export async function getStats(): Promise<StatsResponse> {
  const { data } = await apiClient.get<StatsResponse>('/stats')
  return data
}

export default apiClient
