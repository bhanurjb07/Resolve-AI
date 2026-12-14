import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { pool } from '../src/db/pool.js';
import { config } from '../src/config.js';
import logger from '../src/utils/loggers.js';

export const KB_FILE = path.join(config.processedDir, '..', 'kb', 'support_cases.jsonl.gz');

async function main() {
  const { rows } = await pool.query(
    'SELECT tweet_id, customer_text, brand_reply, thread, intent, created_at, embedding::text AS embedding FROM support_cases ORDER BY id',
  );
  const lines = rows.map((r) =>
    JSON.stringify({
      ...r,
      embedding: JSON.parse(r.embedding).map((v) => Number(v.toFixed(6))),
    }),
  );
  fs.mkdirSync(path.dirname(KB_FILE), { recursive: true });
  fs.writeFileSync(KB_FILE, zlib.gzipSync(lines.join('\n') + '\n'));
  logger.info(`Exported ${rows.length} cases to ${KB_FILE} (${(fs.statSync(KB_FILE).size / 1e6).toFixed(1)} MB)`);
  await pool.end();
}

main().catch(async (err) => {
  logger.error(err.message);
  await pool.end();
  process.exit(1);
});
