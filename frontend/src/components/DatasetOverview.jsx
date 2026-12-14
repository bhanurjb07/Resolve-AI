import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { Card, Stat, Badge, Bar, ErrorBox } from './ui.jsx'

export default function DatasetOverview() {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .stats()
      .then(setStats)
      .catch((err) => setError(err.message))
  }, [])

  if (error) return <ErrorBox message={error} />
  if (!stats) return <p className="text-sm text-slate-500">Loading...</p>

  const { caseStats, brandAnalysis, intents, intentDistribution, brand } = stats
  const countFor = (key) => intentDistribution.find((d) => d.intent === key)?.count || 0
  const kbTotal = intentDistribution.reduce((s, d) => s + d.count, 0)

  return (
    <div className="space-y-6">
      {caseStats && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat
            label="Tweets in dataset"
            value={brandAnalysis?.totalRows?.toLocaleString() || '-'}
            hint="Customer Support on Twitter (Kaggle)"
          />
          <Stat
            label={`${brand} conversations`}
            value={caseStats.cases.toLocaleString()}
            hint={`avg ${caseStats.avgTurns} turns`}
          />
          <Stat
            label="Train / test split"
            value={`${caseStats.train.toLocaleString()} / ${caseStats.test.toLocaleString()}`}
            hint="test split is never indexed"
          />
          <Stat label="Knowledge base" value={kbTotal.toLocaleString()} hint="embedded train cases in pgvector" />
        </div>
      )}

      <Card title="Intent taxonomy (defined from the data)">
        <div className="grid gap-4 md:grid-cols-2">
          {intents.map((i) => (
            <div key={i.key} className="rounded-lg border border-slate-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="font-medium text-slate-900">{i.label}</div>
                <div className="flex gap-1">
                  <Badge>{i.key}</Badge>
                  {i.sensitive && <Badge color="amber">always escalate</Badge>}
                </div>
              </div>
              <p className="mt-1 text-sm text-slate-600">{i.description}</p>
              <ul className="mt-2 space-y-0.5 text-xs italic text-slate-500">
                {i.examples.map((ex) => (
                  <li key={ex}>"{ex}"</li>
                ))}
              </ul>
              {kbTotal > 0 && (
                <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                  <Bar value={countFor(i.key)} max={kbTotal} />
                  <span className="w-20 text-right tabular-nums">
                    {countFor(i.key)} ({((countFor(i.key) / kbTotal) * 100).toFixed(0)}%)
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      {brandAnalysis && (
        <Card title="Why SpotifyCares? (top brands by answered opening tweets)">
          <p className="mb-3 text-sm text-slate-600">
            SpotifyCares has a large volume of conversations and a healthy mix of concrete, public fixes
            (troubleshooting steps, help articles, licensing explanations) and account issues it moves to DM. That mix
            is what makes the auto-handle vs escalate decision meaningful. Brands like TMobileHelp or comcastcares move
            most tweets to DM, so there is little public resolution to learn from.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr>
                  <th className="py-1">Brand</th>
                  <th>Replies</th>
                  <th>Opening tweets answered</th>
                  <th>Replies moving to DM</th>
                  <th>Avg reply chars</th>
                </tr>
              </thead>
              <tbody>
                {brandAnalysis.brands.map((b) => (
                  <tr
                    key={b.brand}
                    className={`border-t border-slate-100 ${b.brand === brand ? 'bg-emerald-50 font-medium' : ''}`}
                  >
                    <td className="py-1.5">{b.brand}</td>
                    <td className="tabular-nums">{b.replies.toLocaleString()}</td>
                    <td className="tabular-nums">{b.openingAnswered.toLocaleString()}</td>
                    <td className="tabular-nums">{b.dmReplyPct}%</td>
                    <td className="tabular-nums">{b.avgReplyChars}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
