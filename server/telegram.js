import crypto from 'crypto';
import fs from 'fs';
import { spawn } from 'child_process';
import { getDailyMotivation } from './handlers/motivation.js';
import { submitScoreToGoogleSheet } from './handlers/submit-score.js';
import vocabHandler, {
  VOCAB_CATEGORY_META,
  VOCAB_LEVEL_META,
  normalizeVocabCategory,
  normalizeVocabLevel
} from './handlers/vocab.js';
import readingHandler, { READING_LEVEL_META, normalizeReadingLevel } from './handlers/reading.js';
import grammarHandler, { GRAMMAR_LEVEL_META, normalizeGrammarLevel } from './handlers/grammar.js';
import listeningHandler, {
  LISTENING_LEVEL_META,
  LISTENING_THEMES,
  normalizeListeningLevel,
  resolveListeningTheme
} from './handlers/listening.js';
import writingHandler from './handlers/writing.js';
import {
  generateTextWithGemini,
  extractJsonFromText,
  transcribeAudioWithGemini,
  synthesizeSpeechWithGemini
} from './gemini.js';
import {
  getJakartaDateKey,
  getCachedDailyLesson,
  setCachedDailyLesson,
  getAllCachedDailyLessons,
  hasIndonesianListeningLeak
} from './dailyLessonLock.js';
import {
  getVocabBankList,
  getExcludedWordNames,
  mergeVocabEntries,
  recordVocabBatch,
  getVocabBankCount
} from './vocabBank.js';
import {
  getGrammarHistory,
  exportCompactGrammarHistory,
  applyCompactGrammarHistory,
  mergeGrammarHistory,
  recordGrammarTopic,
  toggleGrammarTopic,
  getTopicStatusList,
  getLearnedTopicsForLevel,
  pickNextGrammarTopic
} from './grammarHistory.js';
import {
  getListeningHistory,
  getListeningHistoryCount,
  mergeListeningHistory,
  recordListeningItems,
  exportCompactListeningHistory,
  applyCompactListeningHistory
} from './listeningHistory.js';

// Persistent + in-memory store for Telegram pairing, active quizzes, synced progress, and event ledger
// Keyed by normalized linkCode (e.g. "IG-AB12CD")
const TG_STATE_FILE = '/tmp/inggrisku_tg_state.json';
const TG_SKILLS = ['speaking', 'listening', 'reading', 'writing', 'vocab', 'grammar'];
const DAILY_LESSON_SKILLS = new Set(['vocab', 'reading', 'grammar', 'listening']);
const DEFAULT_TARGETS = {
  speaking: 20,
  listening: 20,
  reading: 15,
  writing: 15,
  vocab: 10,
  grammar: 10
};

const linksByCode = new Map();
const codeByChatId = new Map();
const eventsByChatId = new Map();
const pendingWritingByChatId = new Map();
const activeQuizByChatId = new Map();
const activeSpeakingByChatId = new Map();
const cloudMetaByChatId = new Map();
let tgStateLoaded = false;
let cachedBotInfo = null;
let cachedWebhookInfo = null;
let cachedWebhookInfoAt = 0;
let schedulerStarted = false;
// Anti-spam guard: dedup daily automatic messages & enforce minimum cooldown for points_notify
const autoSendLedger = new Map();
const POINTS_NOTIFY_COOLDOWN_MS = 30 * 60 * 1000; // min 30 min between any automatic points pushes
const SCOREBOARD_MARKER = '#SYNC:';
const SKILL_TO_CODE = {
  speaking: 's',
  listening: 'l',
  reading: 'r',
  writing: 'w',
  vocab: 'v',
  grammar: 'g'
};
const CODE_TO_SKILL = {
  s: 'speaking',
  l: 'listening',
  r: 'reading',
  w: 'writing',
  v: 'vocab',
  g: 'grammar'
};
const CLOUD_LOAD_TTL_MS = 2500;
const PUSH_CLOUD_LOAD_TTL_MS = 12000;
const QUIZ_TS_MOD = 100000;

function getAutoLedger(chatId, dateKey) {
  const key = `${chatId}:${dateKey}`;
  if (!autoSendLedger.has(key)) {
    autoSendLedger.set(key, {
      morningSent: false,
      reminder9amSent: false,
      lastHourlySlot: '',
      lastQuote: '',
      lastPointsNotifyAt: 0,
      lastNotifiedTotalPoints: 0
    });
    // Prune old entries so memory never grows unbounded
    if (autoSendLedger.size > 200) {
      const oldestKey = autoSendLedger.keys().next().value;
      autoSendLedger.delete(oldestKey);
    }
  }
  return autoSendLedger.get(key);
}

const SPEAKING_ROLES = [
  'Guru Bahasa Inggris',
  'Barista',
  'Teman',
  'Kasir',
  'Guru Agama',
  'Kitab Salaf'
];

function getBotToken() {
  return (process.env.TELEGRAM_BOT_TOKEN || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/^bot(?=\d+:)/i, '')
    .trim();
}

function isTokenFormatValid(token) {
  return /^\d+:[A-Za-z0-9_-]{20,}$/.test(token);
}

function getWebhookSecret() {
  return (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
}

function normalizeCode(code) {
  return String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\-]/g, '')
    .slice(0, 20);
}

function getJakartaNow() {
  const now = new Date();
  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const timeFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  return {
    dateKey: dateFmt.format(now),
    hhmm: timeFmt.format(now)
  };
}

function maskChatId(chatId) {
  const s = String(chatId || '');
  if (s.length <= 4) return s;
  return `***${s.slice(-4)}`;
}

function getBotIdFromToken() {
  const token = getBotToken();
  const match = token.match(/^(\d+):/);
  return match ? match[1] : '';
}

function getRawDefaultChatId() {
  return (process.env.TELEGRAM_DEFAULT_CHAT_ID || process.env.TELEGRAM_CHAT_ID || '').trim();
}

function isDefaultChatSameAsBot() {
  const raw = getRawDefaultChatId();
  const botId = getBotIdFromToken();
  return Boolean(raw && botId && raw === botId);
}

function getDefaultChatId() {
  const raw = getRawDefaultChatId();
  if (!raw || isDefaultChatSameAsBot()) return '';
  return raw;
}

function isRecentDateKey(key, todayKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(key || ''))) return false;
  const diffDays = (Date.parse(`${todayKey}T00:00:00Z`) - Date.parse(`${key}T00:00:00Z`)) / 86400000;
  return diffDays >= -1 && diffDays <= 3;
}

function ensureTelegramStateLoaded() {
  if (tgStateLoaded) return;
  tgStateLoaded = true;
  try {
    if (!fs.existsSync(TG_STATE_FILE)) return;
    const raw = fs.readFileSync(TG_STATE_FILE, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    const { dateKey: todayKey } = getJakartaNow();

    if (parsed.links && typeof parsed.links === 'object') {
      for (const [code, item] of Object.entries(parsed.links)) {
        const normCode = normalizeCode(code);
        if (!normCode || !item || typeof item !== 'object') continue;
        const eventsMap = new Map();
        if (item.eventsByDate && typeof item.eventsByDate === 'object') {
          for (const [dKey, list] of Object.entries(item.eventsByDate)) {
            if (isRecentDateKey(dKey, todayKey) && Array.isArray(list)) {
              eventsMap.set(dKey, list.slice(-50));
            }
          }
        }
        const record = {
          linkCode: normCode,
          chatId: String(item.chatId || ''),
          displayName: String(item.displayName || 'Pelajar').slice(0, 100),
          dailyTime: /^[0-2][0-9]:[0-5][0-9]$/.test(item.dailyTime || '') ? item.dailyTime : '07:00',
          autoSend: item.autoSend !== false,
          lastAutoSentDate: String(item.lastAutoSentDate || ''),
          lastReminder9amDate: String(item.lastReminder9amDate || ''),
          lastHourlySentSlot: String(item.lastHourlySentSlot || ''),
          latestSummary: item.latestSummary && typeof item.latestSummary === 'object' ? item.latestSummary : null,
          latestTargets: item.latestTargets && typeof item.latestTargets === 'object'
            ? { ...DEFAULT_TARGETS, ...item.latestTargets }
            : { ...DEFAULT_TARGETS },
          eventsByDate: eventsMap
        };
        linksByCode.set(normCode, record);
        if (record.chatId) {
          codeByChatId.set(record.chatId, normCode);
        }
      }
    }

    if (parsed.codeByChatId && typeof parsed.codeByChatId === 'object') {
      for (const [cid, code] of Object.entries(parsed.codeByChatId)) {
        const normCode = normalizeCode(code);
        if (cid && normCode && linksByCode.has(normCode)) {
          codeByChatId.set(String(cid), normCode);
        }
      }
    }

    if (parsed.eventsByChatId && typeof parsed.eventsByChatId === 'object') {
      for (const [cid, byDate] of Object.entries(parsed.eventsByChatId)) {
        if (!cid || !byDate || typeof byDate !== 'object') continue;
        const dateMap = new Map();
        for (const [dKey, list] of Object.entries(byDate)) {
          if (isRecentDateKey(dKey, todayKey) && Array.isArray(list)) {
            dateMap.set(dKey, list.slice(-60));
          }
        }
        if (dateMap.size > 0) eventsByChatId.set(String(cid), dateMap);
      }
    }
    if (parsed.activeQuizzes && typeof parsed.activeQuizzes === 'object') {
      for (const [cid, qSess] of Object.entries(parsed.activeQuizzes)) {
        if (cid && qSess && Array.isArray(qSess.quizzes) && qSess.quizzes.length > 0) {
          activeQuizByChatId.set(String(cid), qSess);
        }
      }
    }

    if (parsed.pendingWritings && typeof parsed.pendingWritings === 'object') {
      for (const [cid, wSess] of Object.entries(parsed.pendingWritings)) {
        if (cid && wSess && typeof wSess === 'object') {
          pendingWritingByChatId.set(String(cid), wSess);
        }
      }
    }

    if (parsed.cloudMeta && typeof parsed.cloudMeta === 'object') {
      for (const [cid, meta] of Object.entries(parsed.cloudMeta)) {
        if (cid && meta && typeof meta === 'object') {
          cloudMetaByChatId.set(String(cid), {
            scoreboardMsgId: Number(meta.scoreboardMsgId) || 0,
            archiveMsgId: Number(meta.archiveMsgId) || 0,
            archiveDate: String(meta.archiveDate || ''),
            archiveFileId: String(meta.archiveFileId || ''),
            archiveHash: String(meta.archiveHash || ''),
            prevArchiveFileId: String(meta.prevArchiveFileId || ''),
            prevArchiveDate: String(meta.prevArchiveDate || ''),
            lastLoadedAt: 0,
            lastQuizState: Array.isArray(meta.lastQuizState) ? meta.lastQuizState : null,
            lastScoreSig: String(meta.lastScoreSig || '')
          });
        }
      }
    }
  } catch {
    // Ignore disk read errors in ephemeral environments
  }
}

function saveTelegramState() {
  try {
    const { dateKey: todayKey } = getJakartaNow();
    const links = {};
    for (const [code, rec] of linksByCode.entries()) {
      const eventsObj = {};
      for (const [dKey, list] of rec.eventsByDate.entries()) {
        if (isRecentDateKey(dKey, todayKey) && Array.isArray(list) && list.length > 0) {
          eventsObj[dKey] = list.slice(-50);
        }
      }
      links[code] = {
        linkCode: rec.linkCode,
        chatId: rec.chatId || '',
        displayName: rec.displayName || 'Pelajar',
        dailyTime: rec.dailyTime || '07:00',
        autoSend: rec.autoSend !== false,
        lastAutoSentDate: rec.lastAutoSentDate || '',
        lastReminder9amDate: rec.lastReminder9amDate || '',
        lastHourlySentSlot: rec.lastHourlySentSlot || '',
        latestSummary: rec.latestSummary || null,
        latestTargets: rec.latestTargets || { ...DEFAULT_TARGETS },
        eventsByDate: eventsObj
      };
    }

    const codeMapObj = {};
    for (const [cid, code] of codeByChatId.entries()) {
      codeMapObj[cid] = code;
    }

    const chatEventsObj = {};
    for (const [cid, dateMap] of eventsByChatId.entries()) {
      const byDate = {};
      for (const [dKey, list] of dateMap.entries()) {
        if (isRecentDateKey(dKey, todayKey) && Array.isArray(list) && list.length > 0) {
          byDate[dKey] = list.slice(-60);
        }
      }
      if (Object.keys(byDate).length > 0) chatEventsObj[cid] = byDate;
    }

    const activeQuizzesObj = {};
    for (const [cid, qSess] of activeQuizByChatId.entries()) {
      if (qSess && Array.isArray(qSess.quizzes) && qSess.quizzes.length > 0) {
        activeQuizzesObj[cid] = qSess;
      }
    }

    const pendingWritingsObj = {};
    for (const [cid, wSess] of pendingWritingByChatId.entries()) {
      if (wSess && typeof wSess === 'object') {
        pendingWritingsObj[cid] = wSess;
      }
    }

    const cloudMetaObj = {};
    for (const [cid, meta] of cloudMetaByChatId.entries()) {
      if (meta && typeof meta === 'object') {
        cloudMetaObj[cid] = {
          scoreboardMsgId: Number(meta.scoreboardMsgId) || 0,
          archiveMsgId: Number(meta.archiveMsgId) || 0,
          archiveDate: String(meta.archiveDate || ''),
          archiveFileId: String(meta.archiveFileId || ''),
          archiveHash: String(meta.archiveHash || ''),
          prevArchiveFileId: String(meta.prevArchiveFileId || ''),
          prevArchiveDate: String(meta.prevArchiveDate || ''),
          lastQuizState: Array.isArray(meta.lastQuizState) ? meta.lastQuizState : null,
          lastScoreSig: String(meta.lastScoreSig || '')
        };
      }
    }

    fs.writeFileSync(
      TG_STATE_FILE,
      JSON.stringify({
        links,
        codeByChatId: codeMapObj,
        eventsByChatId: chatEventsObj,
        activeQuizzes: activeQuizzesObj,
        pendingWritings: pendingWritingsObj,
        cloudMeta: cloudMetaObj
      }),
      'utf8'
    );
  } catch {
    // Ignore disk write errors
  }
}

function bindDefaultChatToRecord(record) {
  if (!record) return;
  const defaultChat = getDefaultChatId();
  if (defaultChat && !record.chatId) {
    record.chatId = defaultChat;
    if (record.linkCode !== 'IG-DEFAULT' || !codeByChatId.has(defaultChat)) {
      codeByChatId.set(defaultChat, record.linkCode);
    }
  }
}

function getOrCreateLinkRecord(linkCode) {
  ensureTelegramStateLoaded();
  const code = normalizeCode(linkCode);
  if (!code) return null;
  if (!linksByCode.has(code)) {
    const defaultChat = getDefaultChatId();
    const record = {
      linkCode: code,
      chatId: defaultChat || '',
      displayName: 'Pelajar',
      dailyTime: '07:00',
      autoSend: true,
      lastAutoSentDate: '',
      lastReminder9amDate: '',
      latestSummary: null,
      latestTargets: { ...DEFAULT_TARGETS },
      eventsByDate: new Map()
    };
    linksByCode.set(code, record);
    if (defaultChat && (code !== 'IG-DEFAULT' || !codeByChatId.has(defaultChat))) {
      codeByChatId.set(defaultChat, code);
    }
  }
  const existing = linksByCode.get(code);
  bindDefaultChatToRecord(existing);
  return existing;
}

function getMergedTelegramEventsForDate(record, targetDate) {
  ensureTelegramStateLoaded();
  const seen = new Set();
  const merged = [];
  const pushList = (list) => {
    if (!Array.isArray(list)) return;
    for (const ev of list) {
      if (!ev || !ev.id || seen.has(ev.id)) continue;
      seen.add(ev.id);
      merged.push(ev);
    }
  };

  if (record?.eventsByDate?.has(targetDate)) {
    pushList(record.eventsByDate.get(targetDate));
  }

  const defaultChat = getDefaultChatId();
  const effectiveChatId = String(record?.chatId || defaultChat || '');
  if (effectiveChatId && eventsByChatId.has(effectiveChatId)) {
    pushList(eventsByChatId.get(effectiveChatId).get(targetDate));
  }

  // Fallback merge with IG-DEFAULT so events recorded before web linkCode pairing always appear
  if (record?.linkCode !== 'IG-DEFAULT') {
    const igDefault = linksByCode.get('IG-DEFAULT');
    const sameOwner =
      !igDefault?.chatId ||
      !effectiveChatId ||
      igDefault.chatId === effectiveChatId ||
      igDefault.chatId === defaultChat;
    if (igDefault && sameOwner && igDefault.eventsByDate?.has(targetDate)) {
      pushList(igDefault.eventsByDate.get(targetDate));
    }
  }

  return merged;
}

function buildMergedDailySummary(record, targetDate = getJakartaNow().dateKey) {
  const baseSum = record?.latestSummary;
  const sameDayBase = baseSum && (!baseSum.date || baseSum.date === targetDate) ? baseSum : null;
  const targets = { ...DEFAULT_TARGETS, ...(record?.latestTargets || {}) };

  const skillState = {};
  for (const skill of TG_SKILLS) {
    const src = sameDayBase?.skills?.[skill] || {};
    skillState[skill] = {
      seconds: Math.max(0, Math.round(Number(src.seconds) || 0)),
      score: Math.min(100, Math.max(0, Math.round(Number(src.score) || 0))),
      completed: Boolean(src.completed),
      targetMinutes: Math.max(1, Number(src.targetMinutes || targets[skill] || DEFAULT_TARGETS[skill]))
    };
  }

  // Overlay all merged Telegram events for today (deduped by ev.id).
  // Use Math.max for scores and preserve completed flags; for speaking, accumulate seconds
  // only for events not already folded into web summary if web summary exists, or safely take max.
  const events = getMergedTelegramEventsForDate(record, targetDate);
  let tgSpeakingSeconds = 0;
  for (const ev of events) {
    if (!TG_SKILLS.includes(ev.skill)) continue;
    const st = skillState[ev.skill];
    const sec = Math.max(0, Math.round(Number(ev.seconds) || 0));
    const sc = Math.min(100, Math.max(0, Math.round(Number(ev.score) || 0)));
    if (ev.skill === 'speaking') {
      tgSpeakingSeconds += sec;
    } else if (sec > 0 && !sameDayBase) {
      st.seconds = Math.min(86400, st.seconds + sec);
    }
    if (sc > 0) st.score = Math.max(st.score, sc);
    if (ev.completed) st.completed = true;
  }
  if (tgSpeakingSeconds > 0 && !sameDayBase) {
    skillState.speaking.seconds = Math.min(86400, skillState.speaking.seconds + tgSpeakingSeconds);
  } else if (tgSpeakingSeconds > skillState.speaking.seconds) {
    skillState.speaking.seconds = Math.min(86400, tgSpeakingSeconds);
  }

  const skills = {};
  let totalPct = 0;
  let totalSeconds = 0;
  let completedCount = 0;
  let totalScoreSum = 0;
  let durationPoints = 0;
  let challengePoints = 0;
  let bonusPoints = 0;

  for (const skill of TG_SKILLS) {
    const st = skillState[skill];
    const isDurationSkill = skill === 'speaking';
    const targetSeconds = st.targetMinutes * 60;
    let timePct = 0;
    let effectivePct = 0;
    let completed = false;
    let points = 0;

    if (isDurationSkill) {
      timePct = Math.min(100, Math.round((st.seconds / targetSeconds) * 100));
      completed = st.completed || st.seconds >= targetSeconds;
      effectivePct = completed ? 100 : timePct;
      const dPts = Math.floor(st.seconds / 30);
      const bPts = completed ? 20 : 0;
      durationPoints += dPts;
      bonusPoints += bPts;
      points = dPts + bPts;
    } else {
      completed = st.completed && st.score > 0;
      effectivePct = st.score;
      challengePoints += st.score;
      points = st.score;
    }

    skills[skill] = {
      isDurationSkill,
      seconds: st.seconds,
      minutes: +(st.seconds / 60).toFixed(1),
      targetMinutes: st.targetMinutes,
      targetSeconds,
      score: st.score,
      completed,
      timePct,
      effectivePct,
      points
    };

    totalPct += effectivePct;
    totalSeconds += st.seconds;
    totalScoreSum += st.score;
    if (completed) completedCount++;
  }

  const allCompleteBonus = completedCount === TG_SKILLS.length ? 50 : 0;
  const totalPoints = durationPoints + challengePoints + bonusPoints + allCompleteBonus;
  const overallPct = Math.round(totalPct / TG_SKILLS.length);
  const sheetB6Score = Math.round((totalScoreSum / 600) * 100);

  return {
    date: targetDate,
    skills,
    overallPct,
    totalSeconds,
    totalMinutes: +(totalSeconds / 60).toFixed(1),
    completedCount,
    totalSkills: TG_SKILLS.length,
    totalPoints,
    sheetB6Score,
    hasAnyData: Boolean(sameDayBase || events.length > 0)
  };
}

function recordTelegramEvent(linkCode, { skill, seconds = 0, score = 0, completed = false, note = '' }) {
  ensureTelegramStateLoaded();
  const record = getOrCreateLinkRecord(linkCode);
  if (!record) return null;
  const { dateKey } = getJakartaNow();
  if (!record.eventsByDate.has(dateKey)) {
    record.eventsByDate.set(dateKey, []);
  }
  const ev = {
    id: `tg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    date: dateKey,
    skill,
    seconds: Math.max(0, Math.min(14400, Math.round(Number(seconds) || 0))),
    score: Math.max(0, Math.min(100, Math.round(Number(score) || 0))),
    completed: Boolean(completed),
    note: String(note || `Selesai via Telegram (${skill})`).slice(0, 200)
  };
  const list = record.eventsByDate.get(dateKey);
  list.push(ev);
  if (list.length > 50) list.splice(0, list.length - 50);

  // Mirror by chatId so any Web linkCode polling the same Telegram user immediately sees this event
  const effectiveChatId = String(record.chatId || getDefaultChatId() || '');
  if (effectiveChatId) {
    if (!eventsByChatId.has(effectiveChatId)) eventsByChatId.set(effectiveChatId, new Map());
    const dateMap = eventsByChatId.get(effectiveChatId);
    if (!dateMap.has(dateKey)) dateMap.set(dateKey, []);
    const chatList = dateMap.get(dateKey);
    chatList.push(ev);
    if (chatList.length > 60) chatList.splice(0, chatList.length - 60);
  }

  saveTelegramState();
  return ev;
}

async function telegramApi(method, payload = {}) {
  const token = getBotToken();
  if (!token) {
    throw new Error('TELEGRAM_BOT_TOKEN belum disetel di Settings > Secrets / Vercel Environment Variables.');
  }
  if (!isTokenFormatValid(token)) {
    throw new Error('Format TELEGRAM_BOT_TOKEN tidak valid. Gunakan token asli dari @BotFather (format angka:huruf, tanpa awalan "bot" dan tanpa tanda kutip).');
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({ ok: false, description: 'Invalid JSON response' }));
  if (!data.ok) {
    const desc = String(data.description || '');
    if (res.status === 404 || res.status === 401 || /^not found$/i.test(desc) || /unauthorized/i.test(desc)) {
      throw new Error('TELEGRAM_BOT_TOKEN ditolak Telegram (404 Not Found). Pastikan token terbaru dari @BotFather sudah diisi benar di Settings > Secrets (AI Studio) / Environment Variables (Vercel).');
    }
    throw new Error(desc || `Telegram API error (${method})`);
  }
  return data.result;
}

// =========================================================
// STATELESS CROSS-INSTANCE CLOUD PERSISTENCE (ZERO-COST)
// Stores daily scores, synced events, active writing prompt,
// active quiz pointer, and ONE daily lesson archive file_id
// inside a single silent pinned scoreboard message in the DM.
// =========================================================

function getCloudMeta(chatId) {
  const key = String(chatId || '');
  if (!cloudMetaByChatId.has(key)) {
    cloudMetaByChatId.set(key, {
      scoreboardMsgId: 0,
      archiveMsgId: 0,
      archiveDate: '',
      archiveFileId: '',
      archiveHash: '',
      prevArchiveFileId: '',
      prevArchiveDate: '',
      lastLoadedAt: 0,
      lastQuizState: null,
      lastScoreSig: ''
    });
  }
  return cloudMetaByChatId.get(key);
}

function getQuizTimestampMinute(nowMs = Date.now()) {
  return Math.floor(nowMs / 60000) % QUIZ_TS_MOD;
}

function estimateStartedAtFromTsMin(tsMin) {
  const nowMin = getQuizTimestampMinute();
  let diffMin = nowMin - (Number(tsMin) || 0);
  if (diffMin < 0) diffMin += QUIZ_TS_MOD;
  if (diffMin > 720) diffMin = 2; // clamp stale wraparound safely
  return Date.now() - Math.max(0, diffMin) * 60000;
}

export function buildStatelessQuizCallback(skill, qIndex, choiceIdx, correctSoFar, tsMin) {
  const sChar = SKILL_TO_CODE[skill] || 'v';
  return `aq:${sChar}:${Number(qIndex) || 0}:${Number(choiceIdx) || 0}:${Number(correctSoFar) || 0}:${Number(tsMin) || 0}`.slice(0, 64);
}

export function parseStatelessQuizCallback(data) {
  const parts = String(data || '').split(':');
  if (parts.length !== 6 || parts[0] !== 'aq') return null;
  const skill = CODE_TO_SKILL[parts[1]];
  if (!skill || !DAILY_LESSON_SKILLS.has(skill)) return null;
  const qIndex = Number(parts[2]);
  const choiceIdx = Number(parts[3]);
  const correctSoFar = Number(parts[4]);
  const tsMin = Number(parts[5]);
  if (
    !Number.isInteger(qIndex) || qIndex < 0 || qIndex > 200 ||
    !Number.isInteger(choiceIdx) || choiceIdx < 0 || choiceIdx > 10 ||
    !Number.isInteger(correctSoFar) || correctSoFar < 0 || correctSoFar > 200 ||
    !Number.isInteger(tsMin) || tsMin < 0
  ) {
    return null;
  }
  return { skill, qIndex, choiceIdx, correctSoFar, tsMin };
}

function buildStatelessQuizStopCallback(skill, answered, correctSoFar, tsMin) {
  const sChar = SKILL_TO_CODE[skill] || 'v';
  return `qs:${sChar}:${Number(answered) || 0}:${Number(correctSoFar) || 0}:${Number(tsMin) || 0}`.slice(0, 64);
}

function parseStatelessQuizStopCallback(data) {
  const parts = String(data || '').split(':');
  if (parts.length !== 5 || parts[0] !== 'qs') return null;
  const skill = CODE_TO_SKILL[parts[1]];
  if (!skill || !DAILY_LESSON_SKILLS.has(skill)) return null;
  const answered = Number(parts[2]);
  const correctSoFar = Number(parts[3]);
  const tsMin = Number(parts[4]);
  if (
    !Number.isInteger(answered) || answered < 0 || answered > 200 ||
    !Number.isInteger(correctSoFar) || correctSoFar < 0 || correctSoFar > 200 ||
    !Number.isInteger(tsMin) || tsMin < 0
  ) {
    return null;
  }
  return { skill, answered, correctSoFar, tsMin };
}

function mergeDailySummaries(existingSummary, incomingSummary, dateKey = getJakartaNow().dateKey) {
  const aSame = existingSummary && (!existingSummary.date || existingSummary.date === dateKey) ? existingSummary : null;
  const bSame = incomingSummary && (!incomingSummary.date || incomingSummary.date === dateKey) ? incomingSummary : null;
  if (!aSame && !bSame) return null;
  if (aSame && !bSame) return aSame;
  if (!aSame && bSame) return bSame;

  const mergedSkills = {};
  for (const skill of TG_SKILLS) {
    const sa = aSame.skills?.[skill] || {};
    const sb = bSame.skills?.[skill] || {};
    const seconds = Math.max(
      Math.max(0, Math.round(Number(sa.seconds) || 0)),
      Math.max(0, Math.round(Number(sb.seconds) || 0))
    );
    const score = Math.min(
      100,
      Math.max(
        Math.max(0, Math.round(Number(sa.score) || 0)),
        Math.max(0, Math.round(Number(sb.score) || 0))
      )
    );
    const completed = Boolean(sa.completed || sb.completed);
    const targetMinutes = Math.max(1, Number(sb.targetMinutes || sa.targetMinutes || DEFAULT_TARGETS[skill]));
    mergedSkills[skill] = {
      ...sa,
      ...sb,
      seconds,
      minutes: +(seconds / 60).toFixed(1),
      score,
      completed,
      targetMinutes
    };
  }

  return {
    ...aSame,
    ...bSame,
    date: dateKey,
    skills: mergedSkills
  };
}

function serializePendingWriting(w) {
  if (!w || typeof w !== 'object') return null;
  const clip = (v, n) => String(v || '').trim().slice(0, n);
  if (w.kind === 'translation') {
    return {
      k: 't',
      dir: w.direction === 'en_to_id' ? 'en_to_id' : 'id_to_en',
      df: ['easy', 'medium', 'hard'].includes(w.difficulty) ? w.difficulty : 'medium',
      lc: clip(w.linkCode, 20),
      tp: clip(w.topic, 60),
      src: clip(w.sourceText, 380),
      ans: clip(w.sampleAnswer, 320),
      ts: Number(w.startedAt) || Date.now()
    };
  }
  if (w.kind === 'challenge') {
    return {
      k: 'c',
      df: ['easy', 'medium', 'hard'].includes(w.difficulty) ? w.difficulty : 'medium',
      lc: clip(w.linkCode, 20),
      ti: clip(w.title, 80),
      sn: clip(w.scenario, 260),
      in: clip(w.instruction, 220),
      tw: Number(w.targetWords) || 35,
      kw: Array.isArray(w.requiredKeywords) ? w.requiredKeywords.slice(0, 6).map((x) => clip(x, 30)) : [],
      tn: clip(w.tone, 40),
      ts: Number(w.startedAt) || Date.now()
    };
  }
  if (w.kind === 'essay') {
    return {
      k: 'e',
      lc: clip(w.linkCode, 20),
      ti: clip(w.title, 80),
      tp: clip(w.topic, 280),
      mw: Number(w.minWords) || 30,
      kw: Array.isArray(w.requiredKeywords) ? w.requiredKeywords.slice(0, 6).map((x) => clip(x, 30)) : [],
      ts: Number(w.startedAt) || Date.now()
    };
  }
  return null;
}

function deserializePendingWriting(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.k === 't' && raw.src) {
    return {
      kind: 'translation',
      linkCode: String(raw.lc || 'IG-DEFAULT'),
      direction: raw.dir === 'en_to_id' ? 'en_to_id' : 'id_to_en',
      difficulty: ['easy', 'medium', 'hard'].includes(raw.df) ? raw.df : 'medium',
      topic: String(raw.tp || 'Umum'),
      sourceText: String(raw.src),
      sampleAnswer: String(raw.ans || ''),
      startedAt: Number(raw.ts) || Date.now()
    };
  }
  if (raw.k === 'c' && (raw.ti || raw.sn)) {
    return {
      kind: 'challenge',
      linkCode: String(raw.lc || 'IG-DEFAULT'),
      difficulty: ['easy', 'medium', 'hard'].includes(raw.df) ? raw.df : 'medium',
      title: String(raw.ti || 'Tantangan Menulis'),
      scenario: String(raw.sn || ''),
      instruction: String(raw.in || ''),
      targetWords: Number(raw.tw) || 35,
      requiredKeywords: Array.isArray(raw.kw) ? raw.kw.map(String) : [],
      tone: String(raw.tn || ''),
      startedAt: Number(raw.ts) || Date.now()
    };
  }
  if (raw.k === 'e' && raw.tp) {
    return {
      kind: 'essay',
      linkCode: String(raw.lc || 'IG-DEFAULT'),
      title: String(raw.ti || 'Esai Harian'),
      topic: String(raw.tp),
      minWords: Number(raw.mw) || 30,
      requiredKeywords: Array.isArray(raw.kw) ? raw.kw.map(String) : [],
      startedAt: Number(raw.ts) || Date.now()
    };
  }
  return null;
}

function computeSummarySignature(sum) {
  if (!sum || !sum.skills) return '';
  return TG_SKILLS.map((sk) => {
    const s = sum.skills[sk] || {};
    return `${Math.round(Number(s.seconds) || 0)}:${Math.round(Number(s.score) || 0)}:${s.completed ? 1 : 0}`;
  }).join('|');
}

function buildCompactCloudPayload(chatId, record, todayKey = getJakartaNow().dateKey) {
  const sum = buildMergedDailySummary(record, todayKey);
  const s = {};
  for (const sk of TG_SKILLS) {
    const item = sum.skills[sk] || {};
    const short = SKILL_TO_CODE[sk] === 's' ? 'sp'
      : SKILL_TO_CODE[sk] === 'l' ? 'li'
      : SKILL_TO_CODE[sk] === 'r' ? 're'
      : SKILL_TO_CODE[sk] === 'w' ? 'wr'
      : SKILL_TO_CODE[sk] === 'v' ? 'vo'
      : 'gr';
    s[short] = [
      Math.max(0, Math.round(Number(item.seconds) || 0)),
      Math.min(100, Math.max(0, Math.round(Number(item.score) || 0))),
      item.completed ? 1 : 0
    ];
  }

  const meta = getCloudMeta(chatId);
  const mergedEvents = getMergedTelegramEventsForDate(record, todayKey);
  const compactEvents = mergedEvents.slice(-18).map((ev) => ({
    id: String(ev.id || '').slice(0, 40),
    k: SKILL_TO_CODE[ev.skill] || 'v',
    sc: Math.min(100, Math.max(0, Math.round(Number(ev.score) || 0))),
    sec: Math.max(0, Math.round(Number(ev.seconds) || 0)),
    c: ev.completed ? 1 : 0
  })).filter((ev) => ev.id);

  const payload = {
    d: todayKey,
    s,
    ev: compactEvents
  };

  if (record?.linkCode && record.linkCode !== 'IG-DEFAULT') {
    payload.lc = record.linkCode;
  }

  const pendingW = serializePendingWriting(pendingWritingByChatId.get(String(chatId)));
  if (pendingW) payload.w = pendingW;

  if (Array.isArray(meta.lastQuizState) && meta.lastQuizState.length === 4) {
    payload.q = meta.lastQuizState;
  }

  if (meta.archiveFileId && meta.archiveDate === todayKey) {
    payload.lf = {
      d: meta.archiveDate,
      id: meta.archiveFileId,
      m: Number(meta.archiveMsgId) || 0,
      h: String(meta.archiveHash || '').slice(0, 12)
    };
  } else if (meta.archiveMsgId || meta.prevArchiveFileId || meta.archiveFileId) {
    // Preserve previous archive message ID & file_id across midnight so permanent vocabBank survives day rollover!
    payload.lf = {
      d: meta.archiveDate || meta.prevArchiveDate || '',
      id: meta.archiveFileId || meta.prevArchiveFileId || '',
      m: Number(meta.archiveMsgId) || 0,
      h: ''
    };
  }

  // Permanently persist compact Grammar curriculum progress across ALL Vercel deploys & day rollovers
  const compactGh = exportCompactGrammarHistory();
  if (compactGh && Object.keys(compactGh).length > 0) {
    payload.gh = compactGh;
  }

  // Permanently persist compact Listening anti-repeat memory (last 40 signatures ~440 chars)
  const compactLh = exportCompactListeningHistory().slice(-40);
  if (compactLh.length > 0) {
    payload.lh = compactLh;
  }

  // Strictly guarantee #SYNC JSON fits comfortably inside Telegram's 4096-char message limit
  let json = JSON.stringify(payload);
  while (json.length > 2600 && payload.ev.length > 0) {
    payload.ev.shift();
    json = JSON.stringify(payload);
  }
  if (json.length > 2600 && payload.w) {
    delete payload.w;
    json = JSON.stringify(payload);
  }
  return { payload, sum, json };
}

export function formatCloudScoreboardText(record, todayKey = getJakartaNow().dateKey, chatId = '') {
  const { sum, json } = buildCompactCloudPayload(chatId || record?.chatId || '', record, todayKey);
  const sk = sum.skills;
  const mark = (it) => (it?.completed ? '✅' : '⏳');
  const lines = [
    `📒 Papan Progres Harian — ${todayKey}`,
    `⭐ ${sum.totalPoints} Poin • 🎯 ${sum.overallPct}% (${sum.completedCount}/6) • Sheet B6: ${sum.sheetB6Score}%`,
    '────────────────────',
    `${mark(sk.speaking)} Speaking: ${sk.speaking.minutes}/${sk.speaking.targetMinutes} mnt (Skor ${sk.speaking.score})`,
    `${mark(sk.listening)} Listening: ${sk.listening.score}/100`,
    `${mark(sk.reading)} Reading: ${sk.reading.score}/100`,
    `${mark(sk.writing)} Writing: ${sk.writing.score}/100`,
    `${mark(sk.vocab)} Vocab: ${sk.vocab.score}/100`,
    `${mark(sk.grammar)} Grammar: ${sk.grammar.score}/100`,
    '',
    'Disimpan otomatis agar nilai Telegram & Web tetap sinkron tanpa restart.',
    `${SCOREBOARD_MARKER}${json}`
  ];
  return lines.join('\n').slice(0, 4050);
}

export function parseCloudStateFromText(text) {
  const str = String(text || '');
  const idx = str.lastIndexOf(SCOREBOARD_MARKER);
  if (idx === -1) return null;
  const rawJson = str.slice(idx + SCOREBOARD_MARKER.length).trim();
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function applyParsedCloudState(chatId, record, parsed, todayKey) {
  if (!parsed || typeof parsed !== 'object') return;
  const key = String(chatId || '');
  const meta = getCloudMeta(key);

  // Always preserve archiveMsgId and previous file_id across days so vocabBank & single archive message survive midnight
  if (parsed.lf && typeof parsed.lf === 'object') {
    const mId = Number(parsed.lf.m) || 0;
    if (mId > 0) meta.archiveMsgId = mId;
    if (parsed.lf.d === todayKey && parsed.lf.id) {
      meta.archiveDate = todayKey;
      meta.archiveFileId = String(parsed.lf.id);
      meta.archiveHash = String(parsed.lf.h || '');
    } else if (parsed.lf.id) {
      meta.prevArchiveDate = String(parsed.lf.d || '');
      meta.prevArchiveFileId = String(parsed.lf.id);
    }
  }

  // ALWAYS restore permanent Grammar curriculum progress across deploys & day rollovers!
  if (parsed.gh && typeof parsed.gh === 'object') {
    applyCompactGrammarHistory(parsed.gh);
  }
  // ALWAYS restore permanent Listening anti-repeat memory across deploys & day rollovers!
  if (Array.isArray(parsed.lh) && parsed.lh.length > 0) {
    applyCompactListeningHistory(parsed.lh);
  }

  // Only merge scores/events/writing/quiz if the pinned scoreboard is for today
  if (parsed.d !== todayKey) return;

  if (parsed.lc && record && record.linkCode === 'IG-DEFAULT') {
    const lc = normalizeCode(parsed.lc);
    if (lc) {
      const targetRec = getOrCreateLinkRecord(lc);
      targetRec.chatId = key;
      codeByChatId.set(key, lc);
    }
  }

  const shortMap = {
    sp: 'speaking',
    li: 'listening',
    re: 'reading',
    wr: 'writing',
    vo: 'vocab',
    gr: 'grammar'
  };

  if (parsed.s && typeof parsed.s === 'object' && record) {
    const cloudSkills = {};
    for (const [short, full] of Object.entries(shortMap)) {
      const tuple = parsed.s[short];
      if (!Array.isArray(tuple)) continue;
      cloudSkills[full] = {
        seconds: Math.max(0, Math.round(Number(tuple[0]) || 0)),
        score: Math.min(100, Math.max(0, Math.round(Number(tuple[1]) || 0))),
        completed: Boolean(tuple[2])
      };
    }
    record.latestSummary = mergeDailySummaries(
      record.latestSummary,
      { date: todayKey, skills: cloudSkills },
      todayKey
    );
  }

  if (Array.isArray(parsed.ev)) {
    if (!eventsByChatId.has(key)) eventsByChatId.set(key, new Map());
    const chatDateMap = eventsByChatId.get(key);
    if (!chatDateMap.has(todayKey)) chatDateMap.set(todayKey, []);
    const chatList = chatDateMap.get(todayKey);
    const seenChat = new Set(chatList.map((e) => e.id));

    let recList = null;
    let seenRec = null;
    if (record) {
      if (!record.eventsByDate.has(todayKey)) record.eventsByDate.set(todayKey, []);
      recList = record.eventsByDate.get(todayKey);
      seenRec = new Set(recList.map((e) => e.id));
    }

    for (const item of parsed.ev) {
      if (!item || !item.id) continue;
      const skill = CODE_TO_SKILL[item.k];
      if (!skill) continue;
      const ev = {
        id: String(item.id),
        date: todayKey,
        skill,
        seconds: Math.max(0, Math.round(Number(item.sec) || 0)),
        score: Math.min(100, Math.max(0, Math.round(Number(item.sc) || 0))),
        completed: Boolean(item.c),
        note: `Selesai via Telegram (${skill})`
      };
      if (!seenChat.has(ev.id)) {
        chatList.push(ev);
        seenChat.add(ev.id);
      }
      if (recList && !seenRec.has(ev.id)) {
        recList.push(ev);
        seenRec.add(ev.id);
      }
    }
    if (chatList.length > 60) chatList.splice(0, chatList.length - 60);
    if (recList && recList.length > 50) recList.splice(0, recList.length - 50);
  }

  if (parsed.w && !pendingWritingByChatId.has(key)) {
    const restored = deserializePendingWriting(parsed.w);
    if (restored) pendingWritingByChatId.set(key, restored);
  }

  if (Array.isArray(parsed.q) && parsed.q.length === 4) {
    meta.lastQuizState = parsed.q;
  }

  saveTelegramState();
}

async function loadCloudState(chatId, todayKey = getJakartaNow().dateKey, { force = false, ttlMs = CLOUD_LOAD_TTL_MS } = {}) {
  const key = String(chatId || getDefaultChatId() || '');
  if (!key || !getBotToken()) return null;
  const meta = getCloudMeta(key);
  if (!force && meta.lastLoadedAt > 0 && Date.now() - meta.lastLoadedAt < ttlMs) {
    return meta;
  }

  try {
    const chat = await telegramApi('getChat', { chat_id: key });
    meta.lastLoadedAt = Date.now();
    const pinned = chat?.pinned_message;
    const pinnedText = String(pinned?.text || pinned?.caption || '');
    if (pinned?.message_id && pinnedText.includes(SCOREBOARD_MARKER)) {
      meta.scoreboardMsgId = Number(pinned.message_id);
      const parsed = parseCloudStateFromText(pinnedText);
      if (parsed) {
        const linkedCode = ensureAutoLinkedCode(key);
        const record = getOrCreateLinkRecord(linkedCode);
        applyParsedCloudState(key, record, parsed, todayKey);
        meta.lastScoreSig = computeSummarySignature(buildMergedDailySummary(record, todayKey));
      }
    }
    saveTelegramState();
    return meta;
  } catch (err) {
    console.warn('[Telegram Cloud Load Warning]:', err?.message || err);
    return meta;
  }
}

async function saveCloudState(chatId, todayKey = getJakartaNow().dateKey, recordOverride = null, { allowCreate = true } = {}) {
  const key = String(chatId || recordOverride?.chatId || getDefaultChatId() || '');
  if (!key || !getBotToken()) return false;

  const meta = getCloudMeta(key);
  const record = recordOverride || getOrCreateLinkRecord(ensureAutoLinkedCode(key));
  const text = formatCloudScoreboardText(record, todayKey, key);
  meta.lastScoreSig = computeSummarySignature(buildMergedDailySummary(record, todayKey));

  const tryEdit = async (msgId) => {
    try {
      await telegramApi('editMessageText', {
        chat_id: key,
        message_id: msgId,
        text
      });
      return true;
    } catch (err) {
      const msg = String(err?.message || '');
      if (/message is not modified/i.test(msg)) return true;
      if (/message to edit not found|message can't be edited|MESSAGE_ID_INVALID/i.test(msg)) return false;
      console.warn('[Telegram Cloud Edit Warning]:', msg);
      return false;
    }
  };

  if (meta.scoreboardMsgId > 0) {
    const edited = await tryEdit(meta.scoreboardMsgId);
    if (edited) {
      saveTelegramState();
      return true;
    }
    meta.scoreboardMsgId = 0;
  }

  // Try discovering existing pinned scoreboard before creating a new one (prevents duplicates across cold starts)
  if (!meta.lastLoadedAt) {
    await loadCloudState(key, todayKey, { force: true });
    if (meta.scoreboardMsgId > 0) {
      const edited = await tryEdit(meta.scoreboardMsgId);
      if (edited) {
        saveTelegramState();
        return true;
      }
      meta.scoreboardMsgId = 0;
    }
  }

  if (!allowCreate) return false;

  try {
    const sent = await telegramApi('sendMessage', {
      chat_id: key,
      text,
      disable_notification: true
    });
    if (sent?.message_id) {
      meta.scoreboardMsgId = Number(sent.message_id);
      meta.lastLoadedAt = Date.now();
      saveTelegramState();
      try {
        await telegramApi('pinChatMessage', {
          chat_id: key,
          message_id: sent.message_id,
          disable_notification: true
        });
      } catch (pinErr) {
        console.warn('[Telegram Pin Warning]:', pinErr?.message || pinErr);
      }
      return true;
    }
  } catch (err) {
    console.warn('[Telegram Cloud Create Warning]:', err?.message || err);
  }
  return false;
}

function computeLessonBundleHash(lessons) {
  const summary = Array.from(DAILY_LESSON_SKILLS)
    .sort()
    .map((sk) => {
      const p = lessons[sk];
      if (!p) return `${sk}:0`;
      const len = JSON.stringify(p).length;
      const qCount = Array.isArray(p.quizzes) ? p.quizzes.length : Array.isArray(p.items) ? p.items.length : 0;
      return `${sk}:${qCount}:${len}`;
    })
    .join('|');
  const vocabBankList = getVocabBankList({ days: 0 });
  const vocabSig = `vb:${vocabBankList.length}:${vocabBankList.slice(0, 10).map((w) => w.word).join(',')}`;
  const gh = getGrammarHistory();
  const ghSig = `gh:${gh.dasar.length}:${gh.menengah.length}:${gh.lanjut.length}:${gh.dasar.slice(-3).map((x) => x.topic).join(',')}`;
  const lhCount = getListeningHistoryCount();
  const lhSig = `lh:${lhCount}:${exportCompactListeningHistory().slice(-3).join(',')}`;
  return crypto.createHash('sha1').update(`${summary}|${vocabSig}|${ghSig}|${lhSig}`).digest('hex').slice(0, 12);
}

async function uploadDailyLessonBundle(chatId, todayKey, lessons, meta) {
  const token = getBotToken();
  if (!token || !chatId) return null;
  const key = String(chatId);
  const hash = computeLessonBundleHash(lessons);
  if (meta.archiveDate === todayKey && meta.archiveFileId && meta.archiveHash === hash) {
    return meta;
  }

  const vocabBank = getVocabBankList({ days: 0 });
  const grammarHistory = getGrammarHistory();
  const listeningHistory = getListeningHistory();
  const bundleObj = { date: todayKey, lessons, vocabBank, grammarHistory, listeningHistory };
  const blob = new Blob([JSON.stringify(bundleObj)], { type: 'application/json' });
  const filename = `inggrisku-${todayKey}.json`;
  const caption = `🔒 Arsip sinkron materi harian, riwayat grammar & bank ${vocabBank.length} kosakata Inggrisku (${todayKey}). Jangan dihapus agar soal Web & Telegram sama dan materi tidak berulang.`;

  // Reuse existing archive message via editMessageMedia so zero extra chat clutter is ever sent
  if (meta.archiveMsgId > 0) {
    try {
      const form = new FormData();
      form.append('chat_id', key);
      form.append('message_id', String(meta.archiveMsgId));
      form.append(
        'media',
        JSON.stringify({
          type: 'document',
          media: 'attach://file',
          caption
        })
      );
      form.append('file', blob, filename);

      const res = await fetch(`https://api.telegram.org/bot${token}/editMessageMedia`, {
        method: 'POST',
        body: form
      });
      const data = await res.json().catch(() => ({ ok: false }));
      if (data.ok && data.result?.document?.file_id) {
        meta.archiveDate = todayKey;
        meta.archiveFileId = String(data.result.document.file_id);
        meta.archiveHash = hash;
        meta.archiveMsgId = Number(data.result.message_id || meta.archiveMsgId);
        saveTelegramState();
        return meta;
      }
    } catch {
      // Fallback below to creating a fresh single archive message
    }
  }

  try {
    const form = new FormData();
    form.append('chat_id', key);
    form.append('disable_notification', 'true');
    form.append('caption', caption);
    form.append('document', blob, filename);

    const res = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, {
      method: 'POST',
      body: form
    });
    const data = await res.json().catch(() => ({ ok: false }));
    if (data.ok && data.result?.document?.file_id) {
      meta.archiveDate = todayKey;
      meta.archiveFileId = String(data.result.document.file_id);
      meta.archiveHash = hash;
      meta.archiveMsgId = Number(data.result.message_id) || 0;
      saveTelegramState();
      return meta;
    }
  } catch (err) {
    console.warn('[Telegram Lesson Archive Upload Warning]:', err?.message || err);
  }
  return null;
}

async function downloadDailyLessonBundle(fileId, todayKey) {
  const token = getBotToken();
  if (!token || !fileId) return false;
  try {
    const info = await telegramApi('getFile', { file_id: fileId });
    if (!info?.file_path) return false;
    const res = await fetch(`https://api.telegram.org/file/bot${token}/${info.file_path}`);
    if (!res.ok) return false;
    const parsed = await res.json().catch(() => null);
    if (!parsed || typeof parsed !== 'object') {
      return false;
    }

    let loadedCount = 0;
    // ALWAYS hydrate permanent vocabBank & grammarHistory even if the archive file is from a previous day!
    if (Array.isArray(parsed.vocabBank) && parsed.vocabBank.length > 0) {
      if (mergeVocabEntries(parsed.vocabBank, parsed.date || todayKey)) {
        loadedCount++;
      }
    }
    if (parsed.grammarHistory && typeof parsed.grammarHistory === 'object') {
      if (mergeGrammarHistory(parsed.grammarHistory)) {
        loadedCount++;
      }
    }
    if (Array.isArray(parsed.listeningHistory) && parsed.listeningHistory.length > 0) {
      if (mergeListeningHistory(parsed.listeningHistory)) {
        loadedCount++;
      }
    }

    if (parsed.date === todayKey && parsed.lessons && typeof parsed.lessons === 'object') {
      for (const [sk, payload] of Object.entries(parsed.lessons)) {
        if (!DAILY_LESSON_SKILLS.has(sk) || !payload || typeof payload !== 'object') continue;
        if (sk === 'listening' && hasIndonesianListeningLeak(payload)) continue;
        if (sk === 'vocab' && Array.isArray(payload.words)) {
          recordVocabBatch(payload.words, todayKey);
        }
        const existing = getCachedDailyLesson(sk, todayKey);
        const existingGood = existing && hasEnoughQuizzes(sk, existing);
        const incomingGood = hasEnoughQuizzes(sk, payload);
        if (!existing || (!existingGood && incomingGood)) {
          setCachedDailyLesson(sk, payload, todayKey);
          loadedCount++;
        }
      }
    }
    return loadedCount > 0;
  } catch (err) {
    console.warn('[Telegram Lesson Archive Download Warning]:', err?.message || err);
    return false;
  }
}

async function syncDailyLessonBundleToCloud(chatId, todayKey = getJakartaDateKey(), recordOverride = null) {
  const key = String(chatId || recordOverride?.chatId || getDefaultChatId() || '');
  if (!key || !getBotToken()) return false;
  const meta = getCloudMeta(key);
  if (!meta.lastLoadedAt) {
    await loadCloudState(key, todayKey, { force: true });
  }
  // Pull existing archive first (or previous day's archive for permanent vocabBank!) so we merge rather than overwrite
  if (meta.archiveDate === todayKey && meta.archiveFileId) {
    await downloadDailyLessonBundle(meta.archiveFileId, todayKey);
  } else if (meta.prevArchiveFileId) {
    await downloadDailyLessonBundle(meta.prevArchiveFileId, todayKey);
  }
  const lessons = getAllCachedDailyLessons(todayKey);
  const filtered = {};
  for (const sk of DAILY_LESSON_SKILLS) {
    if (lessons[sk] && !(sk === 'listening' && hasIndonesianListeningLeak(lessons[sk]))) {
      if (sk === 'vocab' && Array.isArray(lessons[sk].words)) {
        recordVocabBatch(lessons[sk].words, todayKey);
      }
      filtered[sk] = lessons[sk];
    }
  }
  const gh = getGrammarHistory();
  const hasGrammarHist = gh.dasar.length > 0 || gh.menengah.length > 0 || gh.lanjut.length > 0;
  const hasListeningHist = getListeningHistoryCount() > 0;
  if (Object.keys(filtered).length === 0 && getVocabBankCount() === 0 && !hasGrammarHist && !hasListeningHist) return false;
  const prevHash = meta.archiveHash;
  const prevDate = meta.archiveDate;
  const uploaded = await uploadDailyLessonBundle(key, todayKey, filtered, meta);
  if (uploaded && (prevHash !== meta.archiveHash || prevDate !== meta.archiveDate)) {
    await saveCloudState(key, todayKey, recordOverride);
    return true;
  }
  return false;
}

export async function ensureDailyLessonLoadedFromCloud(skill, todayKey = getJakartaDateKey(), chatId = '') {
  const key = String(chatId || getDefaultChatId() || '');
  if (!key || !getBotToken()) return null;
  const meta = await loadCloudState(key, todayKey, { ttlMs: PUSH_CLOUD_LOAD_TTL_MS });
  if (meta?.archiveDate === todayKey && meta?.archiveFileId) {
    await downloadDailyLessonBundle(meta.archiveFileId, todayKey);
  } else if (meta?.prevArchiveFileId) {
    await downloadDailyLessonBundle(meta.prevArchiveFileId, todayKey);
  }
  const cached = getCachedDailyLesson(skill, todayKey, 'default');
  if (isValidDailyLesson(skill, cached)) {
    return cached;
  }
  return null;
}

export async function handleDailyLessonLookup(req, res) {
  const skill = String(req.query?.skill || '').toLowerCase().trim();
  if (!DAILY_LESSON_SKILLS.has(skill)) {
    return res.status(400).json({ ok: false, locked: false, error: 'Skill tidak valid.' });
  }
  const todayKey = /^\d{4}-\d{2}-\d{2}$/.test(req.query?.date || '')
    ? req.query.date
    : getJakartaDateKey();
  const rawLang = String(req.query?.lang || 'en').toLowerCase().trim();
  const lang = rawLang === 'zh' || rawLang === 'mandarin' ? 'zh' : rawLang === 'ar' || rawLang === 'arab' ? 'ar' : 'en';
  const rawDialect = String(req.query?.dialect || 'yemen').toLowerCase().trim();
  const dialect = rawDialect === 'saudi' ? 'saudi' : rawDialect === 'egypt' || rawDialect === 'mesir' ? 'egypt' : 'yemen';
  const compare = req.query?.compare === '1' || req.query?.compare === 'true';
  const variant =
    lang === 'en' && !compare
      ? 'default'
      : `${lang}${lang === 'ar' ? `_${dialect}` : ''}${compare ? '_cmp' : ''}`;
  let cached = getCachedDailyLesson(skill, todayKey, variant);
  if (!isValidDailyLesson(skill, cached) && variant === 'default') {
    cached = await ensureDailyLessonLoadedFromCloud(skill, todayKey).catch(() => null);
  }
  if (isValidDailyLesson(skill, cached)) {
    return res.json({ ok: true, locked: true, skill, date: todayKey, variant, lesson: cached });
  }
  return res.json({ ok: true, locked: false, skill, date: todayKey, variant, lesson: null });
}

export async function persistDailyLessonToCloud(skill, payload, todayKey = getJakartaDateKey()) {
  if (!DAILY_LESSON_SKILLS.has(skill) || !payload || typeof payload !== 'object') return false;
  if (skill === 'vocab' && Array.isArray(payload.words)) {
    recordVocabBatch(payload.words, todayKey);
  }
  const defaultChat = getDefaultChatId();
  if (!defaultChat || !getBotToken()) return false;
  try {
    return await syncDailyLessonBundleToCloud(defaultChat, todayKey);
  } catch {
    return false;
  }
}

export async function getBotInfo() {
  if (!getBotToken()) return null;
  if (cachedBotInfo) return cachedBotInfo;
  try {
    cachedBotInfo = await telegramApi('getMe');
    return cachedBotInfo;
  } catch {
    return null;
  }
}

export async function sendMessage(chatId, text, replyMarkup = null) {
  const payload = {
    chat_id: chatId,
    text: String(text || '').slice(0, 4000)
  };
  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }
  return telegramApi('sendMessage', payload);
}

export async function deleteMessageSafe(chatId, messageId) {
  const mid = Number(messageId) || 0;
  if (!chatId || mid <= 0) return false;
  try {
    await telegramApi('deleteMessage', {
      chat_id: String(chatId),
      message_id: mid
    });
    return true;
  } catch {
    return false;
  }
}

function getWavDurationSeconds(wavBuf) {
  try {
    if (!Buffer.isBuffer(wavBuf) || wavBuf.length < 44) return 0;
    if (wavBuf.toString('ascii', 0, 4) !== 'RIFF' || wavBuf.toString('ascii', 8, 12) !== 'WAVE') return 0;
    let offset = 12;
    let byteRate = 0;
    let dataSize = 0;
    while (offset + 8 <= wavBuf.length) {
      const chunkId = wavBuf.toString('ascii', offset, offset + 4);
      const chunkSize = wavBuf.readUInt32LE(offset + 4);
      if (chunkId === 'fmt ' && chunkSize >= 16 && offset + 24 <= wavBuf.length) {
        byteRate = wavBuf.readUInt32LE(offset + 16);
      } else if (chunkId === 'data') {
        dataSize = Math.min(chunkSize, wavBuf.length - (offset + 8));
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }
    if (byteRate > 0 && dataSize > 0) {
      return Math.max(1, Math.round(dataSize / byteRate));
    }
    return 0;
  } catch {
    return 0;
  }
}

function convertWavToOggOpus(wavBuffer, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', [
      '-hide_banner',
      '-loglevel', 'error',
      '-i', 'pipe:0',
      '-c:a', 'libopus',
      '-b:a', '24k',
      '-vbr', 'on',
      '-compression_level', '10',
      '-application', 'voip',
      '-ar', '16000',
      '-ac', '1',
      '-f', 'ogg',
      'pipe:1'
    ]);
    const chunks = [];
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { proc.kill('SIGKILL'); } catch {}
      reject(new Error('ffmpeg opus timeout'));
    }, timeoutMs);

    proc.stdout.on('data', (chunk) => chunks.push(chunk));
    proc.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    proc.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const out = Buffer.concat(chunks);
      if (code === 0 && out.length > 0 && out.slice(0, 4).toString('ascii') === 'OggS') {
        resolve(out);
      } else {
        reject(new Error(`ffmpeg opus failed (code ${code})`));
      }
    });
    proc.stdin.on('error', () => {});
    proc.stdin.end(wavBuffer);
  });
}

export async function sendAudioBuffer(chatId, buffer, filename = 'reply.wav', caption = '', replyMarkup = null, title = 'Inggrisku AI Reply', options = {}) {
  const token = getBotToken();
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN belum disetel.');

  const form = new FormData();
  form.append('chat_id', String(chatId));
  form.append('title', String(title || 'Inggrisku AI Reply').slice(0, 64));
  form.append('performer', 'Inggrisku');
  if (caption) form.append('caption', String(caption).slice(0, 1000));
  if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));
  if (options?.protectContent) form.append('protect_content', 'true');
  form.append('audio', new Blob([buffer], { type: 'audio/wav' }), filename);

  const res = await fetch(`https://api.telegram.org/bot${token}/sendAudio`, {
    method: 'POST',
    body: form
  });
  const data = await res.json().catch(() => ({ ok: false, description: 'Invalid JSON response' }));
  if (!data.ok) throw new Error(data.description || 'Telegram sendAudio error');
  return data.result;
}

export async function sendVoiceBuffer(chatId, wavBuffer, caption = '', replyMarkup = null, options = {}) {
  const token = getBotToken();
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN belum disetel.');

  const duration = getWavDurationSeconds(wavBuffer);
  const oggBuffer = await convertWavToOggOpus(wavBuffer);

  const form = new FormData();
  form.append('chat_id', String(chatId));
  if (duration > 0) form.append('duration', String(duration));
  if (caption) form.append('caption', String(caption).slice(0, 1000));
  if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));
  if (options?.protectContent !== false) form.append('protect_content', 'true');
  form.append('voice', new Blob([oggBuffer], { type: 'audio/ogg' }), 'listening.ogg');

  const res = await fetch(`https://api.telegram.org/bot${token}/sendVoice`, {
    method: 'POST',
    body: form
  });
  const data = await res.json().catch(() => ({ ok: false, description: 'Invalid JSON response' }));
  if (!data.ok) throw new Error(data.description || 'Telegram sendVoice error');
  return data.result;
}

async function downloadTelegramFileBase64(fileId) {
  const token = getBotToken();
  const info = await telegramApi('getFile', { file_id: fileId });
  if (!info?.file_path) throw new Error('File audio Telegram tidak ditemukan.');
  const fileRes = await fetch(`https://api.telegram.org/file/bot${token}/${info.file_path}`);
  if (!fileRes.ok) throw new Error('Gagal mengunduh voice note Telegram.');
  const arrBuf = await fileRes.arrayBuffer();
  return Buffer.from(arrBuf).toString('base64');
}

const MENU_HOME_BUTTON = { text: '🏠 Menu Utama', callback_data: 'cmd:menu' };

function mainMenuKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '🎤 Speaking (Voice/Chat)', callback_data: 'cmd:speaking' }
      ],
      [
        { text: '🔥 Penyemangat', callback_data: 'cmd:semangat' },
        { text: '📊 Progres', callback_data: 'cmd:progress' }
      ],
      [
        { text: '📚 Daily Vocab', callback_data: 'cmd:vocab' },
        { text: '📖 Reading', callback_data: 'cmd:reading' }
      ],
      [
        { text: '⚙️ Grammar', callback_data: 'cmd:grammar' },
        { text: '✍️ Writing', callback_data: 'cmd:writing' }
      ],
      [
        { text: '🎧 Listening', callback_data: 'cmd:listening' },
        { text: '🗓️ Evaluasi Mingguan', callback_data: 'cmd:weekly_vocab' }
      ],
      [
        { text: '🚀 Selesai Hari Ini (Kirim Sheet B6)', callback_data: 'cmd:finish' }
      ]
    ]
  };
}

function speakingRoleKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '👨‍🏫 Guru Bahasa Inggris', callback_data: 'spkrole:Guru Bahasa Inggris' },
        { text: '☕ Barista', callback_data: 'spkrole:Barista' }
      ],
      [
        { text: '🧑‍🤝‍🧑 Teman', callback_data: 'spkrole:Teman' },
        { text: '🛒 Kasir', callback_data: 'spkrole:Kasir' }
      ],
      [
        { text: '🕌 Guru Agama', callback_data: 'spkrole:Guru Agama' },
        { text: '📜 Kitab Salaf', callback_data: 'spkrole:Kitab Salaf' }
      ]
    ]
  };
}

function speakingActiveKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '🛑 Akhiri & Simpan Speaking', callback_data: 'spk:stop' }
      ]
    ]
  };
}

// Exact same 13 Reading topics as Web App (/scripts/pages/reading.js)
export const READING_THEMES = [
  { id: 'sosial', label: '👥 Sosial & Masyarakat' },
  { id: 'bahasa', label: '🗣️ Bahasa & Linguistik' },
  { id: 'fiqih', label: '📜 Fiqih & Ushul Fiqih' },
  { id: 'tauhid', label: '🕌 Tauhid & Tasawuf' },
  { id: 'politik', label: '🏛️ Politik & Tata Negara' },
  { id: 'agama', label: '📖 Kajian Keagamaan' },
  { id: 'kesehatan', label: '💪 Kesehatan & Kebugaran' },
  { id: 'berita_indo', label: '📰 Berita Terbaru Indonesia' },
  { id: 'berita_dunia', label: '🌍 Berita Mancanegara' },
  { id: 'ekonomi', label: '📈 Ekonomi & Bisnis' },
  { id: 'budaya', label: '🎭 Budaya & Seni' },
  { id: 'asmara', label: '❤️ Cinta & Asmara' },
  { id: 'sains', label: '🚀 Sains & Teknologi' }
];

export function readingLevelKeyboard(currentLevel = '', currentThemeTitle = '') {
  const rows = [];
  if (currentThemeTitle) {
    const meta = READING_LEVEL_META[normalizeReadingLevel(currentLevel)] || READING_LEVEL_META.sedang;
    rows.push([
      {
        text: `▶️ Lanjut (${meta.icon} ${meta.shortLabel}): ${currentThemeTitle}`.slice(0, 62),
        callback_data: 'rd:current'
      }
    ]);
  }
  rows.push([
    { text: '🌱 Mudah (A1–A2)', callback_data: 'rl:mudah' },
    { text: '📘 Sedang (B1–B2)', callback_data: 'rl:sedang' }
  ]);
  rows.push([
    { text: '🔥 Sulit (C1)', callback_data: 'rl:sulit' }
  ]);
  return { inline_keyboard: rows };
}

export function readingThemeKeyboard(currentThemeTitle = '', level = 'sedang') {
  const lv = normalizeReadingLevel(level);
  const rows = [];
  if (currentThemeTitle) {
    rows.push([
      {
        text: `▶️ Lanjut Hari Ini: ${currentThemeTitle}`.slice(0, 62),
        callback_data: 'rd:current'
      }
    ]);
  }
  for (let i = 0; i < READING_THEMES.length; i += 2) {
    const row = [
      { text: READING_THEMES[i].label, callback_data: `rd:${lv}:${READING_THEMES[i].id}` }
    ];
    if (READING_THEMES[i + 1]) {
      row.push({ text: READING_THEMES[i + 1].label, callback_data: `rd:${lv}:${READING_THEMES[i + 1].id}` });
    }
    rows.push(row);
  }
  rows.push([
    { text: '⬅️ Ganti Level Reading', callback_data: 'cmd:reading' }
  ]);
  return { inline_keyboard: rows };
}

export function grammarLevelKeyboard(currentLevel = '', currentTopic = '') {
  const rows = [];
  const normLv = normalizeGrammarLevel(currentLevel || 'menengah');
  if (currentTopic && currentLevel) {
    const meta = GRAMMAR_LEVEL_META[normLv] || GRAMMAR_LEVEL_META.menengah;
    rows.push([
      {
        text: `▶️ Lanjut (${meta.icon} ${meta.shortLabel}): ${currentTopic}`.slice(0, 62),
        callback_data: 'gl:current'
      }
    ]);
    rows.push([
      {
        text: `🧭 Materi Berikutnya (${meta.shortLabel})`.slice(0, 62),
        callback_data: `gn:${normLv}`
      }
    ]);
  }
  const dDone = getLearnedTopicsForLevel('dasar').length;
  const mDone = getLearnedTopicsForLevel('menengah').length;
  const lDone = getLearnedTopicsForLevel('lanjut').length;
  rows.push([
    { text: `🌱 Dasar (${Math.min(dDone, 15)}/15)`, callback_data: 'gl:dasar' },
    { text: `📘 Menengah (${Math.min(mDone, 15)}/15)`, callback_data: 'gl:menengah' }
  ]);
  rows.push([
    { text: `🔥 Lanjut C1 (${Math.min(lDone, 15)}/15)`, callback_data: 'gl:lanjut' }
  ]);
  rows.push([
    { text: '📋 Peta & Centang Topik', callback_data: `gp:${normLv}` }
  ]);
  rows.push([MENU_HOME_BUTTON]);
  return { inline_keyboard: rows };
}

function buildGrammarTopicMapView(level) {
  const lv = normalizeGrammarLevel(level || 'dasar');
  const meta = GRAMMAR_LEVEL_META[lv] || GRAMMAR_LEVEL_META.dasar;
  const list = getTopicStatusList(lv);
  const doneCount = list.filter((it) => it.completed).length;
  const lines = list.map((it) => `${it.completed ? '✅' : '⬜'} ${it.index + 1}. ${it.topic}`);
  const text = `📋 Peta Grammar ${meta.icon} ${meta.label} (${doneCount}/${list.length} selesai)\nKetuk nomor di bawah untuk menandai ✅ Sudah / ⬜ Belum:\n\n${lines.join('\n')}`;

  const rows = [];
  for (let i = 0; i < list.length; i += 5) {
    rows.push(
      list.slice(i, i + 5).map((it) => ({
        text: `${it.completed ? '✅' : '⬜'}${it.index + 1}`,
        callback_data: `gt:${lv}:${it.index}`
      }))
    );
  }
  rows.push([
    { text: '🌱 Dasar', callback_data: 'gp:dasar' },
    { text: '📘 Menengah', callback_data: 'gp:menengah' },
    { text: '🔥 Lanjut', callback_data: 'gp:lanjut' }
  ]);
  rows.push([
    { text: `▶️ Mulai Topik Berikutnya (${meta.shortLabel})`.slice(0, 62), callback_data: `gl:${lv}` }
  ]);
  rows.push([
    { text: '⬅️ Menu Grammar', callback_data: 'cmd:grammar' },
    MENU_HOME_BUTTON
  ]);
  return { text, replyMarkup: { inline_keyboard: rows } };
}

export function listeningLevelKeyboard(currentLevel = '', currentTheme = '') {
  const rows = [];
  if (currentTheme) {
    const lm = LISTENING_LEVEL_META[normalizeListeningLevel(currentLevel)] || LISTENING_LEVEL_META.sedang;
    rows.push([
      {
        text: `▶️ Lanjut (${lm.icon} ${lm.shortLabel}): ${currentTheme}`.slice(0, 62),
        callback_data: 'ltm:current'
      }
    ]);
  }
  rows.push([
    { text: '🌱 Mudah (A1–A2)', callback_data: 'll:mudah' },
    { text: '📘 Sedang (B1–B2)', callback_data: 'll:sedang' }
  ]);
  rows.push([
    { text: '🔥 Sulit (C1)', callback_data: 'll:sulit' }
  ]);
  rows.push([MENU_HOME_BUTTON]);
  return { inline_keyboard: rows };
}

export function listeningThemeKeyboard(level = 'sedang') {
  const lv = normalizeListeningLevel(level);
  const rows = [];
  for (let i = 0; i < LISTENING_THEMES.length; i += 2) {
    const t1 = LISTENING_THEMES[i];
    const row = [{ text: t1.label.slice(0, 30), callback_data: `ltm:${lv}:${t1.id}` }];
    if (LISTENING_THEMES[i + 1]) {
      const t2 = LISTENING_THEMES[i + 1];
      row.push({ text: t2.label.slice(0, 30), callback_data: `ltm:${lv}:${t2.id}` });
    }
    rows.push(row);
  }
  rows.push([
    { text: '⬅️ Ganti Level Listening', callback_data: 'cmd:listening' },
    MENU_HOME_BUTTON
  ]);
  return { inline_keyboard: rows };
}

export function vocabCategoryKeyboard(currentCat = '', currentLevel = '', hasCurrent = false) {
  const rows = [];
  if (hasCurrent) {
    const cm = VOCAB_CATEGORY_META[normalizeVocabCategory(currentCat)] || VOCAB_CATEGORY_META.kampus;
    const lm = VOCAB_LEVEL_META[normalizeVocabLevel(currentLevel)] || VOCAB_LEVEL_META.sedang;
    rows.push([
      {
        text: `▶️ Lanjut Hari Ini (${cm.icon} ${cm.shortLabel} • ${lm.icon} ${lm.shortLabel})`.slice(0, 62),
        callback_data: 'v:current'
      }
    ]);
  }
  rows.push([
    { text: '🎓 Vocab Kampus', callback_data: 'vc:kampus' },
    { text: '☕ Vocab Harian', callback_data: 'vc:harian' }
  ]);
  rows.push([
    { text: '💼 Vocab Kerja', callback_data: 'vc:kerja' },
    { text: '🗓️ Evaluasi Mingguan', callback_data: 'cmd:weekly_vocab' }
  ]);
  rows.push([MENU_HOME_BUTTON]);
  return { inline_keyboard: rows };
}

export function vocabLevelKeyboard(category = 'kampus') {
  const cat = normalizeVocabCategory(category);
  return {
    inline_keyboard: [
      [
        { text: '🌱 Mudah (A1–A2)', callback_data: `vl:${cat}:mudah` },
        { text: '📘 Sedang (B1–B2)', callback_data: `vl:${cat}:sedang` }
      ],
      [
        { text: '🔥 Sulit (C1)', callback_data: `vl:${cat}:sulit` }
      ],
      [
        { text: '⬅️ Ganti Kategori Vocab', callback_data: 'cmd:vocab' },
        MENU_HOME_BUTTON
      ]
    ]
  };
}

async function getWebhookInfoCached(force = false) {
  if (!getBotToken()) return null;
  if (!force && cachedWebhookInfo && Date.now() - cachedWebhookInfoAt < 15000) {
    return cachedWebhookInfo;
  }
  try {
    cachedWebhookInfo = await telegramApi('getWebhookInfo');
    cachedWebhookInfoAt = Date.now();
    return cachedWebhookInfo;
  } catch {
    return null;
  }
}

function ensureAutoLinkedCode(chatId) {
  ensureTelegramStateLoaded();
  const id = String(chatId || '');
  if (!id) return '';
  if (codeByChatId.has(id)) {
    const mapped = codeByChatId.get(id);
    // Prefer a real web linkCode over IG-DEFAULT when one is registered for this chat
    if (mapped !== 'IG-DEFAULT') return mapped;
  }

  // Prefer non-default records matching this chatId (and carrying synced web summary)
  const records = Array.from(linksByCode.values());
  const exactMatch =
    records.find((r) => r.chatId === id && r.linkCode !== 'IG-DEFAULT' && r.latestSummary) ||
    records.find((r) => r.chatId === id && r.linkCode !== 'IG-DEFAULT') ||
    records.find((r) => r.chatId === id);
  if (exactMatch) {
    codeByChatId.set(id, exactMatch.linkCode);
    return exactMatch.linkCode;
  }

  const defaultChat = getDefaultChatId();
  const realWebRecord =
    id === defaultChat
      ? records.find((r) => r.linkCode !== 'IG-DEFAULT' && r.latestSummary) ||
        records.find((r) => r.linkCode !== 'IG-DEFAULT')
      : null;

  const fallbackCode = realWebRecord ? realWebRecord.linkCode : 'IG-DEFAULT';
  const record = getOrCreateLinkRecord(fallbackCode);
  record.chatId = id;
  codeByChatId.set(id, record.linkCode);
  saveTelegramState();
  return record.linkCode;
}

function formatProgressText(record) {
  const { dateKey } = getJakartaNow();
  const sum = buildMergedDailySummary(record, dateKey);
  if (!sum.hasAnyData) {
    return `📊 Progres Hari Ini (${record?.displayName || 'Pelajar'})\nBelum ada data tersinkron dari web. Buka Inggrisku untuk mulai belajar, atau langsung kerjakan tugas lewat menu di bawah!`;
  }

  const lines = [
    `📊 Progres Belajar Hari Ini — ${record?.displayName || 'Pelajar'}`,
    `⭐ Poin Hari Ini: ${sum.totalPoints || 0} Poin`,
    `🎯 Total Pencapaian: ${sum.overallPct || 0}% (${sum.completedCount || 0}/6 tugas selesai)`,
    `📝 Estimasi Sheet B6: ${sum.sheetB6Score || 0}%`,
    `⏱️ Total Waktu: ${sum.totalMinutes || 0} menit`,
    '────────────────────'
  ];

  const labels = {
    speaking: '🎤 Speaking',
    listening: '🎧 Listening',
    reading: '📖 Reading',
    writing: '✍️ Writing',
    vocab: '📚 Vocab',
    grammar: '⚙️ Grammar'
  };

  Object.keys(labels).forEach((skill) => {
    const s = sum.skills[skill] || {};
    const status = s.completed ? '✅' : '⏳';
    if (skill === 'speaking') {
      lines.push(`${status} ${labels[skill]}: ${s.minutes || 0}/${s.targetMinutes || 20} mnt (Skor ${s.score || 0}/100) • ⭐ ${s.points || 0} Poin`);
    } else {
      lines.push(`${status} ${labels[skill]}: Skor ${s.score || 0}/100 • ⭐ ${s.points || 0} Poin`);
    }
  });

  lines.push('────────────────────');
  lines.push('Tekan "🚀 Selesai Hari Ini (Kirim Sheet B6)" setelah selesai untuk mengirim nilai ke Google Sheet B6!');
  return lines.join('\n');
}

const WEB_LESSON_HANDLERS = {
  vocab: vocabHandler,
  reading: readingHandler,
  grammar: grammarHandler,
  listening: listeningHandler
};

async function invokeWebLessonHandler(skill, todayKey, extraBody = {}) {
  const fn = WEB_LESSON_HANDLERS[skill];
  if (!fn) throw new Error(`Handler materi tidak ditemukan: ${skill}`);
  let statusCode = 200;
  let captured = null;
  const mockReq = {
    method: 'POST',
    headers: {},
    query: {},
    body: { date: todayKey, ...extraBody }
  };
  const mockRes = {
    statusCode: 200,
    headersSent: false,
    setHeader() { return this; },
    status(code) { statusCode = code; this.statusCode = code; return this; },
    json(data) { captured = data; this.headersSent = true; return this; },
    end() { this.headersSent = true; return this; }
  };
  await fn(mockReq, mockRes);
  if (statusCode >= 200 && statusCode < 300 && captured && typeof captured === 'object' && !captured.error) {
    return captured;
  }
  throw new Error(captured?.error || `Gagal mengambil materi ${skill}`);
}

const MIN_QUIZ_COUNT = {
  vocab: 15,
  grammar: 15,
  reading: 5
};

function hasEnoughQuizzes(skill, payload) {
  if (!payload || typeof payload !== 'object') return false;
  if (skill === 'listening') {
    const items = Array.isArray(payload.items) ? payload.items : [];
    const quizzes = Array.isArray(payload.quizzes) ? payload.quizzes : [];
    return (items.length > 0 || quizzes.length > 0) && !hasIndonesianListeningLeak(payload);
  }
  if (skill === 'vocab') {
    const words = Array.isArray(payload.words) ? payload.words : [];
    const quizzes = Array.isArray(payload.quizzes) ? payload.quizzes : [];
    return words.length >= 5 && quizzes.length >= MIN_QUIZ_COUNT.vocab;
  }
  if (skill === 'grammar') {
    const quizzes = Array.isArray(payload.quizzes) ? payload.quizzes : [];
    return Boolean(payload.topic) && quizzes.length >= MIN_QUIZ_COUNT.grammar;
  }
  if (skill === 'reading') {
    const quizzes = Array.isArray(payload.quizzes) ? payload.quizzes : [];
    return Boolean(payload.paragraph1 || payload.passage) && quizzes.length >= MIN_QUIZ_COUNT.reading;
  }
  const min = MIN_QUIZ_COUNT[skill] || 0;
  if (!min) return true;
  const list = Array.isArray(payload?.quizzes) ? payload.quizzes : [];
  return list.length >= min;
}

export function isValidDailyLesson(skill, payload) {
  if (!DAILY_LESSON_SKILLS.has(skill) || !payload || typeof payload !== 'object') return false;
  const isEnglish = !payload.lang || String(payload.lang).toLowerCase() === 'en';
  if (skill === 'listening' && isEnglish && hasIndonesianListeningLeak(payload)) return false;
  return hasEnoughQuizzes(skill, payload);
}

async function getSharedWebLesson(skill, todayKey = getJakartaDateKey(), chatId = '') {
  const isValidLesson = (item) => {
    if (!item || typeof item !== 'object') return false;
    if (skill === 'listening' && hasIndonesianListeningLeak(item)) return false;
    if (!hasEnoughQuizzes(skill, item)) return false;
    return true;
  };

  const cached = getCachedDailyLesson(skill, todayKey);
  if (isValidLesson(cached)) return cached;

  // On a cold Vercel serverless container, restore the exact daily lesson from Telegram archive first!
  const cloudLesson = await ensureDailyLessonLoadedFromCloud(skill, todayKey, chatId);
  if (isValidLesson(cloudLesson)) return cloudLesson;

  const fresh = await invokeWebLessonHandler(
    skill,
    todayKey,
    skill === 'vocab' ? { exclude: getExcludedWordNames() } : {}
  );
  const badFresh = skill === 'listening' && hasIndonesianListeningLeak(fresh);
  if (!badFresh) {
    if (skill === 'vocab' && Array.isArray(fresh.words)) {
      recordVocabBatch(fresh.words, todayKey);
    }
    setCachedDailyLesson(skill, fresh, todayKey);
    await syncDailyLessonBundleToCloud(chatId || getDefaultChatId(), todayKey);
  }
  return fresh;
}

function convertWebQuizItemToTelegram(item, transcript = '') {
  if (!item || !Array.isArray(item.options) || item.options.length < 2) return null;
  const opts = item.options.slice(0, 4).map((o) => String(o ?? ''));
  let answerIndex = Number.isInteger(item.answerIndex) ? item.answerIndex : -1;
  if (answerIndex < 0 || answerIndex >= opts.length) {
    const rawAns = String(item.answer ?? '').trim();
    answerIndex = opts.findIndex((o) => o === rawAns);
    if (answerIndex === -1) {
      const lower = rawAns.toLowerCase();
      answerIndex = opts.findIndex((o) => o.trim().toLowerCase() === lower);
    }
  }
  if (answerIndex < 0) answerIndex = 0;

  const TYPE_LABELS = {
    fill_blank: '✏️ Lengkapi Kalimat',
    'fill-in-blank': '✏️ Lengkapi Kalimat',
    synonym: '🔁 Sinonim',
    antonym: '⚖️ Antonim',
    synonym_antonym: '🔁 Sinonim / Antonim',
    en_to_id: '🇬🇧→🇮🇩 Arti / Terjemahan',
    id_to_en: '🇮🇩→🇬🇧 Terjemahan Inggris',
    definition_en: '📘 Definisi (English)',
    definition: '📘 Definisi (English)',
    error_check: '🔍 Koreksi Kalimat'
  };
  const rawQuestion = String(item.question || '').trim();
  const typeLabel = TYPE_LABELS[String(item.type || '').trim()] || '';
  const question = typeLabel && !rawQuestion.startsWith(typeLabel)
    ? `[${typeLabel}]\n${rawQuestion}`
    : rawQuestion;

  return {
    transcript: String(transcript || item.transcript || '').trim(),
    question,
    options: opts,
    answerIndex,
    explanation: String(item.explanation || '').trim()
  };
}

async function generateVocabPack(chatId = '', requestedCategory = '', requestedLevel = '') {
  const todayKey = getJakartaDateKey();
  const hasExplicit = Boolean(requestedCategory && requestedCategory !== 'current') || Boolean(requestedLevel && requestedLevel !== 'current');
  // Strict all-day lock: check existing locked default lesson first!
  let lockedDefault = getCachedDailyLesson('vocab', todayKey, 'default');
  if (!isValidDailyLesson('vocab', lockedDefault)) {
    lockedDefault = await ensureDailyLessonLoadedFromCloud('vocab', todayKey, chatId);
  }
  let webData = isValidDailyLesson('vocab', lockedDefault) ? lockedDefault : null;

  if (!webData && hasExplicit) {
    const category = normalizeVocabCategory(requestedCategory);
    const level = normalizeVocabLevel(requestedLevel);
    const variantKey = `${category}:${level}`;
    const fresh = await invokeWebLessonHandler('vocab', todayKey, {
      category,
      level,
      forceRefresh: true,
      exclude: getExcludedWordNames()
    });
    webData = {
      ...fresh,
      category: fresh.category || category,
      level: fresh.level || level,
      date: todayKey
    };
    if (Array.isArray(webData.words)) {
      recordVocabBatch(webData.words, todayKey);
    }
    setCachedDailyLesson('vocab', webData, todayKey, variantKey);
    setCachedDailyLesson('vocab', webData, todayKey, 'default');
    await syncDailyLessonBundleToCloud(chatId || getDefaultChatId(), todayKey);
  } else if (!webData) {
    webData = await getSharedWebLesson('vocab', todayKey, chatId);
  }

  const resolvedCat = normalizeVocabCategory(webData?.category);
  const resolvedLv = normalizeVocabLevel(webData?.level);
  const catMeta = VOCAB_CATEGORY_META[resolvedCat] || VOCAB_CATEGORY_META.kampus;
  const lvMeta = VOCAB_LEVEL_META[resolvedLv] || VOCAB_LEVEL_META.sedang;
  const words = Array.isArray(webData.words) ? webData.words : [];
  const quizzes = (Array.isArray(webData.quizzes) ? webData.quizzes : [])
    .map((q) => convertWebQuizItemToTelegram(q))
    .filter((q) => q && q.question && q.options.length >= 2)
    .slice(0, 25);
  return {
    category: resolvedCat,
    categoryLabel: webData.categoryLabel || catMeta.label,
    categoryIcon: catMeta.icon,
    level: resolvedLv,
    levelLabel: webData.levelLabel || lvMeta.label,
    levelIcon: lvMeta.icon,
    words,
    quizzes
  };
}

async function generateReadingPack(chatId = '', themeId = '', requestedLevel = '') {
  const todayKey = getJakartaDateKey();
  const chosenTheme = themeId && themeId !== 'current'
    ? READING_THEMES.find((t) => t.id === themeId)
    : null;
  const level = requestedLevel && requestedLevel !== 'current'
    ? normalizeReadingLevel(requestedLevel)
    : '';
  const meta = READING_LEVEL_META[level || 'sedang'] || READING_LEVEL_META.sedang;

  // Strict all-day lock: if already selected today, always return that exact passage & quiz!
  let lockedDefault = getCachedDailyLesson('reading', todayKey, 'default');
  if (!isValidDailyLesson('reading', lockedDefault)) {
    lockedDefault = await ensureDailyLessonLoadedFromCloud('reading', todayKey, chatId);
  }
  let webData = isValidDailyLesson('reading', lockedDefault) ? lockedDefault : null;

  if (!webData && (chosenTheme || level)) {
    const targetLevel = level || 'sedang';
    const fresh = await invokeWebLessonHandler('reading', todayKey, {
      level: targetLevel,
      theme: chosenTheme ? chosenTheme.label : '',
      forceRefresh: true
    });
    webData = {
      ...fresh,
      level: fresh.level || targetLevel,
      levelLabel: fresh.levelLabel || meta.label,
      theme: fresh.theme || chosenTheme?.label || 'Daily Reading',
      date: todayKey
    };
    const resolvedLv = normalizeReadingLevel(webData.level || targetLevel);
    setCachedDailyLesson('reading', webData, todayKey, resolvedLv);
    setCachedDailyLesson('reading', webData, todayKey, 'default');
    await syncDailyLessonBundleToCloud(chatId || getDefaultChatId(), todayKey);
  } else if (!webData) {
    webData = await getSharedWebLesson('reading', todayKey, chatId);
    if (webData?.level) {
      setCachedDailyLesson('reading', webData, todayKey, normalizeReadingLevel(webData.level));
    }
  }

  const resolvedLevel = webData?.level ? normalizeReadingLevel(webData.level) : 'sedang';
  const resolvedMeta = READING_LEVEL_META[resolvedLevel] || READING_LEVEL_META.sedang;
  const title = String(webData.theme || webData.title || chosenTheme?.label || 'Daily Reading');
  const passageParts = [webData.paragraph1, webData.paragraph2, webData.paragraph3]
    .filter(Boolean)
    .map((p) => String(p).trim());
  const passage = passageParts.length > 0 ? passageParts.join('\n\n') : String(webData.passage || '');
  const vocabularyMap = webData.vocabularyMap && typeof webData.vocabularyMap === 'object'
    ? webData.vocabularyMap
    : null;
  const rawQuizzes = Array.isArray(webData.quizzes)
    ? webData.quizzes
    : webData.question
      ? [{
          question: webData.question,
          options: webData.options,
          answer: webData.answer,
          explanation: webData.explanation
        }]
      : [];
  const quizzes = rawQuizzes
    .map((q) => convertWebQuizItemToTelegram(q))
    .filter((q) => q && q.question && q.options.length >= 2)
    .slice(0, 5);
  return {
    level: resolvedLevel,
    levelLabel: String(webData.levelLabel || resolvedMeta.label),
    levelIcon: resolvedMeta.icon,
    title,
    passage,
    vocabularyMap,
    quizzes
  };
}

async function generateGrammarPack(chatId = '', requestedLevel = '') {
  const todayKey = getJakartaDateKey();
  const targetKey = String(chatId || getDefaultChatId() || '');
  // ALWAYS hydrate permanent pinned #SYNC grammar history before picking any topic on cold serverless deploys!
  if (targetKey) {
    const metaInfo = await loadCloudState(targetKey, todayKey).catch(() => null);
    if (metaInfo?.archiveDate === todayKey && metaInfo?.archiveFileId) {
      await downloadDailyLessonBundle(metaInfo.archiveFileId, todayKey).catch(() => false);
    } else if (metaInfo?.prevArchiveFileId) {
      await downloadDailyLessonBundle(metaInfo.prevArchiveFileId, todayKey).catch(() => false);
    }
  }

  // Strict all-day lock: once a grammar topic is chosen today, keep serving that exact topic & quiz all day!
  const lockedDefault = getCachedDailyLesson('grammar', todayKey, 'default');
  let webData = isValidDailyLesson('grammar', lockedDefault) ? lockedDefault : null;

  if (!webData && requestedLevel && requestedLevel !== 'current') {
    const level = normalizeGrammarLevel(requestedLevel);
    const meta = GRAMMAR_LEVEL_META[level] || GRAMMAR_LEVEL_META.menengah;
    const learnedTopics = getLearnedTopicsForLevel(level);
    const roadmapPlan = pickNextGrammarTopic(level, { excludeTopics: learnedTopics });
    const fresh = await invokeWebLessonHandler('grammar', todayKey, {
      level,
      topic: roadmapPlan.topic,
      excludeTopics: roadmapPlan.learnedTopics,
      history: getGrammarHistory(),
      forceRefresh: true
    });
    webData = {
      ...fresh,
      level,
      levelLabel: fresh.levelLabel || meta.label,
      date: todayKey
    };
    setCachedDailyLesson('grammar', webData, todayKey, level);
    setCachedDailyLesson('grammar', webData, todayKey, 'default');
    await syncDailyLessonBundleToCloud(chatId || getDefaultChatId(), todayKey);
  } else if (!webData) {
    webData = await getSharedWebLesson('grammar', todayKey, chatId);
    if (webData?.level) {
      setCachedDailyLesson('grammar', webData, todayKey, normalizeGrammarLevel(webData.level));
    }
  }

  const resolvedLevel = webData?.level ? normalizeGrammarLevel(webData.level) : 'menengah';
  const resolvedMeta = GRAMMAR_LEVEL_META[resolvedLevel] || GRAMMAR_LEVEL_META.menengah;
  const rm = pickNextGrammarTopic(resolvedLevel, {
    excludeTopics: getLearnedTopicsForLevel(resolvedLevel),
    requestedTopic: String(webData?.topic || '')
  });
  const examples = (Array.isArray(webData.examples) ? webData.examples : []).map((ex) => {
    if (typeof ex === 'string') return ex;
    if (ex && typeof ex === 'object') {
      const en = String(ex.en || '').trim();
      const id = String(ex.id || '').trim();
      return id ? `"${en}"\n  (${id})` : `"${en}"`;
    }
    return '';
  }).filter(Boolean);
  const quizzes = (Array.isArray(webData.quizzes) ? webData.quizzes : [])
    .map((q) => convertWebQuizItemToTelegram(q))
    .filter((q) => q && q.question && q.options.length >= 2)
    .slice(0, 25);
  return {
    level: resolvedLevel,
    levelLabel: String(webData.levelLabel || resolvedMeta.label),
    levelIcon: resolvedMeta.icon,
    topic: String(webData.topic || rm.topic || 'Daily Grammar'),
    explanation: String(webData.explanation || ''),
    formula: String(webData.formula || ''),
    examples,
    usageNotes: String(webData.usageNotes || ''),
    topicIndex: Number(webData.topicIndex) || rm.topicIndex,
    totalTopics: Number(webData.totalTopics) || rm.totalTopics,
    completedCount: Math.max(Number(webData.completedCount) || 0, rm.completedCount),
    nextRecommendedTopic: String(webData.nextRecommendedTopic || rm.nextRecommendedTopic || ''),
    nextRecommendedLevel: String(webData.nextRecommendedLevel || rm.nextRecommendedLevel || resolvedLevel),
    nextRecommendedLevelLabel: String(webData.nextRecommendedLevelLabel || rm.nextRecommendedLevelLabel || ''),
    levelCompleted: Boolean(webData.levelCompleted || rm.levelCompleted),
    quizzes
  };
}

async function generateListeningPack(chatId = '', options = {}) {
  const todayKey = getJakartaDateKey();
  const targetKey = String(chatId || getDefaultChatId() || '');
  // ALWAYS hydrate permanent Listening anti-repeat memory from pinned #SYNC + archive bundle!
  if (targetKey) {
    const metaInfo = await loadCloudState(targetKey, todayKey).catch(() => null);
    if (metaInfo?.archiveDate === todayKey && metaInfo?.archiveFileId) {
      await downloadDailyLessonBundle(metaInfo.archiveFileId, todayKey).catch(() => false);
    } else if (metaInfo?.prevArchiveFileId) {
      await downloadDailyLessonBundle(metaInfo.prevArchiveFileId, todayKey).catch(() => false);
    }
  }

  // Strict all-day lock: once a listening pack is chosen today, replay that exact audio & quiz all day!
  const lockedDefault = getCachedDailyLesson('listening', todayKey, 'default');
  let webData = isValidDailyLesson('listening', lockedDefault) ? lockedDefault : null;

  const requestedLevel = options?.level ? normalizeListeningLevel(options.level) : '';
  const requestedThemeId = String(options?.themeId || '').trim();

  if (!webData && requestedLevel && requestedThemeId && requestedThemeId !== 'current') {
    const th = resolveListeningTheme(requestedThemeId);
    const fresh = await invokeWebLessonHandler('listening', todayKey, {
      level: requestedLevel,
      themeId: th.id,
      theme: th.en,
      forceRefresh: true,
      history: getListeningHistory()
    });
    webData = {
      ...fresh,
      level: requestedLevel,
      levelLabel: fresh.levelLabel || LISTENING_LEVEL_META[requestedLevel]?.label || 'Sedang (B1–B2)',
      themeId: fresh.themeId || th.id,
      theme: fresh.theme || th.en,
      themeLabel: fresh.themeLabel || th.label,
      date: todayKey
    };
    const variantKey = `${requestedLevel}:${th.id}`;
    setCachedDailyLesson('listening', webData, todayKey, variantKey);
    setCachedDailyLesson('listening', webData, todayKey, 'default');
    if (Array.isArray(webData.items)) {
      recordListeningItems(webData.items, webData.theme, requestedLevel, todayKey);
    }
    if (targetKey) {
      await saveCloudState(targetKey, todayKey).catch(() => {});
      await syncDailyLessonBundleToCloud(targetKey, todayKey).catch(() => {});
    }
  } else if (!webData) {
    webData = await getSharedWebLesson('listening', todayKey, chatId);
  }

  const resolvedLevel = normalizeListeningLevel(webData?.level || requestedLevel || 'sedang');
  const lm = LISTENING_LEVEL_META[resolvedLevel] || LISTENING_LEVEL_META.sedang;
  const resolvedTheme = resolveListeningTheme(webData?.themeId || webData?.theme || requestedThemeId || 'daily');
  const items = Array.isArray(webData.items) ? webData.items : [];
  const quizzes = items.length > 0
    ? items
        .map((it) => convertWebQuizItemToTelegram(it, it.transcript))
        .filter((q) => q && q.question && q.options.length >= 2)
        .slice(0, 5)
    : (Array.isArray(webData.quizzes) ? webData.quizzes : [])
        .map((q) => convertWebQuizItemToTelegram(q, webData.transcript || ''))
        .filter((q) => q && q.question && q.options.length >= 2)
        .slice(0, 5);
  return {
    level: resolvedLevel,
    levelLabel: String(webData.levelLabel || lm.label),
    levelIcon: lm.icon,
    themeId: resolvedTheme.id,
    theme: String(webData.theme || resolvedTheme.en),
    themeLabel: String(webData.themeLabel || resolvedTheme.label),
    transcript: String(webData.transcript || ''),
    quizzes
  };
}

async function loadQuizPackForSkill(skill, chatId = '') {
  if (skill === 'vocab') return generateVocabPack(chatId);
  if (skill === 'reading') return generateReadingPack(chatId);
  if (skill === 'grammar') return generateGrammarPack(chatId);
  if (skill === 'listening') return generateListeningPack(chatId);
  return { quizzes: [] };
}

async function sendQuizQuestion(chatId, skill) {
  const session = activeQuizByChatId.get(String(chatId));
  if (!session || session.skill !== skill) return;
  const q = session.quizzes[session.index];
  if (!q) return;

  const tsMin = Number.isInteger(session.tsMin)
    ? session.tsMin
    : getQuizTimestampMinute(session.startedAt || Date.now());
  session.tsMin = tsMin;

  const opts = (q.options || []).slice(0, 4);
  // Only Reading keeps options below the question with compact [A][B][C][D] buttons.
  // Grammar, Vocab, and Listening put answers directly inside stacked inline buttons when they fit Telegram's 62-char button limit.
  const useInlineButtonOptions = skill !== 'reading' && opts.every((o) => String(o || '').trim().length <= 59);
  const optionsText = opts
    .map((opt, idx) => `${String.fromCharCode(65 + idx)}. ${String(opt || '').trim()}`)
    .join('\n');
  const rows = useInlineButtonOptions
    ? opts.map((opt, idx) => [
        {
          text: `${String.fromCharCode(65 + idx)}. ${String(opt || '').trim()}`.slice(0, 62),
          callback_data: buildStatelessQuizCallback(skill, session.index, idx, session.correct, tsMin)
        }
      ])
    : [
        opts.map((_, idx) => ({
          text: String.fromCharCode(65 + idx),
          callback_data: buildStatelessQuizCallback(skill, session.index, idx, session.correct, tsMin)
        }))
      ];
  if (skill === 'listening' && q.transcript) {
    rows.push([
      { text: '📝 Lihat Teks Transkrip Audio', callback_data: `lt:${session.index}` }
    ]);
  }
  if (session.index > 0) {
    rows.push([
      {
        text: `🛑 Selesai & Simpan Nilai (${session.correct}/${session.index})`,
        callback_data: buildStatelessQuizStopCallback(skill, session.index, session.correct, tsMin)
      }
    ]);
  }
  rows.push([MENU_HOME_BUTTON]);
  const keyboard = { inline_keyboard: rows };
  const scoreHint = session.index > 0 ? ` • Benar: ${session.correct}/${session.index}` : '';

  // For Listening: send compact single-question Voice Note (OGG/Opus, NOT music playlist!)
  // and delete the previous question's audio so nothing piles up on tablet storage or replays in a loop.
  if (skill === 'listening' && q.transcript) {
    if (session.lastAudioMsgId) {
      await deleteMessageSafe(chatId, session.lastAudioMsgId);
      session.lastAudioMsgId = 0;
    }
    const voice = session.index % 2 === 0 ? 'Kore' : 'Charon';
    const audioCaption = useInlineButtonOptions
      ? `🎧 Soal ${session.index + 1}/${session.quizzes.length}${scoreHint}\nDengarkan pesan suara di atas, lalu pilih jawaban:\n\n❓ ${q.question}`.slice(0, 1000)
      : `🎧 Soal ${session.index + 1}/${session.quizzes.length}${scoreHint}\nDengarkan pesan suara di atas, lalu ketuk A/B/C/D:\n\n❓ ${q.question}\n\n${optionsText}`.slice(0, 1000);
    try {
      const { buffer } = await synthesizeSpeechWithGemini({
        text: q.transcript,
        voice,
        timeoutMs: 14000
      });
      let sent = null;
      try {
        sent = await sendVoiceBuffer(chatId, buffer, audioCaption, keyboard, { protectContent: true });
      } catch (voiceErr) {
        console.warn('[Telegram sendVoice fallback to sendAudio]:', voiceErr?.message || voiceErr);
        sent = await sendAudioBuffer(
          chatId,
          buffer,
          `listening-${session.index + 1}.wav`,
          audioCaption,
          keyboard,
          `Listening Soal ${session.index + 1}/${session.quizzes.length}`,
          { protectContent: true }
        );
      }
      if (sent?.message_id) {
        session.lastAudioMsgId = Number(sent.message_id);
        saveTelegramState();
      }
      return;
    } catch (err) {
      console.warn('[Telegram Listening TTS fallback to text]:', err?.message || err);
      const fallbackText = useInlineButtonOptions
        ? `⚠️ Audio sementara belum tersedia, berikut teks dialognya:\n"${q.transcript}"\n\n❓ Soal ${session.index + 1}/${session.quizzes.length}${scoreHint}:\n${q.question}`
        : `⚠️ Audio sementara belum tersedia, berikut teks dialognya:\n"${q.transcript}"\n\n❓ Soal ${session.index + 1}/${session.quizzes.length}${scoreHint}:\n${q.question}\n\n${optionsText}\n\nPilih jawaban:`;
      await sendMessage(chatId, fallbackText, keyboard);
      return;
    }
  }

  const dialoguePrefix = q.transcript ? `🎧 Dialogue:\n"${q.transcript}"\n\n` : '';
  const bodyText = useInlineButtonOptions
    ? `${dialoguePrefix}❓ Soal ${session.index + 1}/${session.quizzes.length}${scoreHint}:\n${q.question}`
    : `${dialoguePrefix}❓ Soal ${session.index + 1}/${session.quizzes.length}${scoreHint}:\n${q.question}\n\n${optionsText}\n\nPilih jawaban:`;
  await sendMessage(chatId, bodyText, keyboard);
}

async function invokeWritingHandler(body) {
  let statusCode = 200;
  let captured = null;
  const mockReq = {
    method: 'POST',
    headers: {},
    query: {},
    body
  };
  const mockRes = {
    statusCode: 200,
    headersSent: false,
    setHeader() { return this; },
    status(code) { statusCode = code; this.statusCode = code; return this; },
    json(data) { captured = data; this.headersSent = true; return this; },
    end() { this.headersSent = true; return this; }
  };
  await writingHandler(mockReq, mockRes);
  if (statusCode >= 200 && statusCode < 300 && captured && typeof captured === 'object' && !captured.error) {
    return captured;
  }
  throw new Error(captured?.error || 'Gagal memproses latihan Writing.');
}

function writingMenuKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '🇮🇩 → 🇬🇧 Terjemah Indo ke Inggris', callback_data: 'wrt:id_to_en:medium' }
      ],
      [
        { text: '🇬🇧 → 🇮🇩 Terjemah Inggris ke Indo', callback_data: 'wrt:en_to_id:medium' }
      ],
      [
        { text: '🎯 Tantangan Misi Menulis', callback_data: 'wrt:challenge:medium' }
      ],
      [
        { text: '🏆 Esai / Topik Harian', callback_data: 'wrt:essay:medium' }
      ],
      [MENU_HOME_BUTTON]
    ]
  };
}

function writingTranslationControlsKeyboard(direction, difficulty) {
  const oppDir = direction === 'en_to_id' ? 'id_to_en' : 'en_to_id';
  const oppLabel = direction === 'en_to_id' ? '🔄 Ubah ke 🇮🇩→🇬🇧' : '🔄 Ubah ke 🇬🇧→🇮🇩';
  return {
    inline_keyboard: [
      [
        { text: `${difficulty === 'easy' ? '● ' : ''}Dasar`, callback_data: `wrt:${direction}:easy` },
        { text: `${difficulty === 'medium' ? '● ' : ''}Menengah`, callback_data: `wrt:${direction}:medium` },
        { text: `${difficulty === 'hard' ? '● ' : ''}Akademik`, callback_data: `wrt:${direction}:hard` }
      ],
      [
        { text: oppLabel, callback_data: `wrt:${oppDir}:${difficulty}` },
        { text: '🔁 Kalimat Baru', callback_data: `wrt:${direction}:${difficulty}` }
      ],
      [
        { text: '✍️ Menu Writing', callback_data: 'cmd:writing' },
        MENU_HOME_BUTTON
      ]
    ]
  };
}

async function startTelegramWritingMode(chatId, linkCode, mode, difficulty = 'medium') {
  const key = String(chatId);
  const diff = ['easy', 'medium', 'hard'].includes(difficulty) ? difficulty : 'medium';
  const { dateKey: todayDateKey } = getJakartaNow();

  if (mode === 'id_to_en' || mode === 'en_to_id') {
    const item = await invokeWritingHandler({
      mode: 'generate_translation',
      direction: mode,
      difficulty: diff
    });
    pendingWritingByChatId.set(key, {
      kind: 'translation',
      linkCode,
      direction: mode,
      difficulty: diff,
      topic: item.topic || 'Umum',
      sourceText: item.sourceText,
      sampleAnswer: item.sampleAnswer || '',
      startedAt: Date.now()
    });
    saveTelegramState();
    await saveCloudState(key, todayDateKey);

    const dirTitle = mode === 'en_to_id'
      ? '🇬🇧 → 🇮🇩 Terjemahkan ke Bahasa Indonesia'
      : '🇮🇩 → 🇬🇧 Terjemahkan ke Bahasa Inggris';
    const diffLabel = diff === 'easy' ? 'Dasar' : diff === 'hard' ? 'Akademik' : 'Menengah';
    const vocabHint = Array.isArray(item.keyVocab) && item.keyVocab.length > 0
      ? `\n\n🔑 Kosakata Bantu:\n${item.keyVocab.map((v) => `• ${v.word} = ${v.meaning}`).join('\n')}`
      : '';
    const ctxHint = item.contextHint ? `\n💡 Petunjuk: ${item.contextHint}` : '';

    await sendMessage(
      key,
      `${dirTitle} (${diffLabel} • ${item.topic || 'Umum'})\n\n"${item.sourceText}"${ctxHint}${vocabHint}\n\nBalas pesan ini langsung dengan terjemahan Anda! AI akan menilai ketepatan makna, grammar & gaya alami seperti di Web.`,
      writingTranslationControlsKeyboard(mode, diff)
    );
    return;
  }

  if (mode === 'challenge') {
    const chal = await invokeWritingHandler({
      mode: 'generate_challenge',
      difficulty: diff
    });
    pendingWritingByChatId.set(key, {
      kind: 'challenge',
      linkCode,
      difficulty: diff,
      title: chal.title,
      scenario: chal.scenario || '',
      instruction: chal.instruction || '',
      targetWords: Number(chal.targetWords || 35),
      requiredKeywords: Array.isArray(chal.requiredKeywords) ? chal.requiredKeywords : [],
      tone: chal.tone || '',
      startedAt: Date.now()
    });
    saveTelegramState();
    await saveCloudState(key, todayDateKey);

    const kwLine = (chal.requiredKeywords || []).length > 0
      ? `\n🏷️ Kata kunci wajib: ${chal.requiredKeywords.join(', ')}`
      : '';
    const starterLine = chal.exampleStarter ? `\n✨ Contoh pembuka: "${chal.exampleStarter}"` : '';

    await sendMessage(
      key,
      `🎯 Tantangan Misi Menulis: ${chal.title}\n\n📌 Situasi: ${chal.scenario}\n✍️ Tugas: ${chal.instruction}\n📏 Target: ~${chal.targetWords || 35} kata${kwLine}\n🎭 Nada: ${chal.tone || 'Natural'}${starterLine}\n\nBalas pesan ini dengan tulisan Bahasa Inggris Anda!`,
      {
        inline_keyboard: [
          [
            { text: `${diff === 'easy' ? '● ' : ''}Santai`, callback_data: 'wrt:challenge:easy' },
            { text: `${diff === 'medium' ? '● ' : ''}Menengah`, callback_data: 'wrt:challenge:medium' },
            { text: `${diff === 'hard' ? '● ' : ''}Menantang`, callback_data: 'wrt:challenge:hard' }
          ],
          [
            { text: '🎲 Tantangan Baru', callback_data: `wrt:challenge:${diff}` },
            { text: '✍️ Menu Writing', callback_data: 'cmd:writing' }
          ],
          [MENU_HOME_BUTTON]
        ]
      }
    );
    return;
  }

  // Default: essay / daily topic matching Web's Writing Academy
  const prompts = [
    { title: 'Morning Warm-up', prompt: 'Describe your typical morning routine before starting your main activities of the day.', minWords: 25, keywords: ['usually', 'morning'] },
    { title: 'Memorable Teaching Moment', prompt: 'Tell a short story about a memorable moment with your students that made you feel proud or inspired.', minWords: 35, keywords: ['students', 'inspired'] },
    { title: 'Technology in Class', prompt: 'Do digital tools and AI make university students better learners, or do they reduce deep thinking? Share your view.', minWords: 45, keywords: ['however', 'learning'] },
    { title: 'Tough Student Question', prompt: 'Explain how you respond when a student respectfully challenges your opinion during a classroom discussion.', minWords: 45, keywords: ['perspective', 'evidence'] },
    { title: 'Why Reading Still Matters', prompt: 'Write a persuasive paragraph encouraging young people to read full books instead of relying only on short videos.', minWords: 50, keywords: ['therefore', 'critical'] }
  ];
  const seedNum = todayDateKey.split('-').reduce((acc, part) => acc * 31 + Number(part || 0), 0);
  const picked = prompts[Math.abs(seedNum) % prompts.length];

  pendingWritingByChatId.set(key, {
    kind: 'essay',
    linkCode,
    title: picked.title,
    topic: picked.prompt,
    minWords: picked.minWords,
    requiredKeywords: picked.keywords,
    startedAt: Date.now()
  });
  saveTelegramState();
  await saveCloudState(key, todayDateKey);

  await sendMessage(
    key,
    `🏆 Esai Harian: ${picked.title}\n\n"${picked.prompt}"\n\n📏 Target: ~${picked.minWords} kata\n🏷️ Kata kunci disarankan: ${picked.keywords.join(', ')}\n\nBalas pesan ini langsung dengan paragraf Bahasa Inggris Anda (minimal 5 kata). AI akan mengoreksi grammar, kosakata, & versi native! ✅`,
    {
      inline_keyboard: [
        [
          { text: '🇮🇩→🇬🇧 Coba Terjemahan', callback_data: 'wrt:id_to_en:medium' },
          { text: '✍️ Menu Writing', callback_data: 'cmd:writing' }
        ],
        [MENU_HOME_BUTTON]
      ]
    }
  );
}

export async function dispatchTelegramAction(chatId, linkCode, action, payload = {}) {
  const record = getOrCreateLinkRecord(linkCode);
  const targetChatId = String(chatId || record?.chatId || '');
  if (!targetChatId) {
    throw new Error('Akun Telegram belum tertaut. Kirim /start <KODE> ke bot Anda.');
  }

  const isManual = Boolean(payload.manual);
  const { dateKey: todayDateKey } = getJakartaNow();
  const ledger = getAutoLedger(targetChatId, todayDateKey);

  // Always hydrate latest persistent scores/events from Telegram pinned scoreboard on cold containers
  if (['progress', 'finish', 'semangat', 'hourly_motivation', 'vocab', 'weekly_vocab', 'reading', 'grammar', 'listening', 'writing'].includes(action)) {
    await loadCloudState(targetChatId, todayDateKey, {
      force: action === 'finish' || action === 'progress' || action === 'hourly_motivation'
    });
  }

  if (action === 'menu') {
    const existingQuiz = activeQuizByChatId.get(targetChatId);
    if (existingQuiz?.lastAudioMsgId) {
      await deleteMessageSafe(targetChatId, existingQuiz.lastAudioMsgId);
    }
    const hadPendingWriting = pendingWritingByChatId.delete(targetChatId);
    const hadActiveQuiz = activeQuizByChatId.delete(targetChatId);
    if (hadActiveQuiz) {
      getCloudMeta(targetChatId).lastQuizState = null;
    }
    if (hadPendingWriting || hadActiveQuiz) {
      saveTelegramState();
      await saveCloudState(targetChatId, todayDateKey, record).catch(() => {});
    }
    await sendMessage(targetChatId, 'Pilih latihan atau fitur yang ingin kamu buka:', mainMenuKeyboard());
    return { sent: true };
  }

  if (action === 'semangat') {
    if (!isManual && ledger.morningSent) {
      return { sent: false, skipped: true, reason: 'already_sent_today' };
    }
    const { hhmm } = getJakartaNow();
    const curHour = Number(hhmm.slice(0, 2));
    const sum = buildMergedDailySummary(record, todayDateKey);
    const skillNames = {
      speaking: 'Speaking',
      listening: 'Listening',
      reading: 'Reading',
      writing: 'Writing',
      vocab: 'Vocab',
      grammar: 'Grammar'
    };
    const remainingSkills = TG_SKILLS.filter((sk) => !sum.skills?.[sk]?.completed).map((sk) => skillNames[sk]);
    const mot = payload.quote
      ? { quote: payload.quote }
      : await getDailyMotivation({
          refresh: true,
          hour: curHour,
          exclude: ledger.lastQuote ? [ledger.lastQuote] : [],
          remainingSkills,
          completedCount: sum.completedCount,
          totalSkills: TG_SKILLS.length
        });
    ledger.lastQuote = mot.quote;
    const ptsToday = Math.max(0, Math.round(Number(sum.totalPoints) || 0));
    const ptsLine = ptsToday > 0
      ? `\n🏆 Poin Hari Ini: ${ptsToday} Poin (${sum.completedCount}/${TG_SKILLS.length} tugas selesai)`
      : '\n🎯 Yuk mulai kumpulkan poin pertamamu hari ini!';
    const remLine = remainingSkills.length > 0 && sum.completedCount > 0
      ? `\n📌 Sisa: ${remainingSkills.join(', ')}`
      : '';
    await sendMessage(
      targetChatId,
      `🔥 Kata Penyemangat Harian (${todayDateKey})\n\n"${mot.quote}"${ptsLine}${remLine}\n\nPilih latihan cepat di bawah:`,
      mainMenuKeyboard()
    );
    if (!isManual) {
      ledger.morningSent = true;
      record.lastHourlySentSlot = `${todayDateKey}-${String(curHour).padStart(2, '0')}`;
      ledger.lastHourlySlot = record.lastHourlySentSlot;
      saveTelegramState();
    }
    return { sent: true, quote: mot.quote };
  }

  if (action === 'hourly_motivation') {
    const { hhmm } = getJakartaNow();
    const curHour = Number(hhmm.slice(0, 2));
    const hourStr = String(curHour).padStart(2, '0');
    const slotKey = `${todayDateKey}-${hourStr}`;

    // Respect sleeping hours unless manually triggered for testing
    if (!isManual && (curHour < 7 || curHour > 21)) {
      return { sent: false, skipped: true, reason: 'quiet_hours', jakartaTime: hhmm };
    }

    // Stop automatically once all 6 daily tasks are completed!
    const sum = buildMergedDailySummary(record, todayDateKey);
    if (sum.completedCount >= TG_SKILLS.length) {
      return {
        sent: false,
        skipped: true,
        reason: 'all_tasks_completed',
        completedCount: sum.completedCount,
        totalSkills: TG_SKILLS.length
      };
    }

    if (!isManual && (ledger.lastHourlySlot === slotKey || record.lastHourlySentSlot === slotKey)) {
      return { sent: false, skipped: true, reason: 'already_sent_this_hour', slotKey };
    }

    const skillNames = {
      speaking: 'Speaking',
      listening: 'Listening',
      reading: 'Reading',
      writing: 'Writing',
      vocab: 'Vocab',
      grammar: 'Grammar'
    };
    const remainingSkills = TG_SKILLS.filter((sk) => !sum.skills?.[sk]?.completed).map((sk) => skillNames[sk]);
    const mot = await getDailyMotivation({
      refresh: true,
      hour: curHour,
      exclude: ledger.lastQuote ? [ledger.lastQuote] : [],
      remainingSkills,
      completedCount: sum.completedCount,
      totalSkills: TG_SKILLS.length
    });
    ledger.lastQuote = mot.quote;

    const greetingIcon = curHour < 11 ? '🌅' : curHour < 15 ? '☀️' : curHour < 19 ? '🌇' : '🌙';
    const greetingLabel = curHour < 11 ? 'Semangat Pagi' : curHour < 15 ? 'Semangat Siang' : curHour < 19 ? 'Semangat Sore' : 'Semangat Malam';
    const ptsToday = Math.max(0, Math.round(Number(sum.totalPoints) || 0));

    await sendMessage(
      targetChatId,
      `${greetingIcon} ${greetingLabel} (${hourStr}.00 WIB)\n\n"${mot.quote}"\n\n📊 Progres Hari Ini: ${sum.completedCount}/${TG_SKILLS.length} tugas selesai • ${ptsToday} poin\n⏳ Sisa tugas: ${remainingSkills.join(', ')}\n\n(Notif per jam otomatis berhenti begitu semua 6/6 tugas selesai ✅)`,
      mainMenuKeyboard()
    );

    if (!isManual) {
      ledger.lastHourlySlot = slotKey;
      record.lastHourlySentSlot = slotKey;
      saveTelegramState();
    }
    return {
      sent: true,
      quote: mot.quote,
      slotKey,
      completedCount: sum.completedCount,
      remainingSkills
    };
  }

  if (action === 'progress') {
    await sendMessage(targetChatId, formatProgressText(record), mainMenuKeyboard());
    return { sent: true };
  }

  if (action === 'finish') {
    const sum = buildMergedDailySummary(record, todayDateKey);
    const s = sum.skills;
    const details = {
      speaking: s.speaking.score,
      listening: s.listening.score,
      reading: s.reading.score,
      writing: s.writing.score,
      vocab: s.vocab.score,
      grammar: s.grammar.score
    };
    const finalScore = sum.sheetB6Score;

    let sheetOk = false;
    let sheetError = '';
    try {
      await submitScoreToGoogleSheet({ finalScore, details });
      sheetOk = true;
    } catch (err) {
      sheetError = err?.message || 'Gagal terhubung ke Google Apps Script.';
      console.warn('[Telegram Submit Sheet B6 Error]:', sheetError);
    }

    const lines = [
      sheetOk ? '🚀 Laporan Harian Terkirim ke Google Sheet B6!' : '⚠️ Laporan Harian Gagal Terkirim ke Sheet B6',
      `📅 Tanggal: ${todayDateKey}`,
      `📊 Nilai Sheet B6: ${finalScore}%`,
      `🎯 Progres Harian: ${sum.overallPct}% (${sum.completedCount}/6 tugas selesai)`,
      `⭐ Total Poin: ${sum.totalPoints} Poin`,
      '────────────────────',
      `🎤 Speaking: ${details.speaking}/100 (${s.speaking.minutes} mnt)`,
      `🎧 Listening: ${details.listening}/100`,
      `📖 Reading: ${details.reading}/100`,
      `✍️ Writing: ${details.writing}/100`,
      `📚 Vocab: ${details.vocab}/100`,
      `⚙️ Grammar: ${details.grammar}/100`,
      '────────────────────',
      sheetOk
        ? '✅ Nilai Sheet B6 sudah tersimpan sama persis seperti tombol di Web!'
        : `❗ Kendala: ${sheetError}`
    ];

    await sendMessage(targetChatId, lines.join('\n'), mainMenuKeyboard());
    return { sent: true, sheetOk, finalScore, details, error: sheetError || undefined };
  }

  if (action === 'vocab') {
    const requestedCategory = String(payload.category || '').trim();
    const requestedLevel = String(payload.level || '').trim();
    const isResume = requestedCategory === 'current' || requestedLevel === 'current';

    // Strict all-day lock: hydrate cloud archive first!
    // If today's Vocab was already picked (on Web OR Telegram), SKIP all pickers and reopen it immediately!
    const cloudLockedVocab = await ensureDailyLessonLoadedFromCloud('vocab', todayDateKey, targetChatId).catch(() => null);
    const hasLockedVocab = isValidDailyLesson('vocab', cloudLockedVocab) || isValidDailyLesson('vocab', getCachedDailyLesson('vocab', todayDateKey, 'default'));

    if (!hasLockedVocab) {
      if (!requestedCategory && !requestedLevel) {
        await sendMessage(
          targetChatId,
          '📚 Pilih Kategori Kosakata Hari Ini:\n\n• 🎓 Vocab Kampus: kuliah, riset, jurnal & seminar.\n• ☕ Vocab Harian: obrolan santai, rumah & travel.\n• 💼 Vocab Kerja: rapat, email & proyek kantor.\n\n🔒 Pilihan pertama akan dikunci seharian penuh di Web & Telegram agar bisa diulang sampai dikuasai. Besok terbuka pilihan baru!',
          vocabCategoryKeyboard('', '', false)
        );
        return { sent: true };
      }

      if (requestedCategory && !requestedLevel && !isResume) {
        const cat = normalizeVocabCategory(requestedCategory);
        const cm = VOCAB_CATEGORY_META[cat] || VOCAB_CATEGORY_META.kampus;
        await sendMessage(
          targetChatId,
          `📚 Kategori ${cm.icon} ${cm.label} dipilih!\nSekarang pilih tingkat kesulitannya (dikunci seharian penuh):`,
          vocabLevelKeyboard(cat)
        );
        return { sent: true };
      }
    }

    const pack = await generateVocabPack(
      targetChatId,
      isResume ? 'current' : requestedCategory,
      isResume ? 'current' : requestedLevel
    );
    const totalBank = getVocabBankCount();
    const wordLines = pack.words.map((w, i) => {
      const pron = w.pronunciation ? ` /${w.pronunciation}/` : '';
      const synAnt = (w.synonym || w.antonym)
        ? `\n   ${w.synonym ? `Sin: ${w.synonym}` : ''}${w.synonym && w.antonym ? ' • ' : ''}${w.antonym ? `Ant: ${w.antonym}` : ''}`
        : '';
      return `${i + 1}. ${w.word}${pron} — ${w.meaning}${synAnt}\n   Contoh: "${w.example}"`;
    }).join('\n');
    await sendMessage(
      targetChatId,
      `📚 ${pack.categoryIcon} ${pack.categoryLabel} • ${pack.levelIcon} ${pack.levelLabel}\n🔒 Terkunci Hari Ini (${todayDateKey}) — ulangi sampai dikuasai!\n(Anti-Ulang • ${totalBank} kata tersimpan)\n\n${wordLines}\n\nSekarang jawab ${pack.quizzes.length} soal di bawah! Pilihan kategori & level baru terbuka besok. Ketik /review untuk Evaluasi Mingguan. ✅`,
      { inline_keyboard: [[MENU_HOME_BUTTON]] }
    );
    if (pack.quizzes.length > 0) {
      const startedAt = Date.now();
      const tsMin = getQuizTimestampMinute(startedAt);
      activeQuizByChatId.set(targetChatId, {
        skill: 'vocab',
        linkCode: record.linkCode,
        quizzes: pack.quizzes,
        index: 0,
        correct: 0,
        startedAt,
        tsMin
      });
      getCloudMeta(targetChatId).lastQuizState = [SKILL_TO_CODE.vocab, 0, 0, tsMin];
      saveTelegramState();
      await saveCloudState(targetChatId, todayDateKey, record);
      await sendQuizQuestion(targetChatId, 'vocab');
    }
    return { sent: true };
  }

  if (action === 'weekly_vocab') {
    // Hydrate permanent vocab bank across previous days before running weekly refresher
    await ensureDailyLessonLoadedFromCloud('vocab', todayDateKey, targetChatId);
    const review = await invokeWebLessonHandler('vocab', todayDateKey, {
      action: 'weeklyReview',
      days: 0,
      maxQuestions: 20
    });
    const quizzes = (Array.isArray(review?.quizzes) ? review.quizzes : [])
      .map((q) => convertWebQuizItemToTelegram(q))
      .filter((q) => q && q.question && q.options.length >= 2);
    const totalWords = Number(review?.totalWordsInBank) || getVocabBankCount();
    if (quizzes.length === 0) {
      await sendMessage(
        targetChatId,
        '🗓️ Evaluasi Mingguan Kosakata\n\nBelum ada cukup riwayat kosakata yang tersimpan. Kerjakan Daily Vocab (/vocab) dulu ya agar bank kosakata terisi!',
        mainMenuKeyboard()
      );
      return { sent: true };
    }
    const previewWords = (Array.isArray(review?.testedWords) ? review.testedWords : [])
      .slice(0, 12)
      .map((w) => w.word)
      .join(', ');
    await sendMessage(
      targetChatId,
      `🗓️ Evaluasi Mingguan Kosakata\nTotal bank tersimpan: ${totalWords} kosakata (contoh: ${previewWords}${totalWords > 12 ? ', ...' : ''})\n\nSesi ini sengaja mengacak kembali kosakata yang PERNAH dipelajari untuk menyegarkan ingatan! Jawab ${quizzes.length} soal berikut:`
    );
    activeQuizByChatId.set(targetChatId, {
      skill: 'weekly_vocab',
      linkCode: record.linkCode,
      quizzes,
      index: 0,
      correct: 0,
      startedAt: Date.now()
    });
    saveTelegramState();
    await sendWeeklyVocabQuestion(targetChatId);
    return { sent: true };
  }

  if (action === 'reading') {
    const requestedThemeId = String(payload.themeId || '').trim();
    const requestedLevel = String(payload.level || '').trim();

    // Strict all-day lock: hydrate cloud archive first!
    const cloudLockedReading = await ensureDailyLessonLoadedFromCloud('reading', todayDateKey, targetChatId).catch(() => null);
    const hasLockedReading = isValidDailyLesson('reading', cloudLockedReading) || isValidDailyLesson('reading', getCachedDailyLesson('reading', todayDateKey, 'default'));

    if (!hasLockedReading) {
      if (!requestedThemeId && !requestedLevel) {
        await sendMessage(
          targetChatId,
          '📖 Pilih Tingkat Kesulitan Reading Hari Ini:\n\n• 🌱 Mudah (A1–A2): Bacaan pendek & kosakata harian.\n• 📘 Sedang (B1–B2): Artikel berita & kampus alami.\n• 🔥 Sulit (C1): Bacaan analitis & akademik.\n\n🔒 Pilihan pertama akan dikunci seharian penuh di Web & Telegram agar bisa diulang sampai dikuasai.',
          readingLevelKeyboard('', '')
        );
        return { sent: true };
      }

      if (requestedLevel && !requestedThemeId) {
        const level = normalizeReadingLevel(requestedLevel);
        const meta = READING_LEVEL_META[level] || READING_LEVEL_META.sedang;
        await sendMessage(
          targetChatId,
          `📖 Level ${meta.icon} ${meta.label} dipilih!\nSekarang pilih topik artikel hari ini (dikunci seharian penuh):`,
          readingThemeKeyboard('', level)
        );
        return { sent: true };
      }
    }

    const pack = await generateReadingPack(targetChatId, requestedThemeId, requestedLevel);
    const vocabLines = pack.vocabularyMap
      ? Object.entries(pack.vocabularyMap)
          .slice(0, 6)
          .map(([k, v]) => `• ${k}: ${v}`)
          .join('\n')
      : '';
    const vocabBlock = vocabLines ? `\n\n📌 Kosakata Kunci:\n${vocabLines}` : '';
    await sendMessage(
      targetChatId,
      `📖 Reading ${pack.levelIcon} ${pack.levelLabel}: ${pack.title}\n🔒 Terkunci Hari Ini (${todayDateKey}) — ulangi sampai dikuasai!\n\n${pack.passage}${vocabBlock}\n\nJawab ${pack.quizzes.length} pertanyaan pemahaman berikut! Pilihan jawaban tampil utuh di bawah soal — cukup ketuk tombol A/B/C/D. Pilihan baru terbuka besok.`
    );
    if (pack.quizzes.length > 0) {
      const startedAt = Date.now();
      const tsMin = getQuizTimestampMinute(startedAt);
      activeQuizByChatId.set(targetChatId, {
        skill: 'reading',
        linkCode: record.linkCode,
        quizzes: pack.quizzes,
        index: 0,
        correct: 0,
        startedAt,
        tsMin
      });
      getCloudMeta(targetChatId).lastQuizState = [SKILL_TO_CODE.reading, 0, 0, tsMin];
      saveTelegramState();
      await saveCloudState(targetChatId, todayDateKey, record);
      await sendQuizQuestion(targetChatId, 'reading');
    }
    return { sent: true };
  }

  if (action === 'grammar') {
    const requestedLevel = String(payload.level || '').trim();
    // Hydrate permanent pinned cloud grammar history & daily lock BEFORE showing menu or picking topic!
    const cloudMeta = await loadCloudState(targetChatId, todayDateKey).catch(() => null);
    if (cloudMeta?.archiveDate === todayDateKey && cloudMeta?.archiveFileId) {
      await downloadDailyLessonBundle(cloudMeta.archiveFileId, todayDateKey).catch(() => false);
    } else if (cloudMeta?.prevArchiveFileId) {
      await downloadDailyLessonBundle(cloudMeta.prevArchiveFileId, todayDateKey).catch(() => false);
    }

    const hasLockedGrammar = isValidDailyLesson('grammar', getCachedDailyLesson('grammar', todayDateKey, 'default'));

    if (!hasLockedGrammar && !requestedLevel) {
      await sendMessage(
        targetChatId,
        '⚙️ Pilih Tingkat Kesulitan Grammar Hari Ini:\n\n• 🌱 Dasar (A1–A2): Pondasi kalimat harian.\n• 📘 Menengah (B1–B2): Kampus, diskusi & kerja.\n• 🔥 Lanjut (C1): Akademik, seminar & jurnal.\n\n🔒 Materi yang dipilih akan dikunci seharian penuh di Web & Telegram agar bisa diulang sampai dikuasai. Besok otomatis lanjut ke topik berikutnya!',
        grammarLevelKeyboard('', '')
      );
      return { sent: true };
    }

    const pack = await generateGrammarPack(targetChatId, requestedLevel);
    const examples = (pack.examples || []).map((e) => `• ${e}`).join('\n');
    const noteBlock = pack.usageNotes ? `\n\n💡 Catatan: ${pack.usageNotes}` : '';
    const recLine = pack.nextRecommendedTopic
      ? `\n\n🧭 Topik Berikutnya (terbuka besok): ${pack.levelCompleted && pack.nextRecommendedLevelLabel ? `Naik ke ${pack.nextRecommendedLevelLabel} — ` : ''}${pack.nextRecommendedTopic}`
      : '';
    await sendMessage(
      targetChatId,
      `⚙️ Grammar ${pack.levelIcon} ${pack.levelLabel} (Topik ${pack.topicIndex}/${pack.totalTopics} • Selesai ${Math.min(pack.completedCount, pack.totalTopics)}/${pack.totalTopics})\n🔒 Terkunci Hari Ini (${todayDateKey}) — ulangi sampai dikuasai!\n📖 ${pack.topic}\n\n${pack.explanation}\n\nRumus: ${pack.formula}\n${examples}${noteBlock}${recLine}\n\nJawab ${pack.quizzes.length} soal latihan langsung di tombol di bawah! ✅`,
      {
        inline_keyboard: [
          [
            { text: '📋 Lihat Peta 15 Topik', callback_data: `gp:${pack.level}` },
            MENU_HOME_BUTTON
          ]
        ]
      }
    );
    if (pack.quizzes.length > 0) {
      const startedAt = Date.now();
      const tsMin = getQuizTimestampMinute(startedAt);
      activeQuizByChatId.set(targetChatId, {
        skill: 'grammar',
        level: pack.level,
        topic: pack.topic,
        linkCode: record.linkCode,
        quizzes: pack.quizzes,
        index: 0,
        correct: 0,
        startedAt,
        tsMin
      });
      getCloudMeta(targetChatId).lastQuizState = [SKILL_TO_CODE.grammar, 0, 0, tsMin];
      saveTelegramState();
      await saveCloudState(targetChatId, todayDateKey, record);
      await sendQuizQuestion(targetChatId, 'grammar');
    }
    return { sent: true };
  }

  if (action === 'listening') {
    const requestedLevel = String(payload.level || '').trim();
    const requestedThemeId = String(payload.themeId || '').trim();

    // Hydrate permanent Listening anti-repeat memory & today's lock BEFORE showing menus or generating audio!
    const cloudMeta = await loadCloudState(targetChatId, todayDateKey).catch(() => null);
    if (cloudMeta?.archiveDate === todayDateKey && cloudMeta?.archiveFileId) {
      await downloadDailyLessonBundle(cloudMeta.archiveFileId, todayDateKey).catch(() => false);
    } else if (cloudMeta?.prevArchiveFileId) {
      await downloadDailyLessonBundle(cloudMeta.prevArchiveFileId, todayDateKey).catch(() => false);
    }

    const hasLockedListening = isValidDailyLesson('listening', getCachedDailyLesson('listening', todayDateKey, 'default'));

    if (!hasLockedListening) {
      if (!requestedLevel && !requestedThemeId) {
        const memCount = getListeningHistoryCount();
        await sendMessage(
          targetChatId,
          `🎧 Pilih Tingkat Kesulitan Listening Hari Ini:\n\n• 🌱 Mudah (A1–A2): Audio santai & situasi harian bervariasi.\n• 📘 Sedang (B1–B2): Percakapan kampus, perjalanan & kerja.\n• 🔥 Sulit (C1): Seminar, nuansa makna & inferensi.\n\n🔒 Pilihan pertama dikunci seharian penuh di Web & Telegram agar bisa diulang sampai dikuasai.\n🧠 Memori anti-ulang aktif: ${memCount} skenario tersimpan — besok otomatis tersedia audio & soal baru!`,
          listeningLevelKeyboard('', '')
        );
        return { sent: true };
      }

      if (requestedLevel && !requestedThemeId) {
        const lv = normalizeListeningLevel(requestedLevel);
        const lm = LISTENING_LEVEL_META[lv] || LISTENING_LEVEL_META.sedang;
        await sendMessage(
          targetChatId,
          `🎧 Listening ${lm.icon} ${lm.label}\nPilih tema hari ini (dikunci seharian penuh di Web & Telegram):`,
          listeningThemeKeyboard(lv)
        );
        return { sent: true };
      }
    }

    const pack = await generateListeningPack(targetChatId, {
      level: requestedLevel,
      themeId: requestedThemeId
    });
    await sendMessage(
      targetChatId,
      `🎧 Listening ${pack.levelIcon} ${pack.levelLabel}\n📌 Tema: ${pack.themeLabel}\n🔒 Terkunci Hari Ini (${todayDateKey}) — ulangi sampai dikuasai!\n\nAda ${pack.quizzes.length} soal pesan suara ringkas (hemat memori, tanpa download ke daftar musik & otomatis dihapus saat lanjut ke soal berikutnya agar tidak mengulang audio lama!). Teks transkrip otomatis muncul setelah Anda menjawab! ✅`,
      { inline_keyboard: [[MENU_HOME_BUTTON]] }
    );
    if (pack.quizzes.length > 0) {
      const prevSession = activeQuizByChatId.get(targetChatId);
      if (prevSession?.lastAudioMsgId) {
        await deleteMessageSafe(targetChatId, prevSession.lastAudioMsgId);
      }
      const startedAt = Date.now();
      const tsMin = getQuizTimestampMinute(startedAt);
      activeQuizByChatId.set(targetChatId, {
        skill: 'listening',
        level: pack.level,
        themeId: pack.themeId,
        linkCode: record.linkCode,
        quizzes: pack.quizzes,
        index: 0,
        correct: 0,
        startedAt,
        tsMin,
        lastAudioMsgId: 0
      });
      getCloudMeta(targetChatId).lastQuizState = [SKILL_TO_CODE.listening, 0, 0, tsMin];
      saveTelegramState();
      await saveCloudState(targetChatId, todayDateKey, record);
      await sendQuizQuestion(targetChatId, 'listening');
    }
    return { sent: true };
  }

  if (action === 'writing') {
    const requestedMode = String(payload.writingMode || '').trim();
    if (requestedMode) {
      await startTelegramWritingMode(targetChatId, record.linkCode, requestedMode, payload.difficulty || 'medium');
      return { sent: true };
    }
    await sendMessage(
      targetChatId,
      '✍️ Pilih Mode Writing (Sama Persis dengan Web):\n\n• 🇮🇩 → 🇬🇧 Terjemahkan kalimat Indonesia ke Bahasa Inggris\n• 🇬🇧 → 🇮🇩 Terjemahkan kalimat Inggris ke Bahasa Indonesia\n• 🎯 Tantangan Misi Menulis dengan kata kunci wajib\n• 🏆 Esai / Topik Harian dengan koreksi AI lengkap',
      writingMenuKeyboard()
    );
    return { sent: true };
  }

  if (action === 'speaking') {
    const requestedRole = String(payload.role || '').trim();
    if (requestedRole && SPEAKING_ROLES.includes(requestedRole)) {
      await startTelegramSpeakingRole(targetChatId, record.linkCode, requestedRole);
      return { sent: true, role: requestedRole };
    }
    await sendMessage(
      targetChatId,
      '🎤 Mode Speaking Voice / Chat (Bisa Layar Mati!)\n\nPilih partner roleplay di bawah. Setelah memilih, cukup kirim Voice Note 🎙️ atau chat Bahasa Inggris — AI akan membalas dengan teks & suara audio, bahkan saat layar HP mati atau kamu buka aplikasi lain!',
      speakingRoleKeyboard()
    );
    return { sent: true };
  }

  if (action === 'points_notify') {
    const totalPoints = Math.max(0, Math.round(Number(payload.totalPoints ?? record?.latestSummary?.totalPoints) || 0));
    const nowMs = Date.now();
    // Server-side anti-spam guard: skip automatic points alerts during cooldown or if points did not increase
    if (!isManual) {
      if (totalPoints <= 0) {
        return { sent: false, skipped: true, reason: 'no_points' };
      }
      if (nowMs - ledger.lastPointsNotifyAt < POINTS_NOTIFY_COOLDOWN_MS) {
        return { sent: false, skipped: true, reason: 'cooldown_active' };
      }
      if (totalPoints <= ledger.lastNotifiedTotalPoints) {
        return { sent: false, skipped: true, reason: 'points_unchanged' };
      }
    }

    const cheers = [
      'Luar biasa! Konsistensi kecil setiap hari adalah rahasia kefasihan.',
      'Mantap sekali! Setiap poin hari ini mendekatkan Anda ke bahasa Inggris yang natural.',
      'Terus melangkah — dosen yang terus belajar selalu menginspirasi!',
      'Keren! Sedikit demi sedikit, lama-lama jadi fasih.',
      'Alhamdulillah, progres hari ini bertambah. Semangat kejar target berikutnya!'
    ];
    const cheer = cheers[Math.floor(Math.random() * cheers.length)];
    const delta = Math.max(0, Math.round(Number(payload.deltaPoints) || 0));
    const overallPct = Math.min(100, Math.max(0, Math.round(Number(payload.overallPct ?? record?.latestSummary?.overallPct) || 0)));
    const reason = String(payload.reason || 'Latihan Bahasa Inggris di Web').slice(0, 180);
    const reportLines = Array.isArray(payload.reportLines)
      ? payload.reportLines.slice(0, 6).map((l) => `• ${String(l).slice(0, 100)}`).join('\n')
      : '';

    const heading = delta > 0 ? `⭐ +${delta} Poin Baru!` : '⭐ Laporan Poin Hari Ini';
    const msgLines = [
      heading,
      `📌 Aktivitas: ${reason}`,
      `🏆 Total Poin Hari Ini: ${totalPoints} Poin`,
      `🎯 Progres Harian: ${overallPct}%`
    ];
    if (reportLines) {
      msgLines.push('────────────────────', '📋 Aktivitas Web Hari Ini:', reportLines);
    }
    msgLines.push('', `💬 ${cheer}`);

    await sendMessage(targetChatId, msgLines.join('\n'), mainMenuKeyboard());
    ledger.lastPointsNotifyAt = nowMs;
    if (totalPoints > ledger.lastNotifiedTotalPoints) {
      ledger.lastNotifiedTotalPoints = totalPoints;
    }
    return { sent: true, totalPoints, deltaPoints: delta };
  }

  if (action === 'reminder9am') {
    if (!isManual && ledger.reminder9amSent) {
      return { sent: false, skipped: true, reason: 'already_sent_today' };
    }
    const reminderText = await generateTouchingReminder();
    await sendMessage(
      targetChatId,
      `🌅 Pengingat Hangat Jam 09.00 WIB\n\n${reminderText}\n\n🎯 Target kecil pagi ini: cukup 2 menit latihan atau +10 poin pertama! Klik tombol di bawah untuk langsung mulai ✨`,
      mainMenuKeyboard()
    );
    if (!isManual) ledger.reminder9amSent = true;
    return { sent: true, reminder: reminderText };
  }

  if (action === 'custom') {
    await sendMessage(targetChatId, String(payload.message || 'Halo dari Inggrisku!'));
    return { sent: true };
  }

  throw new Error('Aksi Telegram tidak dikenali.');
}

async function startTelegramSpeakingRole(chatId, linkCode, role) {
  const cleanRole = SPEAKING_ROLES.includes(role) ? role : 'Guru Bahasa Inggris';
  const openers = {
    'Guru Bahasa Inggris': 'Hello! Welcome to our voice speaking session. How is your day going? Reply with a voice note or text!',
    'Barista': 'Welcome to Morning Brew Cafe! What can I get started for you today?',
    'Teman': 'Hey friend! So good to talk to you! What have you been up to today?',
    'Kasir': 'Hello! Did you find everything you were looking for today?',
    'Guru Agama': 'Assalamu alaikum! It is wonderful to speak with you. What value or topic would you like to reflect on today?',
    'Kitab Salaf': 'Assalamu alaikum! Which classical lesson or kitab topic would you like to discuss today?'
  };
  const opener = openers[cleanRole] || `Hello! I am your ${cleanRole} today. Let's start talking!`;

  activeSpeakingByChatId.set(String(chatId), {
    linkCode,
    role: cleanRole,
    history: [{ role: 'model', text: opener }],
    startedAt: Date.now(),
    turns: 0
  });

  await sendSpeakingTurnResponse(
    chatId,
    opener,
    `🎤 Roleplay aktif: ${cleanRole}\nKirim Voice Note 🎙️ atau chat Bahasa Inggris (layar HP boleh mati!).\n\nPartner: "${opener}"`
  );
}

async function sendSpeakingTurnResponse(chatId, englishText, captionText) {
  try {
    const { buffer } = await synthesizeSpeechWithGemini({ text: englishText, voice: 'Kore', timeoutMs: 12000 });
    await sendAudioBuffer(chatId, buffer, 'inggrisku-reply.wav', captionText, speakingActiveKeyboard());
  } catch (err) {
    console.info('[Telegram TTS fallback to text]:', err?.message || err);
    await sendMessage(chatId, captionText, speakingActiveKeyboard());
  }
}

async function handleSpeakingTurn(chatId, linkCode, userText, transcribedFromVoice = false) {
  const key = String(chatId);
  let session = activeSpeakingByChatId.get(key);
  if (!session) {
    session = {
      linkCode,
      role: 'Guru Bahasa Inggris',
      history: [],
      startedAt: Date.now(),
      turns: 0
    };
    activeSpeakingByChatId.set(key, session);
  }

  session.turns++;
  const transcript = session.history
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'Student' : 'Partner'}: ${h.text}`)
    .join('\n');

  let aiReply = `Great effort! As your ${session.role}, could you tell me a bit more about that?`;
  try {
    aiReply = await generateTextWithGemini({
      systemInstruction: `You are roleplaying as "${session.role}" speaking natural, warm, friendly English with an Indonesian learner. Reply in 1-2 short spoken sentences only (no markdown, no emojis) so it sounds great as audio.`,
      input: `${transcript}\nStudent: ${userText}\nRespond naturally as ${session.role} in 1-2 short sentences.`,
      thinkingLevel: 'minimal',
      timeoutMs: 12000
    });
  } catch (err) {
    console.info('[Telegram Speaking Reply Fallback]:', err?.message || err);
  }

  session.history.push({ role: 'user', text: userText });
  session.history.push({ role: 'model', text: aiReply });
  if (session.history.length > 16) session.history = session.history.slice(-16);

  const prefix = transcribedFromVoice ? `🗣️ Kamu (VN): "${userText}"\n\n` : '';
  await sendSpeakingTurnResponse(chatId, aiReply, `${prefix}${session.role}: "${aiReply}"`);
}

async function finishTelegramSpeaking(chatId, linkCode) {
  const key = String(chatId);
  const session = activeSpeakingByChatId.get(key);
  activeSpeakingByChatId.delete(key);

  if (!session) {
    await sendMessage(chatId, 'Tidak ada sesi speaking yang aktif. Pilih menu di bawah untuk mulai latihan:', mainMenuKeyboard());
    return;
  }

  const elapsedSec = Math.max(60, Math.min(3600, Math.round((Date.now() - session.startedAt) / 1000)));
  const score = Math.min(100, Math.max(50, 55 + session.turns * 8));
  const { dateKey: todayKey } = getJakartaNow();
  await loadCloudState(key, todayKey);
  recordTelegramEvent(session.linkCode || linkCode, {
    skill: 'speaking',
    seconds: elapsedSec,
    score,
    completed: elapsedSec >= 120 || session.turns >= 3,
    note: `Speaking (${session.role}) via Telegram Voice/Chat (${session.turns} giliran)`
  });
  await saveCloudState(key, todayKey);

  const mins = Math.max(1, Math.round(elapsedSec / 60));
  await sendMessage(
    chatId,
    `🎉 Sesi Speaking (${session.role}) Selesai!\n⏱️ Durasi tercatat: ~${mins} menit (${session.turns} giliran)\n📊 Skor sementara: ${score}/100\n\n✅ Tersimpan permanen & tersinkron ke Web App!`,
    mainMenuKeyboard()
  );
}

async function restoreQuizSessionFromCloud(chatId, skill, qIndex, correctSoFar, tsMin) {
  const key = String(chatId);
  const { dateKey: todayKey } = getJakartaNow();
  await loadCloudState(key, todayKey);
  const pack = await loadQuizPackForSkill(skill, key);
  if (!pack || !Array.isArray(pack.quizzes) || pack.quizzes.length === 0) return null;
  const linkedCode = ensureAutoLinkedCode(key);
  const restored = {
    skill,
    linkCode: linkedCode,
    quizzes: pack.quizzes,
    index: Math.max(0, Math.min(pack.quizzes.length - 1, Number(qIndex) || 0)),
    correct: Math.max(0, Math.min(pack.quizzes.length, Number(correctSoFar) || 0)),
    startedAt: estimateStartedAtFromTsMin(tsMin),
    tsMin: Number(tsMin) || getQuizTimestampMinute()
  };
  activeQuizByChatId.set(key, restored);
  saveTelegramState();
  return restored;
}

async function finishActiveQuizEarly(chatId, skill, statelessMeta = null) {
  ensureTelegramStateLoaded();
  const key = String(chatId);
  const { dateKey: todayKey } = getJakartaNow();
  await loadCloudState(key, todayKey);

  let session = activeQuizByChatId.get(key);
  let answered = session ? session.index : 0;
  let correctCount = session ? session.correct : 0;
  let startedAt = session ? session.startedAt : Date.now() - 180000;
  let totalCount = session?.quizzes?.length || 0;
  let effectiveSkill = session?.skill || skill;
  let linkCode = session?.linkCode || ensureAutoLinkedCode(key);

  if ((!session || (skill && session.skill !== skill)) && statelessMeta) {
    effectiveSkill = statelessMeta.skill;
    answered = statelessMeta.answered;
    correctCount = statelessMeta.correctSoFar;
    startedAt = estimateStartedAtFromTsMin(statelessMeta.tsMin);
    const pack = await loadQuizPackForSkill(effectiveSkill, key);
    totalCount = pack?.quizzes?.length || answered;
    linkCode = ensureAutoLinkedCode(key);
  } else if (!session || (skill && session.skill !== skill)) {
    await sendMessage(chatId, 'Tidak ada kuis aktif saat ini. Ketik /menu untuk mulai latihan.', mainMenuKeyboard());
    return;
  }

  const safeAnswered = Math.max(1, answered);
  const safeCorrect = Math.min(safeAnswered, Math.max(0, correctCount));
  const score = Math.round((safeCorrect / safeAnswered) * 100);
  const elapsedSec = Math.max(120, Math.min(1800, Math.round((Date.now() - startedAt) / 1000)));
  recordTelegramEvent(linkCode, {
    skill: effectiveSkill,
    seconds: elapsedSec,
    score,
    completed: true,
    note: `Kuis ${effectiveSkill} disimpan (${safeCorrect}/${safeAnswered} terjawab${totalCount ? ` dari ${totalCount}` : ''})`
  });
  if (session?.lastAudioMsgId) {
    await deleteMessageSafe(key, session.lastAudioMsgId);
  }
  activeQuizByChatId.delete(key);
  getCloudMeta(key).lastQuizState = null;
  saveTelegramState();
  await saveCloudState(key, todayKey);

  await sendMessage(
    chatId,
    `✅ Kuis ${effectiveSkill.toUpperCase()} Disimpan!\n⭐ Skor sementara: ${score}/100 (Benar ${safeCorrect}/${safeAnswered} soal terjawab)\nTersimpan permanen & otomatis tersinkron ke Web App!`,
    mainMenuKeyboard()
  );
}

async function handleQuizAnswer(chatId, callbackQueryId, skill, qIndex, choiceIdx, statelessMeta = null) {
  ensureTelegramStateLoaded();
  const key = String(chatId);
  const { dateKey: todayKey } = getJakartaNow();
  try {
    await telegramApi('answerCallbackQuery', { callback_query_id: callbackQueryId });
  } catch {}

  let session = activeQuizByChatId.get(key);

  // If this Vercel serverless container is cold (no session in RAM or /tmp),
  // seamlessly reconstruct the exact quiz session from the stateless button payload + cloud archive!
  if ((!session || session.skill !== skill) && statelessMeta) {
    await loadCloudState(key, todayKey);
    const meta = getCloudMeta(key);
    if (
      Array.isArray(meta.lastQuizState) &&
      meta.lastQuizState[0] === SKILL_TO_CODE[skill] &&
      Number(meta.lastQuizState[3]) === statelessMeta.tsMin &&
      Number(meta.lastQuizState[1]) > statelessMeta.qIndex
    ) {
      // Stale duplicate tap on an already-answered question across cold containers
      return;
    }
    session = await restoreQuizSessionFromCloud(
      key,
      skill,
      statelessMeta.qIndex,
      statelessMeta.correctSoFar,
      statelessMeta.tsMin
    );
  }

  if (!session || session.skill !== skill) {
    await sendMessage(chatId, 'Kuis ini sudah selesai atau diperbarui. Ketik /menu untuk latihan baru.', mainMenuKeyboard());
    return;
  }

  // Ignore duplicate taps on earlier questions while warm
  if (session.index > qIndex) return;

  // If stateless button is slightly ahead of warm RAM, align cleanly without restarting
  if (statelessMeta && session.index < qIndex && qIndex < session.quizzes.length) {
    session.index = qIndex;
    session.correct = statelessMeta.correctSoFar;
    session.tsMin = statelessMeta.tsMin;
  }

  if (session.index !== qIndex || !session.quizzes[qIndex]) {
    await sendMessage(chatId, 'Kuis ini sudah selesai atau diperbarui. Ketik /menu untuk latihan baru.', mainMenuKeyboard());
    return;
  }

  const q = session.quizzes[qIndex];
  const isRight = Number(choiceIdx) === Number(q.answerIndex);
  if (isRight) session.correct++;

  const correctLabel = q.options?.[q.answerIndex] || '-';
  const transcriptReveal = skill === 'listening' && q.transcript
    ? `\n\n🎧 Transkrip:\n"${q.transcript}"`
    : '';
  await sendMessage(
    chatId,
    isRight
      ? `✅ Benar! ${q.explanation || ''}${transcriptReveal}`
      : `❌ Kurang tepat. Jawaban benar: ${correctLabel}\n${q.explanation || ''}${transcriptReveal}`
  );

  session.index++;
  const meta = getCloudMeta(key);
  const tsMin = Number.isInteger(session.tsMin) ? session.tsMin : getQuizTimestampMinute(session.startedAt);
  session.tsMin = tsMin;

  if (session.index < session.quizzes.length) {
    meta.lastQuizState = [SKILL_TO_CODE[skill], session.index, session.correct, tsMin];
    saveTelegramState();
    await sendQuizQuestion(chatId, skill);
  } else {
    const score = Math.round((session.correct / session.quizzes.length) * 100);
    const elapsedSec = Math.max(120, Math.min(1800, Math.round((Date.now() - session.startedAt) / 1000)));
    await loadCloudState(key, todayKey);
    recordTelegramEvent(session.linkCode, {
      skill,
      seconds: elapsedSec,
      score,
      completed: true,
      note: `Kuis ${skill} selesai di Telegram (${session.correct}/${session.quizzes.length})`
    });
    if (session?.lastAudioMsgId) {
      await deleteMessageSafe(key, session.lastAudioMsgId);
    }
    activeQuizByChatId.delete(key);
    meta.lastQuizState = null;
    saveTelegramState();
    await saveCloudState(key, todayKey);

    let extraMessage = '';
    let replyKeyboard = mainMenuKeyboard();

    if (skill === 'grammar') {
      const cachedG = getCachedDailyLesson('grammar', todayKey, 'default');
      const doneLevel = normalizeGrammarLevel(session.level || cachedG?.level || 'menengah');
      const doneTopic = String(session.topic || cachedG?.topic || '').trim();
      if (doneTopic) {
        recordGrammarTopic(doneLevel, doneTopic, todayKey, score);
      }
      // Save directly to pinned #SYNC message so it survives every Vercel deploy forever!
      await saveCloudState(key, todayKey).catch(() => {});
      await syncDailyLessonBundleToCloud(key, todayKey).catch(() => {});
      const nextRm = pickNextGrammarTopic(doneLevel, { excludeTopics: getLearnedTopicsForLevel(doneLevel) });
      const upgradeText = nextRm.levelCompleted && nextRm.nextRecommendedLevelLabel
        ? `Naik level ke ${nextRm.nextRecommendedLevelLabel}: `
        : '';
      extraMessage = `\n\n🔒 Materi hari ini tetap dikunci seharian penuh agar bisa diulangi sampai dikuasai.\n🧭 Topik "${doneTopic || 'ini'}" sudah dicatat — besok otomatis lanjut ke: ${upgradeText}${nextRm.nextRecommendedTopic}`;
      replyKeyboard = {
        inline_keyboard: [
          [
            { text: '🔁 Ulangi Materi Hari Ini', callback_data: 'cmd:grammar' }
          ],
          [
            { text: '📋 Peta 15 Topik', callback_data: `gp:${doneLevel}` },
            { text: '🏠 Menu Utama', callback_data: 'cmd:menu' }
          ]
        ]
      };
    }

    if (skill === 'listening') {
      const cachedL = getCachedDailyLesson('listening', todayKey, 'default');
      const doneLevel = normalizeListeningLevel(session.level || cachedL?.level || 'sedang');
      const doneTheme = resolveListeningTheme(session.themeId || cachedL?.themeId || cachedL?.theme || 'daily');
      recordListeningItems(session.quizzes || [], doneTheme.en, doneLevel, todayKey);
      await saveCloudState(key, todayKey).catch(() => {});
      await syncDailyLessonBundleToCloud(key, todayKey).catch(() => {});
      extraMessage = `\n\n🔒 Audio hari ini tetap dikunci seharian penuh agar bisa diulangi sampai dikuasai.\n🧠 Skenario ini juga disimpan di memori anti-ulang — besok otomatis tersedia pilihan & audio baru!`;
      replyKeyboard = {
        inline_keyboard: [
          [
            { text: '🔁 Ulangi Audio Hari Ini', callback_data: 'cmd:listening' },
            { text: '🏠 Menu Utama', callback_data: 'cmd:menu' }
          ]
        ]
      };
    }

    if (skill === 'vocab' || skill === 'reading') {
      extraMessage = `\n\n🔒 Materi ${skill.toUpperCase()} hari ini tetap dikunci seharian penuh agar bisa diulangi sampai dikuasai. Pilihan baru terbuka otomatis besok!`;
      replyKeyboard = {
        inline_keyboard: [
          [
            { text: '🔁 Ulangi Materi Hari Ini', callback_data: `cmd:${skill}` },
            { text: '🏠 Menu Utama', callback_data: 'cmd:menu' }
          ]
        ]
      };
    }

    await sendMessage(
      chatId,
      `🎉 Sesi ${skill.toUpperCase()} Selesai!\n⭐ +${score} Poin (Skor: ${score}/100 • Benar ${session.correct}/${session.quizzes.length})\n💬 Kerja bagus! Sedikit demi sedikit kefasihanmu makin terasa.\n✅ Tersimpan permanen & otomatis disinkronkan ke Web App!${extraMessage}`,
      replyKeyboard
    );
  }
}

async function sendWeeklyVocabQuestion(chatId) {
  const session = activeQuizByChatId.get(String(chatId));
  if (!session || session.skill !== 'weekly_vocab') return;
  const q = session.quizzes[session.index];
  if (!q) return;
  const opts = (q.options || []).slice(0, 4);
  const useInlineButtonOptions = opts.every((o) => String(o || '').trim().length <= 59);
  if (useInlineButtonOptions) {
    const rows = opts.map((opt, idx) => [
      {
        text: `${String.fromCharCode(65 + idx)}. ${String(opt || '').trim()}`.slice(0, 62),
        callback_data: `wr:${session.index}:${idx}:${session.correct}`
      }
    ]);
    rows.push([MENU_HOME_BUTTON]);
    await sendMessage(
      chatId,
      `🗓️ Evaluasi Mingguan • Soal ${session.index + 1}/${session.quizzes.length}\n\n${q.question}`,
      { inline_keyboard: rows }
    );
    return;
  }
  const optionsText = opts
    .map((opt, idx) => `${String.fromCharCode(65 + idx)}. ${String(opt || '').trim()}`)
    .join('\n');
  const answerRow = opts.map((_, idx) => ({
    text: String.fromCharCode(65 + idx),
    callback_data: `wr:${session.index}:${idx}:${session.correct}`
  }));
  await sendMessage(
    chatId,
    `🗓️ Evaluasi Mingguan • Soal ${session.index + 1}/${session.quizzes.length}\n\n${q.question}\n\n${optionsText}\n\nPilih jawaban:`,
    { inline_keyboard: [answerRow, [MENU_HOME_BUTTON]] }
  );
}

async function handleWeeklyVocabAnswer(chatId, callbackQueryId, qIndex, choiceIdx) {
  ensureTelegramStateLoaded();
  const key = String(chatId);
  try {
    await telegramApi('answerCallbackQuery', { callback_query_id: callbackQueryId });
  } catch {}
  const session = activeQuizByChatId.get(key);
  if (!session || session.skill !== 'weekly_vocab') {
    await sendMessage(chatId, 'Sesi evaluasi mingguan sudah selesai atau kedaluwarsa. Ketik /review untuk memulai kembali.', mainMenuKeyboard());
    return;
  }
  if (session.index !== qIndex || !session.quizzes[qIndex]) return;
  const q = session.quizzes[qIndex];
  const isRight = Number(choiceIdx) === Number(q.answerIndex);
  if (isRight) session.correct++;
  const correctLabel = q.options?.[q.answerIndex] || '-';
  await sendMessage(
    chatId,
    isRight
      ? `✅ Benar! ${q.explanation || ''}`
      : `❌ Kurang tepat. Jawaban benar: ${correctLabel}\n${q.explanation || ''}`
  );
  session.index++;
  if (session.index < session.quizzes.length) {
    saveTelegramState();
    await sendWeeklyVocabQuestion(chatId);
  } else {
    const score = Math.round((session.correct / session.quizzes.length) * 100);
    activeQuizByChatId.delete(key);
    saveTelegramState();
    await sendMessage(
      chatId,
      `🏆 Evaluasi Mingguan Kosakata Selesai!\n🎯 Skor Refresher: ${score}/100 (Benar ${session.correct}/${session.quizzes.length})\n📚 Total bank kosakata tersimpan: ${getVocabBankCount()} kata.\n\nNilai harian Daily Vocab tetap aman! Besok akan tetap diberikan 5 kata yang benar-benar BARU.`,
      mainMenuKeyboard()
    );
  }
}

async function handleWritingReply(chatId, text) {
  ensureTelegramStateLoaded();
  const key = String(chatId);
  const { dateKey: todayKey } = getJakartaNow();
  if (!pendingWritingByChatId.has(key)) {
    await loadCloudState(key, todayKey);
  }
  const pending = pendingWritingByChatId.get(key);
  if (!pending) return false;
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;

  if (pending.kind === 'translation') {
    if (wordCount < 2) {
      await sendMessage(
        chatId,
        'Terjemahan terlalu pendek. Tulis minimal 2 kata ya!',
        { inline_keyboard: [[{ text: '✍️ Menu Writing', callback_data: 'cmd:writing' }, MENU_HOME_BUTTON]] }
      );
      return true;
    }
    pendingWritingByChatId.delete(key);
    saveTelegramState();

    let evalResult = {
      score: 78,
      accuracyFeedback: 'Makna utama cukup tertangkap.',
      grammarCorrection: 'Perhatikan ketepatan tenses dan pilihan kata.',
      naturalnessFeedback: 'Usahakan menerjemahkan makna secara utuh.',
      improvedVersion: pending.sampleAnswer || text.trim(),
      alternativePhrasing: '',
      keyTip: 'Bandingkan jawaban Anda dengan terjemahan ideal di atas.'
    };

    try {
      evalResult = await invokeWritingHandler({
        mode: 'evaluate_translation',
        direction: pending.direction,
        sourceText: pending.sourceText,
        userTranslation: text.trim(),
        sampleAnswer: pending.sampleAnswer || ''
      });
    } catch (err) {
      console.warn('[Telegram Translation Eval Fallback]:', err?.message || err);
    }

    const score = Math.min(100, Math.max(0, Math.round(Number(evalResult.score) || 0)));
    const elapsedSec = Math.max(120, Math.min(900, Math.round((Date.now() - pending.startedAt) / 1000)));
    await loadCloudState(key, todayKey);
    recordTelegramEvent(pending.linkCode, {
      skill: 'writing',
      seconds: elapsedSec,
      score,
      completed: true,
      note: `Terjemahan ${pending.direction === 'en_to_id' ? 'EN→ID' : 'ID→EN'} di Telegram (Skor ${score})`
    });
    await saveCloudState(key, todayKey);

    const altLine = evalResult.alternativePhrasing ? `\nAlternatif lain: "${evalResult.alternativePhrasing}"` : '';
    const tipLine = evalResult.keyTip ? `\n\n📌 Tips: ${evalResult.keyTip}` : '';

    await sendMessage(
      chatId,
      `🌐 Hasil Terjemahan (${pending.direction === 'en_to_id' ? '🇬🇧→🇮🇩' : '🇮🇩→🇬🇧'})\n⭐ Skor: ${score}/100\n\n✨ Terjemahan Ideal:\n"${evalResult.improvedVersion}"${altLine}\n\n🎯 Makna: ${evalResult.accuracyFeedback}\n🔍 Grammar & Kata: ${evalResult.grammarCorrection}\n💡 Gaya Alami: ${evalResult.naturalnessFeedback}${tipLine}\n\n✅ Tersimpan permanen & otomatis tersinkron ke Web App!`,
      writingTranslationControlsKeyboard(pending.direction, pending.difficulty || 'medium')
    );
    return true;
  }

  if (wordCount < 5) {
    await sendMessage(
      chatId,
      'Tulisan terlalu pendek. Mohon tulis minimal 5 kata dalam Bahasa Inggris.',
      { inline_keyboard: [[{ text: '✍️ Menu Writing', callback_data: 'cmd:writing' }, MENU_HOME_BUTTON]] }
    );
    return true;
  }

  pendingWritingByChatId.delete(key);
  saveTelegramState();

  let evalResult = {
    score: 80,
    grammarCorrection: 'Kalimat sudah mudah dipahami. Perhatikan penggunaan tenses secara konsisten.',
    vocabCorrection: '',
    naturalExpression: '',
    challengeFeedback: '',
    improvedVersion: text.trim(),
    indonesianTranslation: '',
    keywordHits: []
  };

  try {
    evalResult = await invokeWritingHandler({
      mode: 'evaluate_essay',
      text: text.trim(),
      prompt: pending.kind === 'challenge'
        ? `${pending.title}: ${pending.scenario} — ${pending.instruction}`
        : pending.topic,
      stageTitle: pending.title || 'Esai Harian',
      challengeGoal: pending.instruction || '',
      requiredKeywords: pending.requiredKeywords || [],
      minWords: Number(pending.minWords || pending.targetWords || 0),
      tone: pending.tone || ''
    });
  } catch (err) {
    console.warn('[Telegram Writing Fallback]:', err?.message || err);
  }

  const score = Math.min(100, Math.max(0, Math.round(Number(evalResult.score) || 0)));
  const elapsedSec = Math.max(180, Math.min(900, Math.round((Date.now() - pending.startedAt) / 1000)));
  await loadCloudState(key, todayKey);
  recordTelegramEvent(pending.linkCode, {
    skill: 'writing',
    seconds: elapsedSec,
    score,
    completed: true,
    note: `${pending.kind === 'challenge' ? 'Tantangan Writing' : 'Esai Writing'} selesai di Telegram (Skor ${score})`
  });
  await saveCloudState(key, todayKey);

  const kwLine = Array.isArray(evalResult.keywordHits) && evalResult.keywordHits.length > 0
    ? `\n🏷️ Kata kunci: ${evalResult.keywordHits.map((k) => `${k.hit ? '✅' : '❌'} ${k.keyword}`).join('  ')}`
    : '';
  const vocabLine = evalResult.vocabCorrection ? `\n📚 Kosakata: ${evalResult.vocabCorrection}` : '';
  const natLine = evalResult.naturalExpression ? `\n💡 Alur Native: ${evalResult.naturalExpression}` : '';
  const idLine = evalResult.indonesianTranslation ? `\n🇮🇩 Arti: "${evalResult.indonesianTranslation}"` : '';

  await sendMessage(
    chatId,
    `✍️ Hasil Evaluasi ${pending.kind === 'challenge' ? 'Tantangan Menulis' : 'Esai Writing'}\n⭐ Skor: ${score}/100${kwLine}\n\n🔍 Grammar: ${evalResult.grammarCorrection}${vocabLine}${natLine}\n\n✨ Versi Native:\n"${evalResult.improvedVersion}"${idLine}\n\n✅ Tersimpan permanen & otomatis tersinkron ke Web App!`,
    writingMenuKeyboard()
  );
  return true;
}

export async function processTelegramWebhookUpdate(update) {
  if (!update || typeof update !== 'object') return;

  // Inline button click
  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = String(cq.message?.chat?.id || '');
    const data = String(cq.data || '');
    const linkedCode = ensureAutoLinkedCode(chatId);

    if (data.startsWith('aq:')) {
      const parsed = parseStatelessQuizCallback(data);
      if (parsed) {
        await handleQuizAnswer(chatId, cq.id, parsed.skill, parsed.qIndex, parsed.choiceIdx, parsed);
      } else {
        try { await telegramApi('answerCallbackQuery', { callback_query_id: cq.id }); } catch {}
      }
      return;
    }

    if (data.startsWith('ans:')) {
      const [, skill, qIdx, cIdx] = data.split(':');
      await handleQuizAnswer(chatId, cq.id, skill, Number(qIdx), Number(cIdx));
      return;
    }

    try {
      await telegramApi('answerCallbackQuery', { callback_query_id: cq.id });
    } catch {}

    if (data.startsWith('qs:')) {
      const parsed = parseStatelessQuizStopCallback(data);
      if (parsed) {
        await finishActiveQuizEarly(chatId, parsed.skill, parsed);
      }
      return;
    }

    if (data.startsWith('qstop:')) {
      await finishActiveQuizEarly(chatId, data.slice(6));
      return;
    }

    if (data.startsWith('rl:')) {
      const level = data.slice(3).trim();
      await dispatchTelegramAction(chatId, linkedCode, 'reading', { level });
      return;
    }

    if (data.startsWith('rd:')) {
      const raw = data.slice(3).trim();
      if (raw === 'current') {
        await dispatchTelegramAction(chatId, linkedCode, 'reading', { themeId: 'current' });
        return;
      }
      const colonIdx = raw.indexOf(':');
      if (colonIdx !== -1) {
        const level = raw.slice(0, colonIdx).trim();
        const themeId = raw.slice(colonIdx + 1).trim();
        await dispatchTelegramAction(chatId, linkedCode, 'reading', { level, themeId });
      } else {
        await dispatchTelegramAction(chatId, linkedCode, 'reading', { themeId: raw });
      }
      return;
    }

    if (data.startsWith('gl:')) {
      const level = data.slice(3).trim();
      await dispatchTelegramAction(chatId, linkedCode, 'grammar', { level });
      return;
    }

    if (data.startsWith('gn:') || data.startsWith('gs:')) {
      const level = data.slice(3).trim() || 'menengah';
      await dispatchTelegramAction(chatId, linkedCode, 'grammar', { level, next: true });
      return;
    }

    if (data.startsWith('gp:')) {
      const level = data.slice(3).trim() || 'dasar';
      const { dateKey: todayKey } = getJakartaNow();
      await loadCloudState(chatId, todayKey).catch(() => null);
      const view = buildGrammarTopicMapView(level);
      if (cq.message?.message_id && String(cq.message?.text || '').startsWith('📋 Peta Grammar')) {
        try {
          await telegramApi('editMessageText', {
            chat_id: chatId,
            message_id: cq.message.message_id,
            text: view.text,
            reply_markup: view.replyMarkup
          });
          return;
        } catch {}
      }
      await sendMessage(chatId, view.text, view.replyMarkup);
      return;
    }

    if (data.startsWith('gt:')) {
      const parts = data.split(':');
      const level = (parts[1] || 'dasar').trim();
      const idx = Number(parts[2]);
      const { dateKey: todayKey } = getJakartaNow();
      await loadCloudState(chatId, todayKey).catch(() => null);
      if (Number.isInteger(idx) && idx >= 0) {
        toggleGrammarTopic(level, idx);
        await saveCloudState(chatId, todayKey).catch(() => {});
        await syncDailyLessonBundleToCloud(chatId, todayKey).catch(() => {});
      }
      const view = buildGrammarTopicMapView(level);
      if (cq.message?.message_id) {
        try {
          await telegramApi('editMessageText', {
            chat_id: chatId,
            message_id: cq.message.message_id,
            text: view.text,
            reply_markup: view.replyMarkup
          });
          return;
        } catch {}
      }
      await sendMessage(chatId, view.text, view.replyMarkup);
      return;
    }

    if (data === 'v:current') {
      await dispatchTelegramAction(chatId, linkedCode, 'vocab', { category: 'current', level: 'current' });
      return;
    }

    if (data.startsWith('vc:')) {
      const category = data.slice(3).trim();
      await dispatchTelegramAction(chatId, linkedCode, 'vocab', { category });
      return;
    }

    if (data.startsWith('vl:')) {
      const parts = data.slice(3).split(':');
      const category = (parts[0] || 'kampus').trim();
      const level = (parts[1] || 'sedang').trim();
      await dispatchTelegramAction(chatId, linkedCode, 'vocab', { category, level });
      return;
    }

    if (data.startsWith('ll:')) {
      const level = data.slice(3).trim() || 'sedang';
      await dispatchTelegramAction(chatId, linkedCode, 'listening', { level });
      return;
    }

    if (data.startsWith('ltm:')) {
      const raw = data.slice(4).trim();
      if (raw === 'current') {
        await dispatchTelegramAction(chatId, linkedCode, 'listening', { themeId: 'current' });
        return;
      }
      const colonIdx = raw.indexOf(':');
      if (colonIdx !== -1) {
        const level = raw.slice(0, colonIdx).trim();
        const themeId = raw.slice(colonIdx + 1).trim();
        await dispatchTelegramAction(chatId, linkedCode, 'listening', { level, themeId });
      } else {
        await dispatchTelegramAction(chatId, linkedCode, 'listening', { level: 'sedang', themeId: raw });
      }
      return;
    }

    if (data.startsWith('ln:')) {
      const raw = data.slice(3).trim();
      const colonIdx = raw.indexOf(':');
      if (colonIdx !== -1) {
        const level = raw.slice(0, colonIdx).trim();
        const themeId = raw.slice(colonIdx + 1).trim();
        await dispatchTelegramAction(chatId, linkedCode, 'listening', { level, themeId, forceFresh: true });
      } else {
        await dispatchTelegramAction(chatId, linkedCode, 'listening', { forceFresh: true });
      }
      return;
    }

    if (data.startsWith('lt:')) {
      const qIdx = Number(data.slice(3));
      const { dateKey: todayKey } = getJakartaNow();
      await loadCloudState(chatId, todayKey);
      let sess = activeQuizByChatId.get(chatId);
      let quizItem = sess?.skill === 'listening' ? sess.quizzes?.[qIdx] : null;
      if (!quizItem) {
        const pack = await generateListeningPack(chatId);
        quizItem = pack?.quizzes?.[qIdx] || null;
      }
      if (quizItem?.transcript) {
        await sendMessage(chatId, `📝 Transkrip Soal ${qIdx + 1}:\n"${quizItem.transcript}"`);
      } else {
        await sendMessage(chatId, 'Transkrip soal belum tersedia.');
      }
      return;
    }

    if (data.startsWith('wrt:')) {
      const [, wrtMode, wrtDiff] = data.split(':');
      await startTelegramWritingMode(chatId, linkedCode, wrtMode, wrtDiff || 'medium');
      return;
    }

    if (data === 'spk:stop') {
      await finishTelegramSpeaking(chatId, linkedCode);
      return;
    }

    if (data.startsWith('spkrole:')) {
      const role = data.slice(8);
      await startTelegramSpeakingRole(chatId, linkedCode, role);
      return;
    }

    if (data.startsWith('wr:')) {
      const parts = data.split(':');
      const qIdx = Number(parts[1]);
      const cIdx = Number(parts[2]);
      if (Number.isInteger(qIdx) && Number.isInteger(cIdx)) {
        await handleWeeklyVocabAnswer(chatId, cq.id, qIdx, cIdx);
      }
      return;
    }

    if (data.startsWith('cmd:')) {
      const cmd = data.slice(4);
      await dispatchTelegramAction(chatId, linkedCode, cmd);
    }
    return;
  }

  const msg = update.message;
  if (!msg || !msg.chat?.id) return;
  const chatId = String(msg.chat.id);

  // Handle Telegram Voice Note (true screen-off / background speaking practice!)
  if (msg.voice?.file_id) {
    const linkedCode = ensureAutoLinkedCode(chatId);
    try {
      const b64 = await downloadTelegramFileBase64(msg.voice.file_id);
      const transcribed = await transcribeAudioWithGemini({
        base64Audio: b64,
        mimeType: msg.voice.mime_type || 'audio/ogg',
        timeoutMs: 15000
      });
      if (/^(stop|end call|finish|selesai|akhiri)\b/i.test(transcribed.trim())) {
        await finishTelegramSpeaking(chatId, linkedCode);
        return;
      }
      await handleSpeakingTurn(chatId, linkedCode, transcribed, true);
    } catch (err) {
      console.warn('[Telegram Voice Warning]:', err?.message || err);
      await sendMessage(
        chatId,
        '⚠️ Suara belum berhasil terbaca. Coba kirim ulang voice note yang lebih jelas atau ketik balasan Bahasa Inggris langsung ya!',
        speakingActiveKeyboard()
      );
    }
    return;
  }

  if (!msg.text) return;
  const text = msg.text.trim();

  // Handle /start or /link with code
  if (/^\/(start|link)\b/i.test(text)) {
    const parts = text.split(/\s+/);
    const maybeCode = normalizeCode(parts[1] || '');
    if (maybeCode.length >= 4) {
      const record = getOrCreateLinkRecord(maybeCode);
      record.chatId = chatId;
      codeByChatId.set(chatId, record.linkCode);
      saveTelegramState();
      await sendMessage(
        chatId,
        `✅ Berhasil terhubung dengan Inggrisku!\nKode Sinkron: ${record.linkCode}\n\nPilih latihan di bawah — termasuk 🎤 Speaking Voice Note yang bisa dipakai walaupun layar HP mati!`,
        mainMenuKeyboard()
      );
      return;
    }

    ensureAutoLinkedCode(chatId);
    await sendMessage(
      chatId,
      'Selamat datang di Bot Inggrisku! 🇮🇩🇬🇧\n\nBot sudah siap digunakan! Pilih menu di bawah — untuk sinkron ke Web App tertentu, tekan tombol "Buka Bot & Klik Start" di halaman Settings.',
      mainMenuKeyboard()
    );
    return;
  }

  const linkedCode = ensureAutoLinkedCode(chatId);

  // Stop active speaking session
  if (/^\/speaking\s+(stop|end|selesai|akhiri)\b/i.test(text)) {
    await finishTelegramSpeaking(chatId, linkedCode);
    return;
  }

  // Log speaking minutes directly from Telegram: /speaking 5
  const spkMatch = text.match(/^\/speaking\s+(\d{1,3})/i);
  if (spkMatch) {
    const mins = Math.min(180, Math.max(1, Number(spkMatch[1])));
    const { dateKey: todayKey } = getJakartaNow();
    await loadCloudState(chatId, todayKey);
    recordTelegramEvent(linkedCode, {
      skill: 'speaking',
      seconds: mins * 60,
      score: 0,
      completed: false,
      note: `Log Speaking ${mins} menit via Telegram`
    });
    await saveCloudState(chatId, todayKey);
    await sendMessage(
      chatId,
      `🎤 +${mins} menit Speaking berhasil dicatat dari Telegram!\nTersimpan permanen & otomatis terakumulasi dengan waktu belajar di Tablet, HP, dan Laptop.`,
      mainMenuKeyboard()
    );
    return;
  }

  const cmdMap = {
    '/menu': 'menu',
    '/semangat': 'semangat',
    '/vocab': 'vocab',
    '/review': 'weekly_vocab',
    '/mingguan': 'weekly_vocab',
    '/reading': 'reading',
    '/grammar': 'grammar',
    '/writing': 'writing',
    '/listening': 'listening',
    '/speaking': 'speaking',
    '/progress': 'progress',
    '/selesai': 'finish',
    '/kirim': 'finish'
  };

  const textParts = text.split(/\s+/);
  const firstWord = textParts[0].toLowerCase().split('@')[0];
  if (cmdMap[firstWord]) {
    if (cmdMap[firstWord] === 'menu') {
      await dispatchTelegramAction(chatId, linkedCode, 'menu');
      return;
    }
    if (cmdMap[firstWord] === 'grammar' && textParts[1]) {
      const arg = textParts[1].toLowerCase();
      if (/(dasar|beginner|basic|pemula|a1|a2|menengah|intermediate|b1|b2|lanjut|advanced|mahir|c1|c2)/.test(arg)) {
        await dispatchTelegramAction(chatId, linkedCode, 'grammar', { level: normalizeGrammarLevel(arg) });
        return;
      }
    }
    if (cmdMap[firstWord] === 'reading' && textParts[1]) {
      const arg = textParts[1].toLowerCase();
      if (/(mudah|easy|dasar|beginner|pemula|a1|a2|sedang|medium|b1|b2|sulit|hard|lanjut|advanced|c1|c2)/.test(arg)) {
        await dispatchTelegramAction(chatId, linkedCode, 'reading', { level: normalizeReadingLevel(arg) });
        return;
      }
    }
    if (cmdMap[firstWord] === 'vocab' && textParts[1]) {
      const arg1 = textParts[1].toLowerCase();
      const arg2 = (textParts[2] || '').toLowerCase();
      const isCat = (s) => /(kampus|campus|akademik|harian|daily|sehari|kerja|work|kantor|bisnis)/.test(s);
      const isLv = (s) => /(mudah|easy|dasar|beginner|pemula|a1|a2|sedang|medium|b1|b2|sulit|hard|lanjut|advanced|c1|c2)/.test(s);
      if (isCat(arg1) && isLv(arg2)) {
        await dispatchTelegramAction(chatId, linkedCode, 'vocab', { category: normalizeVocabCategory(arg1), level: normalizeVocabLevel(arg2) });
        return;
      }
      if (isCat(arg1)) {
        await dispatchTelegramAction(chatId, linkedCode, 'vocab', { category: normalizeVocabCategory(arg1) });
        return;
      }
      if (isLv(arg1)) {
        await dispatchTelegramAction(chatId, linkedCode, 'vocab', { category: 'kampus', level: normalizeVocabLevel(arg1) });
        return;
      }
    }
    if (cmdMap[firstWord] === 'listening' && textParts[1]) {
      const arg1 = textParts[1].toLowerCase();
      const arg2 = textParts.slice(2).join(' ').trim();
      const isLv = (s) => /(mudah|easy|dasar|beginner|pemula|a1|a2|sedang|medium|b1|b2|sulit|hard|lanjut|advanced|c1|c2)/.test(s);
      if (isLv(arg1) && arg2) {
        const th = resolveListeningTheme(arg2);
        await dispatchTelegramAction(chatId, linkedCode, 'listening', { level: normalizeListeningLevel(arg1), themeId: th.id });
        return;
      }
      if (isLv(arg1)) {
        await dispatchTelegramAction(chatId, linkedCode, 'listening', { level: normalizeListeningLevel(arg1) });
        return;
      }
      const th = resolveListeningTheme(textParts.slice(1).join(' '));
      await dispatchTelegramAction(chatId, linkedCode, 'listening', { level: 'sedang', themeId: th.id });
      return;
    }
    await dispatchTelegramAction(chatId, linkedCode, cmdMap[firstWord]);
    return;
  }

  // If user is replying to a writing prompt, evaluate with AI
  const handledWriting = await handleWritingReply(chatId, text);
  if (handledWriting) return;

  // If user is in an active speaking roleplay session, continue the conversation
  if (activeSpeakingByChatId.has(chatId)) {
    await handleSpeakingTurn(chatId, linkedCode, text, false);
    return;
  }

  await sendMessage(
    chatId,
    'Ketik /menu untuk daftar latihan, kirim /speaking untuk latihan Voice Note (bisa layar mati), atau /speaking 5 untuk mencatat durasi.',
    mainMenuKeyboard()
  );
}

// =========================================================
// HTTP ROUTE HANDLERS
// =========================================================
export async function handleTelegramStatus(req, res) {
  const code = normalizeCode(req.query?.linkCode || '');
  const record = code ? getOrCreateLinkRecord(code) : null;
  const token = getBotToken();
  const configured = Boolean(token);
  const formatValid = configured && isTokenFormatValid(token);
  const [botInfo, webhookInfo] = formatValid
    ? await Promise.all([getBotInfo(), getWebhookInfoCached()])
    : [null, null];

  const botUsername = botInfo?.username || '';
  const tokenValid = Boolean(botInfo?.username || botInfo?.id);
  const tokenError = !configured
    ? ''
    : !formatValid
      ? 'Format TELEGRAM_BOT_TOKEN tidak valid (harus angka:huruf dari @BotFather, tanpa awalan "bot" atau tanda kutip).'
      : !tokenValid
        ? 'TELEGRAM_BOT_TOKEN ditolak Telegram (404 Not Found / token sudah diganti atau tidak valid). Periksa token terbaru dari @BotFather di Secrets / Vercel Environment Variables.'
        : '';
  const deepLinkUrl = botUsername && code ? `https://t.me/${botUsername}?start=${encodeURIComponent(code)}` : '';
  const defaultChatIsBot = isDefaultChatSameAsBot();
  const defaultChatConfigured = Boolean(getDefaultChatId());
  const chatIdError = defaultChatIsBot
    ? `TELEGRAM_DEFAULT_CHAT_ID saat ini berisi ID bot (${botUsername ? `@${botUsername}` : 'bot'}), bukan Chat ID pribadi Anda! Cek ID pribadi Anda di @userinfobot lalu perbarui di Secrets & Vercel.`
    : '';
  const { hhmm } = getJakartaNow();

  res.json({
    configured,
    tokenValid,
    tokenError,
    chatIdError,
    defaultChatIsBot,
    botUsername,
    deepLinkUrl,
    linked: Boolean(record?.chatId),
    defaultChatConfigured,
    jakartaTime: hhmm,
    chatIdMasked: record?.chatId ? maskChatId(record.chatId) : '',
    webhookUrl: webhookInfo?.url || '',
    webhookError: webhookInfo?.last_error_message || '',
    dailyTime: record?.dailyTime || '07:00',
    autoSend: record?.autoSend !== false,
    webhookSecretConfigured: Boolean(getWebhookSecret())
  });
}

export async function handleTelegramSync(req, res) {
  ensureTelegramStateLoaded();
  const code = normalizeCode(req.query?.linkCode || '');
  const { dateKey } = getJakartaNow();
  const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(req.query?.date || '') ? req.query.date : dateKey;
  const record = code ? getOrCreateLinkRecord(code) : null;
  if (record) bindDefaultChatToRecord(record);

  const effectiveChatId = String(record?.chatId || getDefaultChatId() || '');
  if (effectiveChatId && getBotToken()) {
    await loadCloudState(effectiveChatId, targetDate, { ttlMs: CLOUD_LOAD_TTL_MS });
  }

  const events = getMergedTelegramEventsForDate(record, targetDate);
  res.json({
    configured: Boolean(getBotToken()),
    linked: Boolean(record?.chatId || effectiveChatId),
    chatIdMasked: (record?.chatId || effectiveChatId) ? maskChatId(record?.chatId || effectiveChatId) : '',
    date: targetDate,
    events
  });
}

export async function handleTelegramPushProgress(req, res) {
  ensureTelegramStateLoaded();
  const {
    linkCode,
    displayName,
    dailyTargets,
    telegramDailyTime,
    telegramAutoSend,
    summary,
    notifyMessage,
    dailyLesson
  } = req.body || {};

  const record = getOrCreateLinkRecord(linkCode);
  if (!record) return res.status(400).json({ error: 'linkCode tidak valid.' });
  bindDefaultChatToRecord(record);

  const { dateKey: todayKey } = getJakartaNow();
  const effectiveChatId = String(record.chatId || getDefaultChatId() || '');

  // Load latest cloud scores before merging so Web never overwrites higher Telegram scores with 0
  if (effectiveChatId && getBotToken()) {
    await loadCloudState(effectiveChatId, todayKey, { ttlMs: PUSH_CLOUD_LOAD_TTL_MS });
  }

  const beforeSig = computeSummarySignature(buildMergedDailySummary(record, todayKey));

  if (displayName) record.displayName = String(displayName).slice(0, 100);
  if (dailyTargets && typeof dailyTargets === 'object') record.latestTargets = { ...DEFAULT_TARGETS, ...dailyTargets };
  if (/^[0-2][0-9]:[0-5][0-9]$/.test(telegramDailyTime || '')) record.dailyTime = telegramDailyTime;
  if (typeof telegramAutoSend === 'boolean') record.autoSend = telegramAutoSend;
  if (summary && typeof summary === 'object') {
    record.latestSummary = mergeDailySummaries(record.latestSummary, summary, todayKey);
  }

  const afterSig = computeSummarySignature(buildMergedDailySummary(record, todayKey));

  // Store Web's locked daily lesson so Telegram & all Vercel instances serve 100% identical content
  // Never downgrade an already-upgraded 20/20/5 lesson with an older shorter cache
  let lessonUpdated = false;
  let lessonDate = todayKey;
  if (dailyLesson && typeof dailyLesson === 'object') {
    const lessonSkill = String(dailyLesson.skill || '').toLowerCase();
    lessonDate = /^\d{4}-\d{2}-\d{2}$/.test(dailyLesson.date || '') ? dailyLesson.date : getJakartaDateKey();
    const lessonPayload = dailyLesson.payload;
    if (
      DAILY_LESSON_SKILLS.has(lessonSkill) &&
      lessonPayload &&
      typeof lessonPayload === 'object' &&
      !(lessonSkill === 'listening' && hasIndonesianListeningLeak(lessonPayload))
    ) {
      if (lessonSkill === 'vocab' && Array.isArray(lessonPayload.words)) {
        recordVocabBatch(lessonPayload.words, lessonDate);
      }
      const existing = getCachedDailyLesson(lessonSkill, lessonDate, 'default');
      const existingGood = isValidDailyLesson(lessonSkill, existing);
      const incomingGood = isValidDailyLesson(lessonSkill, lessonPayload);
      if (!existingGood && incomingGood) {
        setCachedDailyLesson(lessonSkill, lessonPayload, lessonDate, 'default');
        lessonUpdated = true;
      }
    }
  }

  saveTelegramState();

  // Only edit the silent Telegram pinned scoreboard when score/completed/speaking actually changed (anti-spam / rate-limit safe)
  if (effectiveChatId && getBotToken()) {
    const meta = getCloudMeta(effectiveChatId);
    const shouldSaveScore = afterSig !== beforeSig && afterSig !== meta.lastScoreSig;
    if (shouldSaveScore) {
      await saveCloudState(effectiveChatId, todayKey, record);
    }
    if (lessonUpdated) {
      await syncDailyLessonBundleToCloud(effectiveChatId, lessonDate, record);
    }
  }

  if (notifyMessage && record.chatId && getBotToken()) {
    try {
      await sendMessage(record.chatId, String(notifyMessage).slice(0, 1000), mainMenuKeyboard());
    } catch (err) {
      console.warn('[Telegram Notify Warning]:', err?.message || err);
    }
  }

  return res.json({ ok: true, linked: Boolean(record.chatId) });
}

export async function handleTelegramSend(req, res) {
  const { linkCode, action, quote, message, refresh, role } = req.body || {};
  if (!getBotToken()) {
    return res.status(400).json({
      ok: false,
      error: 'TELEGRAM_BOT_TOKEN belum disetel di Settings > Secrets / Vercel Environment Variables.'
    });
  }
  try {
    const {
      deltaPoints,
      totalPoints,
      overallPct,
      reason,
      reportLines,
      manual
    } = req.body || {};
    const result = await dispatchTelegramAction(null, linkCode, action || 'semangat', {
      quote,
      message,
      refresh,
      role,
      deltaPoints,
      totalPoints,
      overallPct,
      reason,
      reportLines,
      manual: Boolean(manual)
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err?.message || 'Gagal mengirim ke Telegram.' });
  }
}

export async function handleTelegramDetect(req, res) {
  if (!getBotToken()) {
    return res.status(400).json({
      ok: false,
      error: 'TELEGRAM_BOT_TOKEN belum disetel di Settings > Secrets / Vercel Environment Variables.'
    });
  }

  const code = normalizeCode(req.body?.linkCode || 'IG-DEFAULT');
  const record = getOrCreateLinkRecord(code);
  const botInfo = await getBotInfo();
  const botUsername = botInfo?.username || '';
  const deepLinkUrl = botUsername ? `https://t.me/${botUsername}?start=${encodeURIComponent(code)}` : '';

  if (isDefaultChatSameAsBot()) {
    return res.json({
      ok: false,
      linked: false,
      deepLinkUrl,
      error: `TELEGRAM_DEFAULT_CHAT_ID berisi ID bot (${botUsername ? `@${botUsername}` : 'bot'}), bukan ID Telegram pribadi Anda. Cek Chat ID pribadi Anda di @userinfobot lalu ganti nilai TELEGRAM_DEFAULT_CHAT_ID di Secrets & Vercel.`
    });
  }

  const defaultChat = getDefaultChatId();
  if (defaultChat) {
    record.chatId = defaultChat;
    codeByChatId.set(defaultChat, record.linkCode);
    saveTelegramState();
    try {
      await sendMessage(
        defaultChat,
        `✅ Koneksi Inggrisku berhasil diverifikasi!\nKode Sinkron: ${record.linkCode}`,
        mainMenuKeyboard()
      );
    } catch (err) {
      return res.json({
        ok: false,
        linked: false,
        deepLinkUrl,
        error: `Gagal kirim ke TELEGRAM_DEFAULT_CHAT_ID: ${err?.message || 'Periksa Chat ID pribadi Anda (bukan ID bot) dan pastikan sudah menekan Start pada bot.'}`
      });
    }
    return res.json({
      ok: true,
      linked: true,
      source: 'env_default',
      chatIdMasked: maskChatId(defaultChat),
      deepLinkUrl
    });
  }

  const webhookInfo = await getWebhookInfoCached(true);
  if (webhookInfo?.url) {
    return res.json({
      ok: false,
      linked: Boolean(record.chatId),
      webhookActive: true,
      deepLinkUrl,
      error: 'Webhook sudah aktif. Cukup klik tombol "Buka Bot & Klik Start" di atas, lalu tekan Start di Telegram!'
    });
  }

  try {
    const updates = await telegramApi('getUpdates', { limit: 10, timeout: 0 });
    const list = Array.isArray(updates) ? [...updates].reverse() : [];
    const hit = list.find((u) => u.message?.chat?.id || u.callback_query?.message?.chat?.id);
    const detectedChat = hit?.message?.chat || hit?.callback_query?.message?.chat;
    if (!detectedChat?.id) {
      return res.json({
        ok: false,
        linked: false,
        deepLinkUrl,
        error: 'Belum ada pesan masuk ke bot. Klik "Buka Bot & Klik Start" lalu kirim pesan apa saja, kemudian coba lagi.'
      });
    }

    const chatIdStr = String(detectedChat.id);
    record.chatId = chatIdStr;
    codeByChatId.set(chatIdStr, record.linkCode);
    saveTelegramState();
    await sendMessage(
      chatIdStr,
      `✅ Berhasil terdeteksi & terhubung dengan Inggrisku!\nKode Sinkron: ${record.linkCode}`,
      mainMenuKeyboard()
    );
    return res.json({
      ok: true,
      linked: true,
      source: 'getUpdates',
      chatIdMasked: maskChatId(chatIdStr),
      detectedName: detectedChat.first_name || detectedChat.username || '',
      deepLinkUrl
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Gagal mendeteksi chat Telegram.' });
  }
}

export async function handleTelegramSetupWebhook(req, res) {
  if (!getBotToken()) {
    return res.status(400).json({
      ok: false,
      error: 'TELEGRAM_BOT_TOKEN belum disetel di Settings > Secrets / Vercel Environment Variables.'
    });
  }

  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  if (!host || /localhost|127\.0\.0\.1/i.test(host)) {
    return res.status(400).json({
      ok: false,
      error: 'Webhook Telegram membutuhkan URL HTTPS publik (buka lewat domain Vercel/Publish Anda).'
    });
  }

  const webhookUrl = `${proto}://${host}/api/telegram/webhook`;
  const payload = { url: webhookUrl, drop_pending_updates: false };
  const secret = getWebhookSecret();
  if (secret) payload.secret_token = secret;

  try {
    await telegramApi('setWebhook', payload);
    cachedWebhookInfo = null;
    return res.json({ ok: true, webhookUrl });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Gagal mengatur webhook.' });
  }
}

export async function handleTelegramWebhook(req, res) {
  const expectedSecret = getWebhookSecret();
  if (expectedSecret) {
    const provided = String(req.headers['x-telegram-bot-api-secret-token'] || '');
    if (provided !== expectedSecret) {
      return res.status(403).json({ error: 'Invalid webhook secret' });
    }
  }

  // CRITICAL: Await processing BEFORE returning 200 so Vercel serverless does not freeze/kill execution!
  try {
    await processTelegramWebhookUpdate(req.body);
  } catch (err) {
    console.error('[Telegram Webhook Error]:', err?.message || err);
  }
  return res.status(200).json({ ok: true });
}

const TOUCHING_REMINDERS = [
  'Jam 09.00 pagi sudah menyapa, tapi hari ini belum ada 1 menit pun untuk impian Bahasa Inggrismu. Versi dirimu 1 tahun lagi sedang berdoa agar kamu membuka aplikasi hari ini, walau cuma 3 kalimat. "Small steps still move you forward."',
  'Mungkin pagi ini terasa sibuk atau lelah. Tidak apa-apa. Cukup 2 menit belajar kosakata atau menyapa AI Speaking saja — biar hatimu tenang karena kamu tidak menyerah pada dirimu sendiri hari ini.',
  'Ingat alasan pertamamu ingin fasih Bahasa Inggris. Bukan untuk sempurna hari ini, tapi agar pintu ilmu dan rezeki yang lebih luas terbuka untukmu. "Your future self is watching — don\'t skip today."',
  'Satu hari kosong terasa sepele, sampai tiba-tiba jadi sebulan. Yuk nyalakan lagi percikan semangatmu sekarang. Lima menit pagi ini jauh lebih berharga daripada penyesalan nanti malam.',
  'Penutur asli pun tidak lahir langsung fasih. Mereka hanya tidak berhenti saat malas datang. Ambillah 1 napas dalam, buka Inggrisku sebentar, dan hadiahkan 5 poin pertamamu pagi ini.',
  'Ilmu itu seperti air yang menetes pelan di batu. Jam 09.00 ini adalah kesempatan lembut untuk kembali hadir. Ayo mulai dari 1 kuis ringan dulu — kamu pasti bisa!'
];

async function generateTouchingReminder() {
  const angles = [
    'pesan lembut dari versi dirimu di masa depan yang bangga karena tidak menyerah',
    'pengingat tentang konsistensi kecil meski sedang sibuk dan lelah',
    'harapan dan doa agar pintu ilmu, rezeki, dan kepercayaan diri terbuka lewat bahasa Inggris',
    'sentuhan hangat yang menyemangati agar memulai 2 menit saja pagi ini tanpa rasa terbebani',
    'kisah singkat metafora tentang tetes air dan kebiasaan kecil yang mengubah hidup'
  ];
  const angle = angles[Math.floor(Math.random() * angles.length)];
  const seed = `${getJakartaDateKey()}-${Date.now() % 997}`;

  try {
    const text = await generateTextWithGemini({
      systemInstruction:
        'Kamu adalah sahabat dan mentor belajar Bahasa Inggris yang sangat hangat, tulus, menyentuh hati, dan tidak menggurui. Tulis dalam Bahasa Indonesia alami (boleh selipkan 1 frasa singkat Bahasa Inggris dalam tanda kutip). Maksimal 3 kalimat pendek. Tanpa markdown, tanpa emoji berlebihan.',
      input: `Buat 1 pesan pengingat pagi jam 09.00 WIB yang menyentuh hati agar segera latihan Bahasa Inggris hari ini karena belum mulai sama sekali. Sudut pandang: ${angle}. Variasi unik #${seed}.`,
      model: 'gemini-helium',
      thinkingLevel: 'minimal',
      timeoutMs: 9000,
      totalTimeoutMs: 10000
    });
    const cleaned = text.replace(/[*_`#]/g, '').trim();
    if (cleaned.length >= 25) return cleaned.slice(0, 600);
  } catch (err) {
    console.info('[Telegram Reminder9AM Fallback]:', String(err?.message || err).slice(0, 90));
  }

  return TOUCHING_REMINDERS[Math.floor(Math.random() * TOUCHING_REMINDERS.length)];
}

export async function handleTelegramCron(req, res) {
  ensureTelegramStateLoaded();
  const cronSecret = (process.env.CRON_SECRET || '').trim();
  if (cronSecret) {
    const authHeader = String(req.headers.authorization || '');
    if (authHeader !== `Bearer ${cronSecret}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }

  if (!getBotToken()) {
    return res.status(200).json({ ok: false, skipped: true, reason: 'TELEGRAM_BOT_TOKEN not set' });
  }

  const mode = String(req.query?.mode || req.body?.mode || 'morning').toLowerCase();
  const forceSend = req.query?.force === '1' || Boolean(req.body?.force);
  const { dateKey, hhmm } = getJakartaNow();

  const sentTargets = new Set();
  const targets = [];
  const defaultChat = getDefaultChatId();
  if (defaultChat) {
    const matchedRecord = Array.from(linksByCode.values()).find((r) => r.chatId === defaultChat) || null;
    targets.push({ chatId: defaultChat, linkCode: matchedRecord?.linkCode || 'IG-DEFAULT', record: matchedRecord });
    sentTargets.add(defaultChat);
  }
  for (const record of linksByCode.values()) {
    if (record.chatId && record.autoSend !== false && !sentTargets.has(record.chatId)) {
      targets.push({ chatId: record.chatId, linkCode: record.linkCode, record });
      sentTargets.add(record.chatId);
    }
  }

  if (targets.length === 0) {
    return res.status(200).json({
      ok: false,
      skipped: true,
      mode,
      jakartaTime: hhmm,
      reason: 'no_chat_id_configured'
    });
  }

  const results = [];
  for (const t of targets) {
    try {
      if (mode === 'hourly') {
        const resHourly = await dispatchTelegramAction(t.chatId, t.linkCode, 'hourly_motivation', { manual: forceSend });
        results.push({ chatIdMasked: maskChatId(t.chatId), ok: true, mode: 'hourly', ...resHourly });
      } else if (mode === 'reminder9am') {
        const sum = t.record?.latestSummary;
        const alreadyStudiedToday =
          !forceSend &&
          sum &&
          (!sum.date || sum.date === dateKey) &&
          (Number(sum.totalSeconds || 0) > 0 || Number(sum.totalPoints || 0) > 0);
        if (alreadyStudiedToday) {
          results.push({ chatIdMasked: maskChatId(t.chatId), ok: true, skipped: true, reason: 'already_studied' });
          continue;
        }
        await dispatchTelegramAction(t.chatId, t.linkCode, 'reminder9am', { manual: forceSend });
        results.push({ chatIdMasked: maskChatId(t.chatId), ok: true, mode });
      } else {
        await dispatchTelegramAction(t.chatId, t.linkCode, 'semangat', { manual: forceSend });
        results.push({ chatIdMasked: maskChatId(t.chatId), ok: true, mode: 'morning' });
      }
    } catch (err) {
      results.push({ chatIdMasked: maskChatId(t.chatId), ok: false, error: err?.message });
    }
  }

  return res.status(200).json({ ok: true, mode, jakartaTime: hhmm, count: results.length, results });
}

export function startTelegramScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;

  setInterval(async () => {
    if (!getBotToken()) return;
    ensureTelegramStateLoaded();
    const { dateKey, hhmm } = getJakartaNow();
    const curHour = Number(hhmm.slice(0, 2));
    const curMin = Number(hhmm.slice(3, 5));
    const slotKey = `${dateKey}-${String(curHour).padStart(2, '0')}`;

    for (const record of linksByCode.values()) {
      if (!record.chatId || !record.autoSend) continue;

      // 1. Morning motivation push — ONLY inside the morning window (dailyTime..08:45 WIB) so restarts never spam later!
      const dailyTime = record.dailyTime || '07:00';
      if (record.lastAutoSentDate !== dateKey && hhmm >= dailyTime && hhmm < '08:45') {
        record.lastAutoSentDate = dateKey;
        saveTelegramState();
        try {
          await dispatchTelegramAction(record.chatId, record.linkCode, 'semangat', { manual: false });
        } catch (err) {
          console.warn('[Telegram Scheduler Warning]:', err?.message || err);
        }
        continue;
      }

      // 2. Heartfelt AI 09:00 WIB reminder — ONLY inside 09:00..10:30 WIB if user still has 0 progress today
      if (record.lastReminder9amDate !== dateKey && hhmm >= '09:00' && hhmm < '10:30') {
        const sum = buildMergedDailySummary(record, dateKey);
        const alreadyStudied =
          sum.hasAnyData &&
          (Number(sum.totalSeconds || 0) > 0 || Number(sum.totalPoints || 0) > 0);
        record.lastReminder9amDate = dateKey;
        saveTelegramState();
        if (!alreadyStudied) {
          record.lastHourlySentSlot = slotKey;
          saveTelegramState();
          try {
            await dispatchTelegramAction(record.chatId, record.linkCode, 'reminder9am', { manual: false });
          } catch (err) {
            console.warn('[Telegram 9AM Reminder Warning]:', err?.message || err);
          }
          continue;
        }
      }

      // 3. Hourly fresh motivation (07:00–21:59 WIB, top of the hour) — auto-stops once all 6/6 tasks are done!
      if (curHour >= 7 && curHour <= 21 && curMin < 10 && record.lastHourlySentSlot !== slotKey) {
        try {
          await dispatchTelegramAction(record.chatId, record.linkCode, 'hourly_motivation', { manual: false });
        } catch (err) {
          console.warn('[Telegram Hourly Motivation Warning]:', err?.message || err);
        }
      }
    }
  }, 60000);
}
