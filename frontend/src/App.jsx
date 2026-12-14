import { useEffect, useState } from 'react'
import Playground from './components/Playground.jsx'
import EvaluationReport from './components/EvaluationReport.jsx'
import DatasetOverview from './components/DatasetOverview.jsx'
import HumanReview from './components/HumanReview.jsx'
import { api } from './api.js'

const TABS = [
  { key: 'agent', label: 'Agent playground' },
  { key: 'eval', label: 'Evaluation' },
  { key: 'review', label: 'Human review' },
  { key: 'data', label: 'Dataset & intents' },
]

export default function App() {
  const [tab, setTab] = useState('agent')
  const [health, setHealth] = useState(null)

  useEffect(() => {
    api
      .health()
      .then(setHealth)
      .catch(() => setHealth({ ok: false }))
  }, [])

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Resolve AI Support Agent</h1>
            <p className="text-sm text-slate-500">
              Classifies, drafts and routes customer tweets for <b>{health?.brand || 'SpotifyCares'}</b>, grounded in
              real past conversations
            </p>
          </div>
          <HealthPills health={health} />
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 px-6">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`border-b-2 px-3 py-2 text-sm font-medium ${
                tab === t.key
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-6">
        {tab === 'agent' && <Playground />}
        {tab === 'eval' && <EvaluationReport />}
        {tab === 'review' && <HumanReview />}
        {tab === 'data' && <DatasetOverview />}
      </main>
    </div>
  )
}

function HealthPills({ health }) {
  if (!health) return null
  if (!health.ok) return <span className="text-sm text-rose-600">Backend not reachable (is it running on :4000?)</span>
  const pill = (ok, label) => (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-medium ${ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}
    >
      {ok ? 'on' : 'off'} {label}
    </span>
  )
  return (
    <div className="flex flex-wrap gap-2">
      {pill(
        health.database,
        health.database ? `pgvector | ${health.indexedCases.toLocaleString()} cases` : 'database offline',
      )}
      {pill(health.geminiConfigured, health.geminiConfigured ? 'Gemini key set' : 'Gemini key missing')}
    </div>
  )
}
