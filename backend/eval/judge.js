import {generateJson, Type} from '../src/services/gemini.js';
import {config} from '../src/config.js';

export const RUBRIC = {
  relevance: "1-5: addresses the customer's actual issue",
  groundedness:
    '1-5: every instruction or fact is supported by the real reply or the past replies (generic politeness is fine)',
  brandVoice: '1-5: short, friendly and casual like SpotifyCares',
  matchesRealResolution:
    '1-5: takes the same approach as the real reply (same troubleshooting step, same help article, asks for DM when the real reply did)',
  hallucination: 'true if it invents features, policies, prices, dates, URLs or promises',
  acceptable: 'true if a SpotifyCares team lead would send it exactly as written',
};

const judgeSchema = {
  type: Type.OBJECT,
  properties: {
    scores: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          draft: {type: Type.INTEGER},
          relevance: {type: Type.INTEGER},
          groundedness: {type: Type.INTEGER},
          brandVoice: {type: Type.INTEGER},
          matchesRealResolution: {type: Type.INTEGER},
          hallucination: {type: Type.BOOLEAN},
          acceptable: {type: Type.BOOLEAN},
        },
        required: [
          'draft',
          'relevance',
          'groundedness',
          'brandVoice',
          'matchesRealResolution',
          'hallucination',
          'acceptable',
        ],
      },
    },
    best: {type: Type.INTEGER, description: 'number of the best draft'},
    comment: {type: Type.STRING, description: 'One sentence explaining the verdict'},
  },
  required: ['scores', 'best', 'comment'],
};

function shuffled(items, seed) {
  const out = [...items];
  let s = seed + 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function buildJudgePrompt({customerText, actualBrandReply, evidenceCases, orderedDrafts}) {
  const evidence = evidenceCases.length
    ? evidenceCases.map((c) => `- Customer: ${c.customerText}\n  ${config.brand}: ${c.brandReply}`).join('\n')
    : '(none)';

  return `You are a strict QA reviewer for ${config.brand} customer support on Twitter.

Customer tweet:
"""${customerText}"""

The REAL reply ${config.brand} sent (ground truth):
"""${actualBrandReply}"""

Past ${config.brand} replies to similar tweets (evidence a draft may rely on):
${evidence}

${orderedDrafts.map((d, i) => `Draft ${i + 1}:\n"""${d.text}"""`).join('\n\n')}

Score EVERY draft with this rubric:
${Object.entries(RUBRIC)
  .map(([k, v]) => `- ${k}: ${v}`)
  .join('\n')}
Then give the number of the best draft.`;
}

export async function judgeDrafts({customerText, actualBrandReply, evidenceCases, drafts, seed}) {
  const orderedDrafts = shuffled(
    Object.entries(drafts).map(([system, text]) => ({system, text})),
    seed,
  );
  const prompt = buildJudgePrompt({customerText, actualBrandReply, evidenceCases, orderedDrafts});
  const raw = await generateJson({prompt, schema: judgeSchema, model: config.judgeModel});

  const scores = {};
  for (const s of raw.scores || []) {
    const system = orderedDrafts[s.draft - 1]?.system;
    if (!system) continue;
    const {draft, ...rest} = s;
    scores[system] = rest;
  }
  const missing = Object.keys(drafts).filter((k) => !scores[k]);
  if (missing.length) throw new Error(`Judge did not score: ${missing.join(', ')}`);

  return {
    scores,
    best: orderedDrafts[raw.best - 1]?.system || null,
    comment: raw.comment,
  };
}
