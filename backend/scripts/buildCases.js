import fs from 'fs';
import path from 'path';
import { config } from '../src/config.js';
import { extractCases } from '../src/utils/threads.js';
import logger from '../src/utils/loggers.js';

const useSample = process.argv.includes('--sample');
const csvPath = useSample ? config.samplePath : config.datasetPath;
const brand = config.brand;

async function main() {
  logger.info(`Brand: ${brand}`);
  logger.info(`Dataset: ${csvPath}\n`);

  const { cases, brandTweetCount, customerTweetCount } = await extractCases(csvPath, brand);
  logger.info(`${brandTweetCount.toLocaleString()} tweets written by ${brand}`);
  logger.info(`${customerTweetCount.toLocaleString()} related customer tweets`);

  const train = cases.filter((c) => c.split === 'train').length;
  const test = cases.length - train;

  fs.mkdirSync(config.processedDir, { recursive: true });
  const suffix = useSample ? '_sample' : '';
  const outFile = path.join(config.processedDir, `${brand.toLowerCase()}_cases${suffix}.jsonl`);
  fs.writeFileSync(outFile, cases.map((c) => JSON.stringify(c)).join('\n') + '\n');

  const stats = {
    brand,
    source: path.basename(csvPath),
    brandTweets: brandTweetCount,
    customerTweets: customerTweetCount,
    cases: cases.length,
    train,
    test,
    avgTurns: +(cases.reduce((sum, c) => sum + c.turns, 0) / (cases.length || 1)).toFixed(2),
    builtAt: new Date().toISOString(),
  };
  fs.writeFileSync(outFile.replace('.jsonl', '_stats.json'), JSON.stringify(stats, null, 2));

  logger.info(`\nBuilt ${cases.length.toLocaleString()} cases (train: ${train}, test: ${test})`);
  logger.info(`Saved to ${outFile}`);
}

main().catch((err) => {
  logger.error(err);
  process.exit(1);
});
