import { useState } from 'react'
import Layout, { PageId } from './components/Layout'
import UploadPage from './components/UploadPage'
import SearchPage from './components/SearchPage'
import ChatPage from './components/ChatPage'
import RagPage from './components/RagPage'

function App() {
  const [activePage, setActivePage] = useState<PageId>('rag')

  const renderPage = () => {
    switch (activePage) {
      case 'upload':
        return <UploadPage />
      case 'search':
        return <SearchPage />
      case 'chat':
        return <ChatPage />
      case 'rag':
        return <RagPage />
      default:
        return <RagPage />
    }
  }

  return (
    <Layout activePage={activePage} setActivePage={setActivePage}>
      {renderPage()}
    </Layout>
  )
}

export default App
