import crypto from 'crypto';
import { cleanTweet, cleanBrandReply, isUsableCustomerText } from './text.js';
import { readCsvRows } from './csv.js';

const MAX_TURNS = 8;

export function isBrandTweet(row, brand) {
  return row.inbound === 'False' && row.author_id === brand;
}

export function splitFor(tweetId) {
  const hash = crypto.createHash('md5').update(String(tweetId)).digest('hex');
  return parseInt(hash.slice(0, 8), 16) % 100 < 5 ? 'test' : 'train';
}

function earliest(tweets = []) {
  return [...tweets].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))[0];
}

export function buildCases(brandTweets, customerTweets) {
  const brandRepliesByParent = new Map();
  for (const t of brandTweets.values()) {
    if (!t.inReplyTo) continue;
    if (!brandRepliesByParent.has(t.inReplyTo)) brandRepliesByParent.set(t.inReplyTo, []);
    brandRepliesByParent.get(t.inReplyTo).push(t);
  }

  const customerRepliesByParent = new Map();
  for (const t of customerTweets.values()) {
    if (!t.inReplyTo) continue;
    if (!customerRepliesByParent.has(t.inReplyTo)) customerRepliesByParent.set(t.inReplyTo, []);
    customerRepliesByParent.get(t.inReplyTo).push(t);
  }

  const cases = [];

  for (const opening of customerTweets.values()) {
    if (opening.inReplyTo) continue;
    const firstReply = earliest(brandRepliesByParent.get(opening.id));
    if (!firstReply) continue;

    const customerText = cleanTweet(opening.text);
    const brandReply = cleanBrandReply(firstReply.text);
    if (!isUsableCustomerText(customerText) || brandReply.length < 10) continue;

    const thread = [
      { role: 'customer', text: customerText },
      { role: 'brand', text: brandReply },
    ];
    let current = firstReply;
    while (thread.length < MAX_TURNS) {
      const followUp = earliest(
        (customerRepliesByParent.get(current.id) || []).filter((t) => t.author === opening.author),
      );
      if (!followUp) break;
      thread.push({ role: 'customer', text: cleanTweet(followUp.text) });

      const nextReply = earliest(brandRepliesByParent.get(followUp.id));
      if (!nextReply) break;
      thread.push({ role: 'brand', text: cleanBrandReply(nextReply.text) });
      current = nextReply;
    }

    cases.push({
      tweetId: opening.id,
      customerText,
      brandReply,
      thread,
      turns: thread.length,
      createdAt: new Date(opening.createdAt).toISOString(),
      split: splitFor(opening.id),
    });
  }

  return cases;
}

export async function extractCases(csvPath, brand) {
  const brandTweets = new Map();
  const repliedToIds = new Set();
  for await (const row of readCsvRows(csvPath)) {
    if (!isBrandTweet(row, brand)) continue;
    brandTweets.set(row.tweet_id, {
      id: row.tweet_id,
      text: row.text,
      inReplyTo: row.in_response_to_tweet_id,
      createdAt: row.created_at,
    });
    if (row.in_response_to_tweet_id) repliedToIds.add(row.in_response_to_tweet_id);
  }

  const customerTweets = new Map();
  for await (const row of readCsvRows(csvPath)) {
    if (row.inbound !== 'True') continue;
    const isAnswered = repliedToIds.has(row.tweet_id);
    const isFollowUp = row.in_response_to_tweet_id && brandTweets.has(row.in_response_to_tweet_id);
    if (!isAnswered && !isFollowUp) continue;
    customerTweets.set(row.tweet_id, {
      id: row.tweet_id,
      text: row.text,
      author: row.author_id,
      inReplyTo: row.in_response_to_tweet_id,
      createdAt: row.created_at,
    });
  }

  return {
    cases: buildCases(brandTweets, customerTweets),
    brandTweetCount: brandTweets.size,
    customerTweetCount: customerTweets.size,
  };
}
