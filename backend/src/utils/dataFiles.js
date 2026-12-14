import fs from 'fs';
import path from 'path';
import { config } from '../config.js';

export function casesFilePath() {
  return path.join(config.processedDir, `${config.brand.toLowerCase()}_cases.jsonl`);
}

export function readJsonIfExists(file) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}

let cachedCases = null;

export function loadCases({ split } = {}) {
  if (!cachedCases) {
    const file = casesFilePath();
    if (!fs.existsSync(file)) {
      throw new Error(`${file} not found. Run "npm run build-cases" first.`);
    }
    cachedCases = fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  }
  return split ? cachedCases.filter((c) => c.split === split) : cachedCases;
}

export function loadGoldSet() {
  const labels = JSON.parse(fs.readFileSync(path.join(config.evalDir, 'goldLabels.json'), 'utf8'));
  const testCases = new Map(loadCases({ split: 'test' }).map((c) => [c.tweetId, c]));

  return labels.items
    .map((label) => {
      const found = testCases.get(label.tweetId);
      if (!found) return null;
      return {
        tweetId: label.tweetId,
        customerText: found.customerText,
        actualBrandReply: found.brandReply,
        goldIntent: label.intent,
        goldAction: label.action,
      };
    })
    .filter(Boolean);
}
