const pct = (n) => `${((n || 0) * 100).toFixed(1)}%`;

function table(headers, rows) {
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((r) => `| ${r.join(' | ')} |`),
  ].join('\n');
}

const oneLine = (text = '') => text.replace(/\s+/g, ' ').replace(/\|/g, '/');

const SYSTEM_NAMES = {
  agent: 'Agent (RAG + rules)',
  llm_no_retrieval: 'LLM only, no retrieval',
  retrieval_top1: 'Top-1 retrieved reply',
  template: 'DM template (trivial)',
};

export function buildMarkdownReport(report) {
  const {baselines, replyQuality: rq, setup, judgeAgreement: ja} = report;
  const out = [];

  out.push(`# Evaluation report: ${report.brand}`);
  out.push(
    `Generated ${report.generatedAt}. **${report.sampleSize} hand-labelled held-out tweets** (never in the knowledge base). ${pct(report.goldEscalationShare)} of them should be escalated.\n`,
  );
  out.push(
    `Setup: chat \`${setup.chatModel}\`, judge \`${setup.judgeModel}\`, embeddings \`${setup.embeddingModel}\`, ` +
      `knowledge base ${setup.knowledgeBaseSize} cases, top-${setup.topK}, similarity >= ${setup.minSimilarity}, ` +
      `>= ${setup.minSupportingCases} supporting cases.`,
  );

  out.push('\n## Headline\n');
  out.push(
    table(
      ['Metric', 'Value'],
      report.headline.map((h) => [h.metric, h.value]),
    ),
  );

  out.push('\n## 1. Intent classification vs baselines\n');
  out.push(
    table(
      ['System', 'Accuracy', 'Macro-F1'],
      [
        [
          `Majority intent (${baselines.majorityIntent})`,
          pct(baselines.intent.trivial.accuracy),
          baselines.intent.trivial.macroF1,
        ],
        ['Keyword rules', pct(baselines.intent.keyword.accuracy), baselines.intent.keyword.macroF1],
        ['**Agent (Gemini)**', `**${pct(baselines.intent.agent.accuracy)}**`, `**${baselines.intent.agent.macroF1}**`],
      ],
    ),
  );
  out.push('\nAgent per intent:\n');
  out.push(
    table(
      ['Intent', 'Support', 'Precision', 'Recall', 'F1'],
      report.intent.perIntent.map((p) => [p.intent, p.support, p.precision, p.recall, p.f1]),
    ),
  );

  out.push('\n## 2. Auto-handle vs escalate vs baselines\n');
  const d = baselines.decision;
  const drow = (name, m) => [
    name,
    pct(m.accuracy),
    pct(m.escalationRecall),
    String(m.unsafeAutoHandles),
    pct(m.autoHandleRate),
    pct(m.autoHandlePrecision),
    pct(m.automationRecall),
  ];
  out.push(
    table(
      [
        'System',
        'Accuracy',
        'Escalation recall',
        'Unsafe auto-handles',
        'Auto-handle rate',
        'Auto precision',
        'Automation recall',
      ],
      [drow('Always escalate (trivial)', d.trivial), drow('Keyword rules', d.keyword), drow('**Agent**', d.agent)],
    ),
  );
  out.push('\nWhich agent checks caused escalations:\n');
  out.push(
    table(
      ['Check', 'Times failed'],
      Object.entries(report.failedCheckCounts).sort((x, y) => y[1] - x[1]),
    ),
  );

  out.push('\n### Rule ablation: what each check buys (recomputed offline)\n');
  out.push(
    table(
      ['Variant', 'Accuracy', 'Auto-handle rate', 'Auto precision', 'Unsafe', 'Missed automation'],
      report.ruleAblation.map((v) => [
        v.variant,
        pct(v.accuracy),
        pct(v.autoHandleRate),
        pct(v.autoHandlePrecision),
        v.unsafeAutoHandles,
        v.missedAutomation,
      ]),
    ),
  );

  out.push('\n### Threshold sweep (min similarity), recomputed offline\n');
  out.push(
    table(
      ['Min similarity', 'Accuracy', 'Auto-handle rate', 'Auto precision', 'Escalation recall', 'Unsafe'],
      report.thresholdSweep.map((t) => [
        t.minSimilarity === setup.minSimilarity ? `**${t.minSimilarity}** (used)` : t.minSimilarity,
        pct(t.accuracy),
        pct(t.autoHandleRate),
        pct(t.autoHandlePrecision),
        pct(t.escalationRecall),
        t.unsafeAutoHandles,
      ]),
    ),
  );

  out.push('\n## 3. Retrieval\n');
  out.push(
    table(
      ['Metric', 'Value'],
      [
        ['Avg top-1 similarity', report.retrieval.avgTopSimilarity],
        ['Avg supporting cases (>= threshold)', report.retrieval.avgSupportingCases],
        ['Tweets with strong evidence', pct(report.retrieval.strongEvidenceRate)],
        [`Retrieved cases with the gold intent (precision@${setup.topK})`, pct(report.retrieval.intentPrecisionAtK)],
      ],
    ),
  );

  out.push('\n## 4. Reply quality (LLM-as-a-judge) vs baselines\n');
  out.push(
    'All 4 drafts for a tweet are scored in one judge call, shuffled and unlabelled, against the reply SpotifyCares really sent.\n',
  );
  const qrow = (name, s) => [
    name,
    pct(s.acceptableRate),
    s.relevance,
    s.groundedness,
    s.brandVoice,
    s.matchesRealResolution,
    pct(s.hallucinationRate),
    pct(s.bestRate ?? 0),
  ];
  out.push(
    table(
      [
        'System',
        'Acceptable',
        'Relevance',
        'Groundedness',
        'Brand voice',
        'Matches real resolution',
        'Hallucination',
        'Judged best',
      ],
      Object.keys(SYSTEM_NAMES).map((s) => qrow(SYSTEM_NAMES[s], rq.bySystem[s])),
    ),
  );
  out.push('\nAgent drafts split by decision (does the router send the good ones?):\n');
  out.push(
    table(
      ['Agent decision', 'n', 'Acceptable', 'Groundedness', 'Matches real resolution'],
      ['AUTO_HANDLE', 'ESCALATE'].map((k) => [
        k,
        rq.agentByDecision[k].count,
        pct(rq.agentByDecision[k].acceptableRate),
        rq.agentByDecision[k].groundedness,
        rq.agentByDecision[k].matchesRealResolution,
      ]),
    ),
  );
  out.push(
    `\nEnd to end, ${pct(rq.endToEnd.resolvedAutomaticallyRate)} of all tweets were safe to automate, automated, and got an acceptable reply. ${rq.endToEnd.autoSentUnacceptable} auto-sent replies were judged not acceptable.`,
  );

  out.push('\n## 5. Does the judge agree with a human?\n');
  if (ja) {
    out.push(
      `${ja.count} drafts (agent and baselines mixed, system hidden) were scored by a human (${report.humanRater || 'rater'}) with the same rubric.\n`,
    );
    out.push(
      table(
        ['Field', 'Agreement', 'Cohen kappa / Spearman rho', 'Human', 'Judge'],
        [
          [
            'Acceptable (yes/no)',
            pct(ja.acceptable.agreement),
            `kappa ${ja.acceptable.kappa}`,
            pct(ja.acceptable.humanRate),
            pct(ja.acceptable.judgeRate),
          ],
          [
            'Hallucination (yes/no)',
            pct(ja.hallucination.agreement),
            `kappa ${ja.hallucination.kappa}`,
            pct(ja.hallucination.humanRate),
            pct(ja.hallucination.judgeRate),
          ],
          [
            'Groundedness (1-5)',
            `${pct(ja.groundedness.exact)} exact, ${pct(ja.groundedness.withinOne)} +-1`,
            `rho ${ja.groundedness.spearman}`,
            ja.groundedness.humanMean,
            ja.groundedness.judgeMean,
          ],
          [
            'Matches real resolution (1-5)',
            `${pct(ja.matchesRealResolution.exact)} exact, ${pct(ja.matchesRealResolution.withinOne)} +-1`,
            `rho ${ja.matchesRealResolution.spearman}`,
            ja.matchesRealResolution.humanMean,
            ja.matchesRealResolution.judgeMean,
          ],
        ],
      ),
    );
  } else {
    out.push('Not rated yet: open the **Human review** tab in the UI, rate the 40 drafts, then run `npm run report`.');
  }

  const f = report.failures;
  const exampleTable = (list) =>
    list.length
      ? table(
          ['Customer tweet', 'Gold', 'Agent', 'Agent draft', 'Real reply'],
          list.map((e) => [
            oneLine(e.customerText),
            `${e.goldIntent} / ${e.goldAction}`,
            `${e.predictedIntent} / ${e.predictedAction}`,
            oneLine(e.draft),
            oneLine(e.actualBrandReply),
          ]),
        )
      : 'None.';

  out.push('\n## 6. Failures\n');
  out.push(`### Unsafe auto-handles (${f.unsafeAutoHandles.length})\n`);
  out.push(exampleTable(f.unsafeAutoHandles));
  out.push(`\n### Auto-sent replies the judge found not acceptable (${f.unacceptableAutoReplies.length})\n`);
  out.push(exampleTable(f.unacceptableAutoReplies.slice(0, 8)));
  out.push('\n### Missed automation, by the check that blocked it\n');
  for (const [check, {count, examples}] of Object.entries(f.missedAutomationByCheck).sort(
    (x, y) => y[1].count - x[1].count,
  )) {
    out.push(`\n**${check}** blocked ${count} tweet(s) that were safe to automate:\n`);
    out.push(exampleTable(examples));
  }
  out.push('\n### Most common intent confusions (gold -> predicted)\n');
  out.push(
    table(
      ['Confusion', 'Count', 'Example'],
      f.intentConfusions.map((c) => [c.pair, c.count, oneLine(c.examples[0].customerText)]),
    ),
  );

  return out.join('\n') + '\n';
}
