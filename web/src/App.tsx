import { useState } from 'react'
import { AskPage } from './features/ask/AskPage'
import { HomePage } from './features/home/HomePage'
import { LibraryPage } from './features/library/LibraryPage'

type Tab = 'home' | 'library' | 'ask'

const TABS: { id: Tab; label: string }[] = [
  { id: 'home', label: 'How it works' },
  { id: 'library', label: 'Library' },
  { id: 'ask', label: 'Ask' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('home')

  return (
    <>
      <header className="topbar">
        <button type="button" className="brand" onClick={() => setTab('home')}>
          <span className="brand-mark" aria-hidden="true" />
          PaperPilot
        </button>
        <nav aria-label="Main">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab${tab === t.id ? ' active' : ''}`}
              aria-current={tab === t.id ? 'page' : undefined}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
          <span className="tab disabled" title="Coming next">
            Agent
          </span>
        </nav>
      </header>
      <main key={tab}>
        {tab === 'home' && <HomePage onGo={setTab} />}
        {tab === 'library' && <LibraryPage />}
        {tab === 'ask' && <AskPage />}
      </main>
    </>
  )
}
