import {classifyMessage} from './classifier.js';
import {embedText} from './gemini.js';
import {findSimilarCases} from './retriever.js';
import {validateEvidence} from './evidence.js';
import {draftReply} from './drafter.js';
import {decide} from './decision.js';
import {pool} from '../db/pool.js';
import {cleanTweet} from '../utils/text.js';
import logger from '../utils/loggers.js';

export async function runAgent(rawMessage, {excludeTweetId = null, saveRun = true} = {}) {
  const started = Date.now();
  const message = cleanTweet(rawMessage) || rawMessage.trim();

  const {rows} = await pool.query('SELECT EXISTS (SELECT 1 FROM support_cases) AS ready');
  if (!rows[0].ready) {
    const err = new Error(
      'The knowledge base is empty. Run "npm run db:init" and then "npm run index-cases" in backend/.',
    );
    err.expose = true;
    throw err;
  }

  const [classification, embedding] = await Promise.all([classifyMessage(rawMessage), embedText(message)]);

  const similarCases = await findSimilarCases(embedding, {excludeTweetId});
  const evidence = validateEvidence(similarCases, classification.intent);

  const supporting = similarCases.filter((c) => evidence.supportingCaseIds.includes(c.id));
  const draft = await draftReply(message, classification, supporting.length ? supporting : similarCases.slice(0, 2));
  if (!supporting.length) draft.answerableFromEvidence = false;

  const decision = decide({classification, evidence, draft});

  const result = {
    message,
    classification,
    similarCases,
    evidence,
    draft,
    decision,
    latencyMs: Date.now() - started,
  };

  if (saveRun) await saveAgentRun(result);
  return result;
}

async function saveAgentRun(result) {
  try {
    await pool.query(
      `INSERT INTO agent_runs (message, intent, action, reason, draft_reply, result)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        result.message,
        result.classification.intent,
        result.decision.action,
        result.decision.reason,
        result.draft.reply,
        JSON.stringify(result),
      ],
    );
  } catch (err) {
    logger.warn('Could not save agent run:', err.message);
  }
}
