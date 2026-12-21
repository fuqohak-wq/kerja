import crypto from 'crypto';
import { getDailyMotivation } from './handlers/motivation.js';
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
  balanceAnswerIndexQuiz,
  hasIndonesianListeningLeak
} from './dailyLessonLock.js';

// In-memory store for Telegram pairing, active quizzes, synced progress, and event ledger
// Keyed by normalized linkCode (e.g. "IG-AB12CD")
const linksByCode = new Map();
const codeByChatId = new Map();
const pendingWritingByChatId = new Map();
const activeQuizByChatId = new Map();
const activeSpeakingByChatId = new Map();
let cachedBotInfo = null;
let cachedWebhookInfo = null;
let cachedWebhookInfoAt = 0;
let schedulerStarted = false;
// Anti-spam guard: dedup daily automatic messages & enforce minimum cooldown for points_notify
const autoSendLedger = new Map();
const POINTS_NOTIFY_COOLDOWN_MS = 30 * 60 * 1000; // min 30 min between any automatic points pushes

function getAutoLedger(chatId, dateKey) {
  const key = `${chatId}:${dateKey}`;
  if (!autoSendLedger.has(key)) {
    autoSendLedger.set(key, {
      morningSent: false,
      reminder9amSent: false,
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

function getOrCreateLinkRecord(linkCode) {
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
      latestTargets: {
        speaking: 20,
        listening: 20,
        reading: 15,
        writing: 15,
        vocab: 10,
        grammar: 10
      },
      eventsByDate: new Map()
    };
    linksByCode.set(code, record);
    if (defaultChat && !codeByChatId.has(defaultChat)) {
      codeByChatId.set(defaultChat, code);
    }
  }
  return linksByCode.get(code);
}

function recordTelegramEvent(linkCode, { skill, seconds = 0, score = 0, completed = false, note = '' }) {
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

export async function sendAudioBuffer(chatId, buffer, filename = 'reply.wav', caption = '', replyMarkup = null) {
  const token = getBotToken();
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN belum disetel.');

  const form = new FormData();
  form.append('chat_id', String(chatId));
  form.append('title', 'Inggrisku AI Reply');
  form.append('performer', 'Inggrisku');
  if (caption) form.append('caption', String(caption).slice(0, 1000));
  if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));
  form.append('audio', new Blob([buffer], { type: 'audio/wav' }), filename);

  const res = await fetch(`https://api.telegram.org/bot${token}/sendAudio`, {
    method: 'POST',
    body: form
  });
  const data = await res.json().catch(() => ({ ok: false, description: 'Invalid JSON response' }));
  if (!data.ok) throw new Error(data.description || 'Telegram sendAudio error');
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
        { text: '🎧 Listening', callback_data: 'cmd:listening' }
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
  const id = String(chatId || '');
  if (!id) return '';
  if (codeByChatId.has(id)) return codeByChatId.get(id);

  // If this matches TELEGRAM_DEFAULT_CHAT_ID or any known link record, reuse it
  for (const record of linksByCode.values()) {
    if (record.chatId === id) {
      codeByChatId.set(id, record.linkCode);
      return record.linkCode;
    }
  }
  const defaultChat = (process.env.TELEGRAM_DEFAULT_CHAT_ID || '').trim();
  const fallbackCode = id === defaultChat && linksByCode.size > 0
    ? linksByCode.keys().next().value
    : 'IG-DEFAULT';
  const record = getOrCreateLinkRecord(fallbackCode);
  record.chatId = id;
  codeByChatId.set(id, record.linkCode);
  return record.linkCode;
}

function formatProgressText(record) {
  const sum = record?.latestSummary;
  if (!sum || !sum.skills) {
    return `📊 Progres Hari Ini (${record?.displayName || 'Pelajar'})\nBelum ada data tersinkron dari web. Buka Inggrisku untuk mulai belajar, atau langsung kerjakan tugas lewat menu di bawah!`;
  }

  const lines = [
    `📊 Progres Belajar Hari Ini — ${record.displayName || 'Pelajar'}`,
    `⭐ Poin Hari Ini: ${sum.totalPoints || 0} Poin`,
    `🎯 Total Pencapaian: ${sum.overallPct || 0}% (${sum.completedCount || 0}/6 tugas selesai)`,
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
      lines.push(`${status} ${labels[skill]}: ${s.minutes || 0}/${s.targetMinutes || 20} mnt (${s.effectivePct || 0}%) • ⭐ ${s.points || 0} Poin`);
    } else {
      lines.push(`${status} ${labels[skill]}: Skor ${s.score || 0}/100 • ⭐ ${s.points || 0} Poin`);
    }
  });

  lines.push('────────────────────');
  lines.push('Semua latihan di Telegram otomatis tersinkron ke Web App (Tablet, HP, Laptop)!');
  return lines.join('\n');
}

async function generateVocabPack() {
  const todayKey = getJakartaDateKey();
  const cached = getCachedDailyLesson('tg_vocab', todayKey);
  if (cached) return cached;
  return generateVocabPackFresh(todayKey);
}

async function generateVocabPackFresh(todayKey) {
  try {
    const raw = await generateTextWithGemini({
      systemInstruction: 'You are an expert English vocabulary coach for an Indonesian university lecturer (dosen). Reply strictly in JSON.',
      input: 'Generate 5 high-frequency English words (B1-B2+) frequently used in academic SPEAKING (teaching, seminars, advising students, conferences) and READING (papers, books, articles), with clear Indonesian meaning and 1 realistic campus/lecturer example sentence, plus 3 multiple-choice quiz questions with clear Bahasa Indonesia explanations.',
      expectJson: true,
      jsonSchema: {
        type: 'object',
        properties: {
          words: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                word: { type: 'string' },
                meaning: { type: 'string' },
                example: { type: 'string' }
              },
              required: ['word', 'meaning', 'example']
            }
          },
          quizzes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                answerIndex: { type: 'integer' },
                explanation: { type: 'string' }
              },
              required: ['question', 'options', 'answerIndex', 'explanation']
            }
          }
        },
        required: ['words', 'quizzes']
      },
      timeoutMs: 12000
    });
    const parsed = extractJsonFromText(raw);
    if (parsed?.words?.length && parsed?.quizzes?.length) return parsed;
  } catch (err) {
    console.warn('[Telegram Vocab Fallback]:', err?.message || err);
  }

  return {
    words: [
      { word: 'Elaborate', meaning: 'Menjelaskan lebih rinci', example: 'Could you elaborate on that argument during today\'s seminar?' },
      { word: 'Articulate', meaning: 'Menyampaikan dengan jelas & fasih', example: 'Good lecturers articulate complex ideas simply.' },
      { word: 'Perspective', meaning: 'Sudut pandang', example: 'This article offers a fresh perspective on teaching.' },
      { word: 'Summarize', meaning: 'Merangkum inti', example: 'Let me summarize the three main findings of this paper.' },
      { word: 'Relevant', meaning: 'Relevan / berkaitan langsung', example: 'Please cite relevant sources in your literature review.' }
    ],
    quizzes: [
      {
        question: 'Complete: "Could you _____ on your thesis argument?"',
        options: ['ignore', 'elaborate', 'delay', 'cancel'],
        answerIndex: 1,
        explanation: '"Elaborate" berarti menjelaskan lebih rinci atau menguraikan gagasan lebih jauh.'
      },
      {
        question: 'Which word means "to express ideas clearly and fluently"?',
        options: ['Articulate', 'Forget', 'Postpone', 'Hesitate'],
        answerIndex: 0,
        explanation: '"Articulate" berarti menyampaikan gagasan dengan jelas dan fasih.'
      },
      {
        question: 'What is the meaning of "Perspective"?',
        options: ['Sudut pandang', 'Daftar hadir', 'Kesalahan ketik', 'Batas waktu'],
        answerIndex: 0,
        explanation: '"Perspective" berarti sudut pandang dalam memahami sebuah isu atau kajian.'
      }
    ]
  };
}

async function generateReadingPack() {
  const todayKey = getJakartaDateKey();
  const cached = getCachedDailyLesson('tg_reading', todayKey);
  if (cached) return cached;
  return generateReadingPackFresh(todayKey);
}

async function generateReadingPackFresh(todayKey) {
  try {
    const raw = await generateTextWithGemini({
      systemInstruction: 'Create a short engaging English reading comprehension exercise for Indonesian learners. Reply strictly in JSON.',
      input: 'Write a 3-sentence English mini-article about daily habits or technology and 2 multiple-choice comprehension questions with Indonesian explanations.',
      expectJson: true,
      jsonSchema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          passage: { type: 'string' },
          quizzes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                answerIndex: { type: 'integer' },
                explanation: { type: 'string' }
              },
              required: ['question', 'options', 'answerIndex', 'explanation']
            }
          }
        },
        required: ['title', 'passage', 'quizzes']
      },
      timeoutMs: 12000
    });
    const parsed = extractJsonFromText(raw);
    if (parsed?.passage && parsed?.quizzes?.length) return parsed;
  } catch (err) {
    console.warn('[Telegram Reading Fallback]:', err?.message || err);
  }

  return {
    title: 'Small Daily Habits',
    passage: 'Practicing English for ten minutes every day is more effective than studying for three hours once a week. When you learn across your phone, tablet, and laptop, every short session adds up. Over time, your brain builds strong language habits naturally.',
    quizzes: [
      {
        question: 'What is more effective according to the passage?',
        options: ['Studying once a week for 3 hours', 'Practicing 10 minutes every day', 'Never reviewing notes', 'Only reading once a month'],
        answerIndex: 1,
        explanation: 'Kalimat pertama menjelaskan bahwa latihan 10 menit setiap hari lebih efektif.'
      },
      {
        question: 'What happens when you learn across multiple devices?',
        options: ['Your progress is lost', 'Every short session adds up', 'You must start over', 'It takes longer'],
        answerIndex: 1,
        explanation: 'Setiap sesi singkat di berbagai perangkat akan terakumulasi.'
      }
    ]
  };
}

async function generateGrammarPack() {
  const todayKey = getJakartaDateKey();
  const cached = getCachedDailyLesson('tg_grammar', todayKey);
  if (cached) return cached;
  return generateGrammarPackFresh(todayKey);
}

async function generateGrammarPackFresh(todayKey) {
  try {
    const raw = await generateTextWithGemini({
      systemInstruction: 'You are an English grammar coach for Indonesian learners. Reply strictly in JSON.',
      input: 'Create 1 practical grammar focus (B1 level) with Indonesian explanation, formula, 2 examples, and 2 multiple-choice quiz questions.',
      expectJson: true,
      jsonSchema: {
        type: 'object',
        properties: {
          topic: { type: 'string' },
          explanation: { type: 'string' },
          formula: { type: 'string' },
          examples: { type: 'array', items: { type: 'string' } },
          quizzes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                answerIndex: { type: 'integer' },
                explanation: { type: 'string' }
              },
              required: ['question', 'options', 'answerIndex', 'explanation']
            }
          }
        },
        required: ['topic', 'explanation', 'formula', 'examples', 'quizzes']
      },
      timeoutMs: 12000
    });
    const parsed = extractJsonFromText(raw);
    if (parsed?.topic && parsed?.quizzes?.length) return parsed;
  } catch (err) {
    console.warn('[Telegram Grammar Fallback]:', err?.message || err);
  }

  return {
    topic: 'Present Perfect Tense',
    explanation: 'Digunakan untuk menyatakan aktivitas yang sudah dilakukan dan hasilnya masih terasa sampai sekarang.',
    formula: 'Subject + have/has + Verb 3',
    examples: [
      'I have practiced English today.',
      'She has finished her vocabulary quiz.'
    ],
    quizzes: [
      {
        question: 'Choose the correct sentence:',
        options: ['I have finish my task.', 'I have finished my task.', 'I has finished my task.', 'I finishing my task.'],
        answerIndex: 1,
        explanation: 'Subjek "I" memakai "have" diikuti Verb 3 "finished".'
      },
      {
        question: 'She _____ practiced speaking for 15 minutes.',
        options: ['have', 'has', 'is', 'did'],
        answerIndex: 1,
        explanation: 'Subjek tunggal "She" menggunakan "has" pada Present Perfect.'
      }
    ]
  };
}

async function generateListeningPack() {
  const todayKey = getJakartaDateKey();
  const cached = getCachedDailyLesson('tg_listening', todayKey);
  if (cached && !hasIndonesianListeningLeak(cached)) return cached;
  return generateListeningPackFresh(todayKey);
}

async function generateListeningPackFresh(todayKey) {
  try {
    const raw = await generateTextWithGemini({
      systemInstruction: 'Create a short English listening comprehension exercise based on a 2-sentence spoken dialogue. LANGUAGE RULE: "transcript", "question", and "options" MUST be written strictly in natural English ONLY. "explanation" MUST be written in clear, natural Bahasa Indonesia so the learner easily understands the correction.',
      input: 'Generate 1 realistic campus, conference, coffee shop, or daily conversation snippet (2 sentences in English) and 2 multiple-choice quiz questions in English with short explanations in Bahasa Indonesia.',
      expectJson: true,
      jsonSchema: {
        type: 'object',
        properties: {
          transcript: { type: 'string' },
          quizzes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                answerIndex: { type: 'integer' },
                explanation: { type: 'string' }
              },
              required: ['question', 'options', 'answerIndex', 'explanation']
            }
          }
        },
        required: ['transcript', 'quizzes']
      },
      timeoutMs: 12000
    });
    const parsed = extractJsonFromText(raw);
    if (parsed?.transcript && parsed?.quizzes?.length && !hasIndonesianListeningLeak(parsed)) {
      return parsed;
    }
  } catch (err) {
    console.warn('[Telegram Listening Fallback]:', err?.message || err);
  }

  return {
    transcript: 'Barista: "Good morning! Would you like your iced latte with oat milk or regular milk?" Customer: "Oat milk please, and less sugar if possible."',
    quizzes: [
      {
        question: 'What kind of milk did the customer order?',
        options: ['Regular milk', 'Oat milk', 'Soy milk', 'No milk'],
        answerIndex: 1,
        explanation: 'Pelanggan menjawab "Oat milk please", artinya susu oat.'
      },
      {
        question: 'What special request did the customer make?',
        options: ['Extra hot', 'Less sugar', 'Large cup', 'No ice'],
        answerIndex: 1,
        explanation: 'Pelanggan meminta "less sugar if possible" (lebih sedikit gula).'
      }
    ]
  };
}

async function sendQuizQuestion(chatId, skill) {
  const session = activeQuizByChatId.get(String(chatId));
  if (!session || session.skill !== skill) return;
  const q = session.quizzes[session.index];
  if (!q) return;

  const opts = (q.options || []).slice(0, 4);
  const keyboard = {
    inline_keyboard: opts.map((opt, idx) => [
      {
        text: `${String.fromCharCode(65 + idx)}. ${opt}`.slice(0, 60),
        callback_data: `ans:${skill}:${session.index}:${idx}`
      }
    ])
  };

  await sendMessage(
    chatId,
    `❓ Soal ${session.index + 1}/${session.quizzes.length}:\n${q.question}`,
    keyboard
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

  if (action === 'semangat') {
    if (!isManual && ledger.morningSent) {
      return { sent: false, skipped: true, reason: 'already_sent_today' };
    }
    const mot = payload.quote ? { quote: payload.quote } : await getDailyMotivation({ refresh: Boolean(payload.refresh) });
    const ptsToday = Math.max(0, Math.round(Number(record?.latestSummary?.totalPoints) || 0));
    const ptsLine = ptsToday > 0 ? `\n🏆 Poin Hari Ini: ${ptsToday} Poin` : '\n🎯 Yuk mulai kumpulkan poin pertamamu hari ini!';
    await sendMessage(
      targetChatId,
      `🔥 Kata Penyemangat Harian\n\n"${mot.quote}"${ptsLine}\n\nPilih latihan cepat di bawah:`,
      mainMenuKeyboard()
    );
    if (!isManual) ledger.morningSent = true;
    return { sent: true, quote: mot.quote };
  }

  if (action === 'progress') {
    await sendMessage(targetChatId, formatProgressText(record), mainMenuKeyboard());
    return { sent: true };
  }

  if (action === 'vocab') {
    const todayKey = getJakartaDateKey();
    const pack = await generateVocabPack();
    pack.questions = balanceAnswerIndexQuiz(pack.questions || [], `${todayKey}:tg_vocab`);
    setCachedDailyLesson('tg_vocab', pack, todayKey);
    const wordLines = pack.words.map((w, i) => `${i + 1}. ${w.word} — ${w.meaning}\n   Contoh: "${w.example}"`).join('\n');
    await sendMessage(targetChatId, `📚 Daily Vocab Hari Ini (Materi Tetap 1 Hari)\n\n${wordLines}\n\nSekarang jawab kuis singkat di bawah agar tugas Vocab di Web otomatis terpenuhi! ✅`);
    activeQuizByChatId.set(targetChatId, {
      skill: 'vocab',
      linkCode: record.linkCode,
      quizzes: pack.quizzes,
      index: 0,
      correct: 0,
      startedAt: Date.now()
    });
    await sendQuizQuestion(targetChatId, 'vocab');
    return { sent: true };
  }

  if (action === 'reading') {
    const todayKey = getJakartaDateKey();
    const pack = await generateReadingPack();
    pack.questions = balanceAnswerIndexQuiz(pack.questions || [], `${todayKey}:tg_reading`);
    setCachedDailyLesson('tg_reading', pack, todayKey);
    await sendMessage(targetChatId, `📖 Mini Reading: ${pack.title} (Materi Tetap 1 Hari)\n\n${pack.passage}\n\nJawab pertanyaan berikut untuk menandai tugas Reading selesai di Web! ✅`);
    activeQuizByChatId.set(targetChatId, {
      skill: 'reading',
      linkCode: record.linkCode,
      quizzes: pack.quizzes,
      index: 0,
      correct: 0,
      startedAt: Date.now()
    });
    await sendQuizQuestion(targetChatId, 'reading');
    return { sent: true };
  }

  if (action === 'grammar') {
    const todayKey = getJakartaDateKey();
    const pack = await generateGrammarPack();
    pack.questions = balanceAnswerIndexQuiz(pack.questions || [], `${todayKey}:tg_grammar`);
    setCachedDailyLesson('tg_grammar', pack, todayKey);
    const examples = (pack.examples || []).map((e) => `• "${e}"`).join('\n');
    await sendMessage(targetChatId, `⚙️ Grammar Hari Ini: ${pack.topic} (Materi Tetap 1 Hari)\n\n${pack.explanation}\n\nRumus: ${pack.formula}\n${examples}\n\nJawab kuis singkat berikut agar tugas Grammar di Web terpenuhi! ✅`);
    activeQuizByChatId.set(targetChatId, {
      skill: 'grammar',
      linkCode: record.linkCode,
      quizzes: pack.quizzes,
      index: 0,
      correct: 0,
      startedAt: Date.now()
    });
    await sendQuizQuestion(targetChatId, 'grammar');
    return { sent: true };
  }

  if (action === 'listening') {
    const todayKey = getJakartaDateKey();
    const pack = await generateListeningPack();
    pack.questions = balanceAnswerIndexQuiz(pack.questions || [], `${todayKey}:tg_listening`);
    setCachedDailyLesson('tg_listening', pack, todayKey);
    await sendMessage(targetChatId, `🎧 Mini Listening Practice (Materi Tetap 1 Hari)\n\nBaca/simak dialog singkat berikut:\n"${pack.transcript}"\n\nJawab kuis di bawah agar tugas Listening di Web ikut tercatat! ✅`);
    activeQuizByChatId.set(targetChatId, {
      skill: 'listening',
      linkCode: record.linkCode,
      quizzes: pack.quizzes,
      index: 0,
      correct: 0,
      startedAt: Date.now()
    });
    await sendQuizQuestion(targetChatId, 'listening');
    return { sent: true };
  }

  if (action === 'writing') {
    const prompts = [
      'Write 3-5 sentences about your favorite part of the day.',
      'Why do you want to speak English fluently? Write 3-5 sentences.',
      'Describe a place you want to visit this year in English.'
    ];
    const topic = prompts[Math.floor(Math.random() * prompts.length)];
    pendingWritingByChatId.set(targetChatId, {
      linkCode: record.linkCode,
      topic,
      startedAt: Date.now()
    });
    await sendMessage(
      targetChatId,
      `✍️ Latihan Writing Hari Ini\n\nTopik: "${topic}"\n\nBalas pesan ini langsung dengan paragraf Bahasa Inggris Anda (minimal 5 kata). AI akan mengoreksi & otomatis menyelesaikan tugas Writing di Web! ✅`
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
  recordTelegramEvent(session.linkCode || linkCode, {
    skill: 'speaking',
    seconds: elapsedSec,
    score,
    completed: elapsedSec >= 120 || session.turns >= 3,
    note: `Speaking (${session.role}) via Telegram Voice/Chat (${session.turns} giliran)`
  });

  const mins = Math.max(1, Math.round(elapsedSec / 60));
  await sendMessage(
    chatId,
    `🎉 Sesi Speaking (${session.role}) Selesai!\n⏱️ Durasi tercatat: ~${mins} menit (${session.turns} giliran)\n📊 Skor sementara: ${score}/100\n\n✅ Otomatis terakumulasi dengan waktu Speaking di Web App!`,
    mainMenuKeyboard()
  );
}

async function handleQuizAnswer(chatId, callbackQueryId, skill, qIndex, choiceIdx) {
  const key = String(chatId);
  const session = activeQuizByChatId.get(key);
  try {
    await telegramApi('answerCallbackQuery', { callback_query_id: callbackQueryId });
  } catch {}

  if (!session || session.skill !== skill || session.index !== qIndex) {
    await sendMessage(chatId, 'Kuis ini sudah selesai atau diperbarui. Ketik /menu untuk latihan baru.', mainMenuKeyboard());
    return;
  }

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
    await sendQuizQuestion(chatId, skill);
  } else {
    const score = Math.round((session.correct / session.quizzes.length) * 100);
    const elapsedSec = Math.max(120, Math.min(900, Math.round((Date.now() - session.startedAt) / 1000)));
    recordTelegramEvent(session.linkCode, {
      skill,
      seconds: elapsedSec,
      score,
      completed: true,
      note: `Kuis ${skill} selesai di Telegram (${session.correct}/${session.quizzes.length})`
    });
    activeQuizByChatId.delete(key);

    await sendMessage(
      chatId,
      `🎉 Sesi ${skill.toUpperCase()} Selesai!\n⭐ +${score} Poin (Skor: ${score}/100 • Benar ${session.correct}/${session.quizzes.length})\n💬 Kerja bagus! Sedikit demi sedikit kefasihanmu makin terasa.\n✅ Progres otomatis disinkronkan ke Web App!`,
      mainMenuKeyboard()
    );
  }
}

async function handleWritingReply(chatId, text) {
  const key = String(chatId);
  const pending = pendingWritingByChatId.get(key);
  if (!pending) return false;
  if (text.trim().split(/\s+/).length < 5) {
    await sendMessage(chatId, 'Tulisan terlalu pendek. Mohon tulis minimal 5 kata dalam Bahasa Inggris.');
    return true;
  }

  pendingWritingByChatId.delete(key);
  let evalResult = {
    score: 82,
    grammarCorrection: 'Kalimat sudah mudah dipahami. Perhatikan penggunaan tenses secara konsisten.',
    improvedVersion: text.trim()
  };

  try {
    const raw = await generateTextWithGemini({
      systemInstruction: 'Evaluate this Indonesian learner English writing briefly. Reply strictly in JSON.',
      input: `Topic: "${pending.topic}"\nWriting: "${text.trim()}"\nReturn score (0-100), grammarCorrection (Indonesian, max 200 chars), improvedVersion (polished English).`,
      expectJson: true,
      jsonSchema: {
        type: 'object',
        properties: {
          score: { type: 'number' },
          grammarCorrection: { type: 'string' },
          improvedVersion: { type: 'string' }
        },
        required: ['score', 'grammarCorrection', 'improvedVersion']
      },
      timeoutMs: 12000
    });
    const parsed = extractJsonFromText(raw);
    if (parsed?.improvedVersion) {
      evalResult = {
        score: Math.min(100, Math.max(0, Math.round(Number(parsed.score) || 80))),
        grammarCorrection: String(parsed.grammarCorrection || '').slice(0, 300),
        improvedVersion: String(parsed.improvedVersion || text.trim()).slice(0, 600)
      };
    }
  } catch (err) {
    console.warn('[Telegram Writing Fallback]:', err?.message || err);
  }

  const elapsedSec = Math.max(180, Math.min(900, Math.round((Date.now() - pending.startedAt) / 1000)));
  recordTelegramEvent(pending.linkCode, {
    skill: 'writing',
    seconds: elapsedSec,
    score: evalResult.score,
    completed: true,
    note: `Writing selesai & dikoreksi AI di Telegram (Skor ${evalResult.score})`
  });

  await sendMessage(
    chatId,
    `✍️ Hasil Evaluasi Writing\n⭐ +${evalResult.score} Poin (Skor: ${evalResult.score}/100)\n\n💡 Koreksi: ${evalResult.grammarCorrection}\n✨ Versi Native: "${evalResult.improvedVersion}"\n\n💬 Bagus sekali sudah berlatih menulis hari ini! Progres otomatis tersinkron ke Web App ✅`,
    mainMenuKeyboard()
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

    if (data.startsWith('ans:')) {
      const [, skill, qIdx, cIdx] = data.split(':');
      await handleQuizAnswer(chatId, cq.id, skill, Number(qIdx), Number(cIdx));
      return;
    }

    try {
      await telegramApi('answerCallbackQuery', { callback_query_id: cq.id });
    } catch {}

    if (data === 'spk:stop') {
      await finishTelegramSpeaking(chatId, linkedCode);
      return;
    }

    if (data.startsWith('spkrole:')) {
      const role = data.slice(8);
      await startTelegramSpeakingRole(chatId, linkedCode, role);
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
    recordTelegramEvent(linkedCode, {
      skill: 'speaking',
      seconds: mins * 60,
      score: 0,
      completed: false,
      note: `Log Speaking ${mins} menit via Telegram`
    });
    await sendMessage(
      chatId,
      `🎤 +${mins} menit Speaking berhasil dicatat dari Telegram!\nTotal akan otomatis terakumulasi dengan waktu belajar di Tablet, HP, dan Laptop.`,
      mainMenuKeyboard()
    );
    return;
  }

  const cmdMap = {
    '/menu': 'menu',
    '/semangat': 'semangat',
    '/vocab': 'vocab',
    '/reading': 'reading',
    '/grammar': 'grammar',
    '/writing': 'writing',
    '/listening': 'listening',
    '/speaking': 'speaking',
    '/progress': 'progress'
  };

  const firstWord = text.split(/\s+/)[0].toLowerCase().split('@')[0];
  if (cmdMap[firstWord]) {
    if (cmdMap[firstWord] === 'menu') {
      await sendMessage(chatId, 'Pilih latihan atau fitur yang ingin kamu buka:', mainMenuKeyboard());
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

export function handleTelegramSync(req, res) {
  const code = normalizeCode(req.query?.linkCode || '');
  const { dateKey } = getJakartaNow();
  const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(req.query?.date || '') ? req.query.date : dateKey;
  const record = code ? getOrCreateLinkRecord(code) : null;

  const events = record ? (record.eventsByDate.get(targetDate) || []) : [];
  res.json({
    configured: Boolean(getBotToken()),
    linked: Boolean(record?.chatId),
    chatIdMasked: record?.chatId ? maskChatId(record.chatId) : '',
    date: targetDate,
    events
  });
}

export async function handleTelegramPushProgress(req, res) {
  const {
    linkCode,
    displayName,
    dailyTargets,
    telegramDailyTime,
    telegramAutoSend,
    summary,
    notifyMessage
  } = req.body || {};

  const record = getOrCreateLinkRecord(linkCode);
  if (!record) return res.status(400).json({ error: 'linkCode tidak valid.' });

  if (displayName) record.displayName = String(displayName).slice(0, 100);
  if (dailyTargets && typeof dailyTargets === 'object') record.latestTargets = dailyTargets;
  if (/^[0-2][0-9]:[0-5][0-9]$/.test(telegramDailyTime || '')) record.dailyTime = telegramDailyTime;
  if (typeof telegramAutoSend === 'boolean') record.autoSend = telegramAutoSend;
  if (summary && typeof summary === 'object') record.latestSummary = summary;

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
      if (mode === 'reminder9am') {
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
    const { dateKey, hhmm } = getJakartaNow();

    for (const record of linksByCode.values()) {
      if (!record.chatId || !record.autoSend) continue;

      // 1. Morning motivation push — ONLY inside the morning window (dailyTime..08:45 WIB) so restarts never spam later!
      const dailyTime = record.dailyTime || '07:00';
      if (record.lastAutoSentDate !== dateKey && hhmm >= dailyTime && hhmm < '08:45') {
        record.lastAutoSentDate = dateKey;
        try {
          await dispatchTelegramAction(record.chatId, record.linkCode, 'semangat', { manual: false });
        } catch (err) {
          console.warn('[Telegram Scheduler Warning]:', err?.message || err);
        }
      }

      // 2. Heartfelt AI 09:00 WIB reminder — ONLY inside 09:00..10:30 WIB if user still has 0 progress today
      if (record.lastReminder9amDate !== dateKey && hhmm >= '09:00' && hhmm < '10:30') {
        const sum = record.latestSummary;
        const alreadyStudied =
          sum &&
          (!sum.date || sum.date === dateKey) &&
          (Number(sum.totalSeconds || 0) > 0 || Number(sum.totalPoints || 0) > 0);
        record.lastReminder9amDate = dateKey;
        if (!alreadyStudied) {
          try {
            await dispatchTelegramAction(record.chatId, record.linkCode, 'reminder9am', { manual: false });
          } catch (err) {
            console.warn('[Telegram 9AM Reminder Warning]:', err?.message || err);
          }
        }
      }
    }
  }, 60000);
}
