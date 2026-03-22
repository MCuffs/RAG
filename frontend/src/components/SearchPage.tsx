import React, { useCallback, useRef, useState } from 'react'
import { searchDocuments, ChunkResult } from '../api/client'

const DEPARTMENTS = ['개발팀', '마케팅팀', '운영팀', '사업팀', '고객지원팀', '기타']
const CATEGORIES = ['SOP', '매뉴얼', '리포트', '분석자료', '기타']

function scoreColor(score: number) {
  if (score >= 0.8) return { bg: '#D1FAE5', color: '#065F46', label: '높음' }
  if (score >= 0.6) return { bg: '#FEF3C7', color: '#92400E', label: '보통' }
  return { bg: '#FEE2E2', color: '#991B1B', label: '낮음' }
}

function highlightTerms(text: string, query: string): React.ReactNode[] {
  const terms = query.split(/\s+/).filter(Boolean).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!terms.length) return [text]
  const pattern = new RegExp(`(${terms.join('|')})`, 'gi')
  const parts = text.split(pattern)
  return parts.map((part, i) =>
    pattern.test(part)
      ? <mark key={i} style={{ background: '#FEF08A', color: 'inherit', borderRadius: '2px', padding: '0 1px' }}>{part}</mark>
      : part
  )
}

interface ResultCardProps { result: ChunkResult; query: string; rank: number }

const ResultCard: React.FC<ResultCardProps> = ({ result, query, rank }) => {
  const [expanded, setExpanded] = useState(false)
  const sc = scoreColor(result.score)
  const text = result.text ?? ''
  const PREVIEW = 280
  const needsTrunc = text.length > PREVIEW
  const display = expanded || !needsTrunc ? text : text.slice(0, PREVIEW) + '…'

  return (
    <div className="rounded-xl overflow-hidden" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
      {/* Header */}
      <div className="flex items-start gap-3 px-5 py-4" style={{ borderBottom: '1px solid #F3F4F6' }}>
        <div
          className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
          style={{ background: '#EEF2FF', color: '#4F6EF7' }}
        >
          {rank}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate" style={{ color: '#111827' }} title={result.source_file}>
            {result.source_file}
          </p>
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
            {result.department && (
              <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: '#EEF2FF', color: '#4F6EF7' }}>
                {result.department}
              </span>
            )}
            {result.category && (
              <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#F3F4F6', color: '#6B7280' }}>
                {result.category}
              </span>
            )}
            {result.page_number != null && (
              <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#F0FDF4', color: '#166534' }}>
                p.{result.page_number}
              </span>
            )}
          </div>
        </div>
        {/* Score */}
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold shrink-0"
          style={{ background: sc.bg, color: sc.color }}
        >
          <span>{result.score.toFixed(3)}</span>
          <span style={{ opacity: 0.7 }}>({sc.label})</span>
        </div>
      </div>

      {/* Text chunk */}
      <div className="px-5 py-4" style={{ background: '#FAFAFA' }}>
        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words" style={{ color: '#374151' }}>
          {highlightTerms(display, query)}
        </p>
        {needsTrunc && (
          <button
            onClick={() => setExpanded(v => !v)}
            className="text-xs font-medium mt-2 transition-colors"
            style={{ color: '#4F6EF7' }}
          >
            {expanded ? '▲ 접기' : '▼ 전체 보기'}
          </button>
        )}
      </div>
    </div>
  )
}

const SearchPage: React.FC = () => {
  const [query, setQuery] = useState('')
  const [topK, setTopK] = useState(5)
  const [deptFilters, setDeptFilters] = useState<string[]>([])
  const [catFilters, setCatFilters] = useState<string[]>([])
  const [results, setResults] = useState<ChunkResult[] | null>(null)
  const [elapsedMs, setElapsedMs] = useState<number | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [lastQuery, setLastQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const handleSearch = useCallback(async () => {
    const trimmed = query.trim()
    if (!trimmed) return
    setIsSearching(true); setSearchError(null); setResults(null); setLastQuery(trimmed)
    try {
      const res = await searchDocuments(trimmed, topK, {
        department: deptFilters.length ? deptFilters : undefined,
        category: catFilters.length ? catFilters : undefined,
      })
      setResults(res.results); setElapsedMs(res.elapsed_ms)
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : '검색 오류')
    } finally { setIsSearching(false) }
  }, [query, topK, deptFilters, catFilters])

  const toggleDept = (d: string) => setDeptFilters(p => p.includes(d) ? p.filter(x => x !== d) : [...p, d])
  const toggleCat = (c: string) => setCatFilters(p => p.includes(c) ? p.filter(x => x !== c) : [...p, c])

  return (
    <div className="p-6 space-y-5 max-w-5xl mx-auto">

      {/* Search card */}
      <div className="rounded-xl overflow-hidden" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
        <div className="px-6 py-5 space-y-4">
          {/* Search bar */}
          <div className="flex gap-3">
            <div className="relative flex-1">
              <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: '#9CA3AF' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && handleSearch()}
                placeholder="예: 서버 장애 대응 절차가 어떻게 되나요?"
                disabled={isSearching}
                className="w-full text-sm py-2.5 pl-10 pr-4 rounded-lg outline-none transition-all"
                style={{ border: '1.5px solid #E5E7EB', color: '#111827' }}
                onFocus={e => (e.target.style.borderColor = '#4F6EF7')}
                onBlur={e => (e.target.style.borderColor = '#E5E7EB')}
              />
            </div>
            <button
              onClick={handleSearch}
              disabled={!query.trim() || isSearching}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-opacity"
              style={{ background: '#4F6EF7', color: '#fff', opacity: (!query.trim() || isSearching) ? 0.5 : 1 }}
            >
              {isSearching
                ? <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin inline-block" />검색 중</>
                : '검색'
              }
            </button>
          </div>

          {/* Top-K */}
          <div className="flex items-center gap-4">
            <span className="text-xs font-medium shrink-0" style={{ color: '#374151' }}>
              결과 수: <span style={{ color: '#4F6EF7', fontWeight: 700 }}>{topK}</span>개
            </span>
            <input
              type="range" min={3} max={10} value={topK}
              onChange={e => setTopK(Number(e.target.value))}
              className="flex-1 h-1.5 cursor-pointer accent-indigo-500"
            />
            <span className="text-xs shrink-0" style={{ color: '#9CA3AF' }}>3–10</span>
          </div>

          {/* Filters */}
          <div className="pt-3 space-y-3" style={{ borderTop: '1px solid #F3F4F6' }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#9CA3AF' }}>필터</span>
              {(deptFilters.length > 0 || catFilters.length > 0) && (
                <button onClick={() => { setDeptFilters([]); setCatFilters([]) }} className="text-xs" style={{ color: '#EF4444' }}>초기화</button>
              )}
            </div>
            {/* Dept */}
            <div>
              <p className="text-xs mb-2" style={{ color: '#6B7280' }}>부서</p>
              <div className="flex flex-wrap gap-2">
                {DEPARTMENTS.map(d => {
                  const on = deptFilters.includes(d)
                  return (
                    <button
                      key={d}
                      onClick={() => toggleDept(d)}
                      className="text-xs px-3 py-1.5 rounded-lg font-medium transition-all"
                      style={on
                        ? { background: '#4F6EF7', color: '#fff', border: '1.5px solid #4F6EF7' }
                        : { background: '#fff', color: '#6B7280', border: '1.5px solid #E5E7EB' }
                      }
                    >{d}</button>
                  )
                })}
              </div>
            </div>
            {/* Category */}
            <div>
              <p className="text-xs mb-2" style={{ color: '#6B7280' }}>문서 유형</p>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map(c => {
                  const on = catFilters.includes(c)
                  return (
                    <button
                      key={c}
                      onClick={() => toggleCat(c)}
                      className="text-xs px-3 py-1.5 rounded-lg font-medium transition-all"
                      style={on
                        ? { background: '#4F6EF7', color: '#fff', border: '1.5px solid #4F6EF7' }
                        : { background: '#fff', color: '#6B7280', border: '1.5px solid #E5E7EB' }
                      }
                    >{c}</button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Error */}
      {searchError && (
        <div className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm" style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626' }}>
          <span>⚠</span><span className="flex-1">{searchError}</span>
          <button onClick={() => setSearchError(null)}>✕</button>
        </div>
      )}

      {/* Loading */}
      {isSearching && (
        <div className="flex flex-col items-center justify-center py-20 gap-4">
          <span className="w-10 h-10 border-4 border-indigo-100 border-t-indigo-500 rounded-full animate-spin inline-block" />
          <p className="text-sm animate-pulse" style={{ color: '#6B7280' }}>유사한 문서를 검색하는 중…</p>
        </div>
      )}

      {/* Results */}
      {!isSearching && results !== null && (
        <>
          <div className="flex items-center justify-between">
            <span className="text-sm" style={{ color: '#6B7280' }}>
              "<span className="font-semibold" style={{ color: '#111827' }}>{lastQuery}</span>" 검색 결과
              <span className="ml-2 text-xs px-2 py-0.5 rounded-full font-medium inline-block" style={{ background: '#EEF2FF', color: '#4F6EF7' }}>{results.length}건</span>
            </span>
            {elapsedMs != null && <span className="text-xs" style={{ color: '#9CA3AF' }}>{elapsedMs.toLocaleString()} ms</span>}
          </div>

          {results.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 rounded-xl" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
              <span className="text-4xl">🔎</span>
              <p className="text-sm font-semibold" style={{ color: '#374151' }}>결과가 없습니다</p>
              <p className="text-xs" style={{ color: '#9CA3AF' }}>다른 키워드나 필터로 다시 시도해 보세요</p>
            </div>
          ) : (
            <div className="space-y-3">
              {results.map((r, i) => <ResultCard key={r.id} result={r} query={lastQuery} rank={i + 1} />)}
            </div>
          )}
        </>
      )}

      {/* Empty state */}
      {!isSearching && results === null && !searchError && (
        <div className="flex flex-col items-center justify-center py-24 gap-5 rounded-xl" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
          <div className="w-16 h-16 rounded-full flex items-center justify-center" style={{ background: '#EEF2FF' }}>
            <svg className="w-7 h-7" style={{ color: '#4F6EF7' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </div>
          <div className="text-center">
            <p className="text-base font-semibold" style={{ color: '#374151' }}>검색어를 입력하세요</p>
            <p className="text-sm mt-1" style={{ color: '#9CA3AF' }}>자연어로 질문하면 관련 문서 청크를 찾아드립니다</p>
          </div>
          <div className="flex flex-wrap gap-2 justify-center">
            {['서버 장애 대응 절차', '마케팅 예산 승인', '신규 입사자 온보딩', '환불 정책'].map(ex => (
              <button
                key={ex}
                onClick={() => { setQuery(ex); inputRef.current?.focus() }}
                className="text-xs px-3 py-1.5 rounded-full transition-colors"
                style={{ background: '#F3F4F6', color: '#374151', border: '1px solid #E5E7EB' }}
              >{ex}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default SearchPage
