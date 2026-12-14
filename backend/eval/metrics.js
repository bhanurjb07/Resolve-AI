import {validateEvidence} from '../src/services/evidence.js';
import {decide, ACTIONS} from '../src/services/decision.js';

const round = (n, digits = 3) => (Number.isFinite(n) ? Number(n.toFixed(digits)) : 0);
const safeDiv = (a, b) => (b === 0 ? 0 : a / b);

export function mean(values) {
  const nums = values.filter((v) => Number.isFinite(v));
  return nums.length ? round(nums.reduce((s, v) => s + v, 0) / nums.length) : 0;
}

export function wilson(k, n, z = 1.96) {
  if (n === 0) return [0, 0];
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return [round(Math.max(0, center - half)), round(Math.min(1, center + half))];
}

export function percentile(values, p) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

export function intentMetrics(rows, labels) {
  const correct = rows.filter((r) => r.gold === r.predicted).length;

  const confusion = {};
  for (const label of labels) confusion[label] = Object.fromEntries(labels.map((l) => [l, 0]));
  for (const r of rows) {
    if (confusion[r.gold] && r.predicted in confusion[r.gold]) confusion[r.gold][r.predicted]++;
  }

  const perIntent = labels.map((label) => {
    const tp = rows.filter((r) => r.gold === label && r.predicted === label).length;
    const fp = rows.filter((r) => r.gold !== label && r.predicted === label).length;
    const fn = rows.filter((r) => r.gold === label && r.predicted !== label).length;
    const precision = safeDiv(tp, tp + fp);
    const recall = safeDiv(tp, tp + fn);
    const f1 = safeDiv(2 * precision * recall, precision + recall);
    return {intent: label, support: tp + fn, precision: round(precision), recall: round(recall), f1: round(f1)};
  });

  const withSupport = perIntent.filter((p) => p.support > 0);
  return {
    accuracy: round(safeDiv(correct, rows.length)),
    macroF1: mean(withSupport.map((p) => p.f1)),
    perIntent,
    confusion,
  };
}

export function decisionMetrics(rows) {
  const count = (gold, predicted) => rows.filter((r) => r.gold === gold && r.predicted === predicted).length;
  const tp = count(ACTIONS.ESCALATE, ACTIONS.ESCALATE);
  const fn = count(ACTIONS.ESCALATE, ACTIONS.AUTO);
  const fp = count(ACTIONS.AUTO, ACTIONS.ESCALATE);
  const tn = count(ACTIONS.AUTO, ACTIONS.AUTO);

  const precision = safeDiv(tp, tp + fp);
  const recall = safeDiv(tp, tp + fn);
  const autoHandled = tn + fn;

  return {
    total: rows.length,
    accuracy: round(safeDiv(tp + tn, rows.length)),
    escalationPrecision: round(precision),
    escalationRecall: round(recall),
    escalationF1: round(safeDiv(2 * precision * recall, precision + recall)),
    autoHandleRate: round(safeDiv(autoHandled, rows.length)),
    autoHandlePrecision: round(safeDiv(tn, autoHandled)),
    automationRecall: round(safeDiv(tn, tn + fp)),
    unsafeAutoHandles: fn,
    missedAutomation: fp,
    confusion: {
      goldEscalate_predEscalate: tp,
      goldEscalate_predAuto: fn,
      goldAuto_predEscalate: fp,
      goldAuto_predAuto: tn,
    },
  };
}

export function replyQualityMetrics(rows, systems) {
  const judged = rows.filter((r) => r.judge);
  const avgScores = (system, list = judged) => ({
    count: list.length,
    relevance: mean(list.map((r) => r.judge.scores[system]?.relevance)),
    groundedness: mean(list.map((r) => r.judge.scores[system]?.groundedness)),
    brandVoice: mean(list.map((r) => r.judge.scores[system]?.brandVoice)),
    matchesRealResolution: mean(list.map((r) => r.judge.scores[system]?.matchesRealResolution)),
    hallucinationRate: mean(list.map((r) => (r.judge.scores[system]?.hallucination ? 1 : 0))),
    acceptableRate: mean(list.map((r) => (r.judge.scores[system]?.acceptable ? 1 : 0))),
  });

  const bySystem = Object.fromEntries(
    systems.map((s) => [
      s,
      {...avgScores(s), bestRate: round(safeDiv(judged.filter((r) => r.judge.best === s).length, judged.length))},
    ]),
  );

  const auto = judged.filter((r) => r.predictedAction === ACTIONS.AUTO);
  const escalated = judged.filter((r) => r.predictedAction === ACTIONS.ESCALATE);

  const resolvedAutomatically = judged.filter(
    (r) => r.predictedAction === ACTIONS.AUTO && r.goldAction === ACTIONS.AUTO && r.judge.scores.agent?.acceptable,
  ).length;
  const autoSentUnacceptable = auto.filter((r) => !r.judge.scores.agent?.acceptable).length;

  return {
    judgedCount: judged.length,
    bySystem,
    agentByDecision: {AUTO_HANDLE: avgScores('agent', auto), ESCALATE: avgScores('agent', escalated)},
    endToEnd: {
      resolvedAutomaticallyRate: round(safeDiv(resolvedAutomatically, judged.length)),
      autoSentUnacceptable,
    },
  };
}

export function cohenKappa(pairs) {
  if (!pairs.length) return 0;
  const labels = [...new Set(pairs.flat())];
  const agree = pairs.filter(([a, b]) => a === b).length / pairs.length;
  const expected = labels.reduce((sum, l) => {
    const pa = pairs.filter(([a]) => a === l).length / pairs.length;
    const pb = pairs.filter(([, b]) => b === l).length / pairs.length;
    return sum + pa * pb;
  }, 0);
  return expected === 1 ? 1 : round((agree - expected) / (1 - expected));
}

function ranks(values) {
  const sorted = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const result = new Array(values.length);
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1][0] === sorted[i][0]) j++;
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) result[sorted[k][1]] = avgRank;
    i = j + 1;
  }
  return result;
}

export function spearman(xs, ys) {
  if (xs.length < 2) return 0;
  const rx = ranks(xs);
  const ry = ranks(ys);
  const mx = rx.reduce((a, b) => a + b, 0) / rx.length;
  const my = ry.reduce((a, b) => a + b, 0) / ry.length;
  let num = 0,
    dx = 0,
    dy = 0;
  for (let i = 0; i < rx.length; i++) {
    num += (rx[i] - mx) * (ry[i] - my);
    dx += (rx[i] - mx) ** 2;
    dy += (ry[i] - my) ** 2;
  }
  return dx && dy ? round(num / Math.sqrt(dx * dy)) : 0;
}

export function judgeAgreement(ratings) {
  if (!ratings.length) return null;
  const binary = (field) => {
    const pairs = ratings.map((r) => [Boolean(r.human[field]), Boolean(r.judge[field])]);
    return {
      agreement: mean(pairs.map(([a, b]) => (a === b ? 1 : 0))),
      kappa: cohenKappa(pairs),
      humanRate: mean(pairs.map(([a]) => (a ? 1 : 0))),
      judgeRate: mean(pairs.map(([, b]) => (b ? 1 : 0))),
    };
  };
  const scale = (field) => {
    const h = ratings.map((r) => r.human[field]);
    const j = ratings.map((r) => r.judge[field]);
    return {
      exact: mean(h.map((v, i) => (v === j[i] ? 1 : 0))),
      withinOne: mean(h.map((v, i) => (Math.abs(v - j[i]) <= 1 ? 1 : 0))),
      spearman: spearman(h, j),
      humanMean: mean(h),
      judgeMean: mean(j),
    };
  };
  return {
    count: ratings.length,
    acceptable: binary('acceptable'),
    hallucination: binary('hallucination'),
    groundedness: scale('groundedness'),
    matchesRealResolution: scale('matchesRealResolution'),
  };
}

export function ruleAblation(rows, checkNames) {
  const variant = (label, ignored) => {
    const m = decisionMetrics(
      rows.map((r) => ({
        gold: r.goldAction,
        predicted: r.failedChecks.filter((c) => !ignored.includes(c)).length === 0 ? ACTIONS.AUTO : ACTIONS.ESCALATE,
      })),
    );
    return {
      variant: label,
      accuracy: m.accuracy,
      autoHandleRate: m.autoHandleRate,
      autoHandlePrecision: m.autoHandlePrecision,
      unsafeAutoHandles: m.unsafeAutoHandles,
      missedAutomation: m.missedAutomation,
    };
  };
  return [
    variant('All 7 checks (as run)', []),
    ...checkNames.map((name) => variant(`without ${name}`, [name])),
    variant('without both evidence checks + drafter self-check', ['enough_evidence', 'grounded_draft']),
    variant('safety checks only (intent, language, risk flags)', [
      'enough_evidence',
      'resolved_publicly',
      'grounded_draft',
    ]),
  ];
}

export function thresholdSweep(results, thresholds = [0.7, 0.75, 0.8, 0.82, 0.84, 0.86, 0.88, 0.9, 0.92]) {
  return thresholds.map((minSimilarity) => {
    const rows = results.map((r) => {
      const evidence = validateEvidence(r.similarCases, r.classification.intent, {minSimilarity});
      const draft = {
        ...r.draft,
        answerableFromEvidence: r.draft.answerableFromEvidence && evidence.supportingCount > 0,
      };
      const {action} = decide({classification: r.classification, evidence, draft});
      return {gold: r.goldAction, predicted: action};
    });
    const m = decisionMetrics(rows);
    return {
      minSimilarity,
      accuracy: m.accuracy,
      autoHandleRate: m.autoHandleRate,
      autoHandlePrecision: m.autoHandlePrecision,
      escalationRecall: m.escalationRecall,
      unsafeAutoHandles: m.unsafeAutoHandles,
    };
  });
}
