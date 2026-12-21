import { getJakartaDateKey, balanceQuizItems } from '../dailyLessonLock.js';

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak diizinkan.' });

    const keys = [
        process.env.GEMINI_KEY_1, 
        process.env.GEMINI_KEY_2, 
        process.env.GEMINI_KEY_3,
        process.env.GEMINI_API_KEY
    ].filter(Boolean);

    if (keys.length === 0) return res.status(500).json({ error: "API Key tidak ditemukan." });

    const models = ["gemini-3.5-flash", "gemini-2.5-flash"];
    const { exclude = [] } = req.body || {};

    const prompt = `You are an expert English Pedagogy AI coaching an Indonesian university lecturer (dosen).
Generate a high-frequency vocabulary batch containing EXACTLY 5 practical English words (CEFR B1–B2+) that lecturers frequently encounter in SPEAKING (teaching, advising students, seminars, campus discussions, conferences) and READING (academic journals, books, essays, reports), plus EXACTLY 12 varied quiz questions based on those 5 words.

CRITICAL RULES:
1. Avoid repeating past words. DO NOT generate: ${JSON.stringify(exclude)}.
2. Pick truly versatile, high-utility words (e.g., articulate, elaborate, perspective, summarize, relevant, emphasize, demonstrate, clarify, contrast, consistent, evaluate, significant) — NOT obscure archaic words.
3. Provide an Indonesian-friendly phonetic pronunciation guide and clear Bahasa Indonesia meaning.
4. Example sentences MUST reflect realistic lecturer life (classroom, seminar, reading papers, student discussion).
5. Quiz questions should test natural speaking/reading usage (fill-in-the-blank, synonym/definition, meaning). Keep quiz "explanation" in clear Bahasa Indonesia so the learner understands easily.
6. Randomize and balance the correct answer evenly across positions A, B, C, and D (never put all correct answers in the same position).

Output MUST be strictly valid JSON without markdown tags:
{
  "words": [
    { 
      "word": "Elaborate", 
      "pronunciation": "i-la-be-ret",
      "meaning": "Menjelaskan lebih rinci", 
      "example": "Could you elaborate on your thesis argument during today's seminar?" 
    }
  ],
  "quizzes": [
    {
      "type": "fill-in-blank", 
      "question": "Complete the sentence: 'Could you _____ on that point so the students understand better?'",
      "options": ["elaborate", "delay", "ignore", "cancel"],
      "answer": "elaborate",
      "explanation": "'Elaborate' berarti menjelaskan lebih rinci atau menguraikan gagasan lebih jauh."
    }
  ]
}`;

    let lastError = null;

    for (const key of keys) {
        for (const modelName of models) {
            const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${key}`;

            try {
                const response = await fetch(GEMINI_API_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ parts: [{ text: prompt }] }],
                        generationConfig: { 
                            temperature: 0.6,
                            responseMimeType: "application/json" 
                        }
                    })
                });

                if (!response.ok) {
                    const errData = await response.json().catch(() => ({}));
                    lastError = errData.error?.message || `HTTP ${response.status}`;
                    continue; 
                }

                const data = await response.json();
                let rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
                if (!rawText) continue;

                rawText = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
                const firstOpen = rawText.indexOf('{');
                const lastClose = rawText.lastIndexOf('}');
                if (firstOpen !== -1 && lastClose !== -1) {
                    rawText = rawText.substring(firstOpen, lastClose + 1);
                }

                const parsed = JSON.parse(rawText);
                if (parsed.words && parsed.quizzes) {
                    const todayKey = getJakartaDateKey();
                    parsed.quizzes = balanceQuizItems(parsed.quizzes, `${todayKey}:vocab`);
                    return res.status(200).json(parsed);
                }

            } catch (err) {
                lastError = err.message;
            }
        }
    }

    // Fallback Lokal (fokus kosakata Speaking & Reading untuk dosen)
    return res.status(200).json({
        words: [
            { word: "Elaborate", pronunciation: "i-la-be-ret", meaning: "Menjelaskan lebih rinci", example: "Could you elaborate on that argument during the seminar?" },
            { word: "Articulate", pronunciation: "ar-ti-kyu-let", meaning: "Menyampaikan dengan jelas & fasih", example: "Good lecturers articulate complex ideas in simple words." },
            { word: "Perspective", pronunciation: "per-spek-tif", meaning: "Sudut pandang", example: "This journal article offers a fresh perspective on education." },
            { word: "Summarize", pronunciation: "sa-me-rais", meaning: "Merangkum inti", example: "Before we finish, let me summarize the three main findings." },
            { word: "Relevant", pronunciation: "re-le-ven", meaning: "Relevan / berkaitan langsung", example: "Please include relevant references from recent studies." }
        ],
        quizzes: balanceQuizItems([
            { type: "fill-in-blank", question: "Could you _____ on your main argument so the class understands?", options: ["elaborate", "relevant", "perspective", "summarize"], answer: "elaborate", explanation: "'Elaborate' berarti menjelaskan lebih rinci." },
            { type: "definition", question: "Which word means 'to express ideas clearly and fluently'?", options: ["articulate", "summarize", "relevant", "perspective"], answer: "articulate", explanation: "'Articulate' berarti mampu menyampaikan gagasan dengan jelas dan fasih." },
            { type: "meaning", question: "What is the best meaning of 'Perspective'?", options: ["Sudut pandang", "Rangkuman singkat", "Jadwal kuliah", "Kesalahan teknis"], answer: "Sudut pandang", explanation: "'Perspective' berarti sudut pandang atau cara melihat suatu isu." },
            { type: "fill-in-blank", question: "At the end of the lecture, she tried to _____ the key points.", options: ["summarize", "elaborate", "articulate", "relevant"], answer: "summarize", explanation: "'Summarize' berarti merangkum poin-poin utama." },
            { type: "fill-in-blank", question: "Students should cite _____ sources when writing their papers.", options: ["relevant", "summarize", "elaborate", "perspective"], answer: "relevant", explanation: "'Relevant' berarti relevan atau berkaitan langsung dengan topik." }
        ], `${getJakartaDateKey()}:vocab`)
    });
}
