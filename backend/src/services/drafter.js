import {generateJson, Type} from './gemini.js';
import {config} from '../config.js';
import {intentLabel} from '../intents.js';

const draftSchema = {
  type: Type.OBJECT,
  properties: {
    reply: {type: Type.STRING, description: 'The tweet reply, max 280 characters'},
    usedCaseIds: {
      type: Type.ARRAY,
      items: {type: Type.INTEGER},
      description: 'ids of the past cases the reply is based on',
    },
    answerableFromEvidence: {
      type: Type.BOOLEAN,
      description:
        'true only if the past cases show how to resolve this issue publicly, without looking at the customer account',
    },
    confidence: {type: Type.NUMBER, description: '0 to 1: how confident you are the reply is correct and helpful'},
    missingInfo: {type: Type.STRING, description: 'What a human would need to resolve this (empty if nothing)'},
  },
  required: ['reply', 'usedCaseIds', 'answerableFromEvidence', 'confidence', 'missingInfo'],
};

function formatCases(cases) {
  return cases
    .map(
      (c) => `[case ${c.id}] (similarity ${c.similarity.toFixed(2)}, intent ${c.intent})
Customer: ${c.customerText}
${config.brand}: ${c.brandReply}`,
    )
    .join('\n\n');
}

function buildPrompt(message, classification, cases) {
  const history = cases.length ? formatCases(cases) : '(no similar past cases were found)';

  return `You draft Twitter replies for ${config.brand}, Spotify's customer support team.

New customer message (intent: ${intentLabel(classification.intent)}):
"""${message}"""

How ${config.brand} replied to the most similar past messages:
${history}

Rules:
1. Base the reply ONLY on what ${config.brand} did in the past cases above. Reuse their steps, facts and tone.
2. Never invent policies, prices, dates, promises or URLs. Where a past reply shared a help link, write [link].
3. Match the brand voice: friendly, casual, short ("Hey there!", "help's here"). No agent initials like /AY.
4. Max 280 characters.
5. If the past cases needed the customer's account details (they asked the customer to DM their email/username),
   or the cases don't really match this problem, set answerableFromEvidence to false and write the holding reply
   a human agent would send.
6. usedCaseIds: ids of the cases you actually relied on.`;
}

export async function draftReply(message, classification, cases) {
  const raw = await generateJson({
    prompt: buildPrompt(message, classification, cases),
    schema: draftSchema,
    temperature: 0.3,
  });

  const knownIds = new Set(cases.map((c) => c.id));
  return {
    reply: (raw.reply || '').trim(),
    usedCaseIds: (raw.usedCaseIds || []).filter((id) => knownIds.has(id)),
    answerableFromEvidence: Boolean(raw.answerableFromEvidence) && cases.length > 0,
    confidence: Math.min(1, Math.max(0, Number(raw.confidence) || 0)),
    missingInfo: raw.missingInfo || '',
  };
}
