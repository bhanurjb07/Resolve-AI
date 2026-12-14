import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { Card, Stat, Bar, Badge, ActionBadge, pct } from './ui.jsx'

const SYSTEM_NAMES = {
  agent: 'Agent (RAG + rules)',
  llm_no_retrieval: 'LLM only, no retrieval',
  retrieval_top1: 'Top-1 retrieved reply',
  template: 'DM template (trivial)',
}

export default function EvaluationReport() {
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .latestEval()
      .then(setReport)
      .catch((err) => setError(err.message))
  }, [])

  if (error) {
    return (
      <Card title="No evaluation yet">
        <p className="text-sm text-slate-600">{error}</p>
        <pre className="mt-3 rounded-lg bg-slate-900 p-3 text-xs text-slate-100">cd backend{'\n'}npm run eval</pre>
      </Card>
    )
  }
  if (!report) return <p className="text-sm text-slate-500">Loading report...</p>

  const { baselines, decision, replyQuality: rq, setup, judgeAgreement: ja } = report
  const agentQ = rq.bySystem.agent

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">
        {report.sampleSize} hand-labelled held-out tweets ({pct(report.goldEscalationShare)} should escalate) |
        knowledge base {setup.knowledgeBaseSize?.toLocaleString()} cases | <code>{setup.chatModel}</code> | judge{' '}
        <code>{setup.judgeModel}</code> | generated {new Date(report.generatedAt).toLocaleString()}
      </p>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat
          label="Intent accuracy"
          value={pct(baselines.intent.agent.accuracy)}
          hint={`keyword baseline ${pct(baselines.intent.keyword.accuracy)}`}
        />
        <Stat
          label="Decision accuracy"
          value={pct(decision.accuracy)}
          hint={`keyword ${pct(baselines.decision.keyword.accuracy)} | always-escalate ${pct(baselines.decision.trivial.accuracy)}`}
        />
        <Stat
          label="Unsafe auto-handles"
          value={decision.unsafeAutoHandles}
          hint={`escalation recall ${pct(decision.escalationRecall)}`}
        />
        <Stat
          label="Auto-handle rate"
          value={pct(decision.autoHandleRate)}
          hint={`${pct(decision.autoHandlePrecision)} of them were safe`}
        />
        <Stat
          label="Acceptable replies"
          value={pct(agentQ.acceptableRate)}
          hint={`LLM-only ${pct(rq.bySystem.llm_no_retrieval.acceptableRate)} | top-1 ${pct(rq.bySystem.retrieval_top1.acceptableRate)}`}
        />
        <Stat
          label="Groundedness"
          value={`${agentQ.groundedness} / 5`}
          hint={`LLM-only ${rq.bySystem.llm_no_retrieval.groundedness}`}
        />
        <Stat
          label="Resolved automatically"
          value={pct(rq.endToEnd.resolvedAutomaticallyRate)}
          hint="safe + automated + acceptable reply"
        />
        <Stat
          label="Judge vs human"
          value={ja ? `kappa ${ja.acceptable.kappa}` : '-'}
          hint={ja ? `${pct(ja.acceptable.agreement)} agree on ${ja.count} drafts` : 'rate drafts in Human review'}
        />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Intent classification vs baselines">
          <CompareTable
            headers={['System', 'Accuracy', 'Macro-F1']}
            rows={[
              [
                `Majority (${baselines.majorityIntent})`,
                pct(baselines.intent.trivial.accuracy),
                baselines.intent.trivial.macroF1,
              ],
              ['Keyword rules', pct(baselines.intent.keyword.accuracy), baselines.intent.keyword.macroF1],
              ['Agent (Gemini)', pct(baselines.intent.agent.accuracy), baselines.intent.agent.macroF1],
            ]}
            highlightLast
          />
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr>
                <th className="py-1">Intent</th>
                <th>n</th>
                <th>P</th>
                <th>R</th>
                <th className="w-24">F1</th>
              </tr>
            </thead>
            <tbody>
              {report.intent.perIntent.map((p) => (
                <tr key={p.intent} className="border-t border-slate-100">
                  <td className="py-1">{p.intent}</td>
                  <td className="tabular-nums">{p.support}</td>
                  <td className="tabular-nums">{p.precision.toFixed(2)}</td>
                  <td className="tabular-nums">{p.recall.toFixed(2)}</td>
                  <td>
                    <Bar value={p.f1} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Auto-handle vs escalate vs baselines">
          <CompareTable
            headers={['System', 'Accuracy', 'Esc. recall', 'Unsafe', 'Auto rate', 'Auto prec.']}
            rows={[
              ['Always escalate', baselines.decision.trivial],
              ['Keyword rules', baselines.decision.keyword],
              ['Agent', baselines.decision.agent],
            ].map(([n, m]) => [
              n,
              pct(m.accuracy),
              pct(m.escalationRecall),
              m.unsafeAutoHandles,
              pct(m.autoHandleRate),
              pct(m.autoHandlePrecision),
            ])}
            highlightLast
          />
          <div className="mt-4 text-xs font-medium text-slate-500">Checks that caused agent escalations</div>
          <ul className="mt-2 space-y-1.5">
            {Object.entries(report.failedCheckCounts)
              .sort((a, b) => b[1] - a[1])
              .map(([name, count]) => (
                <li key={name} className="grid grid-cols-[140px_1fr_30px] items-center gap-2 text-xs">
                  <span className="text-slate-600">{name}</span>
                  <Bar value={count} max={report.sampleSize} color="bg-amber-500" />
                  <span className="tabular-nums text-slate-600">{count}</span>
                </li>
              ))}
          </ul>
        </Card>
      </div>

      <Card title="Reply quality (LLM-as-a-judge, all drafts scored blind in one call)">
        <CompareTable
          headers={['System', 'Acceptable', 'Relevance', 'Grounded', 'Voice', 'Matches real', 'Halluc.', 'Best']}
          rows={Object.entries(SYSTEM_NAMES).map(([key, name]) => {
            const s = rq.bySystem[key]
            return [
              name,
              pct(s.acceptableRate),
              s.relevance,
              s.groundedness,
              s.brandVoice,
              s.matchesRealResolution,
              pct(s.hallucinationRate),
              pct(s.bestRate),
            ]
          })}
          highlightFirst
        />
        <p className="mt-3 text-sm text-slate-600">
          Agent drafts it auto-handled: {pct(rq.agentByDecision.AUTO_HANDLE.acceptableRate)} acceptable (
          {rq.agentByDecision.AUTO_HANDLE.count}) | escalated: {pct(rq.agentByDecision.ESCALATE.acceptableRate)}{' '}
          acceptable ({rq.agentByDecision.ESCALATE.count}).
        </p>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Judge vs human agreement">
          {ja ? (
            <CompareTable
              headers={['Field', 'Agreement', 'kappa / rho']}
              rows={[
                ['Acceptable', pct(ja.acceptable.agreement), `kappa ${ja.acceptable.kappa}`],
                ['Hallucination', pct(ja.hallucination.agreement), `kappa ${ja.hallucination.kappa}`],
                ['Groundedness', `${pct(ja.groundedness.withinOne)} +-1`, `rho ${ja.groundedness.spearman}`],
                [
                  'Matches real',
                  `${pct(ja.matchesRealResolution.withinOne)} +-1`,
                  `rho ${ja.matchesRealResolution.spearman}`,
                ],
              ]}
            />
          ) : (
            <p className="text-sm text-slate-600">
              Not rated yet. Open the <b>Human review</b> tab and rate the 40 drafts.
            </p>
          )}
        </Card>

        <Card title="Threshold sweep (min similarity)">
          <CompareTable
            headers={['Threshold', 'Accuracy', 'Auto rate', 'Auto prec.', 'Unsafe']}
            rows={report.thresholdSweep.map((t) => [
              t.minSimilarity === setup.minSimilarity ? `${t.minSimilarity} (used)` : t.minSimilarity,
              pct(t.accuracy),
              pct(t.autoHandleRate),
              pct(t.autoHandlePrecision),
              t.unsafeAutoHandles,
            ])}
          />
        </Card>
      </div>

      {report.ruleAblation && (
        <Card title="Rule ablation: switch off one check at a time (recomputed offline)">
          <CompareTable
            headers={['Variant', 'Accuracy', 'Auto rate', 'Auto prec.', 'Unsafe', 'Missed']}
            rows={report.ruleAblation.map((v) => [
              v.variant,
              pct(v.accuracy),
              pct(v.autoHandleRate),
              pct(v.autoHandlePrecision),
              v.unsafeAutoHandles,
              v.missedAutomation,
            ])}
            highlightFirst
          />
        </Card>
      )}

      <CaseBrowser cases={report.cases} />
    </div>
  )
}

function CompareTable({ headers, rows, highlightLast, highlightFirst }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-slate-500">
          <tr>
            {headers.map((h) => (
              <th key={h} className="py-1 pr-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const strong = (highlightLast && i === rows.length - 1) || (highlightFirst && i === 0)
            return (
              <tr key={i} className={`border-t border-slate-100 ${strong ? 'bg-emerald-50 font-medium' : ''}`}>
                {r.map((cell, j) => (
                  <td key={j} className="py-1.5 pr-2 tabular-nums">
                    {cell}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function CaseBrowser({ cases }) {
  const [filter, setFilter] = useState('all')
  const shown = cases.filter((c) => {
    if (filter === 'decision') return c.predictedAction !== c.goldAction
    if (filter === 'unsafe') return c.goldAction === 'ESCALATE' && c.predictedAction === 'AUTO_HANDLE'
    if (filter === 'intent') return c.predictedIntent !== c.goldIntent
    if (filter === 'bad') return c.judge && !c.judge.scores.agent.acceptable
    return true
  })

  return (
    <Card
      title={`Evaluated cases (${shown.length})`}
      right={
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="rounded border border-slate-300 px-2 py-1 text-xs"
        >
          <option value="all">All</option>
          <option value="decision">Decision mistakes</option>
          <option value="unsafe">Unsafe auto-handles</option>
          <option value="intent">Intent mistakes</option>
          <option value="bad">Unacceptable agent replies</option>
        </select>
      }
    >
      <div className="max-h-[600px] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-white text-left text-xs text-slate-500">
            <tr>
              <th className="py-1">Customer tweet</th>
              <th>Intent (gold)</th>
              <th>Decision (gold)</th>
              <th>Agent draft vs real reply</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.tweetId} className="border-t border-slate-100 align-top">
                <td className="max-w-xs py-2 pr-3">{c.customerText}</td>
                <td className="pr-3">
                  <div className={c.predictedIntent === c.goldIntent ? '' : 'text-rose-600'}>{c.predictedIntent}</div>
                  <div className="text-xs text-slate-400">{c.goldIntent}</div>
                </td>
                <td className="pr-3">
                  <ActionBadge action={c.predictedAction} />
                  <div className="mt-1 text-xs text-slate-400">
                    gold: {c.goldAction === 'AUTO_HANDLE' ? 'auto' : 'escalate'}
                  </div>
                  {c.failedChecks.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {c.failedChecks.map((f) => (
                        <Badge key={f}>{f}</Badge>
                      ))}
                    </div>
                  )}
                </td>
                <td className="max-w-sm">
                  <div className="text-slate-800">{c.draft.reply}</div>
                  <div className="mt-1 text-xs text-slate-400">real: {c.actualBrandReply}</div>
                  {c.judge && (
                    <div className="mt-1 text-xs text-slate-500">
                      judge: {c.judge.scores.agent.acceptable ? 'acceptable' : 'not acceptable'} | grounded{' '}
                      {c.judge.scores.agent.groundedness}/5 | match {c.judge.scores.agent.matchesRealResolution}/5
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
