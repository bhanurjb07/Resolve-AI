import crypto from 'crypto';
import {pool, toVectorLiteral} from '../src/db/pool.js';
import {loadCases} from '../src/utils/dataFiles.js';
import {classifyBatch} from '../src/services/classifier.js';
import {embedTexts} from '../src/services/gemini.js';
import logger from '../src/utils/loggers.js';

const limitArg = process.argv.indexOf('--limit');
const limit = limitArg > -1 ? Number(process.argv[limitArg + 1]) : Number(process.env.INDEX_LIMIT || 5000);
const BATCH_SIZE = 50;

const hashOf = (id) => crypto.createHash('md5').update(id).digest('hex');

async function insertBatch(cases, intents, vectors) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      await client.query(
        `INSERT INTO support_cases (tweet_id, customer_text, brand_reply, thread, intent, created_at, embedding)
         VALUES ($1, $2, $3, $4, $5, $6, $7::vector)
         ON CONFLICT (tweet_id) DO NOTHING`,
        [
          c.tweetId,
          c.customerText,
          c.brandReply,
          JSON.stringify(c.thread),
          intents[i],
          c.createdAt,
          toVectorLiteral(vectors[i]),
        ],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function main() {
  const train = loadCases({split: 'train'})
    .sort((a, b) => hashOf(a.tweetId).localeCompare(hashOf(b.tweetId)))
    .slice(0, limit);

  const {rows} = await pool.query('SELECT tweet_id FROM support_cases');
  const alreadyIndexed = new Set(rows.map((r) => r.tweet_id));
  const todo = train.filter((c) => !alreadyIndexed.has(c.tweetId));

  logger.info(
    `Train cases selected: ${train.length} | already indexed: ${train.length - todo.length} | to index: ${todo.length}`,
  );

  for (let i = 0; i < todo.length; i += BATCH_SIZE) {
    const batch = todo.slice(i, i + BATCH_SIZE);
    const texts = batch.map((c) => c.customerText);

    const [intents, vectors] = await Promise.all([classifyBatch(texts), embedTexts(texts)]);
    await insertBatch(batch, intents, vectors);

    logger.info(`  indexed ${Math.min(i + BATCH_SIZE, todo.length)} / ${todo.length}`);
  }

  const {rows: dist} = await pool.query(
    'SELECT intent, count(*)::int AS count FROM support_cases GROUP BY intent ORDER BY count DESC',
  );
  logger.info('\nKnowledge base by intent:');
  console.table(dist);
  await pool.end();
}

main().catch(async (err) => {
  logger.error(err.message);
  await pool.end();
  process.exit(1);
});
