import {app} from './app.js';
import {config} from './config.js';
import logger from './utils/loggers.js';

app.listen(config.port, (err) => {
  if (err) {
    logger.error(`Could not start the API on port ${config.port}: ${err.message}`);
    if (err.code === 'EADDRINUSE')
      logger.error('Another process is using this port. Stop it or set PORT in backend/.env.');
    process.exit(1);
  }
  logger.info(`Resolve AI Support Agent API running on http://localhost:${config.port}`);
  logger.info(
    `Brand: ${config.brand} | Gemini key set: ${Boolean(config.geminiApiKey)} | chat model: ${config.chatModel}`,
  );
});
