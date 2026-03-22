import React, { useCallback, useEffect, useState } from 'react'
import { getDocuments, deleteDocument, DocumentInfo } from '../api/client'

// ---- 업계 공통 지식베이스 (하드코딩) ----
const INDUSTRY_KB = [
  { id: 1, name: '게임 산업 운영 방법론', count: 128, enabled: true },
  { id: 2, name: '소셜 제품 성장 지표 체계', count: 86, enabled: true },
  { id: 3, name: '숏폼/스트리밍 데이터 가이드', count: 64, enabled: false },
  { id: 4, name: '이커머스 분석 프레임워크', count: 52, enabled: false },
]

function formatDate(iso?: string) {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
  } catch { return '—' }
}

// 문서를 "지식베이스" 단위로 그루핑 (department 기준)
function groupByDept(docs: DocumentInfo[]) {
  const map: Record<string, DocumentInfo[]> = {}
  for (const d of docs) {
    const key = d.department || '기타'
    if (!map[key]) map[key] = []
    map[key].push(d)
  }
  return Object.entries(map).map(([dept, items]) => ({
    id: dept,
    name: dept + ' 지식베이스',
    department: dept,
    docCount: items.reduce((s, i) => s + i.chunk_count, 0),
    fileCount: items.length,
    updatedAt: items.map(i => i.indexed_at).sort().reverse()[0],
    published: true,
    items,
  }))
}

const RagPage: React.FC = () => {
  const [documents, setDocuments] = useState<DocumentInfo[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [industryEnabled, setIndustryEnabled] = useState<Record<number, boolean>>(
    Object.fromEntries(INDUSTRY_KB.map(k => [k.id, k.enabled]))
  )
  const [deletingFile, setDeletingFile] = useState<string | null>(null)
  const [showCreateModal, setShowCreateModal] = useState(false)

  const loadDocs = useCallback(async () => {
    setIsLoading(true)
    try { setDocuments(await getDocuments()) }
    catch { /* ignore */ }
    finally { setIsLoading(false) }
  }, [])

  useEffect(() => { loadDocs() }, [loadDocs])

  const handleDelete = async (sourceFile: string) => {
    if (!confirm(`"${sourceFile}" 문서를 삭제하시겠습니까?`)) return
    setDeletingFile(sourceFile)
    try { await deleteDocument(sourceFile); await loadDocs() }
    catch (err) { alert(err instanceof Error ? err.message : '삭제 오류') }
    finally { setDeletingFile(null) }
  }

  const groups = groupByDept(documents)
  const enabledIndustry = Object.values(industryEnabled).filter(Boolean).length

  return (
    <div className="p-6 space-y-5">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold" style={{ color: '#111827' }}>지식베이스 관리</h2>
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-opacity hover:opacity-90"
          style={{ background: '#4F6EF7', color: '#fff' }}
        >
          + 지식베이스 생성
        </button>
      </div>

      {/* ── 섹션 1: 기업 지식베이스 ── */}
      <div className="rounded-xl overflow-hidden" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
        {/* Card header */}
        <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid #F3F4F6' }}>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold" style={{ color: '#111827' }}>기업 지식베이스</span>
            <span
              className="text-xs px-2 py-0.5 rounded-full font-medium"
              style={{ background: '#F3F4F6', color: '#6B7280' }}
            >
              {groups.length}개
            </span>
          </div>
          <button
            onClick={loadDocs}
            className="text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
            style={{ border: '1px solid #E5E7EB', color: '#6B7280', background: '#FAFAFA' }}
          >
            {isLoading
              ? <span className="w-3 h-3 border border-gray-300 border-t-gray-600 rounded-full animate-spin inline-block" />
              : '↻'}
            새로고침
          </button>
        </div>

        {/* Table header */}
        <div
          className="grid text-xs font-medium px-6 py-2.5"
          style={{
            gridTemplateColumns: '2.5fr 80px 100px 110px 80px',
            color: '#9CA3AF',
            background: '#FAFAFA',
            borderBottom: '1px solid #F3F4F6',
          }}
        >
          <span>지식베이스 이름</span>
          <span className="text-center">문서 수</span>
          <span className="text-center">업데이트</span>
          <span className="text-center">MCP 상태</span>
          <span className="text-center">작업</span>
        </div>

        {/* Rows */}
        {isLoading && groups.length === 0 ? (
          <div className="flex items-center justify-center py-14 gap-2" style={{ color: '#9CA3AF' }}>
            <span className="w-5 h-5 border-2 border-gray-200 border-t-gray-400 rounded-full animate-spin inline-block" />
            <span className="text-sm">불러오는 중…</span>
          </div>
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 gap-2" style={{ color: '#9CA3AF' }}>
            <span className="text-3xl">📂</span>
            <p className="text-sm">등록된 지식베이스가 없습니다</p>
            <p className="text-xs">우측 상단 "지식베이스 생성" 버튼을 눌러 시작하세요</p>
          </div>
        ) : (
          groups.map((grp, idx) => (
            <div
              key={grp.id}
              className="grid items-center px-6 py-4 group hover:bg-gray-50 transition-colors"
              style={{
                gridTemplateColumns: '2.5fr 80px 100px 110px 80px',
                borderTop: idx === 0 ? 'none' : '1px solid #F9FAFB',
              }}
            >
              {/* Name */}
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{ background: '#EEF2FF' }}
                >
                  <svg className="w-4 h-4" style={{ color: '#4F6EF7' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                    <polyline points="10 9 9 9 8 9" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate" style={{ color: '#111827' }}>{grp.name}</p>
                  <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>
                    {grp.fileCount}개 파일 · {grp.docCount} 청크
                  </p>
                </div>
              </div>

              {/* Doc count */}
              <div className="text-center text-sm" style={{ color: '#374151' }}>
                {grp.fileCount} 편
              </div>

              {/* Date */}
              <div className="text-center text-xs" style={{ color: '#6B7280' }}>
                {formatDate(grp.updatedAt)}
              </div>

              {/* Status */}
              <div className="flex items-center justify-center gap-1.5">
                {grp.published ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
                    <span className="text-xs font-medium" style={{ color: '#10B981' }}>발행됨</span>
                  </>
                ) : (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-gray-400 inline-block" />
                    <span className="text-xs" style={{ color: '#9CA3AF' }}>미발행</span>
                  </>
                )}
              </div>

              {/* Action */}
              <div className="flex justify-center">
                <div className="relative group/menu">
                  <button
                    className="text-xs px-3 py-1 rounded-lg transition-colors"
                    style={{ color: '#4F6EF7', border: '1px solid #C7D2FE', background: '#EEF2FF' }}
                  >
                    관리
                  </button>
                  {/* Dropdown on hover */}
                  <div
                    className="absolute right-0 top-7 hidden group-hover/menu:block z-10 rounded-lg overflow-hidden shadow-lg"
                    style={{ background: '#fff', border: '1px solid #E5E7EB', minWidth: '100px' }}
                  >
                    {grp.items.map(item => (
                      <button
                        key={item.source_file}
                        onClick={() => handleDelete(item.source_file)}
                        disabled={deletingFile === item.source_file}
                        className="w-full text-left text-xs px-3 py-2 hover:bg-red-50 transition-colors truncate"
                        style={{ color: '#EF4444' }}
                        title={item.source_file}
                      >
                        {deletingFile === item.source_file
                          ? '삭제 중…'
                          : `🗑 ${item.source_file.length > 14 ? item.source_file.slice(0, 14) + '…' : item.source_file}`
                        }
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── 섹션 2: 업계 통용 지식베이스 ── */}
      <div className="rounded-xl overflow-hidden" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
        {/* Card header */}
        <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid #F3F4F6' }}>
          <span className="text-sm font-semibold" style={{ color: '#111827' }}>
            업계 통용 지식베이스{' '}
            <span className="font-normal" style={{ color: '#9CA3AF' }}>(공식 제공)</span>
          </span>
          <span className="text-xs font-medium" style={{ color: '#4F6EF7' }}>
            활성화 {enabledIndustry}/{INDUSTRY_KB.length}개
          </span>
        </div>

        {/* Grid */}
        <div className="p-4 grid grid-cols-2 gap-3">
          {INDUSTRY_KB.map(kb => {
            const enabled = industryEnabled[kb.id] ?? kb.enabled
            return (
              <div
                key={kb.id}
                className="flex items-center gap-3 px-4 py-3.5 rounded-xl transition-all"
                style={{
                  border: enabled ? '1.5px solid #C7D2FE' : '1px solid #E5E7EB',
                  background: enabled ? '#F5F7FF' : '#FAFAFA',
                }}
              >
                {/* Checkbox */}
                <div
                  onClick={() => setIndustryEnabled(p => ({ ...p, [kb.id]: !p[kb.id] }))}
                  className="w-4 h-4 rounded flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                  style={{
                    background: enabled ? '#4F6EF7' : '#fff',
                    border: enabled ? '1.5px solid #4F6EF7' : '1.5px solid #D1D5DB',
                  }}
                >
                  {enabled && (
                    <svg className="w-2.5 h-2.5 text-white" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="2 6 5 9 10 3" />
                    </svg>
                  )}
                </div>

                {/* Icon */}
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{ background: enabled ? '#EEF2FF' : '#F3F4F6' }}
                >
                  <svg className="w-4 h-4" style={{ color: enabled ? '#4F6EF7' : '#9CA3AF' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <ellipse cx="12" cy="5" rx="9" ry="3" />
                    <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
                    <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
                  </svg>
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: enabled ? '#1E3A8A' : '#374151' }}>
                    {kb.name}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>
                    {kb.count}편 · 공식 유지관리
                  </p>
                </div>

                {/* Status + action */}
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  {enabled ? (
                    <span className="flex items-center gap-1 text-xs font-medium" style={{ color: '#10B981' }}>
                      <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
                      활성화
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs" style={{ color: '#9CA3AF' }}>
                      <span className="w-1.5 h-1.5 rounded-full bg-gray-300 inline-block" />
                      미활성
                    </span>
                  )}
                  <button
                    className="text-xs px-2 py-0.5 rounded transition-colors"
                    style={{ color: '#6B7280', background: '#F3F4F6', border: '1px solid #E5E7EB' }}
                  >
                    관리
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Create modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.4)' }}
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="w-[480px] rounded-2xl p-6 space-y-4"
            style={{ background: '#fff' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold" style={{ color: '#111827' }}>지식베이스 생성</h3>
              <button onClick={() => setShowCreateModal(false)} style={{ color: '#9CA3AF' }}>✕</button>
            </div>
            <p className="text-sm" style={{ color: '#6B7280' }}>
              문서 파일을 업로드하려면 <strong>"지식베이스 관리"</strong> 탭에서 업로드하세요.
              <br />이 페이지는 지식베이스 현황을 확인하는 화면입니다.
            </p>
            <button
              onClick={() => setShowCreateModal(false)}
              className="w-full py-2 rounded-lg text-sm font-medium"
              style={{ background: '#4F6EF7', color: '#fff' }}
            >
              확인
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default RagPage
