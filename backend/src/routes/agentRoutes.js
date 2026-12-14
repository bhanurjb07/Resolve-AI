import { Router } from 'express';
import { runAgent } from '../services/agent.js';
import { pool } from '../db/pool.js';

const router = Router();

router.post('/run', async (req, res, next) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!message) return res.status(400).json({ error: 'message is required' });
  if (message.length > 1000) return res.status(400).json({ error: 'message must be 1000 characters or less' });

  try {
    const result = await runAgent(message);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/runs', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, message, intent, action, reason, draft_reply, created_at
         FROM agent_runs ORDER BY id DESC LIMIT 20`,
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

export default router;
