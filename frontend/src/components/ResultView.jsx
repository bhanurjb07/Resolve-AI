import { Card, Badge, Bar } from './ui.jsx'

const CHECK_LABELS = {
  intent_confidence: 'Intent is clear',
  safe_intent: 'Intent is safe to automate',
  english: 'Message is in English',
  no_risk_flags: 'No risk flags',
  enough_evidence: 'Enough similar past cases',
  resolved_publicly: 'Brand resolved these publicly',
  grounded_draft: 'Draft is grounded in evidence',
}

export default function ResultView({ result }) {
  const { classification, decision, draft, evidence, similarCases } = result
  const isAuto = decision.action === 'AUTO_HANDLE'

  return (
    <div className="space-y-6">
      
      <div
        className={`rounded-xl border p-5 ${isAuto ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className={`text-lg font-semibold ${isAuto ? 'text-emerald-800' : 'text-amber-900'}`}>
            {isAuto ? 'Auto-handle: reply can be sent' : 'Escalate to a human agent'}
          </div>
          <span className="text-xs text-slate-500">{(result.latencyMs / 1000).toFixed(1)}s</span>
        </div>
        <p className={`mt-1 text-sm ${isAuto ? 'text-emerald-900' : 'text-amber-900'}`}>
          <b>Reason:</b> {decision.reason}
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        
        <Card title="Intent">
          <div className="text-xl font-semibold text-slate-900">{classification.intent}</div>
          <div className="mt-2 flex items-center gap-2 text-sm text-slate-600">
            <span className="w-24">Confidence</span>
            <Bar
              value={classification.confidence}
              color={classification.confidence >= 0.6 ? 'bg-emerald-500' : 'bg-amber-500'}
            />
            <span className="w-10 text-right tabular-nums">{classification.confidence.toFixed(2)}</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge color="blue">sentiment: {classification.sentiment}</Badge>
            <Badge color="blue">language: {classification.language}</Badge>
            {classification.riskFlags.map((f) => (
              <Badge key={f} color="red">
                {f}
              </Badge>
            ))}
          </div>
          {classification.summary && <p className="mt-3 text-sm text-slate-600">{classification.summary}</p>}
        </Card>

        
        <Card title={isAuto ? 'Reply to send' : 'Suggested draft for the human agent'}>
          <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-800">{draft.reply}</p>
          <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500">
            <span>{draft.reply.length}/280 chars</span>
            <span>|</span>
            <span>draft confidence {draft.confidence.toFixed(2)}</span>
            {draft.usedCaseIds.length > 0 && (
              <>
                <span>|</span>
                <span>based on cases {draft.usedCaseIds.map((id) => `#${id}`).join(', ')}</span>
              </>
            )}
          </div>
          {draft.missingInfo && <p className="mt-2 text-xs text-amber-700">Needs: {draft.missingInfo}</p>}
        </Card>
      </div>

      
      <Card title="Decision checks (all must pass to auto-handle)">
        <ul className="divide-y divide-slate-100">
          {decision.checks.map((c) => (
            <li key={c.name} className="flex items-start gap-3 py-2 text-sm">
              <span className={`mt-0.5 font-bold ${c.passed ? 'text-emerald-600' : 'text-rose-600'}`}>
                {c.passed ? 'Pass' : 'Fail'}
              </span>
              <div>
                <div className="font-medium text-slate-800">{CHECK_LABELS[c.name] || c.name}</div>
                <div className="text-slate-500">{c.detail}</div>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      
      <Card
        title="Evidence: most similar historical cases"
        right={
          <span className="text-xs text-slate-500">
            {evidence.supportingCount} of {evidence.retrievedCount} above similarity {evidence.minSimilarity}
          </span>
        }
      >
        <ul className="space-y-3">
          {similarCases.map((c) => {
            const supporting = evidence.supportingCaseIds.includes(c.id)
            const used = draft.usedCaseIds.includes(c.id)
            return (
              <li
                key={c.id}
                className={`rounded-lg border p-3 ${supporting ? 'border-slate-300' : 'border-slate-100 opacity-60'}`}
              >
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-slate-500">#{c.id}</span>
                  <Badge color={supporting ? 'green' : 'gray'}>similarity {c.similarity.toFixed(3)}</Badge>
                  <Badge>{c.intent}</Badge>
                  {used && <Badge color="blue">used in draft</Badge>}
                  <span className="text-slate-400">tweet {c.tweetId}</span>
                </div>
                <p className="text-sm text-slate-700">
                  <span className="font-medium text-slate-500">Customer: </span>
                  {c.customerText}
                </p>
                <p className="mt-1 text-sm text-slate-900">
                  <span className="font-medium text-slate-500">SpotifyCares: </span>
                  {c.brandReply}
                </p>
                {c.thread?.length > 2 && (
                  <details className="mt-2 text-xs text-slate-500">
                    <summary className="cursor-pointer">Full conversation ({c.thread.length} turns)</summary>
                    <ul className="mt-2 space-y-1">
                      {c.thread.map((t, i) => (
                        <li key={i}>
                          <b>{t.role === 'brand' ? 'SpotifyCares' : 'Customer'}:</b> {t.text}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}
