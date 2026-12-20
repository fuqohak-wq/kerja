import crypto from 'crypto';
import { getDailyMotivation } from './handlers/motivation.js';
import { generateTextWithGemini, extractJsonFromText } from './gemini.js';

// In-memory store for Telegram pairing, active quizzes, synced progress, and event ledger
// Keyed by normalized linkCode (e.g. "IG-AB12CD")
const linksByCode = new Map();
const codeByChatId = new Map();
const pendingWritingByChatId = new Map();
const activeQuizByChatId = new Map();
let cachedBotInfo = null;
let schedulerStarted = false;

function getBotToken() {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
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

function getOrCreateLinkRecord(linkCode) {
  const code = normalizeCode(linkCode);
  if (!code) return null;
  if (!linksByCode.has(code)) {
    const defaultChat = (process.env.TELEGRAM_DEFAULT_CHAT_ID || '').trim();
    const record = {
      linkCode: code,
      chatId: defaultChat || '',
      displayName: 'Pelajar',
      dailyTime: '07:00',
      autoSend: true,
      lastAutoSentDate: '',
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
    throw new Error('TELEGRAM_BOT_TOKEN belum disetel di Settings > Secrets.');
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({ ok: false, description: 'Invalid JSON response' }));
  if (!data.ok) {
    throw new Error(data.description || `Telegram API error (${method})`);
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

function mainMenuKeyboard() {
  return {
    inline_keyboard: [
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

function formatProgressText(record) {
  const sum = record?.latestSummary;
  if (!sum || !sum.skills) {
    return `📊 Progres Hari Ini (${record?.displayName || 'Pelajar'})\nBelum ada data tersinkron dari web. Buka Inggrisku untuk mulai belajar, atau langsung kerjakan tugas lewat menu di bawah!`;
  }

  const lines = [
    `📊 Progres Belajar Hari Ini — ${record.displayName || 'Pelajar'}`,
    `Total Pencapaian: ${sum.overallPct || 0}% (${sum.completedCount || 0}/6 tugas selesai)`,
    `Total Waktu: ${sum.totalMinutes || 0} menit`,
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
    lines.push(`${status} ${labels[skill]}: ${s.minutes || 0}/${s.targetMinutes || 15} mnt (${s.effectivePct || 0}%) | Skor: ${s.score || 0}`);
  });

  lines.push('────────────────────');
  lines.push('Semua latihan di Telegram otomatis tersinkron ke Web App (Tablet, HP, Laptop)!');
  return lines.join('\n');
}

async function generateVocabPack() {
  try {
    const raw = await generateTextWithGemini({
      systemInstruction: 'You are an expert English vocabulary teacher for Indonesian learners. Reply strictly in JSON.',
      input: 'Generate 5 useful daily English words (B1-B2) with Indonesian meaning and 1 short example sentence, plus 3 multiple-choice quiz questions testing those words.',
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
      { word: 'Consistent', meaning: 'Konsisten', example: 'Being consistent helps you learn faster.' },
      { word: 'Improve', meaning: 'Meningkatkan', example: 'I want to improve my speaking skills.' },
      { word: 'Confident', meaning: 'Percaya diri', example: 'She feels confident speaking English.' },
      { word: 'Opportunity', meaning: 'Kesempatan', example: 'English opens many new opportunities.' },
      { word: 'Achieve', meaning: 'Mencapai', example: 'You can achieve your daily target!' }
    ],
    quizzes: [
      {
        question: 'Apa arti dari kata "Consistent"?',
        options: ['Malas', 'Konsisten', 'Cepat marah', 'Bingung'],
        answerIndex: 1,
        explanation: '"Consistent" berarti konsisten atau ajek melakukan sesuatu.'
      },
      {
        question: 'Complete: "I want to _____ my speaking skills."',
        options: ['forget', 'improve', 'delay', 'ignore'],
        answerIndex: 1,
        explanation: '"Improve" berarti meningkatkan.'
      },
      {
        question: 'Kata yang berarti "Kesempatan" adalah...',
        options: ['Opportunity', 'Mistake', 'Schedule', 'Silence'],
        answerIndex: 0,
        explanation: '"Opportunity" berarti kesempatan atau peluang.'
      }
    ]
  };
}

async function generateReadingPack() {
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
  try {
    const raw = await generateTextWithGemini({
      systemInstruction: 'Create a short English listening comprehension exercise based on a 2-sentence spoken dialogue. Reply strictly in JSON.',
      input: 'Generate 1 realistic coffee shop, teacher, or daily conversation snippet (2 sentences) and 2 multiple-choice quiz questions with Indonesian explanations.',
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
    if (parsed?.transcript && parsed?.quizzes?.length) return parsed;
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
        explanation: 'Pelanggan menjawab "Oat milk please".'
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

  if (action === 'semangat') {
    const mot = payload.quote ? { quote: payload.quote } : await getDailyMotivation({ refresh: Boolean(payload.refresh) });
    await sendMessage(
      targetChatId,
      `🔥 Kata Penyemangat Harian\n\n"${mot.quote}"\n\nSiap latihan hari ini? Pilih menu di bawah:`,
      mainMenuKeyboard()
    );
    return { sent: true, quote: mot.quote };
  }

  if (action === 'progress') {
    await sendMessage(targetChatId, formatProgressText(record), mainMenuKeyboard());
    return { sent: true };
  }

  if (action === 'vocab') {
    const pack = await generateVocabPack();
    const wordLines = pack.words.map((w, i) => `${i + 1}. ${w.word} — ${w.meaning}\n   Contoh: "${w.example}"`).join('\n');
    await sendMessage(targetChatId, `📚 Daily Vocab Hari Ini\n\n${wordLines}\n\nSekarang jawab kuis singkat di bawah agar tugas Vocab di Web otomatis terpenuhi! ✅`);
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
    const pack = await generateReadingPack();
    await sendMessage(targetChatId, `📖 Mini Reading: ${pack.title}\n\n${pack.passage}\n\nJawab pertanyaan berikut untuk menandai tugas Reading selesai di Web! ✅`);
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
    const pack = await generateGrammarPack();
    const examples = (pack.examples || []).map((e) => `• "${e}"`).join('\n');
    await sendMessage(targetChatId, `⚙️ Grammar Hari Ini: ${pack.topic}\n\n${pack.explanation}\n\nRumus: ${pack.formula}\n${examples}\n\nJawab kuis singkat berikut agar tugas Grammar di Web terpenuhi! ✅`);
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
    const pack = await generateListeningPack();
    await sendMessage(targetChatId, `🎧 Mini Listening Practice\n\nBaca/simak dialog singkat berikut:\n"${pack.transcript}"\n\nJawab kuis di bawah agar tugas Listening di Web ikut tercatat! ✅`);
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

  if (action === 'custom') {
    await sendMessage(targetChatId, String(payload.message || 'Halo dari Inggrisku!'));
    return { sent: true };
  }

  throw new Error('Aksi Telegram tidak dikenali.');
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
      `🎉 Sesi ${skill.toUpperCase()} Selesai!\nSkor: ${score}/100 (${session.correct}/${session.quizzes.length})\n✅ Status tugas ${skill} di Web App otomatis TERPENUHI saat web dibuka/disinkronkan!`,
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
    `✍️ Hasil Evaluasi Writing\nSkor: ${evalResult.score}/100\n\n💡 Koreksi: ${evalResult.grammarCorrection}\n✨ Versi Native: "${evalResult.improvedVersion}"\n\n✅ Tugas Writing hari ini otomatis TERPENUHI di Web App!`,
    mainMenuKeyboard()
  );
  return true;
}

export async function processTelegramWebhookUpdate(update) {
  if (!update || typeof update !== 'object') return;

  // Inline button click
  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = cq.message?.chat?.id;
    const data = String(cq.data || '');
    const linkedCode = codeByChatId.get(String(chatId)) || '';

    if (data.startsWith('ans:')) {
      const [, skill, qIdx, cIdx] = data.split(':');
      await handleQuizAnswer(chatId, cq.id, skill, Number(qIdx), Number(cIdx));
      return;
    }

    try {
      await telegramApi('answerCallbackQuery', { callback_query_id: cq.id });
    } catch {}

    if (data.startsWith('cmd:')) {
      if (!linkedCode) {
        await sendMessage(chatId, 'Tautkan akun dulu dengan mengirim:\n/start KODE_DARI_WEB');
        return;
      }
      const cmd = data.slice(4);
      await dispatchTelegramAction(chatId, linkedCode, cmd);
    }
    return;
  }

  const msg = update.message;
  if (!msg || !msg.text) return;
  const chatId = String(msg.chat.id);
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
        `✅ Berhasil terhubung dengan Inggrisku!\nKode Sinkron: ${record.linkCode}\n\nSetiap latihan Vocab, Reading, Grammar, Writing, Listening, atau /speaking <menit> yang kamu kerjakan di Telegram otomatis masuk ke Web App (Tablet, HP, Laptop)!`,
        mainMenuKeyboard()
      );
      return;
    }

    await sendMessage(
      chatId,
      'Selamat datang di Bot Inggrisku! 🇮🇩🇬🇧\n\nUntuk menghubungkan ke Web App, salin Kode Sinkron dari menu Settings di web lalu kirim:\n/start IG-XXXXXX',
      mainMenuKeyboard()
    );
    return;
  }

  const linkedCode = codeByChatId.get(chatId);
  if (!linkedCode) {
    await sendMessage(chatId, 'Akun Telegram ini belum ditautkan ke Web App.\nKirim /start IG-XXXXXX (kode ada di tab Settings web Inggrisku).');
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

  await sendMessage(chatId, 'Ketik /menu untuk melihat daftar latihan harian, atau /speaking 5 untuk mencatat durasi speaking.', mainMenuKeyboard());
}

// =========================================================
// HTTP ROUTE HANDLERS
// =========================================================
export async function handleTelegramStatus(req, res) {
  const code = normalizeCode(req.query?.linkCode || '');
  const record = code ? getOrCreateLinkRecord(code) : null;
  const configured = Boolean(getBotToken());
  const botInfo = configured ? await getBotInfo() : null;

  res.json({
    configured,
    botUsername: botInfo?.username || '',
    linked: Boolean(record?.chatId),
    chatIdMasked: record?.chatId ? maskChatId(record.chatId) : '',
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
  const { linkCode, action, quote, message, refresh } = req.body || {};
  if (!getBotToken()) {
    return res.status(400).json({
      ok: false,
      error: 'TELEGRAM_BOT_TOKEN belum disetel di Settings > Secrets.'
    });
  }
  try {
    const result = await dispatchTelegramAction(null, linkCode, action || 'semangat', {
      quote,
      message,
      refresh
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err?.message || 'Gagal mengirim ke Telegram.' });
  }
}

export async function handleTelegramSetupWebhook(req, res) {
  if (!getBotToken()) {
    return res.status(400).json({
      ok: false,
      error: 'TELEGRAM_BOT_TOKEN belum disetel di Settings > Secrets.'
    });
  }

  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  if (!host || /localhost|127\.0\.0\.1/i.test(host)) {
    return res.status(400).json({
      ok: false,
      error: 'Webhook Telegram membutuhkan URL HTTPS publik (buka lewat URL App AI Studio Anda).'
    });
  }

  const webhookUrl = `${proto}://${host}/api/telegram/webhook`;
  const payload = { url: webhookUrl };
  const secret = getWebhookSecret();
  if (secret) payload.secret_token = secret;

  try {
    await telegramApi('setWebhook', payload);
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

  // Acknowledge Telegram immediately while processing asynchronously
  res.status(200).json({ ok: true });
  try {
    await processTelegramWebhookUpdate(req.body);
  } catch (err) {
    console.error('[Telegram Webhook Error]:', err?.message || err);
  }
}

export function startTelegramScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;

  setInterval(async () => {
    if (!getBotToken()) return;
    const { dateKey, hhmm } = getJakartaNow();

    for (const record of linksByCode.values()) {
      if (!record.chatId || !record.autoSend) continue;
      if (record.lastAutoSentDate === dateKey) continue;
      if (hhmm >= (record.dailyTime || '07:00')) {
        record.lastAutoSentDate = dateKey;
        try {
          await dispatchTelegramAction(record.chatId, record.linkCode, 'semangat');
        } catch (err) {
          console.warn('[Telegram Scheduler Warning]:', err?.message || err);
        }
      }
    }
  }, 60000);
}
