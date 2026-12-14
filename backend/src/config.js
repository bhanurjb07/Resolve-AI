import path from 'path';
import {fileURLToPath} from 'url';
import dotenv from 'dotenv';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rootDir = path.resolve(backendDir, '..');

dotenv.config({ path: path.join(backendDir, '.env'),quiet: true});

const num=(value, fallback)=>(value===undefined || value=== '' ? fallback : Number(value));

export const config={
  port: num(process.env.PORT, 4000),

  //Brand we build the agent for (see scripts/analyzeBrands.js for why)
  brand: process.env.BRAND || 'SpotifyCares',

  //Data
  datasetPath: process.env.DATASET_PATH || path.join(rootDir, 'data', 'twcs', 'twcs.csv'),
  samplePath: path.join(rootDir, 'data', 'sample.csv'),
  processedDir: path.join(rootDir, 'data', 'processed'),
  evalDir: path.join(backendDir, 'eval'),

  //Database
  databaseUrl: process.env.DATABASE_URL || 'postgres://bhanupratap:bhanu123@localhost:5433/resolve_support',

  //Gemini api
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  chatModel: process.env.GEMINI_CHAT_MODEL || 'gemini-3.6-flash',
  judgeModel: process.env.GEMINI_JUDGE_MODEL || process.env.GEMINI_CHAT_MODEL || 'gemini-3.6-flash',
  embeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
  embeddingDim: 768,
  requestsPerMinute: num(process.env.GEMINI_RPM, 60),

  //Retrieval + decision thresholds. MIN_SIMILARITY was calibrated on TRAIN data only
  //(scripts/calibrateThreshold.js): below ~0.84 the nearest past case shares the intent < 50% of the time.
  topK: num(process.env.TOP_K, 5),
  minSimilarity: num(process.env.MIN_SIMILARITY, 0.86),
  minSupportingCases: num(process.env.MIN_SUPPORTING_CASES, 2),
  minIntentConfidence: num(process.env.MIN_INTENT_CONFIDENCE, 0.6),
  minDraftConfidence: num(process.env.MIN_DRAFT_CONFIDENCE, 0.6),
};
