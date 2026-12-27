import fs from 'fs';
import { generateTextWithGemini } from '../gemini.js';
import { getJakartaDateKey, getJakartaTimeHHMM } from '../dailyLessonLock.js';

const HISTORY_FILE = '/tmp/inggrisku_motivation_history.json';
const MAX_HISTORY = 24;

export const FALLBACK_QUOTES = [
  'Sedikit demi sedikit setiap hari jauh lebih kuat daripada belajar keras hanya sesekali. 5 menit hari ini adalah kemenangan besar!',
  'Jangan takut salah grammar saat berbicara. Setiap kalimat yang berani kamu ucapkan membawa lidahmu selangkah lebih fasih!',
  'Konsistensi mengalahkan bakat. 2 menit di tablet, 4 menit di HP, 5 menit di laptop — semua itu dihitung dan membangun kebiasaan emas!',
  'Bahasa Inggris bukan hafalan, melainkan kebiasaan. Buka mulutmu hari ini, walau hanya 3 kalimat!',
  'Man jadda wa jada — siapa yang bersungguh-sungguh pasti berhasil. Yuk selesaikan misi harianmu hari ini!',
  'Penutur asli pun dulu pernah gagap. Terus latih telinga dan lisanmu setiap hari, hasilnya akan mengejutkanmu sendiri.',
  'Belajar bahasa Inggris hari ini adalah hadiah terbaik untuk dirimu 6 bulan ke depan.',
  'Satu paragraf reading atau 5 kosakata baru hari ini sudah cukup membuat otakmu lebih tajam dari kemarin. Keep going!',
  'Ilmu itu seperti cahaya; semakin sering dipakai, semakin terang. Luangkan 5 menit untuk menyalakan Bahasa Inggrismu sekarang!',
  'Tidak perlu menunggu waktu luang yang sempurna. Selipkan 1 latihan singkat di sela aktivitasmu — "Progress beats perfection."',
  'Setiap kata baru yang kamu kuasai hari ini adalah satu pintu kesempatan baru di masa depan. Ayo buka satu pintu lagi!',
  'Rasa malas itu hanya bertahan 2 menit pertama. Begitu kamu mulai soal nomor 1, semangat akan menyusul sendiri.',
  'Dosen dan pembelajar hebat tidak lahir dari kecepatan, melainkan dari ketekunan yang tenang setiap hari.',
  'Satu jam dari sekarang kamu akan bersyukur karena memilih latihan 5 menit daripada menundanya lagi.',
  'Bahasa adalah jembatan menuju ilmu dunia. Semakin rutin kamu melatihnya, semakin luas cakrawala yang bisa kamu jangkau.',
  'Hari yang sibuk tetap bisa jadi hari yang produktif. Ambil 1 kuis paling ringan dulu agar rantai kebiasaanmu tidak putus!',
  'Jangan membandingkan langkah pertamamu dengan langkah ke-1000 orang lain. Bandingkan saja dengan dirimu kemarin.',
  'Kepercayaan diri berbicara Bahasa Inggris tidak datang sebelum kamu berlatih — ia lahir justru dari keberanianmu mencoba.',
  'Bismillah, niatkan belajar hari ini untuk manfaat yang lebih luas. "Small daily steps create big results."',
  'Satu soal grammar hari ini memperbaiki puluhan kalimatmu di masa depan. Yuk asah sebentar saja!',
  'Telinga yang terbiasa mendengar Bahasa Inggris akan otomatis memahami lebih cepat. Sudah latihan listening hari ini?',
  'Kalau hari ini terasa berat, cukup lakukan versi paling kecilnya. Yang penting hadir, bukan sempurna.',
  'Kebiasaan kecil yang dijaga terus-menerus jauh lebih dahsyat daripada niat besar yang hanya berhenti di kepala.',
  'Masa depanmu tidak dibentuk oleh apa yang kamu rencanakan bulan depan, tapi oleh apa yang kamu latih jam ini.',
  'Setiap kali kamu berani menulis atau bicara dalam Bahasa Inggris, kamu sedang melatih otakmu berpikir global.',
  'Jangan biarkan target harianmu lewat begitu saja — bahkan 3 menit saja sudah menjaga api semangat tetap menyala!',
  'Kesalahan bukan tanda kamu tidak mampu, justru bukti nyata bahwa kamu sedang bertumbuh. Terus maju!',
  'Bayangkan betapa bangganya dirimu nanti saat berdiskusi atau mengajar dalam Bahasa Inggris dengan lancar dan tenang.',
  'Fokus pada satu tugas kecil yang tersisa sekarang. Setelah itu rasakan leganya karena satu centang hijau bertambah!',
  'Pengetahuan bertambah saat kita tidak berhenti. Yuk tuntaskan satu sesi singkat sekarang — "You have got this!"'
];

const MOTIVATION_ANGLES = [
  'kekuatan kebiasaan 5 menit yang konsisten setiap hari',
  'keberanian mencoba berbicara walau belum sempurna',
  'rasa bangga dari versi dirimu 6 bulan lagi',
  'semangat menuntut ilmu yang membawa manfaat luas dan keberkahan',
  'mengalahkan rasa malas 2 menit pertama di sela kesibukan',
  'analogi tetes air atau batu bata yang disusun pelan tapi pasti',
  'menambah kepercayaan diri dalam komunikasi akademik maupun harian',
  'menjaga rantai konsistensi agar progres tidak terputus hari ini',
  'keunggulan kecil yang terakumulasi diam-diam setiap jam',
  'fokus menyelesaikan 1 langkah paling ringan terlebih dahulu'
];

const dailyQuoteCache = new Map();
const AI_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const FALLBACK_CACHE_TTL_MS = 10 * 60 * 1000;

let historyLoaded = false;
let recentQuotes = [];

function normalizeQuote(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadHistory() {
  if (historyLoaded) return;
  historyLoaded = true;
  try {
    if (!fs.existsSync(HISTORY_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
    if (Array.isArray(raw)) {
      recentQuotes = raw.filter((q) => typeof q === 'string' && q.trim()).slice(-MAX_HISTORY);
    }
  } catch {
    recentQuotes = [];
  }
}

function recordQuote(quote) {
  if (!quote) return;
  loadHistory();
  const norm = normalizeQuote(quote);
  recentQuotes = recentQuotes.filter((q) => normalizeQuote(q) !== norm);
  recentQuotes.push(String(quote).trim());
  if (recentQuotes.length > MAX_HISTORY) {
    recentQuotes = recentQuotes.slice(-MAX_HISTORY);
  }
  try {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(recentQuotes), 'utf8');
  } catch {
    // Ignore disk write issues on read-only environments
  }
}

export function getRecentQuotes() {
  loadHistory();
  return [...recentQuotes];
}

function hashSeed(input) {
  let h = 2166136261 >>> 0;
  const s = String(input || 'inggrisku');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getTimeContext(hour) {
  if (!Number.isFinite(hour)) return 'sepanjang hari';
  if (hour >= 4 && hour < 11) return `pagi hari (sekitar jam ${String(hour).padStart(2, '0')}.00 WIB)`;
  if (hour >= 11 && hour < 15) return `siang hari (sekitar jam ${String(hour).padStart(2, '0')}.00 WIB)`;
  if (hour >= 15 && hour < 19) return `sore hari (sekitar jam ${String(hour).padStart(2, '0')}.00 WIB)`;
  return `malam hari (sekitar jam ${String(hour).padStart(2, '0')}.00 WIB)`;
}

function isQuoteExcluded(quote, excludedNormSet) {
  const norm = normalizeQuote(quote);
  if (!norm) return true;
  if (excludedNormSet.has(norm)) return true;
  return false;
}

export function pickFallbackQuote(dateKey = '', exclude = [], seedExtra = '') {
  loadHistory();
  const cleanDate = dateKey || getJakartaDateKey();
  const excludedNormSet = new Set(
    [...recentQuotes, ...(Array.isArray(exclude) ? exclude : [])].map(normalizeQuote)
  );
  const startIdx = hashSeed(`${cleanDate}:${seedExtra}`) % FALLBACK_QUOTES.length;

  for (let offset = 0; offset < FALLBACK_QUOTES.length; offset++) {
    const candidate = FALLBACK_QUOTES[(startIdx + offset) % FALLBACK_QUOTES.length];
    if (!isQuoteExcluded(candidate, excludedNormSet)) {
      return candidate;
    }
  }

  // If entire pool has been cycled, pick deterministically by date+extra and rotate away from the very last one
  const lastNorm = normalizeQuote(recentQuotes[recentQuotes.length - 1] || '');
  const fallback = FALLBACK_QUOTES[startIdx];
  if (normalizeQuote(fallback) === lastNorm) {
    return FALLBACK_QUOTES[(startIdx + 1) % FALLBACK_QUOTES.length];
  }
  return fallback;
}

function sanitizeLevel(level) {
  return ['A1', 'A2', 'B1', 'B2', 'C1'].includes(String(level || '').toUpperCase())
    ? String(level).toUpperCase()
    : 'B1';
}

export async function getDailyMotivation({
  level = 'B1',
  refresh = false,
  hour = null,
  exclude = [],
  remainingSkills = [],
  completedCount = null,
  totalSkills = 6
} = {}) {
  loadHistory();
  const today = getJakartaDateKey();
  const cleanLevel = sanitizeLevel(level);
  const hasHour = Number.isInteger(hour) && hour >= 0 && hour <= 23;
  const cacheKey = `${today}:${cleanLevel}`;
  const bypassCache = Boolean(refresh || hasHour || (Array.isArray(exclude) && exclude.length > 0));

  if (!bypassCache && dailyQuoteCache.has(cacheKey)) {
    const entry = dailyQuoteCache.get(cacheKey);
    if (entry.expiresAt > Date.now()) {
      return entry.value;
    }
  }

  const combinedExclude = [...new Set([...recentQuotes.slice(-10), ...(Array.isArray(exclude) ? exclude : [])])]
    .filter(Boolean)
    .slice(-10);
  const excludedNormSet = new Set(combinedExclude.map(normalizeQuote));

  const currentHour = hasHour ? hour : Number(getJakartaTimeHHMM().slice(0, 2));
  const timeCtx = getTimeContext(currentHour);
  const angleSeed = hashSeed(`${today}:${currentHour}:${Date.now() % 1009}:${combinedExclude.length}`);
  const angle = MOTIVATION_ANGLES[angleSeed % MOTIVATION_ANGLES.length];

  const progressNote =
    Array.isArray(remainingSkills) && remainingSkills.length > 0
      ? `Sisa tugas hari ini: ${remainingSkills.join(', ')}${Number.isFinite(completedCount) ? ` (sudah selesai ${completedCount}/${totalSkills})` : ''}.`
      : '';

  const avoidSnippet =
    combinedExclude.length > 0
      ? `JANGAN ulangi atau memparafrase kalimat ini:\n${combinedExclude.slice(-5).map((q) => `- "${q.slice(0, 90)}"`).join('\n')}`
      : '';

  try {
    const prompt = [
      `Buat 1 pesan penyemangat belajar Bahasa Inggris yang SEGAR dan UNIK untuk ${timeCtx}, tanggal ${today} (level ${cleanLevel}).`,
      `Sudut pandang utama: ${angle}.`,
      progressNote,
      'Panjang 1–2 kalimat singkat (maks 230 karakter), hangat, alami, membumi, dan bikin langsung ingin latihan sekarang. Boleh selipkan 1 frasa singkat Bahasa Inggris dalam tanda kutip. Tanpa markdown, tanpa tanda kutip pembungkus di awal/akhir.',
      avoidSnippet,
      `Kode variasi: #${today}-${currentHour}-${Date.now() % 9973}`
    ]
      .filter(Boolean)
      .join('\n');

    const text = await generateTextWithGemini({
      systemInstruction:
        'Kamu adalah mentor dan sahabat belajar Bahasa Inggris yang hangat, cerdas, variatif, dan tidak pernah mengulang kalimat yang sama untuk dosen/pelajar Indonesia.',
      input: prompt,
      model: 'gemini-helium',
      thinkingLevel: 'minimal',
      timeoutMs: 9000,
      totalTimeoutMs: 10000
    });

    const cleaned = String(text || '')
      .replace(/[*_`#]/g, '')
      .replace(/^["'“”]+|["'“”]+$/g, '')
      .trim();

    if (cleaned.length >= 18 && !isQuoteExcluded(cleaned, excludedNormSet)) {
      const result = { date: today, hour: currentHour, quote: cleaned.slice(0, 400), source: 'ai' };
      recordQuote(result.quote);
      if (!bypassCache) {
        dailyQuoteCache.set(cacheKey, { value: result, expiresAt: Date.now() + AI_CACHE_TTL_MS });
      }
      return result;
    }
  } catch (err) {
    console.info('[Motivation] Using curated non-repeating quote:', String(err?.message || err).slice(0, 100));
  }

  const seedExtra = bypassCache ? `${currentHour}:${Math.floor(Date.now() / 1000) % 997}:${combinedExclude.length}` : 'daily';
  const fallbackQuote = pickFallbackQuote(today, combinedExclude, seedExtra);
  recordQuote(fallbackQuote);
  const result = { date: today, hour: currentHour, quote: fallbackQuote, source: 'fallback' };
  if (!bypassCache) {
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
  const rawHour = req.query?.hour ?? req.body?.hour;
  const hour = rawHour !== undefined && rawHour !== '' && Number.isInteger(Number(rawHour)) ? Number(rawHour) : null;
  const result = await getDailyMotivation({ level, refresh, hour });
  return res.status(200).json(result);
}
