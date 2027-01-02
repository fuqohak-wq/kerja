import dailyHandler from '../server/handlers/daily.js';
import evaluateHandler from '../server/handlers/evaluate.js';
import grammarHandler, { normalizeGrammarLevel } from '../server/handlers/grammar.js';
import listeningHandler, { normalizeListeningLevel, resolveListeningTheme } from '../server/handlers/listening.js';
import motivationHandler from '../server/handlers/motivation.js';
import readingHandler, { normalizeReadingLevel } from '../server/handlers/reading.js';
import speakingHandler from '../server/handlers/speaking.js';
import submitScoreHandler from '../server/handlers/submit-score.js';
import vocabHandler, { normalizeVocabCategory, normalizeVocabLevel } from '../server/handlers/vocab.js';
import writingHandler from '../server/handlers/writing.js';
import {
  handleTelegramStatus,
  handleTelegramSync,
  handleTelegramPushProgress,
  handleTelegramSend,
  handleTelegramDetect,
  handleTelegramSetupWebhook,
  handleTelegramWebhook,
  handleTelegramCron,
  ensureDailyLessonLoadedFromCloud,
  persistDailyLessonToCloud,
  handleDailyLessonLookup,
  isValidDailyLesson
} from '../server/telegram.js';
import {
  getJakartaDateKey,
  getCachedDailyLesson,
  setCachedDailyLesson,
  hasIndonesianListeningLeak
} from '../server/dailyLessonLock.js';
import {
  normalizeLang,
  normalizeDialect,
  isCompareEnabled,
  buildDailyVariant,
  isDefaultEnglishRequest
} from '../server/langConfig.js';

const DAILY_LOCKED_SKILLS = new Set(['vocab', 'grammar', 'reading', 'listening']);

const ROUTES = {
  daily: { handler: dailyHandler },
  'daily-lesson': { handler: handleDailyLessonLookup, methods: ['GET'] },
  evaluate: { handler: evaluateHandler },
  grammar: { handler: grammarHandler },
  listening: { handler: listeningHandler },
  motivation: { handler: motivationHandler },
  reading: { handler: readingHandler },
  speaking: { handler: speakingHandler },
  'submit-score': { handler: submitScoreHandler },
  vocab: { handler: vocabHandler },
  writing: { handler: writingHandler },
  'telegram/status': { handler: handleTelegramStatus, methods: ['GET'] },
  'telegram/sync': { handler: handleTelegramSync, methods: ['GET'] },
  'telegram/push-progress': { handler: handleTelegramPushProgress, methods: ['POST'] },
  'telegram/send': { handler: handleTelegramSend, methods: ['POST'] },
  'telegram/detect': { handler: handleTelegramDetect, methods: ['POST'] },
  'telegram/setup-webhook': { handler: handleTelegramSetupWebhook, methods: ['POST'] },
  'telegram/webhook': { handler: handleTelegramWebhook, methods: ['POST'] },
  'telegram/cron': { handler: handleTelegramCron, methods: ['GET', 'POST'] }
};

function enhanceResponse(res) {
  if (typeof res.status !== 'function') {
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
  }
  if (typeof res.json !== 'function') {
    res.json = (data) => {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify(data));
      return res;
    };
  }
  if (typeof res.send !== 'function') {
    res.send = (body) => {
      if (Buffer.isBuffer(body) || body instanceof Uint8Array) {
        if (!res.headersSent) {
          res.setHeader('Content-Length', String(body.byteLength));
        }
        res.end(body);
      } else if (body && typeof body === 'object') {
        if (!res.headersSent) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
        }
        res.end(JSON.stringify(body));
      } else {
        res.end(body ?? '');
      }
      return res;
    };
  }
  return res;
}

function normalizeRouteKey(raw) {
  if (!raw) return '';
  let str = Array.isArray(raw) ? raw.join('/') : String(raw);
  try {
    str = decodeURIComponent(str);
  } catch {
    // ignore malformed URI component
  }
  return str.replace(/^\/+/, '').replace(/\/+$/, '').replace(/^api\/+/, '');
}

function ensureQuery(req) {
  const urlStr = req.originalUrl || req.url || '/';
  const parsed = new URL(urlStr, 'http://localhost');

  if (!req.query || typeof req.query !== 'object') {
    req.query = Object.fromEntries(parsed.searchParams.entries());
  }

  let routeKey = '';
  if (req.query.__path !== undefined) {
    routeKey = normalizeRouteKey(req.query.__path);
    delete req.query.__path;
  } else {
    routeKey = normalizeRouteKey(parsed.pathname);
  }

  return routeKey;
}

async function ensureBody(req) {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;

  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      const trimmed = req.body.trim();
      req.body = trimmed ? JSON.parse(trimmed) : {};
    }
    return;
  }

  const MAX_BYTES = 3 * 1024 * 1024;
  const chunks = [];
  let size = 0;

  await new Promise((resolve, reject) => {
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BYTES) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', resolve);
    req.on('error', reject);
  });

  if (chunks.length === 0) {
    req.body = {};
    return;
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  req.body = raw ? JSON.parse(raw) : {};
}

export default async function handler(req, res) {
  enhanceResponse(res);

  try {
    const routeKey = ensureQuery(req);
    const entry = ROUTES[routeKey];

    if (!entry) {
      return res.status(404).json({ error: 'API endpoint not found.' });
    }

    const method = (req.method || 'GET').toUpperCase();
    if (entry.methods && !entry.methods.includes(method)) {
      return res.status(405).json({ error: 'Metode tidak diizinkan.' });
    }

    try {
      await ensureBody(req);
    } catch (parseErr) {
      const status = parseErr?.statusCode || 400;
      return res.status(status).json({ error: status === 413 ? 'Ukuran data terlalu besar.' : 'Format JSON tidak valid.' });
    }

    // Serve identical daily lesson across Tablet, HP, Laptop, and Telegram once locked for today
    const vocabSpecialAction = routeKey === 'vocab' && Boolean(req.body?.action);
    const grammarSpecialAction = routeKey === 'grammar' && Boolean(req.body?.action);
    const listeningSpecialAction = routeKey === 'listening' && Boolean(req.body?.action);
    const isLeveledSkill = routeKey === 'grammar' || routeKey === 'reading' || routeKey === 'vocab' || routeKey === 'listening';
    const rawLevel = isLeveledSkill ? (req.body?.level || req.query?.level) : '';
    const rawCategory = routeKey === 'vocab' ? (req.body?.category || req.query?.category) : '';
    const rawTheme = routeKey === 'listening' ? (req.body?.themeId || req.body?.theme || req.query?.theme) : '';
    const getVariantKeyFromPayload = (payload) => {
      if (routeKey === 'grammar') return payload?.level ? normalizeGrammarLevel(payload.level) : '';
      if (routeKey === 'reading') return payload?.level ? normalizeReadingLevel(payload.level) : '';
      if (routeKey === 'vocab') {
        if (!payload?.category && !payload?.level) return '';
        return `${normalizeVocabCategory(payload.category)}:${normalizeVocabLevel(payload.level)}`;
      }
      if (routeKey === 'listening') {
        if (!payload?.level && !payload?.themeId && !payload?.theme) return '';
        const lv = normalizeListeningLevel(payload.level);
        const th = resolveListeningTheme(payload.themeId || payload.theme);
        return `${lv}:${th.id}`;
      }
      return 'default';
    };
    const levelVariant = routeKey === 'grammar'
      ? normalizeGrammarLevel(rawLevel)
      : routeKey === 'reading'
        ? normalizeReadingLevel(rawLevel)
        : routeKey === 'vocab'
          ? `${normalizeVocabCategory(rawCategory)}:${normalizeVocabLevel(rawLevel)}`
          : routeKey === 'listening'
            ? `${normalizeListeningLevel(rawLevel)}:${resolveListeningTheme(rawTheme).id}`
            : 'default';
    const isDailyLockedRoute =
      DAILY_LOCKED_SKILLS.has(routeKey) &&
      (method === 'POST' || method === 'GET') &&
      !vocabSpecialAction &&
      !grammarSpecialAction &&
      !listeningSpecialAction;

    if (vocabSpecialAction && ['getBank', 'syncBank', 'weeklyReview'].includes(req.body?.action)) {
      await ensureDailyLessonLoadedFromCloud('vocab', getJakartaDateKey()).catch(() => null);
    }

    if (listeningSpecialAction && req.body?.action === 'recordHistory') {
      await ensureDailyLessonLoadedFromCloud('listening', getJakartaDateKey()).catch(() => null);
      const originalJson = res.json.bind(res);
      res.json = (payload) => {
        const statusCode = res.statusCode || 200;
        if (statusCode >= 200 && statusCode < 300 && payload?.ok) {
          persistDailyLessonToCloud('listening', { ok: true }, getJakartaDateKey()).catch(() => {});
        }
        return originalJson(payload);
      };
    }

    if (grammarSpecialAction && ['markCompleted', 'toggleTopic', 'getRoadmap'].includes(req.body?.action)) {
      await ensureDailyLessonLoadedFromCloud('grammar', getJakartaDateKey()).catch(() => null);
      if (req.body?.action === 'markCompleted' || req.body?.action === 'toggleTopic') {
        const originalJson = res.json.bind(res);
        res.json = (payload) => {
          const statusCode = res.statusCode || 200;
          if (statusCode >= 200 && statusCode < 300 && payload?.ok) {
            persistDailyLessonToCloud('grammar', { ok: true }, getJakartaDateKey()).catch(() => {});
          }
          return originalJson(payload);
        };
      }
    }

    if (isDailyLockedRoute) {
      const todayKey = getJakartaDateKey();
      const reqLang = normalizeLang(req.body?.lang || req.query?.lang);
      const reqDialect = normalizeDialect(req.body?.dialect || req.query?.dialect);
      const reqCompare = isCompareEnabled(req.body?.compare ?? req.query?.compare);
      const isDefaultEn = isDefaultEnglishRequest({ lang: reqLang, compare: reqCompare });
      const langLockVariant = buildDailyVariant({ lang: reqLang, dialect: reqDialect, compare: reqCompare });
      const forceRefresh = Boolean(req.body?.forceRefresh);

      // Strict all-day lock for default English (syncs with Telegram cloud archive).
      // For Mandarin / Arab Suqiyyah / Comparative mode, cache under its own variant key
      // so English 'default' lock is NEVER overwritten and learners can switch dialects freely.
      if (!(forceRefresh && !isDefaultEn)) {
        let cached = getCachedDailyLesson(routeKey, todayKey, langLockVariant);
        if (!isValidDailyLesson(routeKey, cached) && isDefaultEn) {
          cached = await ensureDailyLessonLoadedFromCloud(routeKey, todayKey).catch(() => null);
        }
        if (isValidDailyLesson(routeKey, cached)) {
          const cachedVariant = getVariantKeyFromPayload(cached);
          if (isDefaultEn && isLeveledSkill && cachedVariant) {
            setCachedDailyLesson(routeKey, cached, todayKey, cachedVariant);
          }
          return res.status(200).json({ ...cached, dailyLocked: true, dailyDate: todayKey });
        }
      }

      const originalJson = res.json.bind(res);
      res.json = (payload) => {
        const statusCode = res.statusCode || 200;
        const badListening = isDefaultEn && routeKey === 'listening' && hasIndonesianListeningLeak(payload);
        if (
          statusCode >= 200 &&
          statusCode < 300 &&
          payload &&
          typeof payload === 'object' &&
          !payload.error &&
          !badListening &&
          isValidDailyLesson(routeKey, payload)
        ) {
          setCachedDailyLesson(routeKey, payload, todayKey, langLockVariant);
          if (isDefaultEn) {
            const savedVariant = getVariantKeyFromPayload(payload) || levelVariant;
            setCachedDailyLesson(routeKey, payload, todayKey, savedVariant);
            persistDailyLessonToCloud(routeKey, payload, todayKey).catch(() => {});
          }
          return originalJson({ ...payload, dailyLocked: true, dailyDate: todayKey });
        }
        return originalJson(payload);
      };
    }

    return await entry.handler(req, res);
  } catch (err) {
    console.error(`[API Error] ${req.method} ${req.originalUrl || req.url}:`, err);
    if (!res.headersSent) {
      return res.status(500).json({ error: err?.message || 'Internal server error' });
    }
  }
}
