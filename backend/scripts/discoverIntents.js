import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {config} from '../src/config.js';
import {loadCases} from '../src/utils/dataFiles.js';
import {generateJson, Type} from '../src/services/gemini.js';
import logger from '../src/utils/loggers.js';

const sizeArg = process.argv.indexOf('--size');
const size = sizeArg > -1 ? Number(process.argv[sizeArg + 1]) : 300;

const schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      key: {type: Type.STRING},
      description: {type: Type.STRING},
      estimatedShare: {type: Type.NUMBER, description: 'Share of the sample, 0 to 1'},
      exampleIndexes: {type: Type.ARRAY, items: {type: Type.INTEGER}},
    },
    required: ['key', 'description', 'estimatedShare', 'exampleIndexes'],
  },
};

async function main() {
  const sample = loadCases({split: 'train'})
    .sort((a, b) =>
      crypto
        .createHash('md5')
        .update(`discover${a.tweetId}`)
        .digest('hex')
        .localeCompare(crypto.createHash('md5').update(`discover${b.tweetId}`).digest('hex')),
    )
    .slice(0, size);

  const prompt = `Below are ${sample.length} real tweets sent to ${config.brand} (Spotify customer support).
Group them into 6 to 10 customer-support intents that a support team could route on.
Intents must be mutually exclusive and cover almost everything. Use snake_case keys.
For each intent give a description, the estimated share of the sample and up to 3 example indexes.

${sample.map((c, i) => `${i}. ${c.customerText}`).join('\n')}`;

  const intents = await generateJson({prompt, schema, temperature: 0.2});
  const result = intents.map((intent) => ({
    ...intent,
    examples: intent.exampleIndexes.map((i) => sample[i]?.customerText).filter(Boolean),
  }));

  console.table(result.map(({key, estimatedShare}) => ({key, share: estimatedShare})));
  const outFile = path.join(config.processedDir, 'intent_discovery.json');
  fs.writeFileSync(outFile, JSON.stringify({sampleSize: sample.length, intents: result}, null, 2));
  logger.info(`Saved to ${outFile}`);
}

main().catch((err) => {
  logger.error(err.message);
  process.exit(1);
});
