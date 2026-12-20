import { handleTelegramStatus } from '../../server/telegram.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Metode tidak diizinkan.' });
  }
  return handleTelegramStatus(req, res);
}
