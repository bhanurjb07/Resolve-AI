import {GoogleGenAI, Type} from '@google/genai';
import {config} from '../config.js';
import logger from '../utils/loggers.js';

export {Type};

let client = null;

function getClient() {
  if (!config.geminiApiKey) {
    const err = new Error('GEMINI_API_KEY is not set. Add it to backend/.env (see backend/.env.example).');
    err.expose = true;
    throw err;
  }
  if (!client) client = new GoogleGenAI({apiKey: config.geminiApiKey});
  return client;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let nextFreeSlot = 0;
async function waitForSlot() {
  const gap = 60000 / config.requestsPerMinute;
  const now = Date.now();
  const wait = Math.max(0, nextFreeSlot - now);
  nextFreeSlot = Math.max(now, nextFreeSlot) + gap;
  if (wait > 0) await sleep(wait);
}

function isRetryable(err) {
  const status = err.status || err.code;
  return (
    [429, 500, 502, 503, 504].includes(status) ||
    /429|500|503|RESOURCE_EXHAUSTED|UNAVAILABLE|overloaded|fetch failed/i.test(err.message || '')
  );
}

function friendlyError(err) {
  const status = err.status || err.code;
  const raw = err.message || '';
  let message = raw;
  if (status === 403 && /denied access/i.test(raw)) {
    message =
      'Gemini refused the request (403): the Google Cloud project behind this API key has been denied access. ' +
      'Create a new key with "Create API key in new project" at https://aistudio.google.com/apikey and put it in backend/.env.';
  } else if (status === 403 || status === 401) {
    message = `Gemini rejected the API key (${status}). Check GEMINI_API_KEY in backend/.env.`;
  } else if (status === 404 && /model/i.test(raw)) {
    const suggestion = raw.match(/use (models\/)?([\w.-]+)/)?.[2];
    message =
      `Gemini model not available (404). Set GEMINI_CHAT_MODEL / GEMINI_JUDGE_MODEL in backend/.env` +
      (suggestion ? ` to e.g. ${suggestion}.` : '.');
  } else if (status === 429) {
    const metric = raw.match(/metric: [\w./]+\/(\w+), limit: (\d+), model: ([\w.-]+)/);
    message = metric
      ? `Gemini quota exceeded (429): ${metric[1]} limit ${metric[2]} for ${metric[3]}.` +
        (isDailyQuota(err)
          ? ' This is a DAILY limit - wait for the reset (midnight Pacific time) or use a different model / paid key.'
          : '')
      : 'Gemini quota exceeded (429). Lower GEMINI_RPM, wait, or use a model with a higher free quota.';
  }
  const friendly = new Error(message);
  friendly.status = status;
  // Only the messages we wrote above are safe to show to API clients; a raw upstream message is not.
  friendly.expose = message !== raw;
  return friendly;
}

function isDailyQuota(err) {
  return /PerDay/i.test(err.message || '');
}

function suggestedDelayMs(err) {
  const seconds = (err.message || '').match(/retry in ([\d.]+)s/i)?.[1];
  return seconds ? Math.ceil(Number(seconds) * 1000) + 1000 : null;
}

async function withRetry(fn, attempts = 5) {
  for (let attempt = 1; ; attempt++) {
    await waitForSlot();
    try {
      return await fn();
    } catch (err) {
      if (!isRetryable(err) || isDailyQuota(err) || attempt >= attempts) throw friendlyError(err);
      const delay = suggestedDelayMs(err) || 2000 * 2 ** (attempt - 1);
      logger.warn(
        `Gemini call failed (${err.status || err.message}). Retry ${attempt}/${attempts - 1} in ${delay / 1000}s`,
      );
      await sleep(delay);
    }
  }
}

export async function generateJson({prompt, schema, model = config.chatModel, temperature = 0}) {
  const generationConfig = {
    temperature,
    responseMimeType: 'application/json',
    responseSchema: schema,
  };
  if (model.startsWith('gemini-2.5-flash')) generationConfig.thinkingConfig = {thinkingBudget: 0};

  const response = await withRetry(() =>
    getClient().models.generateContent({model, contents: prompt, config: generationConfig}),
  );
  try {
    return JSON.parse(response.text);
  } catch {
    throw new Error(`Gemini (${model}) returned invalid JSON: ${String(response.text).slice(0, 200)}`);
  }
}

export async function embedTexts(texts) {
  const vectors = [];
  for (let i = 0; i < texts.length; i += 100) {
    const batch = texts.slice(i, i + 100);
    const response = await withRetry(() =>
      getClient().models.embedContent({
        model: config.embeddingModel,
        contents: batch,
        config: {taskType: 'SEMANTIC_SIMILARITY', outputDimensionality: config.embeddingDim},
      }),
    );
    vectors.push(...response.embeddings.map((e) => e.values));
  }
  return vectors;
}

export async function embedText(text) {
  const [vector] = await embedTexts([text]);
  return vector;
}
