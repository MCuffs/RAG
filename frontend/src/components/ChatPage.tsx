import React, { useCallback, useEffect, useRef, useState } from 'react'
import { chat, ChunkResult, SearchFilter } from '../api/client'

const DEPARTMENTS = ['개발팀', '마케팅팀', '운영팀', '사업팀', '고객지원팀', '기타']
const CATEGORIES = ['SOP', '매뉴얼', '리포트', '분석자료', '기타']

const EXAMPLE_QUESTIONS = [
  '환불 정책이 어떻게 되나요?',
  '4분기 매출은 얼마였어?',
  '서버 장애 대응 절차를 알려주세요',
  '신규 입사자 온보딩 절차가 어떻게 되나요?',
]

interface UserMessage { role: 'user'; id: string; text: string }
interface AssistantMessage { role: 'assistant'; id: string; text: string; sources: ChunkResult[]; elapsed_ms: number }
type Message = UserMessage | AssistantMessage

function uid() { return Math.random().toString(36).slice(2) }

function scoreColor(s: number) {
  if (s >= 0.8) return '#10B981'
  if (s >= 0.6) return '#F59E0B'
  return '#F97316'
}

interface SourceItemProps { source: ChunkResult; index: number }
const SourceItem: React.FC<SourceItemProps> = ({ source, index }) => {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-lg overflow-hidden" style={{ border: '1px solid #E5E7EB', background: '#F9FAFB' }}>
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-gray-100"
      >
        <span
          className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
          style={{ background: '#EEF2FF', color: '#4F6EF7' }}
        >{index + 1}</span>
        <span className="flex-1 text-xs font-medium truncate" style={{ color: '#374151' }} title={source.source_file}>
          {source.source_file}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {source.department && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: '#EEF2FF', color: '#4F6EF7' }}>{source.department}</span>
          )}
          <span className="text-xs font-bold" style={{ color: scoreColor(source.score) }}>{source.score.toFixed(3)}</span>
          <span className="text-xs" style={{ color: '#9CA3AF' }}>{open ? '▲' : '▼'}</span>
        </div>
      </button>
      {open && (
        <div className="px-3 pb-3 pt-1" style={{ borderTop: '1px solid #E5E7EB' }}>
          <p className="text-xs leading-relaxed whitespace-pre-wrap break-words" style={{ color: '#6B7280' }}>{source.text}</p>
        </div>
      )}
    </div>
  )
}

interface AssistantBubbleProps { message: AssistantMessage }
const AssistantBubble: React.FC<AssistantBubbleProps> = ({ message }) => {
  const [sourcesOpen, setSourcesOpen] = useState(false)
  return (
    <div className="flex items-start gap-3 max-w-[80%]">
      {/* Avatar */}
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
        style={{ background: '#4F6EF7' }}
      >AI</div>

      <div className="flex-1 space-y-2">
        {/* Bubble */}
        <div
          className="px-5 py-4 rounded-2xl rounded-tl-sm"
          style={{ background: '#fff', border: '1px solid #E5E7EB', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}
        >
          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words" style={{ color: '#111827' }}>
            {message.text}
          </p>
          <p className="text-[10px] mt-2 text-right" style={{ color: '#9CA3AF' }}>
            {message.elapsed_ms.toLocaleString()} ms
          </p>
        </div>

        {/* Sources */}
        {message.sources.length > 0 && (
          <div>
            <button
              onClick={() => setSourcesOpen(v => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-1 transition-colors"
              style={{ color: '#4F6EF7' }}
            >
              <span>{sourcesOpen ? '▲' : '▶'}</span>
              참조 문서 {message.sources.length}건{sourcesOpen ? ' 접기' : ' 보기'}
            </button>
            {sourcesOpen && (
              <div className="mt-2 space-y-1.5">
                {message.sources.map((src, i) => <SourceItem key={src.id ?? i} source={src} index={i} />)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

interface UserBubbleProps { message: UserMessage }
const UserBubble: React.FC<UserBubbleProps> = ({ message }) => (
  <div className="flex items-end justify-end gap-2 max-w-[75%] ml-auto">
    <div
      className="px-5 py-3 rounded-2xl rounded-tr-sm"
      style={{ background: '#4F6EF7', color: '#fff', boxShadow: '0 1px 3px rgba(79,110,247,0.25)' }}
    >
      <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.text}</p>
    </div>
  </div>
)

const ChatPage: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [deptFilters, setDeptFilters] = useState<string[]>([])
  const [catFilters, setCatFilters] = useState<string[]>([])
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  const buildFilters = (): SearchFilter | undefined => {
    const f: SearchFilter = {}
    if (deptFilters.length) f.department = deptFilters
    if (catFilters.length) f.category = catFilters
    return Object.keys(f).length ? f : undefined
  }

  const handleSend = useCallback(async () => {
    const trimmed = input.trim()
    if (!trimmed || isLoading) return
    const userMsg: UserMessage = { role: 'user', id: uid(), text: trimmed }
    setMessages(p => [...p, userMsg])
    setInput(''); setChatError(null); setIsLoading(true)
    try {
      const res = await chat(trimmed, buildFilters())
      setMessages(p => [...p, {
        role: 'assistant', id: uid(),
        text: res.answer, sources: res.sources, elapsed_ms: res.elapsed_ms,
      }])
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'AI 응답 오류')
      setMessages(p => p.filter(m => m.id !== userMsg.id))
    } finally {
      setIsLoading(false)
      setTimeout(() => inputRef.current?.focus(), 0)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, isLoading, deptFilters, catFilters])

  const toggleDept = (d: string) => setDeptFilters(p => p.includes(d) ? p.filter(x => x !== d) : [...p, d])
  const toggleCat = (c: string) => setCatFilters(p => p.includes(c) ? p.filter(x => x !== c) : [...p, c])
  const hasFilters = deptFilters.length > 0 || catFilters.length > 0

  return (
    <div className="flex flex-col h-full">

      {/* Filter bar */}
      <div className="shrink-0" style={{ background: '#fff', borderBottom: '1px solid #E5E7EB' }}>
        <button
          onClick={() => setFiltersOpen(v => !v)}
          className="w-full flex items-center gap-2.5 px-6 py-2.5 text-left hover:bg-gray-50 transition-colors"
        >
          <svg className="w-4 h-4" style={{ color: '#6B7280' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
          </svg>
          <span className="text-sm" style={{ color: '#374151' }}>검색 필터</span>
          {hasFilters && (
            <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: '#EEF2FF', color: '#4F6EF7' }}>
              {deptFilters.length + catFilters.length}개 적용
            </span>
          )}
          <span className="ml-auto text-xs" style={{ color: '#9CA3AF' }}>{filtersOpen ? '▲' : '▼'}</span>
        </button>

        {filtersOpen && (
          <div className="px-6 pb-4 space-y-3" style={{ borderTop: '1px solid #F3F4F6', background: '#FAFAFA' }}>
            <div className="pt-3">
              <p className="text-xs mb-2 font-medium" style={{ color: '#6B7280' }}>부서 필터</p>
              <div className="flex flex-wrap gap-2">
                {DEPARTMENTS.map(d => {
                  const on = deptFilters.includes(d)
                  return (
                    <button
                      key={d}
                      onClick={() => toggleDept(d)}
                      className="text-xs px-3 py-1.5 rounded-lg transition-all"
                      style={on
                        ? { background: '#4F6EF7', color: '#fff', border: '1.5px solid #4F6EF7' }
                        : { background: '#fff', color: '#6B7280', border: '1.5px solid #E5E7EB' }
                      }
                    >{d}</button>
                  )
                })}
              </div>
            </div>
            <div>
              <p className="text-xs mb-2 font-medium" style={{ color: '#6B7280' }}>문서 유형</p>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map(c => {
                  const on = catFilters.includes(c)
                  return (
                    <button
                      key={c}
                      onClick={() => toggleCat(c)}
                      className="text-xs px-3 py-1.5 rounded-lg transition-all"
                      style={on
                        ? { background: '#4F6EF7', color: '#fff', border: '1.5px solid #4F6EF7' }
                        : { background: '#fff', color: '#6B7280', border: '1.5px solid #E5E7EB' }
                      }
                    >{c}</button>
                  )
                })}
              </div>
            </div>
            {hasFilters && (
              <button onClick={() => { setDeptFilters([]); setCatFilters([]) }} className="text-xs" style={{ color: '#EF4444' }}>
                필터 초기화
              </button>
            )}
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-8 py-6 space-y-5">
        {messages.length === 0 && !isLoading && (
          <div className="flex flex-col items-center justify-center h-full min-h-[400px] gap-6 text-center">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center"
              style={{ background: '#EEF2FF' }}
            >
              <svg className="w-7 h-7" style={{ color: '#4F6EF7' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <div>
              <h3 className="text-lg font-bold" style={{ color: '#111827' }}>AI 채팅에 오신 것을 환영합니다</h3>
              <p className="text-sm mt-2 max-w-sm" style={{ color: '#6B7280' }}>
                인덱싱된 문서를 기반으로 질문에 답변드립니다.<br />예시 질문을 클릭하거나 직접 입력해 보세요.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 max-w-xl w-full">
              {EXAMPLE_QUESTIONS.map(q => (
                <button
                  key={q}
                  onClick={() => setInput(q)}
                  className="text-left px-4 py-3 rounded-xl text-sm transition-all hover:-translate-y-0.5"
                  style={{ background: '#fff', border: '1px solid #E5E7EB', color: '#374151', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}
                >{q}</button>
              ))}
            </div>
          </div>
        )}

        {messages.map(msg =>
          msg.role === 'user'
            ? <UserBubble key={msg.id} message={msg} />
            : <AssistantBubble key={msg.id} message={msg as AssistantMessage} />
        )}

        {isLoading && (
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0" style={{ background: '#4F6EF7' }}>AI</div>
            <div className="px-5 py-4 rounded-2xl rounded-tl-sm" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
              <div className="flex items-center gap-2.5" style={{ color: '#9CA3AF' }}>
                <span className="flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                </span>
                <span className="text-sm">답변을 생성하는 중…</span>
              </div>
            </div>
          </div>
        )}

        {chatError && (
          <div className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm" style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626' }}>
            <span>⚠</span><span className="flex-1">{chatError}</span>
            <button onClick={() => setChatError(null)}>✕</button>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="shrink-0 px-6 py-4" style={{ background: '#fff', borderTop: '1px solid #E5E7EB' }}>
        <div className="flex items-end gap-3 max-w-4xl mx-auto">
          <div className="flex-1 relative">
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault(); handleSend()
                }
              }}
              placeholder="질문을 입력하세요… (Enter 전송 · Shift+Enter 줄바꿈)"
              rows={1}
              disabled={isLoading}
              className="w-full px-4 py-3 rounded-xl text-sm resize-none outline-none transition-all max-h-40 overflow-y-auto"
              style={{
                border: '1.5px solid #E5E7EB',
                color: '#111827',
                minHeight: '48px',
                background: isLoading ? '#F9FAFB' : '#fff',
              }}
              onFocus={e => (e.target.style.borderColor = '#4F6EF7')}
              onBlur={e => (e.target.style.borderColor = '#E5E7EB')}
              onInput={e => {
                const el = e.currentTarget
                el.style.height = 'auto'
                el.style.height = `${Math.min(el.scrollHeight, 160)}px`
              }}
            />
          </div>
          <button
            onClick={handleSend}
            disabled={!input.trim() || isLoading}
            className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 transition-opacity"
            style={{ background: '#4F6EF7', opacity: (!input.trim() || isLoading) ? 0.4 : 1 }}
          >
            {isLoading
              ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin inline-block" />
              : (
                <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
              )
            }
          </button>
        </div>
        <p className="text-center text-xs mt-2" style={{ color: '#9CA3AF' }}>
          AI 답변은 참고용입니다. 중요한 사항은 원본 문서를 확인하세요.
        </p>
      </div>
    </div>
  )
}

export default ChatPage
