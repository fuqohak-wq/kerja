import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

import dailyHandler from './api/daily.js';
import evaluateHandler from './api/evaluate.js';
import grammarHandler from './api/grammar.js';
import listeningHandler from './api/listening.js';
import readingHandler from './api/reading.js';
import speakingHandler from './api/speaking.js';
import submitScoreHandler from './api/submit-score.js';
import vocabHandler from './api/vocab.js';
import writingHandler from './api/writing.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.use(express.json({ limit: '2mb' }));

function wrapHandler(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (err) {
      console.error(`[API Error] ${req.method} ${req.path}:`, err);
      if (!res.headersSent) {
        res.status(500).json({ error: err?.message || 'Internal server error' });
      }
    }
  };
}

// Mount existing /api/* serverless handlers
app.all('/api/daily', wrapHandler(dailyHandler));
app.all('/api/evaluate', wrapHandler(evaluateHandler));
app.all('/api/grammar', wrapHandler(grammarHandler));
app.all('/api/listening', wrapHandler(listeningHandler));
app.all('/api/reading', wrapHandler(readingHandler));
app.all('/api/speaking', wrapHandler(speakingHandler));
app.all('/api/submit-score', wrapHandler(submitScoreHandler));
app.all('/api/vocab', wrapHandler(vocabHandler));
app.all('/api/writing', wrapHandler(writingHandler));

// Serve only frontend static directories (avoid exposing api/, server.js, package.json)
app.use('/scripts', express.static(path.join(__dirname, 'scripts')));
app.use('/styles', express.static(path.join(__dirname, 'styles')));

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// SPA fallback for non-API GET routes
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API route not found' });
  }
  return res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Inggrisku server running at http://${HOST}:${PORT}`);
});
