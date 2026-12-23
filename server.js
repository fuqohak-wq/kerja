import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

import apiHandler from './api/index.js';
import { startTelegramScheduler } from './server/telegram.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.set('trust proxy', 1);
app.use(express.json({ limit: '3mb' }));

// Consolidated API & Telegram routes (matches Vercel single-function deployment)
app.all('/api/*', apiHandler);

// Expose only public Firebase client config
app.get('/firebase-applet-config.json', (_req, res) => {
  res.sendFile(path.join(__dirname, 'firebase-applet-config.json'));
});

const noCacheStatic = {
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  }
};

// Serve only frontend static directories (keep server/, api/, package.json unexposed)
app.use('/scripts', express.static(path.join(__dirname, 'scripts'), noCacheStatic));
app.use('/styles', express.static(path.join(__dirname, 'styles'), noCacheStatic));

app.get('/', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  res.sendFile(path.join(__dirname, 'index.html'));
});

// SPA fallback for non-API GET routes
app.get('*', (req, res) => {
  if (
    req.path.startsWith('/api/') ||
    req.path.startsWith('/server/') ||
    /\.(js|css|json|env|rules|md)$/i.test(req.path)
  ) {
    return res.status(404).json({ error: 'Not found' });
  }
  return res.sendFile(path.join(__dirname, 'index.html'));
});

startTelegramScheduler();

app.listen(PORT, HOST, () => {
  console.log(`Inggrisku server running at http://${HOST}:${PORT}`);
});
