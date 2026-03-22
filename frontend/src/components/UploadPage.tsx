import React, { useCallback, useEffect, useRef, useState } from 'react'
import { uploadDocuments, getDocuments, deleteDocument, DocumentInfo, UploadResult } from '../api/client'

const DEPARTMENTS = ['개발팀', '마케팅팀', '운영팀', '사업팀', '고객지원팀', '기타']
const CATEGORIES = ['SOP', '매뉴얼', '리포트', '분석자료', '기타']
const ACCEPTED_EXTENSIONS = ['.pdf', '.xlsx', '.csv', '.docx', '.txt', '.md']
const ACCEPTED_MIME =
  'application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,' +
  'text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document,' +
  'text/plain,text/markdown'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso?: string): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
  } catch { return iso }
}

function getFileIcon(name: string) {
  const ext = name.split('.').pop()?.toLowerCase()
  if (ext === 'pdf') return { bg: '#FEE2E2', color: '#EF4444', label: 'PDF' }
  if (ext === 'xlsx' || ext === 'csv') return { bg: '#D1FAE5', color: '#10B981', label: ext.toUpperCase() }
  if (ext === 'docx') return { bg: '#DBEAFE', color: '#3B82F6', label: 'DOC' }
  if (ext === 'md') return { bg: '#EDE9FE', color: '#8B5CF6', label: 'MD' }
  return { bg: '#F3F4F6', color: '#6B7280', label: 'TXT' }
}

const UploadPage: React.FC = () => {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [department, setDepartment] = useState(DEPARTMENTS[0])
  const [category, setCategory] = useState(CATEGORIES[0])
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadResults, setUploadResults] = useState<UploadResult[] | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [documents, setDocuments] = useState<DocumentInfo[]>([])
  const [isLoadingDocs, setIsLoadingDocs] = useState(false)
  const [deletingFile, setDeletingFile] = useState<string | null>(null)
  const [showUploadPanel, setShowUploadPanel] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const dropZoneRef = useRef<HTMLDivElement>(null)

  const loadDocuments = useCallback(async () => {
    setIsLoadingDocs(true)
    try { setDocuments(await getDocuments()) }
    catch { /* non-critical */ }
    finally { setIsLoadingDocs(false) }
  }, [])

  useEffect(() => { loadDocuments() }, [loadDocuments])

  const addFiles = useCallback((newFiles: FileList | File[]) => {
    const valid = Array.from(newFiles).filter(f => {
      const ext = '.' + f.name.split('.').pop()?.toLowerCase()
      return ACCEPTED_EXTENSIONS.includes(ext)
    })
    setSelectedFiles(prev => {
      const existing = new Set(prev.map(f => f.name + f.size))
      return [...prev, ...valid.filter(f => !existing.has(f.name + f.size))]
    })
  }, [])

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true) }
  const handleDragLeave = (e: React.DragEvent) => {
    if (!dropZoneRef.current?.contains(e.relatedTarget as Node)) setIsDragging(false)
  }
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setIsDragging(false)
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files)
  }

  const handleUpload = async () => {
    if (!selectedFiles.length) return
    setIsUploading(true); setUploadResults(null); setUploadError(null)
    try {
      const res = await uploadDocuments(selectedFiles, department, category)
      setUploadResults(res.results)
      setSelectedFiles([])
      await loadDocuments()
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : '업로드 중 오류가 발생했습니다.')
    } finally { setIsUploading(false) }
  }

  const handleDelete = async (sourceFile: string) => {
    if (!confirm(`"${sourceFile}" 문서를 삭제하시겠습니까?`)) return
    setDeletingFile(sourceFile)
    try { await deleteDocument(sourceFile); await loadDocuments() }
    catch (err) { alert(err instanceof Error ? err.message : '삭제 오류') }
    finally { setDeletingFile(null) }
  }

  return (
    <div className="p-6 space-y-5 max-w-5xl mx-auto">

      {/* Section: 기업 지식베이스 */}
      <div className="rounded-xl overflow-hidden" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
        {/* Card header */}
        <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid #F3F4F6' }}>
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold" style={{ color: '#111827' }}>기업 지식베이스</span>
            <span
              className="text-xs px-2 py-0.5 rounded-full font-medium"
              style={{ background: '#F3F4F6', color: '#6B7280' }}
            >
              {documents.length}개
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={loadDocuments}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-colors"
              style={{ color: '#6B7280', background: '#F9FAFB', border: '1px solid #E5E7EB' }}
            >
              {isLoadingDocs
                ? <span className="inline-block w-3 h-3 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin" />
                : '↻'
              }
              새로고침
            </button>
            <button
              onClick={() => setShowUploadPanel(v => !v)}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition-colors"
              style={{ background: '#4F6EF7', color: '#fff', border: 'none' }}
            >
              + 문서 추가
            </button>
          </div>
        </div>

        {/* Upload panel (collapsible) */}
        {showUploadPanel && (
          <div style={{ background: '#F9FAFB', borderBottom: '1px solid #E5E7EB' }} className="px-6 py-5 space-y-4">
            {/* Drop zone */}
            <div
              ref={dropZoneRef}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed cursor-pointer transition-all py-8"
              style={{
                borderColor: isDragging ? '#4F6EF7' : '#D1D5DB',
                background: isDragging ? '#EEF2FF' : '#fff',
              }}
            >
              <div className="text-2xl">📂</div>
              <p className="text-sm font-medium" style={{ color: isDragging ? '#4F6EF7' : '#374151' }}>
                {isDragging ? '여기에 놓으세요!' : '파일을 드래그하거나 클릭하여 선택'}
              </p>
              <p className="text-xs" style={{ color: '#9CA3AF' }}>
                {ACCEPTED_EXTENSIONS.join(' · ')}
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPTED_MIME}
                className="hidden"
                onChange={e => e.target.files && addFiles(e.target.files)}
              />
            </div>

            {/* Selected files */}
            {selectedFiles.length > 0 && (
              <div className="space-y-1.5">
                {selectedFiles.map((f, i) => {
                  const ico = getFileIcon(f.name)
                  return (
                    <div key={f.name + f.size} className="flex items-center gap-3 px-3 py-2 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                      <span className="text-xs font-bold px-1.5 py-0.5 rounded" style={{ background: ico.bg, color: ico.color }}>{ico.label}</span>
                      <span className="flex-1 text-sm truncate" style={{ color: '#374151' }}>{f.name}</span>
                      <span className="text-xs" style={{ color: '#9CA3AF' }}>{formatBytes(f.size)}</span>
                      <button onClick={() => setSelectedFiles(prev => prev.filter((_, j) => j !== i))} className="text-xs" style={{ color: '#D1D5DB' }}>✕</button>
                    </div>
                  )
                })}
              </div>
            )}

            {/* Metadata + button */}
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="text-xs font-medium mb-1 block" style={{ color: '#374151' }}>부서</label>
                <select
                  value={department}
                  onChange={e => setDepartment(e.target.value)}
                  className="w-full text-sm px-3 py-2 rounded-lg outline-none"
                  style={{ border: '1px solid #D1D5DB', background: '#fff', color: '#111827' }}
                >
                  {DEPARTMENTS.map(d => <option key={d}>{d}</option>)}
                </select>
              </div>
              <div className="flex-1">
                <label className="text-xs font-medium mb-1 block" style={{ color: '#374151' }}>문서 유형</label>
                <select
                  value={category}
                  onChange={e => setCategory(e.target.value)}
                  className="w-full text-sm px-3 py-2 rounded-lg outline-none"
                  style={{ border: '1px solid #D1D5DB', background: '#fff', color: '#111827' }}
                >
                  {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <button
                onClick={handleUpload}
                disabled={!selectedFiles.length || isUploading}
                className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium transition-opacity"
                style={{
                  background: '#4F6EF7',
                  color: '#fff',
                  opacity: (!selectedFiles.length || isUploading) ? 0.5 : 1,
                }}
              >
                {isUploading
                  ? <><span className="inline-block w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />인덱싱 중…</>
                  : <>⚡ 인덱싱 시작</>
                }
              </button>
            </div>

            {/* Error */}
            {uploadError && (
              <div className="flex items-center gap-2 px-4 py-3 rounded-lg text-sm" style={{ background: '#FEF2F2', color: '#DC2626', border: '1px solid #FCA5A5' }}>
                <span>⚠</span>
                <span className="flex-1">{uploadError}</span>
                <button onClick={() => setUploadError(null)}>✕</button>
              </div>
            )}

            {/* Upload results */}
            {uploadResults && uploadResults.length > 0 && (
              <div className="rounded-lg overflow-hidden" style={{ border: '1px solid #E5E7EB' }}>
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ background: '#F9FAFB', color: '#6B7280' }}>
                      <th className="px-4 py-2 text-left text-xs font-medium">파일명</th>
                      <th className="px-4 py-2 text-center text-xs font-medium">청크</th>
                      <th className="px-4 py-2 text-center text-xs font-medium">소요시간</th>
                      <th className="px-4 py-2 text-left text-xs font-medium">상태</th>
                    </tr>
                  </thead>
                  <tbody>
                    {uploadResults.map(r => (
                      <tr key={r.filename} style={{ borderTop: '1px solid #F3F4F6' }}>
                        <td className="px-4 py-2.5 text-sm truncate max-w-xs" style={{ color: '#374151' }}>{r.filename}</td>
                        <td className="px-4 py-2.5 text-center text-xs" style={{ color: '#6B7280' }}>{r.chunk_count}</td>
                        <td className="px-4 py-2.5 text-center text-xs" style={{ color: '#6B7280' }}>
                          {r.elapsed_ms != null ? `${r.elapsed_ms.toLocaleString()} ms` : '—'}
                        </td>
                        <td className="px-4 py-2.5">
                          {r.status === 'success'
                            ? <span className="flex items-center gap-1 text-xs font-medium" style={{ color: '#10B981' }}><span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />완료</span>
                            : <span className="text-xs" style={{ color: '#EF4444' }}>{r.error ?? '오류'}</span>
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Documents table */}
        {isLoadingDocs && documents.length === 0 ? (
          <div className="flex items-center justify-center py-16 gap-2" style={{ color: '#9CA3AF' }}>
            <span className="inline-block w-5 h-5 border-2 border-gray-200 border-t-gray-500 rounded-full animate-spin" />
            <span className="text-sm">불러오는 중…</span>
          </div>
        ) : documents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3" style={{ color: '#9CA3AF' }}>
            <span className="text-3xl">📭</span>
            <p className="text-sm">인덱싱된 문서가 없습니다</p>
            <p className="text-xs">위 "문서 추가" 버튼을 눌러 파일을 업로드하세요</p>
          </div>
        ) : (
          <>
            {/* Table header */}
            <div
              className="grid text-xs font-medium px-6 py-2.5"
              style={{ gridTemplateColumns: '2fr 80px 100px 90px 80px', color: '#9CA3AF', borderBottom: '1px solid #F3F4F6', background: '#FAFAFA' }}
            >
              <span>지식베이스 이름</span>
              <span className="text-center">문서 수</span>
              <span className="text-center">업데이트</span>
              <span className="text-center">상태</span>
              <span className="text-center">작업</span>
            </div>
            {documents.map(doc => {
              const ico = getFileIcon(doc.source_file)
              return (
                <div
                  key={doc.source_file}
                  className="grid items-center px-6 py-3.5 transition-colors hover:bg-gray-50 group"
                  style={{ gridTemplateColumns: '2fr 80px 100px 90px 80px', borderBottom: '1px solid #F9FAFB' }}
                >
                  {/* Name */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0" style={{ background: ico.bg, color: ico.color }}>
                      {ico.label}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate" style={{ color: '#111827' }} title={doc.source_file}>{doc.source_file}</p>
                      <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>
                        {doc.department && <span className="mr-2">{doc.department}</span>}
                        {doc.category}
                      </p>
                    </div>
                  </div>
                  {/* Chunk count */}
                  <div className="text-center text-sm" style={{ color: '#6B7280' }}>{doc.chunk_count} 청크</div>
                  {/* Date */}
                  <div className="text-center text-xs" style={{ color: '#9CA3AF' }}>{formatDate(doc.indexed_at)}</div>
                  {/* Status */}
                  <div className="flex items-center justify-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
                    <span className="text-xs font-medium" style={{ color: '#10B981' }}>인덱싱됨</span>
                  </div>
                  {/* Action */}
                  <div className="flex justify-center">
                    <button
                      onClick={() => handleDelete(doc.source_file)}
                      disabled={deletingFile === doc.source_file}
                      className="text-xs px-3 py-1 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                      style={{ background: '#FEF2F2', color: '#EF4444', border: '1px solid #FECACA' }}
                    >
                      {deletingFile === doc.source_file
                        ? <span className="inline-block w-3 h-3 border border-red-300 border-t-red-500 rounded-full animate-spin" />
                        : '삭제'
                      }
                    </button>
                  </div>
                </div>
              )
            })}
          </>
        )}
      </div>

      {/* Section: 공개 지식베이스 placeholder */}
      <div className="rounded-xl overflow-hidden" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold" style={{ color: '#111827' }}>업계 공통 지식베이스 <span style={{ color: '#9CA3AF', fontWeight: 400 }}>(공식 제공)</span></span>
          </div>
          <span className="text-xs" style={{ color: '#9CA3AF' }}>향후 지원 예정</span>
        </div>
        <div className="px-6 pb-5 grid grid-cols-2 gap-3">
          {['게임 산업 운영 방법론', '소셜 제품 성장 지표 체계', '숏폼/스트리밍 데이터 가이드', '이커머스 분석 프레임워크'].map((name, i) => (
            <div
              key={name}
              className="flex items-center justify-between px-4 py-3 rounded-lg"
              style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', opacity: i < 2 ? 1 : 0.5 }}
            >
              <div>
                <p className="text-sm font-medium" style={{ color: '#374151' }}>{name}</p>
                <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>공식 유지관리</p>
              </div>
              {i < 2
                ? <span className="text-xs font-medium" style={{ color: '#10B981' }}>● 활성화</span>
                : <span className="text-xs" style={{ color: '#9CA3AF' }}>○ 비활성</span>
              }
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default UploadPage
