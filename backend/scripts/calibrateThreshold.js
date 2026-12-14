import {pool} from '../src/db/pool.js';
import {isDmDeflection} from '../src/utils/text.js';
import logger from '../src/utils/loggers.js';

const sampleArg = process.argv.indexOf('--sample');
const sampleSize = sampleArg > -1 ? Number(process.argv[sampleArg + 1]) : 400;
const BUCKETS = [0.7, 0.75, 0.8, 0.82, 0.84, 0.86, 0.88, 0.9, 0.92, 0.95];

async function main() {
  const {rows: queries} = await pool.query(
    'SELECT id, intent, brand_reply, embedding FROM support_cases ORDER BY md5(tweet_id) LIMIT $1',
    [sampleSize],
  );

  const pairs = [];
  for (const q of queries) {
    const {rows} = await pool.query(
      `SELECT intent, brand_reply, 1 - (embedding <=> $1::vector) AS similarity
         FROM support_cases WHERE id <> $2 ORDER BY embedding <=> $1::vector LIMIT 5`,
      [q.embedding, q.id],
    );
    for (const n of rows) {
      pairs.push({
        similarity: Number(n.similarity),
        sameIntent: n.intent === q.intent,
        sameReplyKind: isDmDeflection(n.brand_reply) === isDmDeflection(q.brand_reply),
      });
    }
  }

  const table = BUCKETS.map((low, i) => {
    const high = BUCKETS[i + 1] ?? 1.01;
    const inBucket = pairs.filter((p) => p.similarity >= low && p.similarity < high);
    const rate = (key) =>
      inBucket.length ? +(inBucket.filter((p) => p[key]).length / inBucket.length).toFixed(3) : null;
    return {
      similarity: `${low}-${high > 1 ? '1.0' : high}`,
      pairs: inBucket.length,
      sameIntent: rate('sameIntent'),
      sameReplyKind: rate('sameReplyKind'),
    };
  });

  logger.info(`Nearest-neighbour agreement on ${queries.length} knowledge-base cases (top-5 neighbours each):\n`);
  console.table(table);
  await pool.end();
}

main().catch(async (err) => {
  logger.error(err.message);
  await pool.end();
  process.exit(1);
});
