import { config } from '../config.js';
import { isDmDeflection } from '../utils/text.js';

export function validateEvidence(cases, predictedIntent, options = {}) {
  const minSimilarity = options.minSimilarity ?? config.minSimilarity;
  const minSupportingCases = options.minSupportingCases ?? config.minSupportingCases;

  const supporting = cases.filter((c) => c.similarity >= minSimilarity);
  const sameIntent = supporting.filter((c) => c.intent === predictedIntent);
  const movedToDm = supporting.filter((c) => isDmDeflection(c.brandReply));

  const topSimilarity = cases.length ? Math.max(...cases.map((c) => c.similarity)) : 0;
  const dmRate = supporting.length ? movedToDm.length / supporting.length : 0;

  return {
    retrievedCount: cases.length,
    topSimilarity,
    supportingCount: supporting.length,
    supportingCaseIds: supporting.map((c) => c.id),
    sameIntentCount: sameIntent.length,
    intentAgreement: supporting.length ? sameIntent.length / supporting.length : 0,
    dmCount: movedToDm.length,
    dmRate,
    isStrong: supporting.length >= minSupportingCases,
    minSimilarity,
    minSupportingCases,
  };
}
