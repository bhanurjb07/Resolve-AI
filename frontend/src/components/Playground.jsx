import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { Card, ActionBadge, Badge, ErrorBox } from './ui.jsx'
import ResultView from './ResultView.jsx'

export default function Playground() {
  const [message, setMessage] = useState('')
  const [samples, setSamples] = useState([])
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [runs, setRuns] = useState([])

  const loadRuns = () =>
    api
      .recentRuns()
      .then(setRuns)
      .catch(() => setRuns([]))

  useEffect(() => {
    api
      .samples()
      .then(setSamples)
      .catch(() => setSamples([]))
    loadRuns()
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!message.trim()) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      setResult(await api.runAgent(message))
      loadRuns()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <Card title="Incoming customer tweet">
          <form onSubmit={handleSubmit} className="space-y-3">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="e.g. all my downloaded songs disappeared again after the update"
              className="w-full resize-y rounded-lg border border-slate-300 p-3 text-sm focus:border-slate-500 focus:outline-none"
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">{message.length}/1000</span>
              <button
                type="submit"
                disabled={loading || !message.trim()}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-40"
              >
                {loading ? 'Running agent...' : 'Run agent'}
              </button>
            </div>
          </form>

          {samples.length > 0 && (
            <div className="mt-4">
              <div className="mb-2 text-xs font-medium text-slate-500">
                Real held-out tweets from the test split (never in the knowledge base). Click one to try it:
              </div>
              <div className="flex flex-wrap gap-2">
                {samples.map((s) => (
                  <button
                    key={s.tweetId}
                    onClick={() => setMessage(s.text)}
                    title={`Gold label: ${s.goldIntent} / ${s.goldAction}`}
                    className="max-w-xs truncate rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-left text-xs text-slate-700 hover:border-slate-400"
                  >
                    {s.text}
                  </button>
                ))}
              </div>
            </div>
          )}
        </Card>

        {error && <ErrorBox message={error} />}
        {loading && (
          <Card>
            <div className="animate-pulse text-sm text-slate-500">
              Classifying, retrieving similar cases, validating evidence, drafting, deciding...
            </div>
          </Card>
        )}
        {result && <ResultView result={result} />}
      </div>

      <aside>
        <Card title="Recent decisions">
          {runs.length === 0 && <p className="text-sm text-slate-500">No runs yet.</p>}
          <ul className="space-y-3">
            {runs.map((r) => (
              <li key={r.id} className="border-b border-slate-100 pb-3 last:border-0">
                <div className="mb-1 flex items-center gap-2">
                  <ActionBadge action={r.action} />
                  <Badge>{r.intent}</Badge>
                </div>
                <p className="line-clamp-2 text-sm text-slate-700">{r.message}</p>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500">{r.reason}</p>
              </li>
            ))}
          </ul>
        </Card>
      </aside>
    </div>
  )
}
