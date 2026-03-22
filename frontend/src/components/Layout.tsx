import React, { useEffect, useState } from 'react'
import { getStats, StatsResponse } from '../api/client'

export type PageId = 'upload' | 'search' | 'chat' | 'rag'

interface NavItem {
  id: PageId
  label: string
  icon: React.ReactNode
}

interface LayoutProps {
  children: React.ReactNode
  activePage: PageId
  setActivePage: (page: PageId) => void
}

const IconDatabase = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="12" cy="5" rx="9" ry="3" />
    <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
    <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
  </svg>
)

const IconSearch = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
)

const IconChat = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
)

const IconAgent = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" />
  </svg>
)

const IconRag = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="3" width="20" height="14" rx="2" />
    <path d="M8 21h8M12 17v4" />
    <path d="M7 8h.01M7 12h10M7 8h10" />
  </svg>
)

const NAV_ITEMS: NavItem[] = [
  { id: 'upload', label: '지식베이스 관리', icon: <IconDatabase /> },
  { id: 'search', label: '시맨틱 검색', icon: <IconSearch /> },
  { id: 'chat', label: 'AI 채팅', icon: <IconChat /> },
]

const NAV_BOTTOM: NavItem[] = [
  { id: 'rag', label: '문서 RAG', icon: <IconRag /> },
]

const PAGE_TITLES: Record<PageId, string> = {
  upload: '지식베이스 관리',
  search: '시맨틱 검색',
  chat: 'AI 채팅',
  rag: '문서 RAG',
}

const Layout: React.FC<LayoutProps> = ({ children, activePage, setActivePage }) => {
  const [stats, setStats] = useState<StatsResponse | null>(null)

  useEffect(() => {
    getStats().then(setStats).catch(() => {})
  }, [activePage])

  return (
    <div className="flex h-screen w-screen overflow-hidden min-w-[1280px]" style={{ background: '#F4F6FA' }}>
      {/* Sidebar */}
      <aside
        className="flex flex-col w-56 shrink-0"
        style={{ background: '#12141C' }}
      >
        {/* Logo */}
        <div className="flex items-center gap-2.5 px-5 py-5 border-b" style={{ borderColor: '#ffffff12' }}>
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
            style={{ background: '#4F6EF7' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="white">
              <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" />
            </svg>
          </div>
          <div>
            <p className="text-white text-sm font-bold leading-none">ThinkingData</p>
            <p className="text-xs mt-0.5" style={{ color: '#ffffff50' }}>AI Agent</p>
          </div>
        </div>

        {/* Top fixed nav item */}
        <div className="px-3 pt-3">
          <div
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg cursor-pointer"
            style={{ color: '#ffffff90' }}
          >
            <span style={{ color: '#ffffff60' }}><IconAgent /></span>
            <span className="text-sm">Agent</span>
          </div>
        </div>

        {/* Section label */}
        <div className="px-5 pt-4 pb-1.5">
          <p className="text-xs font-medium tracking-wide" style={{ color: '#ffffff35' }}>관리중심</p>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const isActive = item.id === activePage
            return (
              <button
                key={item.id}
                onClick={() => setActivePage(item.id)}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-all duration-150"
                style={
                  isActive
                    ? { background: '#ffffff', color: '#1a1d2e' }
                    : { color: '#ffffff70' }
                }
              >
                <span style={{ color: isActive ? '#4F6EF7' : '#ffffff50' }}>
                  {item.icon}
                </span>
                <span className="text-sm font-medium">{item.label}</span>
              </button>
            )
          })}
        </nav>

        {/* Bottom nav (문서 RAG) */}
        <div className="px-3 pb-2" style={{ borderTop: '1px solid #ffffff12' }}>
          <div className="pt-2 pb-1 px-2">
            <p className="text-xs font-medium tracking-wide" style={{ color: '#ffffff35' }}>RAG</p>
          </div>
          {NAV_BOTTOM.map((item) => {
            const isActive = item.id === activePage
            return (
              <button
                key={item.id}
                onClick={() => setActivePage(item.id)}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-all duration-150"
                style={
                  isActive
                    ? { background: '#ffffff', color: '#1a1d2e' }
                    : { color: '#ffffff70' }
                }
              >
                <span style={{ color: isActive ? '#4F6EF7' : '#ffffff50' }}>
                  {item.icon}
                </span>
                <span className="text-sm font-medium">{item.label}</span>
                {!isActive && (
                  <span
                    className="ml-auto text-[10px] px-1.5 py-0.5 rounded font-medium"
                    style={{ background: '#4F6EF7', color: '#fff', opacity: 0.85 }}
                  >
                    NEW
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Bottom */}
        <div className="px-5 py-4 border-t" style={{ borderColor: '#ffffff10' }}>
          <p className="text-xs" style={{ color: '#ffffff30' }}>게임덱스 RAG PoC v0.1</p>
        </div>
      </aside>

      {/* Main */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Top bar */}
        <header
          className="flex items-center justify-between px-8 py-0 shrink-0 border-b"
          style={{ background: '#ffffff', borderColor: '#E5E7EB', height: '56px' }}
        >
          <h1 className="text-base font-semibold" style={{ color: '#111827' }}>
            {PAGE_TITLES[activePage]}
          </h1>
          <div className="flex items-center gap-3">
            {stats && (
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium"
                  style={{ background: '#EEF2FF', color: '#4F6EF7' }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
                  문서 {stats.total_documents}건
                </span>
                <span
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs"
                  style={{ background: '#F3F4F6', color: '#6B7280' }}
                >
                  청크 {stats.total_chunks}개
                </span>
              </div>
            )}
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto" style={{ background: '#F4F6FA' }}>
          {children}
        </main>
      </div>
    </div>
  )
}

export default Layout
