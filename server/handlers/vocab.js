import { getJakartaDateKey, balanceQuizItems } from '../dailyLessonLock.js';
import { generateTextWithGemini, extractJsonFromText } from '../gemini.js';
import {
  normalizeVocabKey,
  isWordDuplicate,
  getVocabBankList,
  getExcludedWordNames,
  mergeVocabEntries,
  recordVocabBatch,
  buildFallbackVocabBatch,
  buildLocalWeeklyReviewQuizzes
} from '../vocabBank.js';

const VOCAB_BATCH_SCHEMA = {
  type: 'object',
  properties: {
    words: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          word: { type: 'string' },
          pronunciation: { type: 'string' },
          meaning: { type: 'string' },
          example: { type: 'string' }
        },
        required: ['word', 'pronunciation', 'meaning', 'example']
      }
    },
    quizzes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string' },
          question: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          answer: { type: 'string' },
          explanation: { type: 'string' }
        },
        required: ['type', 'question', 'options', 'answer', 'explanation']
      }
    }
  },
  required: ['words', 'quizzes']
};

const WEEKLY_REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    quizzes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string' },
          question: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          answer: { type: 'string' },
          explanation: { type: 'string' }
        },
        required: ['type', 'question', 'options', 'answer', 'explanation']
      }
    }
  },
  required: ['quizzes']
};

function sanitizeWordItem(w, fallbackDate) {
  if (!w || typeof w !== 'object') return null;
  const word = String(w.word || '').trim().slice(0, 60);
  const meaning = String(w.meaning || '').trim().slice(0, 140);
  if (!word || !meaning) return null;
  return {
    word: word.charAt(0).toUpperCase() + word.slice(1),
    pronunciation: String(w.pronunciation || '').trim().slice(0, 80),
    meaning,
    example: String(w.example || '').trim().slice(0, 260),
    date: /^\d{4}-\d{2}-\d{2}$/.test(w.date || '') ? w.date : fallbackDate
  };
}

function buildDailyVocabPrompt(excludeList, rejectedDuplicates = []) {
  // Keep prompt compact while still covering hundreds of previously taught words
  const recentExcluded = excludeList.slice(-220);
  const extraRejectLine = rejectedDuplicates.length > 0
    ? `\nURGENT REJECTED DUPLICATES (YOU MUST NOT USE THESE OR ANY WORD FORM OF THEM): ${JSON.stringify(rejectedDuplicates)}`
    : '';
  // Pick a rotating thematic lens by day-of-year so AI naturally explores diverse vocabulary domains!
  const dayNum = Math.floor(Date.now() / 86400000);
  const themes = [
    'academic debate, reasoning, and defending a thesis',
    'research methods, data analysis, and journal reviewing',
    'classroom facilitation, mentoring students, and giving feedback',
    'policy, ethics, leadership, and campus administration',
    'nuanced communication, diplomacy, and intercultural seminars',
    'problem solving, innovation, project planning, and collaboration',
    'critical reading, rhetoric, comparing theories, and writing clarity'
  ];
  const themeFocus = themes[dayNum % themes.length];

  return `You are an expert English Pedagogy AI coaching an Indonesian university lecturer (dosen).
Generate a completely FRESH high-frequency vocabulary batch containing EXACTLY 5 practical English words (CEFR B1–B2+) useful for SPEAKING (teaching, advising students, seminars, campus discussions, conferences) and READING (academic journals, books, essays, reports), plus EXACTLY 20 VERY TRICKY, brain-teasing quiz questions based ONLY on those 5 words.

TODAY'S THEMATIC FOCUS: ${themeFocus}.

CRITICAL NON-REPETITION RULES:
1. STRICTLY FORBIDDEN — DO NOT generate any word, synonym inflection, or root form already in this learned-words exclusion list:
${JSON.stringify(recentExcluded)}${extraRejectLine}
2. Every single one of today's 5 words MUST be brand-new and distinct from the forbidden list above AND distinct from each other.
3. Choose versatile, high-utility words lecturers genuinely say and read — NOT obscure archaic words.
4. Provide an Indonesian-friendly phonetic pronunciation guide and clear Bahasa Indonesia meaning.
5. Example sentences MUST reflect realistic lecturer life (classroom, seminar, reading papers, student discussion).
6. **EXACTLY 20 QUIZ QUESTIONS — SUPER TRICKY DISTRACTOR RULE (WAJIB!)**:
   - Mix fill-in-the-blank (context sentence), definition matching (English definition -> target word), meaning matching (word -> Bahasa Indonesia meaning), reverse meaning (Bahasa Indonesia meaning -> target word), and subtle academic nuance/error-check questions.
   - **ALL 4 OPTIONS (A, B, C, D) MUST BE DRAWN EXCLUSIVELY FROM TODAY'S 5 TARGET WORDS** (or exclusively from their 5 Bahasa Indonesia meanings / short English definitions)!
   - NEVER invent unrelated random words outside today's 5 target words.
   - Write quiz "explanation" in RICH, DETAILED Bahasa Indonesia formatted with "\\n":
     - Arti konteks: terjemahan singkat kalimat/pertanyaan.
     - • Kenapa benar: jelaskan makna & penggunaan kata yang tepat.
     - • Kenapa salah: jelaskan singkat perbedaan kata pengecoh terdekat agar tidak tertukar.
7. "answer" must exactly match one string inside "options".
8. Randomize and balance the correct answer evenly across positions A, B, C, and D.`;
}

async function generateWeeklyReviewPayload({ incomingWords = [], days = 0, maxQuestions = 20, todayKey }) {
  if (Array.isArray(incomingWords) && incomingWords.length > 0) {
    mergeVocabEntries(incomingWords, todayKey);
  }
  const pool = getVocabBankList({ days: Number(days) || 0 }).filter((w) => w && w.word && w.meaning);
  const allBank = getVocabBankList({ days: 0 });

  if (pool.length === 0) {
    return {
      ok: true,
      reviewTitle: 'Evaluasi Mingguan Kosakata',
      totalWordsInBank: allBank.length,
      testedWords: [],
      quizzes: [],
      message: 'Belum ada riwayat kosakata yang tersimpan. Kerjakan Daily Vocab dulu agar Evaluasi Mingguan terisi!'
    };
  }

  const targetCount = Math.min(Math.max(5, Number(maxQuestions) || 20), Math.max(5, pool.length * 2));
  // If pool is large, cap AI prompt list to 45 most recent/varied words while keeping allBank count accurate
  const reviewWords = pool.slice(0, 45);
  const wordSummary = reviewWords
    .map((w) => `- ${w.word} (${w.meaning})${w.date ? ` [${w.date}]` : ''}`)
    .join('\n');

  let quizzes = [];
  let source = 'ai';
  if (reviewWords.length >= 4) {
    try {
      const raw = await generateTextWithGemini({
        systemInstruction: 'You are an expert English Pedagogy AI creating a challenging weekly spaced-repetition vocabulary review quiz strictly in JSON.',
        input: `Create EXACTLY ${targetCount} VERY TRICKY multiple-choice refresher quiz questions testing ONLY the vocabulary words this Indonesian university lecturer has previously studied:
${wordSummary}

RULES:
1. Spread questions evenly across as many of the studied words above as possible (do not test only 2-3 words).
2. Mix fill-in-the-blank context sentences (realistic academic/campus life), English definition -> word, word -> Bahasa Indonesia meaning, and Bahasa Indonesia meaning -> word.
3. ALL 4 OPTIONS (A, B, C, D) MUST come EXCLUSIVELY from the studied vocabulary list above (or their Bahasa Indonesia meanings). Every distractor must be another studied word so the learner genuinely refreshes their memory!
4. Write "explanation" in RICH, DETAILED Bahasa Indonesia formatted with "\\n":
   - • Kenapa benar: arti tepat kata kunci & kecocokannya dengan konteks kalimat.
   - • Kenapa salah: perbedaan makna dengan kata pengecoh terdekat.
5. "answer" must exactly match one string inside "options".
6. Balance answer positions evenly across A, B, C, and D.`,
        model: 'gemini-helium',
        expectJson: true,
        jsonSchema: WEEKLY_REVIEW_SCHEMA,
        thinkingLevel: 'minimal',
        timeoutMs: 26000,
        totalTimeoutMs: 30000
      });
      const parsed = extractJsonFromText(raw);
      if (Array.isArray(parsed?.quizzes) && parsed.quizzes.length >= Math.min(5, targetCount)) {
        quizzes = parsed.quizzes
          .filter((q) => q && q.question && Array.isArray(q.options) && q.options.length >= 2 && q.answer)
          .slice(0, targetCount);
      }
    } catch (err) {
      console.warn('[Weekly Vocab Review AI Fallback]:', err?.message || err);
    }
  }

  if (quizzes.length < Math.min(5, targetCount)) {
    source = 'local';
    quizzes = buildLocalWeeklyReviewQuizzes(reviewWords, `${todayKey}:weekly:${days || 'all'}`, targetCount);
  } else {
    quizzes = balanceQuizItems(quizzes, `${todayKey}:weekly:${days || 'all'}`);
  }

  return {
    ok: true,
    reviewTitle: days > 0 ? `Evaluasi Vocab ${days} Hari Terakhir` : 'Evaluasi Mingguan Semua Vocab',
    totalWordsInBank: allBank.length,
    reviewedWordCount: reviewWords.length,
    testedWords: reviewWords,
    quizzes,
    source
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak diizinkan.' });

  const body = req.body || {};
  const todayKey = /^\d{4}-\d{2}-\d{2}$/.test(body.date || '') ? body.date : getJakartaDateKey();
  const action = String(body.action || '').trim();

  // 1. Return permanent learned vocab bank so Web & Telegram stay aligned
  if (action === 'getBank') {
    const bank = getVocabBankList({ days: 0 });
    return res.status(200).json({
      ok: true,
      count: bank.length,
      vocabBank: bank
    });
  }

  // 2. Merge words synced from Web Firestore / localStorage into server bank
  if (action === 'syncBank') {
    const entries = Array.isArray(body.words) ? body.words : Array.isArray(body.exclude) ? body.exclude : [];
    const changed = mergeVocabEntries(entries, todayKey);
    const bank = getVocabBankList({ days: 0 });
    return res.status(200).json({
      ok: true,
      changed,
      count: bank.length,
      vocabBank: bank
    });
  }

  // 3. Dedicated Weekly Vocab Review (intentionally asks ALL previously learned words!)
  if (action === 'weeklyReview') {
    const result = await generateWeeklyReviewPayload({
      incomingWords: body.words || [],
      days: Number(body.days) || 0,
      maxQuestions: Number(body.maxQuestions) || 20,
      todayKey
    });
    return res.status(200).json(result);
  }

  // 4. Daily Vocab Generation (STRICT ANTI-REPEAT against entire permanent vocab bank + client history!)
  const clientExclude = Array.isArray(body.exclude) ? body.exclude : [];
  if (Array.isArray(body.knownWords) && body.knownWords.length > 0) {
    mergeVocabEntries(body.knownWords, todayKey);
  }
  const mergedExcludeNames = getExcludedWordNames(clientExclude);
  const excludeSet = new Set(mergedExcludeNames.map((w) => normalizeVocabKey(w)).filter(Boolean));
  const rejectedDuplicates = [];

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const prompt = buildDailyVocabPrompt(mergedExcludeNames, rejectedDuplicates);
      const raw = await generateTextWithGemini({
        systemInstruction: 'You are an expert English Pedagogy AI for Indonesian university lecturers. Return strictly valid JSON matching the schema.',
        input: prompt,
        model: 'gemini-helium',
        expectJson: true,
        jsonSchema: VOCAB_BATCH_SCHEMA,
        thinkingLevel: 'minimal',
        timeoutMs: 26000,
        totalTimeoutMs: 30000
      });

      const parsed = extractJsonFromText(raw);
      const rawWords = Array.isArray(parsed?.words) ? parsed.words : [];
      const rawQuizzes = Array.isArray(parsed?.quizzes) ? parsed.quizzes : [];

      const uniqueFresh = [];
      const batchSeen = new Set();
      const dupesFound = [];

      for (const rw of rawWords) {
        const clean = sanitizeWordItem(rw, todayKey);
        if (!clean) continue;
        const k = normalizeVocabKey(clean.word);
        if (batchSeen.has(k) || isWordDuplicate(clean.word, excludeSet)) {
          dupesFound.push(clean.word);
          continue;
        }
        batchSeen.add(k);
        uniqueFresh.push(clean);
      }

      if (uniqueFresh.length >= 5 && rawQuizzes.length >= 15) {
        const finalWords = uniqueFresh.slice(0, 5);
        const finalQuizzes = balanceQuizItems(rawQuizzes.slice(0, 25), `${todayKey}:vocab`);
        recordVocabBatch(finalWords, todayKey);
        const bank = getVocabBankList({ days: 0 });
        return res.status(200).json({
          words: finalWords,
          quizzes: finalQuizzes,
          vocabBankCount: bank.length,
          source: 'ai'
        });
      }

      // Track rejected duplicates so retry #2 explicitly avoids them
      if (dupesFound.length > 0) {
        for (const d of dupesFound) {
          if (!rejectedDuplicates.includes(d)) rejectedDuplicates.push(d);
        }
        console.warn(`[Vocab Anti-Repeat Retry ${attempt}] AI repeated:`, dupesFound.join(', '));
      }
    } catch (err) {
      console.warn(`[Vocab AI Attempt ${attempt} Warning]:`, err?.message || err);
    }
  }

  // Non-repeating curated fallback pool (60 academic words — NEVER repeats yesterday's words!)
  const fallback = buildFallbackVocabBatch(mergedExcludeNames, todayKey);
  recordVocabBatch(fallback.words, todayKey);
  const bank = getVocabBankList({ days: 0 });
  return res.status(200).json({
    words: fallback.words,
    quizzes: fallback.quizzes,
    vocabBankCount: bank.length,
    source: 'fallback'
  });
}
