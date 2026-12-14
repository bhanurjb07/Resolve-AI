import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import {pool, toVectorLiteral} from '../src/db/pool.js';
import {config} from '../src/config.js';
import logger from '../src/utils/loggers.js';

const KB_FILE = path.join(config.processedDir, '..', 'kb', 'support_cases.jsonl.gz');

async function main() {
  const rows = zlib
    .gunzipSync(fs.readFileSync(KB_FILE))
    .toString('utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const r of rows) {
      await client.query(
        `INSERT INTO support_cases (tweet_id, customer_text, brand_reply, thread, intent, created_at, embedding)
         VALUES ($1, $2, $3, $4, $5, $6, $7::vector)
         ON CONFLICT (tweet_id) DO NOTHING`,
        [
          r.tweet_id,
          r.customer_text,
          r.brand_reply,
          JSON.stringify(r.thread),
          r.intent,
          r.created_at,
          toVectorLiteral(r.embedding),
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

  const {rows: count} = await pool.query('SELECT count(*)::int AS n FROM support_cases');
  logger.info(`Imported ${rows.length} cases. Knowledge base now has ${count[0].n} cases.`);
  await pool.end();
}

main().catch(async (err) => {
  logger.error(err.message);
  if (err.code === 'ENOENT')
    logger.error(
      'data/kb/support_cases.jsonl.gz not found. Build it with "npm run index-cases" + "npm run kb:export".',
    );
  await pool.end();
  process.exit(1);
});
