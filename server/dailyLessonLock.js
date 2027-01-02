import fs from 'fs';

// Shared daily lesson lock (Asia/Jakarta date-keyed) so every device & Telegram
// sees the exact same lesson content throughout a single day.

const DAILY_LESSON_CACHE_FILE = '/tmp/inggrisku_daily_lessons.json';
const dailyLessonStore = new Map();
let diskLoaded = false;

function loadDailyLessonsFromDisk() {
  if (diskLoaded) return;
  diskLoaded = true;
  try {
    if (!fs.existsSync(DAILY_LESSON_CACHE_FILE)) return;
    const raw = fs.readFileSync(DAILY_LESSON_CACHE_FILE, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    const todayKey = getJakartaDateKey();
    for (const [k, v] of Object.entries(parsed)) {
      if (k.startsWith(`${todayKey}:`) && v && typeof v === 'object') {
        dailyLessonStore.set(k, v);
      }
    }
  } catch {
    // Ignore disk read errors in read-only or ephemeral environments
  }
}

function saveDailyLessonsToDisk(activeDateKey) {
  try {
    const obj = {};
    for (const [k, v] of dailyLessonStore.entries()) {
      if (k.startsWith(`${activeDateKey}:`)) {
        obj[k] = v;
      }
    }
    fs.writeFileSync(DAILY_LESSON_CACHE_FILE, JSON.stringify(obj), 'utf8');
  } catch {
    // Ignore disk write errors
  }
}

export function getJakartaDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

export function getJakartaTimeHHMM(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(date);
}

function buildKey(skill, dateKey = getJakartaDateKey(), variant = 'default') {
  return `${dateKey}:${String(skill || '').toLowerCase()}:${String(variant || 'default').toLowerCase()}`;
}

export function getCachedDailyLesson(skill, dateKey = getJakartaDateKey(), variant = 'default') {
  loadDailyLessonsFromDisk();
  const key = buildKey(skill, dateKey, variant);
  return dailyLessonStore.get(key) || null;
}

export function setCachedDailyLesson(skill, payload, dateKey = getJakartaDateKey(), variant = 'default') {
  if (!payload || typeof payload !== 'object') return;
  loadDailyLessonsFromDisk();
  // Prune stale days automatically so memory stays tiny
  for (const existingKey of dailyLessonStore.keys()) {
    if (!existingKey.startsWith(`${dateKey}:`)) {
      dailyLessonStore.delete(existingKey);
    }
  }
  const key = buildKey(skill, dateKey, variant);
  dailyLessonStore.set(key, payload);
  saveDailyLessonsToDisk(dateKey);
}

export function getAllCachedDailyLessons(dateKey = getJakartaDateKey()) {
  loadDailyLessonsFromDisk();
  const out = {};
  const prefix = `${dateKey}:`;
  for (const [k, v] of dailyLessonStore.entries()) {
    if (!k.startsWith(prefix) || !v || typeof v !== 'object') continue;
    const parts = k.slice(prefix.length).split(':');
    const skill = parts[0];
    const variant = parts[1] || 'default';
    if (skill && variant === 'default') {
      out[skill] = v;
    }
  }
  return out;
}

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || 'inggrisku');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seedStr) {
  let a = hashSeed(seedStr) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle(arr, rng) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function buildBalancedSlots(count, optionCount, rng) {
  if (optionCount <= 1) return Array(count).fill(0);
  const slots = [];
  let offset = Math.floor(rng() * optionCount);
  while (slots.length < count) {
    const batch = deterministicShuffle(
      Array.from({ length: optionCount }, (_, i) => (i + offset) % optionCount),
      rng
    );
    // Avoid placing the exact same letter consecutively across batch boundaries when possible
    if (slots.length > 0 && batch.length > 1 && batch[0] === slots[slots.length - 1]) {
      [batch[0], batch[1]] = [batch[1], batch[0]];
    }
    slots.push(...batch);
    offset = (offset + 1) % optionCount;
  }
  return slots.slice(0, count);
}

/**
 * Deterministically balances quiz items ({ options: string[], answer: string })
 * so correct answers are evenly spread across A, B, C, and D (never all B or all A),
 * while remaining identical across all devices for the same seedKey (e.g. Jakarta date).
 */
export function balanceQuizItems(items, seedKey = getJakartaDateKey()) {
  if (!Array.isArray(items) || items.length === 0) return items;
  const rng = createRng(`quiz:${seedKey}`);
  const firstLen = Array.isArray(items[0]?.options) ? items[0].options.length : 4;
  const targetSlots = buildBalancedSlots(items.length, Math.max(2, firstLen), rng);

  return items.map((item, idx) => {
    if (!item || !Array.isArray(item.options) || item.options.length < 2) return item;
    const opts = item.options.map((o) => String(o ?? ''));
    const rawAnswer = String(item.answer ?? '');
    let correctIdx = opts.findIndex((o) => o === rawAnswer);
    if (correctIdx === -1) {
      const normalized = rawAnswer.trim().toLowerCase();
      correctIdx = opts.findIndex((o) => o.trim().toLowerCase() === normalized);
    }
    if (correctIdx === -1) return item;

    const correctText = opts[correctIdx];
    const distractors = deterministicShuffle(
      opts.filter((_, i) => i !== correctIdx),
      rng
    );
    const targetPos = targetSlots[idx] % opts.length;
    const reordered = [...distractors];
    reordered.splice(targetPos, 0, correctText);

    return {
      ...item,
      options: reordered,
      answer: correctText
    };
  });
}

/**
 * Deterministically balances Telegram quiz items ({ options: string[], answerIndex: number })
 * across A, B, C, and D.
 */
export function balanceAnswerIndexQuiz(items, seedKey = getJakartaDateKey()) {
  if (!Array.isArray(items) || items.length === 0) return items;
  const rng = createRng(`tgquiz:${seedKey}`);
  const firstLen = Array.isArray(items[0]?.options) ? items[0].options.length : 4;
  const targetSlots = buildBalancedSlots(items.length, Math.max(2, firstLen), rng);

  return items.map((item, idx) => {
    if (!item || !Array.isArray(item.options) || item.options.length < 2) return item;
    const opts = item.options.map((o) => String(o ?? ''));
    const origIdx = Number(item.answerIndex);
    if (!Number.isInteger(origIdx) || origIdx < 0 || origIdx >= opts.length) return item;

    const correctText = opts[origIdx];
    const distractors = deterministicShuffle(
      opts.filter((_, i) => i !== origIdx),
      rng
    );
    const targetPos = targetSlots[idx] % opts.length;
    const reordered = [...distractors];
    reordered.splice(targetPos, 0, correctText);

    return {
      ...item,
      options: reordered,
      answerIndex: targetPos
    };
  });
}

const INDONESIAN_STRONG_START_RE = /^\s*(siapakah|siapa|apakah|bagaimana|mengapa|kenapa|dimana|di mana|kapan|berapa|manakah|sebutkan|jelaskan|pilihlah|tuliskan)\b/i;
const INDONESIAN_WORD_RE = /\b(siapakah|siapa|apakah|bagaimana|mengapa|kenapa|dimana|kapan|berapa|manakah|yang|dari|dalam|adalah|merupakan|tidak|bukan|dengan|untuk|pada|mendirikan|sebutkan|jelaskan|pilihlah|tersebut|karena|berikut|jawaban|percakapan|kalimat|antara|di atas|kota|berarti|menjelaskan|menjawab|meminta|lebih sedikit)\b/gi;

function textLooksIndonesian(value) {
  const s = String(value || '').trim();
  if (!s) return false;
  if (INDONESIAN_STRONG_START_RE.test(s)) return true;
  const matches = s.match(INDONESIAN_WORD_RE);
  return Array.isArray(matches) && matches.length >= 2;
}

/**
 * Returns true if a listening pack (web `items` or Telegram `quizzes`/`questions`)
 * contains Indonesian text in the English test fields (`transcript`, `question`, `options`, `answer`).
 * Note: `explanation` is intentionally allowed in Bahasa Indonesia so learners understand corrections clearly.
 */
export function hasIndonesianListeningLeak(payload) {
  if (!payload || typeof payload !== 'object') return false;
  if (payload.lang && String(payload.lang).toLowerCase() !== 'en') return false;
  if (textLooksIndonesian(payload.transcript)) return true;
  const list = Array.isArray(payload.items)
    ? payload.items
    : Array.isArray(payload.quizzes)
      ? payload.quizzes
      : Array.isArray(payload.questions)
        ? payload.questions
        : [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    if (
      textLooksIndonesian(item.transcript) ||
      textLooksIndonesian(item.question) ||
      textLooksIndonesian(item.answer)
    ) {
      return true;
    }
    if (Array.isArray(item.options) && item.options.some((opt) => textLooksIndonesian(opt))) {
      return true;
    }
  }
  return false;
}

