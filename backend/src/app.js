import express from 'express';
import cors from 'cors';
import {config} from './config.js';
import agentRoutes from './routes/agentRoutes.js';
import infoRoutes from './routes/infoRoutes.js';
import {rateLimit} from './utils/rateLimit.js';
import logger from './utils/loggers.js';

export const app = express();

app.use(cors({origin: config.corsOrigins}));
app.use(express.json({limit: '100kb'}));

// Each agent run costs Gemini quota, so cap how often one client can trigger it.
app.use('/api/agent/run', rateLimit({windowMs: 60_000, max: config.runsPerMinute}));

app.use('/api/agent', agentRoutes);
app.use('/api', infoRoutes);

app.use((req, res) => res.status(404).json({error: 'Not found'}));

app.use((err, req, res, next) => {
  logger.error(err);
  if (res.headersSent) return next(err);

  // Body-parser problems (bad JSON, payload too large) are the client's fault.
  const isBodyError = typeof err.type === 'string' && err.type.startsWith('entity.');
  const status = isBodyError ? err.status : 500;
  // Only messages we wrote ourselves (err.expose) are safe to show; anything else may leak internals.
  const message = isBodyError || err.expose ? err.message : 'Something went wrong';
  res.status(status).json({error: message});
});
