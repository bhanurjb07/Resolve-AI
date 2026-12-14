import { generateJson, Type } from './gemini.js';
import { INTENT_KEYS, RISK_FLAGS, intentsForPrompt } from '../intents.js';
import { config } from '../config.js';
import { containsPersonalData } from '../utils/text.js';

const classificationSchema = {
  type: Type.OBJECT,
  properties: {
    intent: { type: Type.STRING, enum: INTENT_KEYS },
    confidence: { type: Type.NUMBER, description: 'How sure you are about the intent, 0 to 1' },
    sentiment: { type: Type.STRING, enum: ['positive', 'neutral', 'negative', 'angry'] },
    language: { type: Type.STRING, description: 'ISO 639-1 code of the message language, e.g. en' },
    riskFlags: { type: Type.ARRAY, items: { type: Type.STRING, enum: Object.keys(RISK_FLAGS) } },
    summary: { type: Type.STRING, description: 'One short sentence describing the issue' },
  },
  required: ['intent', 'confidence', 'sentiment', 'language', 'riskFlags', 'summary'],
};

function buildPrompt(message) {
  return `You are triaging tweets sent to ${config.brand} (Spotify's customer support account on Twitter).

Classify the customer's message into exactly ONE intent:
${intentsForPrompt()}

Also return:
- confidence: 0 to 1. Use below 0.6 when the message is vague or fits several intents.
- sentiment: positive, neutral, negative or angry.
- language: ISO 639-1 code (en, es, id, ...).
- riskFlags: zero or more of
${Object.entries(RISK_FLAGS).map(([k, v]) => `  - ${k}: ${v}`).join('\n')}
  Only raise a flag when the message clearly shows it. Casual swearing about a bug is NOT abusive_language.
- summary: one short sentence.

Customer message:
"""${message}"""`;
}

export function normalizeClassification(raw, message = '') {
  const intent = INTENT_KEYS.includes(raw?.intent) ? raw.intent : 'other';
  const confidence = Math.min(1, Math.max(0, Number(raw?.confidence) || 0));
  const riskFlags = [...new Set((raw?.riskFlags || []).filter((f) => f in RISK_FLAGS))];

  if (containsPersonalData(message) && !riskFlags.includes('personal_data')) riskFlags.push('personal_data');

  return {
    intent,
    confidence: INTENT_KEYS.includes(raw?.intent) ? confidence : 0,
    sentiment: raw?.sentiment || 'neutral',
    language: (raw?.language || 'en').toLowerCase().slice(0, 2),
    riskFlags,
    summary: raw?.summary || '',
  };
}

export async function classifyMessage(message) {
  const raw = await generateJson({ prompt: buildPrompt(message), schema: classificationSchema });
  return normalizeClassification(raw, message);
}

const batchSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      index: { type: Type.INTEGER },
      intent: { type: Type.STRING, enum: INTENT_KEYS },
    },
    required: ['index', 'intent'],
  },
};

export async function classifyBatch(messages) {
  const numbered = messages.map((m, i) => `${i}. ${m.replace(/\s+/g, ' ')}`).join('\n');
  const prompt = `Classify each tweet sent to ${config.brand} into exactly ONE intent:
${intentsForPrompt()}

Return one item per tweet with its index.

Tweets:
${numbered}`;

  const result = await generateJson({ prompt, schema: batchSchema });
  const intents = messages.map(() => 'other');
  for (const item of result || []) {
    if (item.index >= 0 && item.index < messages.length && INTENT_KEYS.includes(item.intent)) {
      intents[item.index] = item.intent;
    }
  }
  return intents;
}
