import express from 'express';
import cors from 'cors';
import agentRoutes from './routes/agentRoutes.js';
import infoRoutes from './routes/infoRoutes.js';
import logger from './utils/loggers.js';

export const app = express();

app.use(cors());
app.use(express.json({ limit: '100kb' }));

app.use('/api/agent', agentRoutes);
app.use('/api', infoRoutes);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err, req, res, next) => {
  logger.error(err);
  res.status(500).json({ error: err.message || 'Something went wrong' });
});
