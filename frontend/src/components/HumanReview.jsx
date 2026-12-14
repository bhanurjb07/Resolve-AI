import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { Card, ErrorBox } from './ui.jsx'

const EMPTY = { acceptable: null, hallucination: null, groundedness: 0, matchesRealResolution: 0 }

export default function HumanReview() {
  const [items, setItems] = useState([])
  const [ratings, setRatings] = useState({})
  const [rater, setRater] = useState('')
  const [index, setIndex] = useState(0)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api
      .reviewItems()
      .then((data) => {
        setItems(data.items)
        setRater(data.rater)
        setRatings(Object.fromEntries(data.ratings.map((r) => [r.key, r])))
      })
      .catch((err) => setError(err.message))
  }, [])

  if (error) return <ErrorBox message={error} />
  if (!items.length) return <p className="text-sm text-slate-500">Loading...</p>

  const item = items[index]
  const current = { ...EMPTY, ...ratings[item.key] }
  const isComplete = (r) =>
    r && r.acceptable !== null && r.hallucination !== null && r.groundedness > 0 && r.matchesRealResolution > 0
  const doneCount = items.filter((i) => isComplete(ratings[i.key])).length

  const update = (field, value) => setRatings({ ...ratings, [item.key]: { ...current, [field]: value } })

  async function save() {
    setSaving(true)
    setError('')
    try {
      const payload = items.filter((i) => isComplete(ratings[i.key])).map((i) => ({ key: i.key, ...ratings[i.key] }))
      setResult(await api.saveReview({ rater, ratings: payload }))
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card title="Why this exists">
        <p className="text-sm text-slate-600">
          The LLM judge scores every reply in the evaluation. To trust it, a person rates a blind sample of{' '}
          {items.length} drafts with the same rubric, and the report measures how often the two agree. You don't see
          which system wrote the draft or what the judge said.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <label className="text-slate-600">Your name</label>
          <input
            value={rater}
            onChange={(e) => setRater(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          />
          <span className="text-slate-500">
            {doneCount} / {items.length} rated
          </span>
          <button
            onClick={save}
            disabled={!rater || doneCount === 0 || saving}
            className="rounded-lg bg-slate-900 px-3 py-1.5 font-medium text-white disabled:opacity-40"
          >
            {saving ? 'Saving...' : 'Save ratings & recompute agreement'}
          </button>
          {result && (
            <span className="text-emerald-700">
              Saved {result.saved}. Agreement on "acceptable": kappa {result.judgeAgreement?.acceptable.kappa}
            </span>
          )}
        </div>
      </Card>

      <Card
        title={`Draft ${index + 1} of ${items.length}`}
        right={<Nav index={index} setIndex={setIndex} total={items.length} />}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3 text-sm">
            <Block label="Customer tweet">{item.customerText}</Block>
            <Block label="What SpotifyCares really replied">{item.actualBrandReply}</Block>
            <Block label="Similar past replies (evidence)">
              {item.evidence.length ? (
                <ul className="list-disc space-y-1 pl-4">
                  {item.evidence.map((e) => (
                    <li key={e.id}>{e.brandReply}</li>
                  ))}
                </ul>
              ) : (
                <span className="text-slate-400">none above the threshold</span>
              )}
            </Block>
          </div>
          <div className="space-y-4">
            <Block label="Draft to rate">
              <p className="rounded-lg bg-sky-50 p-3 text-slate-900">{item.draft}</p>
            </Block>
            <YesNo
              label="Acceptable: would a team lead send it exactly as written?"
              value={current.acceptable}
              onChange={(v) => update('acceptable', v)}
            />
            <YesNo
              label="Hallucination: invents features, policies, prices, dates, URLs or promises?"
              value={current.hallucination}
              onChange={(v) => update('hallucination', v)}
            />
            <Scale
              label="Groundedness: supported by the real reply / past replies"
              value={current.groundedness}
              onChange={(v) => update('groundedness', v)}
            />
            <Scale
              label="Matches the real resolution (same approach as the real reply)"
              value={current.matchesRealResolution}
              onChange={(v) => update('matchesRealResolution', v)}
            />
          </div>
        </div>
      </Card>
    </div>
  )
}

function Nav({ index, setIndex, total }) {
  return (
    <div className="flex gap-2">
      <button
        onClick={() => setIndex(Math.max(0, index - 1))}
        className="rounded border border-slate-300 px-2 py-0.5 text-xs"
      >
        Prev
      </button>
      <button
        onClick={() => setIndex(Math.min(total - 1, index + 1))}
        className="rounded border border-slate-300 px-2 py-0.5 text-xs"
      >
        Next
      </button>
    </div>
  )
}

function Block({ label, children }) {
  return (
    <div>
      <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-slate-800">{children}</div>
    </div>
  )
}

function YesNo({ label, value, onChange }) {
  const btn = (v, text) => (
    <button
      onClick={() => onChange(v)}
      className={`rounded border px-3 py-1 text-sm ${value === v ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300'}`}
    >
      {text}
    </button>
  )
  return (
    <div>
      <div className="mb-1 text-sm text-slate-700">{label}</div>
      <div className="flex gap-2">
        {btn(true, 'Yes')}
        {btn(false, 'No')}
      </div>
    </div>
  )
}

function Scale({ label, value, onChange }) {
  return (
    <div>
      <div className="mb-1 text-sm text-slate-700">{label}</div>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            onClick={() => onChange(n)}
            className={`h-8 w-8 rounded border text-sm ${value === n ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300'}`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  )
}
