import { pool, toVectorLiteral } from '../db/pool.js';
import { config } from '../config.js';

export async function findSimilarCases(embedding, { topK = config.topK, excludeTweetId = null } = {}) {
  const { rows } = await pool.query(
    `SELECT id, tweet_id, customer_text, brand_reply, thread, intent,
            1 - (embedding <=> $1::vector) AS similarity
       FROM support_cases
      WHERE ($3::text IS NULL OR tweet_id <> $3)
      ORDER BY embedding <=> $1::vector
      LIMIT $2`,
    [toVectorLiteral(embedding), topK, excludeTweetId],
  );

  return rows.map((r) => ({
    id: r.id,
    tweetId: r.tweet_id,
    customerText: r.customer_text,
    brandReply: r.brand_reply,
    thread: r.thread,
    intent: r.intent,
    similarity: Number(Number(r.similarity).toFixed(4)),
  }));
}
