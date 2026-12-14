import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { buildReport, selectReviewItems, loadCases as loadEvalCases, HUMAN_FILE } from '../../eval/buildReport.js';
import { config } from '../config.js';
import { INTENTS } from '../intents.js';
import { pool } from '../db/pool.js';
import { casesFilePath, loadGoldSet, readJsonIfExists } from '../utils/dataFiles.js';

const router = Router();

router.get('/health', async (req, res) => {
  let database = false;
  let indexedCases = 0;
  try {
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM support_cases');
    database = true;
    indexedCases = rows[0].n;
  } catch {
  }
  res.json({ ok: true, brand: config.brand, database, indexedCases, geminiConfigured: Boolean(config.geminiApiKey) });
});

router.get('/samples', (req, res, next) => {
  try {
    const samples = loadGoldSet()
      .filter((_, i) => i % 6 === 0)
      .slice(0, 16)
      .map((s) => ({ tweetId: s.tweetId, text: s.customerText, goldIntent: s.goldIntent, goldAction: s.goldAction }));
    res.json(samples);
  } catch (err) {
    next(err);
  }
});

router.get('/stats', async (req, res, next) => {
  try {
    let intentDistribution = [];
    try {
      const { rows } = await pool.query(
        'SELECT intent, count(*)::int AS count FROM support_cases GROUP BY intent ORDER BY count DESC',
      );
      intentDistribution = rows;
    } catch {
    }

    res.json({
      brand: config.brand,
      intents: INTENTS,
      intentDistribution,
      brandAnalysis: readJsonIfExists(path.join(config.processedDir, 'brand_analysis.json')),
      caseStats: readJsonIfExists(casesFilePath().replace('.jsonl', '_stats.json')),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/eval/latest', (req, res) => {
  const report = readJsonIfExists(path.join(config.evalDir, 'results', 'latest.json'));
  if (!report) return res.status(404).json({ error: 'No evaluation report yet. Run "npm run eval".' });
  res.json(report);
});

router.get('/eval/review', (req, res) => {
  const items = selectReviewItems(loadEvalCases()).map(({ system, ...item }) => item);
  if (!items.length) return res.status(404).json({ error: 'No evaluation results yet. Run "npm run eval".' });
  const saved = readJsonIfExists(HUMAN_FILE);
  const ratings = (saved?.ratings || []).map(({ key, acceptable, hallucination, groundedness, matchesRealResolution }) => ({
    key, acceptable, hallucination, groundedness, matchesRealResolution,
  }));
  res.json({ items, rater: saved?.rater || '', ratings });
});

router.post('/eval/review', (req, res, next) => {
  try {
    const { rater, ratings } = req.body || {};
    if (!rater || !Array.isArray(ratings)) return res.status(400).json({ error: 'rater and ratings are required' });

    const byKey = new Map(selectReviewItems(loadEvalCases()).map((i) => [i.key, i]));
    const clean = ratings
      .filter((r) => byKey.has(r.key))
      .map((r) => ({
        key: r.key,
        tweetId: byKey.get(r.key).tweetId,
        system: byKey.get(r.key).system,
        acceptable: Boolean(r.acceptable),
        hallucination: Boolean(r.hallucination),
        groundedness: Math.min(5, Math.max(1, Number(r.groundedness) || 1)),
        matchesRealResolution: Math.min(5, Math.max(1, Number(r.matchesRealResolution) || 1)),
      }));

    fs.writeFileSync(HUMAN_FILE, JSON.stringify({ rater, ratedAt: new Date().toISOString(), ratings: clean }, null, 2));
    const report = buildReport();
    res.json({ saved: clean.length, judgeAgreement: report.judgeAgreement });
  } catch (err) {
    next(err);
  }
});

export default router;
