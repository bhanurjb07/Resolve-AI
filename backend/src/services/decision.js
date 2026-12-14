import { config } from '../config.js';
import { SENSITIVE_INTENTS, RISK_FLAGS, intentLabel } from '../intents.js';

export const ACTIONS = { AUTO: 'AUTO_HANDLE', ESCALATE: 'ESCALATE' };

export function decide({ classification, evidence, draft }, options = {}) {
  const minIntentConfidence = options.minIntentConfidence ?? config.minIntentConfidence;
  const minDraftConfidence = options.minDraftConfidence ?? config.minDraftConfidence;

  const checks = [
    {
      name: 'intent_confidence',
      passed: classification.confidence >= minIntentConfidence,
      detail: `Intent "${intentLabel(classification.intent)}" with confidence ${classification.confidence.toFixed(2)} (need >= ${minIntentConfidence})`,
      failReason: 'The agent is not sure what the customer wants',
    },
    {
      name: 'safe_intent',
      passed: !SENSITIVE_INTENTS.includes(classification.intent),
      detail: SENSITIVE_INTENTS.includes(classification.intent)
        ? `${intentLabel(classification.intent)} is a sensitive intent (money / account security)`
        : `${intentLabel(classification.intent)} is allowed for automation`,
      failReason: `${intentLabel(classification.intent)} issues need a human with access to the customer's account`,
    },
    {
      name: 'english',
      passed: classification.language === 'en',
      detail: `Language: ${classification.language}`,
      failReason: `Message is not in English (${classification.language}); route to the right language team`,
    },
    {
      name: 'no_risk_flags',
      passed: classification.riskFlags.length === 0,
      detail: classification.riskFlags.length
        ? `Risk flags: ${classification.riskFlags.join(', ')}`
        : 'No risk flags',
      failReason: classification.riskFlags.map((f) => RISK_FLAGS[f]).join('; '),
    },
    {
      name: 'enough_evidence',
      passed: evidence.isStrong,
      detail: `${evidence.supportingCount} similar past case(s) with similarity >= ${evidence.minSimilarity} (need ${evidence.minSupportingCases}); best match ${evidence.topSimilarity.toFixed(2)}`,
      failReason: `Not enough close historical precedent (only ${evidence.supportingCount} past case(s) above the similarity threshold)`,
    },
    {
      name: 'resolved_publicly',
      passed: evidence.supportingCount === 0 || evidence.dmRate < 0.5,
      detail: `${evidence.dmCount} of ${evidence.supportingCount} similar case(s) were moved to DM for account details`,
      failReason: `In ${evidence.dmCount} of ${evidence.supportingCount} similar past cases ${config.brand} had to move to DM to check the account`,
    },
    {
      name: 'grounded_draft',
      passed: draft.answerableFromEvidence && draft.confidence >= minDraftConfidence,
      detail: `Drafter says answerable from evidence: ${draft.answerableFromEvidence}, confidence ${draft.confidence.toFixed(2)}`,
      failReason: draft.missingInfo
        ? `The draft cannot be fully grounded in past cases: ${draft.missingInfo}`
        : 'The draft cannot be fully grounded in past cases',
    },
  ];

  const failed = checks.filter((c) => !c.passed);
  const action = failed.length === 0 ? ACTIONS.AUTO : ACTIONS.ESCALATE;

  const reason =
    action === ACTIONS.AUTO
      ? `Common ${intentLabel(classification.intent).toLowerCase()} issue: ${evidence.supportingCount} similar past cases ` +
        `(best match ${evidence.topSimilarity.toFixed(2)}) were resolved publicly by ${config.brand}, ` +
        `and the draft reuses their resolution.`
      : failed.map((c) => c.failReason).join('. ') + '.';

  return {
    action,
    reason,
    checks: checks.map(({ name, passed, detail }) => ({ name, passed, detail })),
  };
}
