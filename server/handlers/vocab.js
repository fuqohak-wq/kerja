import { getJakartaDateKey, balanceQuizItems } from '../dailyLessonLock.js';
import { generateTextWithGemini, extractJsonFromText } from '../gemini.js';
import {
  VOCAB_CATEGORY_META,
  VOCAB_LEVEL_META,
  normalizeVocabCategory,
  normalizeVocabLevel,
  normalizeVocabKey,
  isWordDuplicate,
  getVocabBankList,
  getExcludedWordNames,
  mergeVocabEntries,
  recordVocabBatch,
  buildFallbackVocabBatch,
  buildLocalWeeklyReviewQuizzes
} from '../vocabBank.js';
import { normalizeLang, normalizeDialect, isCompareEnabled } from '../langConfig.js';
import { generateMultilangVocabBatch } from './multilang.js';

export {
  VOCAB_CATEGORY_META,
  VOCAB_LEVEL_META,
  normalizeVocabCategory,
  normalizeVocabLevel
};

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
          synonym: { type: 'string' },
          antonym: { type: 'string' },
          example: { type: 'string' }
        },
        required: ['word', 'pronunciation', 'meaning', 'synonym', 'antonym', 'example']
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
    synonym: String(w.synonym || '').trim().slice(0, 60),
    antonym: String(w.antonym || '').trim().slice(0, 60),
    example: String(w.example || '').trim().slice(0, 260),
    date: /^\d{4}-\d{2}-\d{2}$/.test(w.date || '') ? w.date : fallbackDate
  };
}

function buildDailyVocabPrompt(excludeList, rejectedDuplicates = [], category = 'kampus', level = 'sedang') {
  const catMeta = VOCAB_CATEGORY_META[category] || VOCAB_CATEGORY_META.kampus;
  const lvMeta = VOCAB_LEVEL_META[level] || VOCAB_LEVEL_META.sedang;
  const recentExcluded = excludeList.slice(-220);
  const extraRejectLine = rejectedDuplicates.length > 0
    ? `\nURGENT REJECTED DUPLICATES (YOU MUST NOT USE THESE OR ANY WORD FORM OF THEM): ${JSON.stringify(rejectedDuplicates)}`
    : '';
  const randomSeed = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  return `You are an expert English Vocabulary Educator for Indonesian learners.
Selected Category: **${catMeta.label}** (focus: ${catMeta.promptFocus}).
Selected Difficulty Level: **${lvMeta.label}** (${lvMeta.guide}).
Variety Seed: ${randomSeed}

Generate EXACTLY 5 completely FRESH English words strictly matching **${catMeta.label}** and **${lvMeta.label}**, plus EXACTLY 20 TRULY DIVERSE, RANDOMIZED quiz questions testing those 5 words.

CRITICAL NON-REPETITION RULES:
1. STRICTLY FORBIDDEN — DO NOT generate any word, inflection, or root form already in this learned-words exclusion list:
${JSON.stringify(recentExcluded)}${extraRejectLine}
2. Every word must be brand-new, high-utility for ${catMeta.shortLabel.toLowerCase()}, and distinct from the others.
3. For each word include:
   - "pronunciation": Indonesian-friendly phonetic spelling
   - "meaning": concise Bahasa Indonesia meaning (**max 3–4 words**, e.g. "Menyederhanakan proses", NOT long sentences!)
   - "synonym": one concise English synonym (1–2 words)
   - "antonym": one concise English antonym (1–2 words)
   - "example": natural example sentence matching **${catMeta.label}**

CRITICAL ANTI-MEMORIZATION & 6-TYPE DIVERSE QUIZ RULE (EXACTLY 20 QUESTIONS):
- **STRICTLY FORBIDDEN** to reuse or copy-paste ANY word's "example" sentence inside the quiz! Every "fill_blank", "synonym", and "antonym" question MUST use a **brand-new, DIFFERENT sentence/situation** so the learner cannot memorize answers!
- **INTERLEAVE & RANDOMIZE** the 20 questions across ALL 6 types (do NOT group identical types together):
  1. **4 questions type "fill_blank"**: Brand-new sentence with "_____" blank slot → choose the fitting English word.
  2. **4 questions type "synonym"**: Ask for the closest SYNONYM of one target word (e.g., in a fresh short sentence) → short English options (1–2 words).
  3. **3 questions type "antonym"**: Ask for the opposite ANTONYM of one target word (warn against confusing with synonyms in explanation!) → short English options (1–2 words).
  4. **3 questions type "en_to_id"**: Translate/interpret the English word or a fresh short phrase → concise Bahasa Indonesia options (max 4 words).
  5. **3 questions type "id_to_en"**: Indonesian clue/meaning → choose the matching English target word.
  6. **3 questions type "definition_en"**: Give a short English definition → choose the matching English target word.
- Keep EVERY option in "options" **VERY CONCISE (1–4 words, under ~34 characters)** so it fits cleanly inside a single Telegram button without truncation!
- "answer" must exactly match one string inside "options".
- Write every "explanation" in clear, detailed Bahasa Indonesia formatted with "\\n":
  - • Kenapa benar: jelaskan makna tepat / aturan sinonim-antonim / konteks kalimat baru.
  - • Kenapa salah: jelaskan singkat perbedaan kata pengecoh terdekat (JANGAN sebut huruf A/B/C/D karena urutan diacak).
- Randomize correct answers evenly across A, B, C, and D.`;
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
  const reviewWords = pool.slice(0, 45);
  const wordSummary = reviewWords
    .map((w) => `- ${w.word} (${w.meaning})${w.synonym ? ` [syn:${w.synonym}]` : ''}${w.antonym ? ` [ant:${w.antonym}]` : ''}${w.date ? ` [${w.date}]` : ''}`)
    .join('\n');

  let quizzes = [];
  let source = 'ai';
  if (reviewWords.length >= 4) {
    try {
      const raw = await generateTextWithGemini({
        systemInstruction: 'You are an expert English Pedagogy AI creating a diverse weekly spaced-repetition vocabulary review quiz strictly in JSON.',
        input: `Create EXACTLY ${targetCount} TRULY DIVERSE, randomized refresher quiz questions testing the vocabulary words this Indonesian learner has previously studied:
${wordSummary}

RULES:
1. Spread questions evenly across as many studied words above as possible.
2. Mix ALL 6 types randomly (use exact "type" strings): "fill_blank" (BRAND-NEW context sentence!), "synonym", "antonym", "en_to_id", "id_to_en", and "definition_en".
3. Keep ALL 4 options VERY SHORT (1–4 words, under ~34 chars) so they fit neatly inside mobile Telegram buttons.
4. Write "explanation" in clear, detailed Bahasa Indonesia formatted with "\\n":
   - • Kenapa benar: makna tepat kata kunci & kecocokannya.
   - • Kenapa salah: perbedaan dengan pengecoh (jangan sebut huruf A/B/C/D).
5. "answer" must exactly match one string inside "options".`,
        model: 'gemini-helium',
        expectJson: true,
        jsonSchema: WEEKLY_REVIEW_SCHEMA,
        thinkingLevel: 'minimal',
        timeoutMs: 22000,
        totalTimeoutMs: 25000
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
    quizzes = buildLocalWeeklyReviewQuizzes(reviewWords, `${todayKey}:weekly:${days || 'all'}:${Date.now()}`, targetCount);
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

  const body = typeof req.body === 'string'
    ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })()
    : (req.body || {});
  const todayKey = /^\d{4}-\d{2}-\d{2}$/.test(body.date || '') ? body.date : getJakartaDateKey();
  const action = String(body.action || '').trim();
  const category = normalizeVocabCategory(body.category || req.query?.category);
  const level = normalizeVocabLevel(body.level || req.query?.level);
  const catMeta = VOCAB_CATEGORY_META[category];
  const lvMeta = VOCAB_LEVEL_META[level];

  if (action === 'getBank') {
    const bank = getVocabBankList({ days: 0 });
    return res.status(200).json({ ok: true, count: bank.length, vocabBank: bank });
  }

  if (action === 'syncBank') {
    const entries = Array.isArray(body.words) ? body.words : Array.isArray(body.exclude) ? body.exclude : [];
    const changed = mergeVocabEntries(entries, todayKey);
    const bank = getVocabBankList({ days: 0 });
    return res.status(200).json({ ok: true, changed, count: bank.length, vocabBank: bank });
  }

  if (action === 'weeklyReview') {
    const result = await generateWeeklyReviewPayload({
      incomingWords: body.words || [],
      days: Number(body.days) || 0,
      maxQuestions: Number(body.maxQuestions) || 20,
      todayKey
    });
    return res.status(200).json(result);
  }

  // Multilingual / Comparative Vocab (Mandarin, Arab Suqiyyah Yaman/Saudi/Mesir, or EN comparative mode)
  const reqLang = normalizeLang(body.lang || req.query?.lang);
  const reqDialect = normalizeDialect(body.dialect || req.query?.dialect);
  const reqCompare = isCompareEnabled(body.compare ?? req.query?.compare);
  if (reqLang !== 'en' || reqCompare) {
    const clientExclude = Array.isArray(body.exclude) ? body.exclude : [];
    const clientExcludeEn = Array.isArray(body.excludeEn) ? body.excludeEn : [];
    const excludeEnMerged = getExcludedWordNames(clientExcludeEn);
    const payload = await generateMultilangVocabBatch({
      lang: reqLang,
      dialect: reqDialect,
      compare: true,
      category,
      categoryLabel: catMeta.label,
      level,
      levelLabel: lvMeta.label,
      exclude: clientExclude,
      excludeEn: excludeEnMerged
    });
    return res.status(200).json(payload);
  }

  // Daily Vocab Generation (strict anti-repeat + chosen category & level + diverse 6-type quiz!)
  const clientExclude = Array.isArray(body.exclude) ? body.exclude : [];
  if (Array.isArray(body.knownWords) && body.knownWords.length > 0) {
    mergeVocabEntries(body.knownWords, todayKey);
  }
  const mergedExcludeNames = getExcludedWordNames(clientExclude);
  const excludeSet = new Set(mergedExcludeNames.map((w) => normalizeVocabKey(w)).filter(Boolean));
  const rejectedDuplicates = [];
  const randomSeedSuffix = body.forceRefresh ? `:${Date.now()}` : '';

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const prompt = buildDailyVocabPrompt(mergedExcludeNames, rejectedDuplicates, category, level);
      const raw = await generateTextWithGemini({
        systemInstruction: 'You are an expert English Vocabulary educator for Indonesian learners. Return strictly valid JSON matching the schema.',
        input: prompt,
        model: 'gemini-helium',
        expectJson: true,
        jsonSchema: VOCAB_BATCH_SCHEMA,
        thinkingLevel: 'minimal',
        timeoutMs: 20000,
        totalTimeoutMs: 24000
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
        const finalQuizzes = balanceQuizItems(rawQuizzes.slice(0, 25), `${todayKey}:vocab:${category}:${level}${randomSeedSuffix}`);
        recordVocabBatch(finalWords, todayKey);
        const bank = getVocabBankList({ days: 0 });
        return res.status(200).json({
          category,
          categoryLabel: catMeta.label,
          level,
          levelLabel: lvMeta.label,
          words: finalWords,
          quizzes: finalQuizzes,
          vocabBankCount: bank.length,
          source: 'ai'
        });
      }

      if (dupesFound.length > 0) {
        for (const d of dupesFound) {
          if (!rejectedDuplicates.includes(d)) rejectedDuplicates.push(d);
        }
        console.warn(`[Vocab Anti-Repeat Retry ${attempt}] AI repeated:`, dupesFound.join(', '));
      }
    } catch (err) {
      console.warn(`[Vocab ${category}/${level} AI Attempt ${attempt} Warning]:`, err?.message || err);
    }
  }

  // Non-repeating curated category × level fallback with synonyms, antonyms & fresh sentences!
  const fallback = buildFallbackVocabBatch(mergedExcludeNames, `${todayKey}${randomSeedSuffix}`, { category, level });
  recordVocabBatch(fallback.words, todayKey);
  const bank = getVocabBankList({ days: 0 });
  return res.status(200).json({
    category: fallback.category,
    categoryLabel: fallback.categoryLabel,
    level: fallback.level,
    levelLabel: fallback.levelLabel,
    words: fallback.words,
    quizzes: fallback.quizzes,
    vocabBankCount: bank.length,
    source: 'fallback'
  });
}
