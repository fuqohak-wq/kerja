import { handleTelegramWebhook } from '../../server/telegram.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Metode tidak diizinkan.' });
  }
  return handleTelegramWebhook(req, res);
}
