import { getJakartaDateKey, balanceQuizItems, hasIndonesianListeningLeak } from '../dailyLessonLock.js';
import { generateTextWithGemini, extractJsonFromText } from '../gemini.js';

const THEME_TO_ENGLISH = [
  [/\b(tarikh|sejarah|peradaban|history)\b/i, 'History of Islamic Civilization'],
  [/\b(percakapan|daily)\b/i, 'Everyday English Conversation'],
  [/\b(bandara|perjalanan|travel)\b/i, 'Airport and Travel Conversations'],
  [/\b(nahwu|shorof|kitab)\b/i, 'Arabic Grammar Concepts Explained in English'],
  [/\b(fikih|fiqih)\b|hukum islam/i, 'Islamic Jurisprudence Discussions in English'],
  [/\b(quran|hadis|hadith)\b/i, 'Quran and Hadith Studies Explained in English'],
  [/\b(kerja|kantor|office)\b/i, 'Workplace and Office Communication'],
  [/\b(belanja|restoran|shopping)\b/i, 'Shopping and Restaurant Dialogues'],
  [/\b(kuliah|pendidikan|academic)\b/i, 'University Lectures and Academic Life'],
  [/\b(akhlak|tasawuf|adab)\b/i, 'Character Building, Ethics, and Student Manners'],
  [/\b(dakwah|retorika)\b|public speaking/i, 'Public Speaking and Effective Communication'],
  [/\bpesantren\b/i, 'Boarding School Life and Management'],
  [/\b(ekonomi|muamalah|syariah)\b/i, 'Ethical Finance and Islamic Economics'],
  [/\b(qira|tajwid)\b/i, 'Recitation Arts and Vocal Discipline'],
  [/\b(jurnal|metodologi|research)\b/i, 'Research Methodology and Academic Writing'],
  [/\b(konferensi|seminar)\b/i, 'International Conferences and Seminars'],
  [/\b(kesehatan|thibbun|health)\b/i, 'Health, Wellness, and Traditional Medicine'],
  [/\b(sains|teknologi|digital|technology)\b/i, 'Science and Digital Technology']
];

function normalizeEnglishTheme(rawTheme) {
  const input = String(rawTheme || '').trim();
  if (!input) return 'Everyday English Conversation';
  for (const [pattern, englishLabel] of THEME_TO_ENGLISH) {
    if (pattern.test(input)) return englishLabel;
  }
  return input.replace(/[^\x20-\x7E]/g, '').trim() || 'Everyday English Conversation';
}

const ENGLISH_FALLBACK_ITEMS = [
  {
    transcript: 'Good morning! My flight to Jakarta has been delayed by two hours due to heavy rain. Could you please help me rebook a seat on the next available departure?',
    question: 'Why was the speaker\'s flight delayed?',
    options: ['Because of heavy rain', 'Because of a lost passport', 'Because the plane needed fuel', 'Because the gate was closed'],
    answer: 'Because of heavy rain',
    explanation: 'Pembicara secara jelas menyebutkan bahwa penerbangan tertunda dua jam karena hujan lebat (heavy rain).'
  },
  {
    transcript: 'I noticed the library closes at eight tonight instead of nine. Let us finish our group notes early so we can submit the report before the deadline.',
    question: 'What time does the library close tonight?',
    options: ['At eight o\'clock', 'At nine o\'clock', 'At seven o\'clock', 'At ten o\'clock'],
    answer: 'At eight o\'clock',
    explanation: 'Pembicara mengatakan perpustakaan tutup pukul delapan malam ini (eight tonight), bukan pukul sembilan.'
  },
  {
    transcript: 'Welcome to Morning Brew Cafe! Our oat milk latte is very popular today, and we also serve freshly baked croissants every hour.',
    question: 'Which drink does the speaker say is popular today?',
    options: ['Oat milk latte', 'Hot green tea', 'Iced lemonade', 'Black espresso'],
    answer: 'Oat milk latte',
    explanation: 'Barista menyebutkan bahwa minuman yang paling populer hari ini adalah oat milk latte.'
  },
  {
    transcript: 'During the golden age of Baghdad, scholars gathered at the House of Wisdom to translate books and exchange ideas in science, medicine, and astronomy.',
    question: 'What did scholars do at the House of Wisdom?',
    options: ['Translated books and shared scientific ideas', 'Built ships for ocean voyages', 'Trained athletes for competitions', 'Sold spices from distant lands'],
    answer: 'Translated books and shared scientific ideas',
    explanation: 'Dalam audio dijelaskan para cendekiawan berkumpul untuk menerjemahkan buku dan bertukar gagasan ilmiah.'
  },
  {
    transcript: 'Please remember to save your presentation slides on a flash drive as a backup. Sometimes the conference Wi-Fi stops working right before a talk begins.',
    question: 'Why does the speaker recommend using a flash drive?',
    options: ['Because conference Wi-Fi may stop working', 'Because laptops are not allowed', 'Because slides must be printed', 'Because videos are too short'],
    answer: 'Because conference Wi-Fi may stop working',
    explanation: 'Pembicara mengingatkan bahwa Wi-Fi konferensi kadang mati tepat sebelum presentasi dimulai.'
  },
  {
    transcript: 'I have been practicing English for twenty minutes every morning before breakfast. After one month, I already feel much more confident when speaking with international colleagues.',
    question: 'When does the speaker practice English?',
    options: ['Every morning before breakfast', 'Every night before sleeping', 'Only on weekends', 'During lunch breaks'],
    answer: 'Every morning before breakfast',
    explanation: 'Pembicara rutin berlatih bahasa Inggris setiap pagi sebelum sarapan (every morning before breakfast).'
  },
  {
    transcript: 'Excuse me, does this blue jacket come in a medium size? The large one fits nicely on the shoulders, but the sleeves feel a bit too long for me.',
    question: 'What problem did the shopper have with the large jacket?',
    options: ['The sleeves were too long', 'The color was too bright', 'The zipper was broken', 'The price was missing'],
    answer: 'The sleeves were too long',
    explanation: 'Pembeli mengeluhkan bahwa lengan jaket ukuran besar terasa agak terlalu panjang (sleeves feel a bit too long).'
  },
  {
    transcript: 'Good research begins with a clear question and reliable sources. Before writing your conclusion, always double-check your data and compare it with previous studies.',
    question: 'What should researchers do before writing their conclusion?',
    options: ['Double-check data and compare with past studies', 'Delete old notes immediately', 'Change the topic completely', 'Skip the literature review'],
    answer: 'Double-check data and compare with past studies',
    explanation: 'Pembicara menyarankan untuk memeriksa ulang data (double-check) dan membandingkannya dengan penelitian sebelumnya.'
  },
  {
    transcript: 'Thank you for calling Green Valley Clinic. Doctor Rahman is currently seeing another patient, so please take a seat and we will call your name in about ten minutes.',
    question: 'How long will the visitor probably wait?',
    options: ['About ten minutes', 'About one hour', 'Until tomorrow morning', 'Less than one minute'],
    answer: 'About ten minutes',
    explanation: 'Resepsionis menyampaikan bahwa nama pengunjung akan dipanggil dalam waktu sekitar sepuluh menit (about ten minutes).'
  },
  {
    transcript: 'To stay focused while studying, turn off unnecessary phone notifications and take a short five-minute break after every thirty minutes of deep reading.',
    question: 'How long should the study break be?',
    options: ['Five minutes', 'Thirty minutes', 'Twenty minutes', 'One hour'],
    answer: 'Five minutes',
    explanation: 'Pembicara menyarankan istirahat singkat lima menit (five-minute break) setelah 30 menit membaca.'
  }
];

function sanitizeListeningItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  const valid = [];
  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const transcript = String(item.transcript || '').trim();
    const question = String(item.question || '').trim();
    const rawOpts = Array.isArray(item.options) ? item.options.map((o) => String(o || '').trim()).filter(Boolean) : [];
    const answer = String(item.answer || '').trim();
    const explanation = String(item.explanation || '').trim();
    if (!transcript || !question || rawOpts.length < 4 || !answer) continue;
    const opts = rawOpts.slice(0, 4);
    const matchedAnswer = opts.find((o) => o === answer) || opts.find((o) => o.toLowerCase() === answer.toLowerCase());
    if (!matchedAnswer) continue;
    valid.push({
      transcript,
      question,
      options: opts,
      answer: matchedAnswer,
      explanation: explanation || `The correct answer is "${matchedAnswer}" based on the spoken transcript.`
    });
  }
  return valid;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak diizinkan.' });

  const { theme, forceRefresh } = req.body || {};
  const englishTheme = normalizeEnglishTheme(theme);
  const todayKey = getJakartaDateKey();
  const seed = forceRefresh ? `${todayKey}-${Date.now()}` : todayKey;

  const systemInstruction = `You are an expert English Listening Comprehension Test Creator for Indonesian university lecturers.
CRITICAL LANGUAGE RULE:
- "transcript", "question", "options", and "answer" MUST be written 100% strictly in natural, clear, fluent ENGLISH ONLY. NEVER write Indonesian inside those 4 fields.
- "explanation" MUST be written in clear, natural Bahasa Indonesia (1–2 short sentences) so the learner easily understands why the answer is right.`;

  const prompt = `Generate exactly 10 multiple-choice English listening comprehension items about the topic: "${englishTheme}" (Seed: ${seed}).

Requirements:
- Each "transcript" must be 2 short natural spoken English sentences suitable for text-to-speech audio.
- Each "question" must test comprehension of the English transcript, written STRICTLY in English.
- Each "options" array must contain exactly 4 distinct, plausible answers written STRICTLY in English.
- "answer" must exactly match one string from "options" (English).
- "explanation" must briefly explain the correct answer in clear Bahasa Indonesia (1–2 short sentences).
- Balance the correct answers evenly across positions A, B, C, and D.`;

  const jsonSchema = {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            transcript: { type: 'string' },
            question: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
            answer: { type: 'string' },
            explanation: { type: 'string' }
          },
          required: ['transcript', 'question', 'options', 'answer', 'explanation']
        }
      }
    },
    required: ['items']
  };

  const models = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-helium'];
  let lastError = '';

  for (const model of models) {
    try {
      const raw = await generateTextWithGemini({
        model,
        systemInstruction,
        input: prompt,
        expectJson: true,
        jsonSchema,
        timeoutMs: 8500,
        totalTimeoutMs: 9000
      });

      const parsed = extractJsonFromText(raw);
      const rawList = Array.isArray(parsed) ? parsed : parsed?.items;
      const cleaned = sanitizeListeningItems(rawList);
      if (cleaned.length >= 5) {
        const payload = { theme: englishTheme, items: cleaned };
        if (hasIndonesianListeningLeak(payload)) {
          lastError = `Model ${model} returned non-English text`;
          console.warn('[Listening Language Guard] Rejecting Indonesian leak from', model);
          continue;
        }
        return res.status(200).json({
          theme: englishTheme,
          items: balanceQuizItems(cleaned.slice(0, 10), `${todayKey}:listening`)
        });
      }
    } catch (err) {
      lastError = err?.message || String(err);
      console.warn(`[Listening Failover] Model ${model} failed:`, lastError);
    }
  }

  console.warn('[Listening Fallback] Using 100% English fallback set:', lastError);
  return res.status(200).json({
    theme: englishTheme,
    items: balanceQuizItems(ENGLISH_FALLBACK_ITEMS, `${todayKey}:listening`)
  });
}
