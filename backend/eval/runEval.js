import fs from 'fs';
import path from 'path';
import {config} from '../src/config.js';
import {pool} from '../src/db/pool.js';
import {runAgent} from '../src/services/agent.js';
import {draftReply} from '../src/services/drafter.js';
import {loadGoldSet} from '../src/utils/dataFiles.js';
import {judgeDrafts} from './judge.js';
import {TEMPLATE_REPLY} from './baselines.js';
import {buildReport, RESULTS_DIR, CASES_FILE, META_FILE} from './buildReport.js';
import logger from '../src/utils/loggers.js';

const args = process.argv.slice(2);
const limitIndex = args.indexOf('--limit');
const limit = limitIndex > -1 ? Number(args[limitIndex + 1]) : Infinity;
const concurrencyIndex = args.indexOf('--concurrency');
const concurrency = concurrencyIndex > -1 ? Number(args[concurrencyIndex + 1]) : 3;

async function evaluateOne(item, index) {
  const agent = await runAgent(item.customerText, {excludeTweetId: item.tweetId, saveRun: false});
  const supporting = agent.similarCases.filter((c) => agent.evidence.supportingCaseIds.includes(c.id));

  const llmBaseline = await draftReply(item.customerText, agent.classification, []);
  const drafts = {
    agent: agent.draft.reply,
    llm_no_retrieval: llmBaseline.reply,
    retrieval_top1: agent.similarCases[0]?.brandReply || '',
    template: TEMPLATE_REPLY,
  };

  const judge = await judgeDrafts({
    customerText: item.customerText,
    actualBrandReply: item.actualBrandReply,
    evidenceCases: supporting.length ? supporting : agent.similarCases.slice(0, 3),
    drafts,
    seed: index,
  });

  return {
    tweetId: item.tweetId,
    customerText: item.customerText,
    actualBrandReply: item.actualBrandReply,
    goldIntent: item.goldIntent,
    goldAction: item.goldAction,
    predictedIntent: agent.classification.intent,
    predictedAction: agent.decision.action,
    reason: agent.decision.reason,
    failedChecks: agent.decision.checks.filter((c) => !c.passed).map((c) => c.name),
    classification: agent.classification,
    similarCases: agent.similarCases.map(({id, tweetId, customerText, brandReply, intent, similarity}) => ({
      id,
      tweetId,
      customerText,
      brandReply,
      intent,
      similarity,
    })),
    evidence: agent.evidence,
    draft: agent.draft,
    drafts,
    judge,
    latencyMs: agent.latencyMs,
  };
}

async function main() {
  fs.mkdirSync(RESULTS_DIR, {recursive: true});
  if (args.includes('--fresh') && fs.existsSync(CASES_FILE)) fs.unlinkSync(CASES_FILE);

  const done = new Set();
  if (fs.existsSync(CASES_FILE)) {
    for (const line of fs.readFileSync(CASES_FILE, 'utf8').split('\n').filter(Boolean))
      done.add(JSON.parse(line).tweetId);
  }

  const gold = loadGoldSet().slice(0, limit);
  const {rows: kb} = await pool.query('SELECT count(*)::int AS n FROM support_cases');
  const {rows: top} = await pool.query(
    'SELECT intent FROM support_cases GROUP BY intent ORDER BY count(*) DESC LIMIT 1',
  );
  fs.writeFileSync(
    META_FILE,
    JSON.stringify(
      {
        brand: config.brand,
        chatModel: config.chatModel,
        judgeModel: config.judgeModel,
        embeddingModel: config.embeddingModel,
        knowledgeBaseSize: kb[0].n,
        majorityIntent: top[0]?.intent,
        topK: config.topK,
        minSimilarity: config.minSimilarity,
        minSupportingCases: config.minSupportingCases,
        minIntentConfidence: config.minIntentConfidence,
        minDraftConfidence: config.minDraftConfidence,
        updatedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
  );

  logger.info(`Evaluating ${gold.length} held-out tweets (${done.size} already done), ${concurrency} at a time\n`);

  const queue = gold.map((item, i) => ({item, i})).filter(({item}) => !done.has(item.tweetId));
  let stop = false;
  async function worker() {
    while (queue.length && !stop) {
      const {item, i} = queue.shift();
      try {
        const row = await evaluateOne(item, i);
        fs.appendFileSync(CASES_FILE, JSON.stringify(row) + '\n');
        const mark = row.predictedAction === row.goldAction ? 'ok ' : 'XX ';
        logger.info(
          `${String(i + 1).padStart(3)}/${gold.length} ${mark} ${row.predictedIntent.padEnd(18)} ${row.predictedAction.padEnd(11)} ${item.customerText.slice(0, 60)}`,
        );
      } catch (err) {
        logger.error(`${String(i + 1).padStart(3)}/${gold.length} ERROR ${err.message}`);
        if (/GEMINI_API_KEY|ECONNREFUSED|knowledge base is empty|DAILY limit|denied access/.test(err.message))
          stop = true;
      }
    }
  }
  await Promise.all(Array.from({length: concurrency}, worker));

  await pool.end();
  const report = buildReport();
  logger.info('\n===== RESULTS =====');
  logger.info(report.headline.map((h) => `${h.metric.padEnd(48)} ${h.value}`).join('\n'));
  logger.info('\nSaved eval/results/latest.json and eval/results/report.md');
}

main().catch(async (err) => {
  logger.error(err.message);
  await pool.end().catch(() => {});
  process.exit(1);
});
