import { generateTextWithGemini } from '../gemini.js';

export const FALLBACK_QUOTES = [
  'Sedikit demi sedikit setiap hari jauh lebih kuat daripada belajar keras hanya sesekali. 5 menit hari ini adalah kemenangan besar!',
  'Jangan takut salah grammar saat berbicara. Setiap kalimat yang berani kamu ucapkan membawa lidahmu selangkah lebih fasih!',
  'Konsistensi mengalahkan bakat. 2 menit di tablet, 4 menit di HP, 5 menit di laptop — semua itu dihitung dan membangun kebiasaan emas!',
  'Bahasa Inggris bukan hafalan, melainkan kebiasaan. Buka mulutmu hari ini, walau hanya 3 kalimat!',
  'Man jadda wa jada — siapa yang bersungguh-sungguh pasti berhasil. Yuk selesaikan misi harianmu hari ini!',
  'Penutur asli pun dulu pernah gagap. Terus latih telinga dan lisanmu setiap hari, hasilnya akan mengejutkanmu sendiri.',
  'Belajar bahasa Inggris hari ini adalah hadiah terbaik untuk dirimu 6 bulan ke depan.'
];

const dailyQuoteCache = new Map();
const AI_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const FALLBACK_CACHE_TTL_MS = 10 * 60 * 1000;

export function pickFallbackQuote(dateKey = '') {
  const seed = String(dateKey || new Date().toISOString().slice(0, 10))
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return FALLBACK_QUOTES[seed % FALLBACK_QUOTES.length];
}

function sanitizeLevel(level) {
  return ['A1', 'A2', 'B1', 'B2', 'C1'].includes(String(level || '').toUpperCase())
    ? String(level).toUpperCase()
    : 'B1';
}

export async function getDailyMotivation({ level = 'B1', refresh = false } = {}) {
  const today = new Date().toISOString().slice(0, 10);
  const cleanLevel = sanitizeLevel(level);
  const cacheKey = `${today}:${cleanLevel}`;

  if (!refresh && dailyQuoteCache.has(cacheKey)) {
    const entry = dailyQuoteCache.get(cacheKey);
    if (entry.expiresAt > Date.now()) {
      return entry.value;
    }
  }

  try {
    const prompt = refresh
      ? `Tulis 1 kutipan penyemangat harian (1-2 kalimat singkat, maks 220 karakter) agar rajin latihan Bahasa Inggris setiap hari (level ${cleanLevel}). Boleh selipkan 1 frasa singkat Bahasa Inggris di dalam tanda kutip. Tanpa markdown, tanpa tanda kutip pembungkus.`
      : `Buat 1 kalimat penyemangat belajar Bahasa Inggris untuk tanggal ${today} (maks 220 karakter, hangat, membumi, menyemangati konsistensi harian). Tanpa markdown.`;

    const text = await generateTextWithGemini({
      systemInstruction:
        'Kamu adalah mentor belajar Bahasa Inggris yang hangat, memotivasi, dan singkat untuk pelajar Indonesia.',
      input: prompt,
      model: 'gemini-helium',
      thinkingLevel: 'minimal',
      timeoutMs: 9000,
      totalTimeoutMs: 10000
    });

    const cleaned = text.replace(/[*_`#]/g, '').trim();
    if (cleaned.length >= 15) {
      const result = { date: today, quote: cleaned.slice(0, 400), source: 'ai' };
      dailyQuoteCache.set(cacheKey, { value: result, expiresAt: Date.now() + AI_CACHE_TTL_MS });
      return result;
    }
  } catch (err) {
    // Gracefully fall back without noisy raw metadata dumps
    console.info('[Motivation] Using curated daily quote:', String(err?.message || err).slice(0, 100));
  }

  const fallbackQuote = refresh
    ? FALLBACK_QUOTES[Math.floor(Math.random() * FALLBACK_QUOTES.length)]
    : pickFallbackQuote(today);
  const result = { date: today, quote: fallbackQuote, source: 'fallback' };
  if (!refresh) {
    dailyQuoteCache.set(cacheKey, { value: result, expiresAt: Date.now() + FALLBACK_CACHE_TTL_MS });
  }
  return result;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Metode tidak diizinkan.' });
  }

  const refresh = req.query?.refresh === '1' || Boolean(req.body?.refresh);
  const level = req.query?.level || req.body?.level || 'B1';
  const result = await getDailyMotivation({ level, refresh });
  return res.status(200).json(result);
}
