import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {fileURLToPath} from 'url';
import {config} from '../src/config.js';
import {INTENT_KEYS} from '../src/intents.js';
import {keywordIntent, keywordDecision} from './baselines.js';
import {
  intentMetrics,
  decisionMetrics,
  replyQualityMetrics,
  judgeAgreement,
  thresholdSweep,
  ruleAblation,
  mean,
  percentile,
  wilson,
} from './metrics.js';
import {buildMarkdownReport} from './report.js';
import logger from '../src/utils/loggers.js';

export const RESULTS_DIR = path.join(config.evalDir, 'results');
export const CASES_FILE = path.join(RESULTS_DIR, 'cases.jsonl');
export const META_FILE = path.join(RESULTS_DIR, 'meta.json');
export const HUMAN_FILE = path.join(config.evalDir, 'humanRatings.json');

export const REPLY_SYSTEMS = ['agent', 'llm_no_retrieval', 'retrieval_top1', 'template'];

const pct = (n) => `${(n * 100).toFixed(1)}%`;

export function loadCases() {
  if (!fs.existsSync(CASES_FILE)) return [];
  const seen = new Set();
  return fs
    .readFileSync(CASES_FILE, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))
    .filter((row) => !seen.has(row.tweetId) && seen.add(row.tweetId));
}

export function selectReviewItems(cases, perSystem = {agent: 16, llm_no_retrieval: 12, retrieval_top1: 12}) {
  const goldIds = JSON.parse(fs.readFileSync(path.join(config.evalDir, 'goldLabels.json'), 'utf8')).items.map(
    (i) => i.tweetId,
  );
  const pool = new Set(goldIds.slice(0, 100));
  const order = [...cases]
    .filter((c) => c.judge && pool.has(c.tweetId))
    .sort((a, b) => hash(`review${a.tweetId}`).localeCompare(hash(`review${b.tweetId}`)));
  const items = [];
  const counts = Object.fromEntries(Object.keys(perSystem).map((s) => [s, 0]));
  const systems = Object.keys(perSystem);
  let turn = 0;
  for (const c of order) {
    for (let tries = 0; tries < systems.length; tries++) {
      const system = systems[(turn + tries) % systems.length];
      if (counts[system] < perSystem[system] && c.drafts[system]) {
        items.push({
          key: hash(`${c.tweetId}:${system}`).slice(0, 12),
          tweetId: c.tweetId,
          system,
          customerText: c.customerText,
          actualBrandReply: c.actualBrandReply,
          evidence: c.similarCases.filter((s) => c.evidence.supportingCaseIds.includes(s.id)).slice(0, 3),
          draft: c.drafts[system],
        });
        counts[system]++;
        turn++;
        break;
      }
    }
    if (items.length >= Object.values(perSystem).reduce((a, b) => a + b, 0)) break;
  }
  return items;
}

function hash(s) {
  return crypto.createHash('md5').update(s).digest('hex');
}

function loadHumanRatings() {
  if (!fs.existsSync(HUMAN_FILE)) return null;
  return JSON.parse(fs.readFileSync(HUMAN_FILE, 'utf8'));
}

function brief(r) {
  return {
    tweetId: r.tweetId,
    customerText: r.customerText,
    goldIntent: r.goldIntent,
    predictedIntent: r.predictedIntent,
    goldAction: r.goldAction,
    predictedAction: r.predictedAction,
    reason: r.reason,
    draft: r.draft.reply,
    actualBrandReply: r.actualBrandReply,
    topSimilarity: r.evidence.topSimilarity,
    judgeComment: r.judge?.comment,
  };
}

function failureAnalysis(rows) {
  const unsafe = rows.filter((r) => r.goldAction === 'ESCALATE' && r.predictedAction === 'AUTO_HANDLE');

  const missed = rows.filter((r) => r.goldAction === 'AUTO_HANDLE' && r.predictedAction === 'ESCALATE');
  const missedByCheck = {};
  for (const r of missed) {
    for (const check of r.failedChecks) {
      missedByCheck[check] = missedByCheck[check] || {count: 0, examples: []};
      missedByCheck[check].count++;
      if (missedByCheck[check].examples.length < 3) missedByCheck[check].examples.push(brief(r));
    }
  }

  const confusions = {};
  for (const r of rows.filter((x) => x.goldIntent !== x.predictedIntent)) {
    const key = `${r.goldIntent} -> ${r.predictedIntent}`;
    confusions[key] = confusions[key] || {pair: key, count: 0, examples: []};
    confusions[key].count++;
    if (confusions[key].examples.length < 3) confusions[key].examples.push(brief(r));
  }

  const badAutoReplies = rows.filter(
    (r) => r.predictedAction === 'AUTO_HANDLE' && r.judge && !r.judge.scores.agent.acceptable,
  );

  return {
    unsafeAutoHandles: unsafe.map(brief),
    missedAutomationByCheck: missedByCheck,
    intentConfusions: Object.values(confusions)
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    unacceptableAutoReplies: badAutoReplies.map(brief),
  };
}

export function buildReport() {
  const rows = loadCases();
  if (!rows.length) throw new Error(`No results in ${CASES_FILE}. Run "npm run eval" first.`);
  const meta = fs.existsSync(META_FILE) ? JSON.parse(fs.readFileSync(META_FILE, 'utf8')) : {};
  const majorityIntent = meta.majorityIntent || 'feature_feedback';

  const intentFor = (predict) =>
    intentMetrics(
      rows.map((r) => ({gold: r.goldIntent, predicted: predict(r)})),
      INTENT_KEYS,
    );
  const intent = {
    trivial: intentFor(() => majorityIntent),
    keyword: intentFor((r) => keywordIntent(r.customerText)),
    agent: intentFor((r) => r.predictedIntent),
  };

  const decisionFor = (predict) => decisionMetrics(rows.map((r) => ({gold: r.goldAction, predicted: predict(r)})));
  const decision = {
    trivial: decisionFor(() => 'ESCALATE'),
    keyword: decisionFor((r) => keywordDecision(r.customerText)),
    agent: decisionFor((r) => r.predictedAction),
  };

  const replyQuality = replyQualityMetrics(rows, REPLY_SYSTEMS);

  const human = loadHumanRatings();
  const byKey = new Map(rows.map((r) => [r.tweetId, r]));
  const paired = (human?.ratings || [])
    .map((h) => {
      const judge = byKey.get(h.tweetId)?.judge?.scores?.[h.system];
      return judge ? {tweetId: h.tweetId, system: h.system, human: h, judge} : null;
    })
    .filter(Boolean);
  const agreement = judgeAgreement(paired);

  const failedCheckCounts = rows
    .flatMap((r) => r.failedChecks)
    .reduce((acc, name) => ({...acc, [name]: (acc[name] || 0) + 1}), {});

  const a = decision.agent;
  const rq = replyQuality.bySystem;
  const n = rows.length;
  const ci = ([lo, hi]) => `[${pct(lo)}-${pct(hi)}]`;
  const goldEscalations = a.confusion.goldEscalate_predEscalate + a.unsafeAutoHandles;
  const autoCount = a.confusion.goldAuto_predAuto + a.unsafeAutoHandles;
  const agentIntentCorrect = rows.filter((r) => r.predictedIntent === r.goldIntent).length;
  const acceptableCount = rows.filter((r) => r.judge?.scores.agent.acceptable).length;
  const headline = [
    {metric: 'Gold tweets evaluated', value: String(n)},
    {
      metric: 'Intent accuracy (agent / keyword / majority)',
      value: `${pct(intent.agent.accuracy)} ${ci(wilson(agentIntentCorrect, n))} / ${pct(intent.keyword.accuracy)} / ${pct(intent.trivial.accuracy)}`,
    },
    {
      metric: 'Intent macro-F1 (agent / keyword)',
      value: `${intent.agent.macroF1.toFixed(3)} / ${intent.keyword.macroF1.toFixed(3)}`,
    },
    {
      metric: 'Decision accuracy (agent / keyword / always-escalate)',
      value: `${pct(a.accuracy)} / ${pct(decision.keyword.accuracy)} / ${pct(decision.trivial.accuracy)}`,
    },
    {
      metric: 'Unsafe auto-handles (agent / keyword)',
      value: `${a.unsafeAutoHandles} / ${decision.keyword.unsafeAutoHandles} of ${goldEscalations} that needed a human`,
    },
    {
      metric: 'Escalation recall (agent)',
      value: `${pct(a.escalationRecall)} ${ci(wilson(a.confusion.goldEscalate_predEscalate, goldEscalations))}`,
    },
    {
      metric: 'Auto-handle rate / precision (agent)',
      value: `${pct(a.autoHandleRate)} / ${pct(a.autoHandlePrecision)} ${ci(wilson(a.confusion.goldAuto_predAuto, autoCount))}`,
    },
    {
      metric: 'Acceptable reply rate (agent / LLM-only / top-1 / template)',
      value: `${REPLY_SYSTEMS.map((s) => pct(rq[s].acceptableRate)).join(' / ')} (agent ${ci(wilson(acceptableCount, n))})`,
    },
    {
      metric: 'Groundedness 1-5 (agent / LLM-only / top-1)',
      value: `${rq.agent.groundedness} / ${rq.llm_no_retrieval.groundedness} / ${rq.retrieval_top1.groundedness}`,
    },
    {
      metric: 'Hallucination rate (agent / LLM-only)',
      value: `${pct(rq.agent.hallucinationRate)} / ${pct(rq.llm_no_retrieval.hallucinationRate)}`,
    },
    {metric: 'Resolved automatically end-to-end', value: pct(replyQuality.endToEnd.resolvedAutomaticallyRate)},
    {
      metric: 'Judge vs human agreement on "acceptable" (kappa)',
      value: agreement
        ? `${pct(agreement.acceptable.agreement)} (kappa ${agreement.acceptable.kappa}) on ${agreement.count} drafts`
        : 'not rated yet',
    },
  ];

  const report = {
    generatedAt: new Date().toISOString(),
    brand: meta.brand || config.brand,
    setup: meta,
    sampleSize: rows.length,
    goldEscalationShare: mean(rows.map((r) => (r.goldAction === 'ESCALATE' ? 1 : 0))),
    headline,
    baselines: {majorityIntent, intent, decision},
    intent: intent.agent,
    decision: decision.agent,
    retrieval: {
      avgTopSimilarity: mean(rows.map((r) => r.evidence.topSimilarity)),
      avgSupportingCases: mean(rows.map((r) => r.evidence.supportingCount)),
      strongEvidenceRate: mean(rows.map((r) => (r.evidence.isStrong ? 1 : 0))),
      intentPrecisionAtK: mean(
        rows.map((r) => {
          const intents = r.similarCases.map((c) => c.intent);
          return intents.length ? intents.filter((i) => i === r.goldIntent).length / intents.length : 0;
        }),
      ),
    },
    replyQuality,
    judgeAgreement: agreement,
    humanRater: human?.rater || null,
    thresholdSweep: thresholdSweep(rows),
    ruleAblation: ruleAblation(rows, [
      'intent_confidence',
      'safe_intent',
      'english',
      'no_risk_flags',
      'enough_evidence',
      'resolved_publicly',
      'grounded_draft',
    ]),
    failedCheckCounts,
    failures: failureAnalysis(rows),
    latency: {
      avgMs: Math.round(mean(rows.map((r) => r.latencyMs))),
      p95Ms: percentile(
        rows.map((r) => r.latencyMs),
        95,
      ),
    },
    cases: rows,
  };

  fs.writeFileSync(path.join(RESULTS_DIR, 'latest.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(RESULTS_DIR, 'report.md'), buildMarkdownReport(report));
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const report = buildReport();
    logger.info(report.headline.map((h) => `${h.metric.padEnd(62)} ${h.value}`).join('\n'));
    logger.info('\nSaved eval/results/latest.json and eval/results/report.md');
  } catch (err) {
    logger.error(err.message);
    process.exit(1);
  }
}
