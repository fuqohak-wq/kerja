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
Generate a high-frequency vocabulary batch containing EXACTLY 5 practical English words (CEFR B1–B2+) that lecturers frequently encounter in SPEAKING (teaching, advising students, seminars, campus discussions, conferences) and READING (academic journals, books, essays, reports), plus EXACTLY 20 VERY TRICKY, brain-teasing quiz questions based ONLY on those 5 words.

CRITICAL RULES:
1. Avoid repeating past words. DO NOT generate: ${JSON.stringify(exclude)}.
2. Pick truly versatile, high-utility words (e.g., articulate, elaborate, perspective, summarize, relevant, emphasize, demonstrate, clarify, contrast, consistent, evaluate, significant) — NOT obscure archaic words.
3. Provide an Indonesian-friendly phonetic pronunciation guide and clear Bahasa Indonesia meaning.
4. Example sentences MUST reflect realistic lecturer life (classroom, seminar, reading papers, student discussion).
5. **EXACTLY 20 QUIZ QUESTIONS — SUPER TRICKY DISTRACTOR RULE (WAJIB!)**:
   - Generate a diverse mix of: fill-in-the-blank (context sentence), definition matching (English definition -> target word), meaning matching (word -> Bahasa Indonesia meaning), reverse meaning (Bahasa Indonesia meaning -> target word), and subtle academic nuance/error-check questions.
   - **ALL 4 OPTIONS (A, B, C, D) MUST BE DRAWN EXCLUSIVELY FROM THE 5 TARGET WORDS YOU GENERATED TODAY** (or exclusively from the 5 Bahasa Indonesia meanings / 5 short English definitions of those 5 target words)!
   - **FORBIDDEN**: NEVER invent unrelated random words outside today's 5 words (NO "banana", "delay", "cancel", "ignore", "happy", "jadwal kuliah", etc.). Every wrong option must be another one of today's 5 words/meanings so the learner genuinely gets confused unless they truly master all 5 words!
   - Make sentences realistic and subtly nuanced so guessing is hard (e.g. two target words might both seem to fit a classroom sentence until you check collocation/preposition/exact nuance!).
   - Keep quiz "explanation" in clear Bahasa Indonesia explaining why the correct word fits AND why the closest distractor does NOT fit.
6. "answer" must exactly match one string inside "options".
7. Randomize and balance the correct answer evenly across positions A, B, C, and D (never put all correct answers in the same position).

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
      "options": ["elaborate", "articulate", "summarize", "relevant"],
      "answer": "elaborate",
      "explanation": "'Elaborate' diikuti preposisi 'on' berarti menguraikan lebih rinci. 'Articulate' berarti menyampaikan dengan fasih tanpa 'on', sedangkan 'summarize' berarti meringkas bukan memperinci."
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
                            temperature: 0.55,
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
                if (Array.isArray(parsed.words) && parsed.words.length >= 5 && Array.isArray(parsed.quizzes) && parsed.quizzes.length >= 15) {
                    const todayKey = getJakartaDateKey();
                    parsed.quizzes = balanceQuizItems(parsed.quizzes.slice(0, 25), `${todayKey}:vocab`);
                    return res.status(200).json(parsed);
                }

            } catch (err) {
                lastError = err.message;
            }
        }
    }

    // Fallback Lokal (20 soal menjebak — semua opsi A/B/C/D murni dari 5 kosakata target!)
    return res.status(200).json({
        words: [
            { word: "Elaborate", pronunciation: "i-la-be-ret", meaning: "Menjelaskan lebih rinci", example: "Could you elaborate on that argument during the seminar?" },
            { word: "Articulate", pronunciation: "ar-ti-kyu-let", meaning: "Menyampaikan dengan jelas & fasih", example: "Good lecturers articulate complex ideas in simple words." },
            { word: "Perspective", pronunciation: "per-spek-tif", meaning: "Sudut pandang", example: "This journal article offers a fresh perspective on education." },
            { word: "Summarize", pronunciation: "sa-me-rais", meaning: "Merangkum inti", example: "Before we finish, let me summarize the three main findings." },
            { word: "Relevant", pronunciation: "re-le-ven", meaning: "Relevan / berkaitan langsung", example: "Please include relevant references from recent studies." }
        ],
        quizzes: balanceQuizItems([
            { type: "fill-in-blank", question: "Could you _____ on your main argument so the class understands?", options: ["elaborate", "articulate", "summarize", "relevant"], answer: "elaborate", explanation: "'Elaborate' tepat karena berpasangan dengan 'on' (menguraikan lebih rinci). 'Articulate' tidak memakai 'on'." },
            { type: "definition", question: "Which word means 'to express complex ideas clearly and fluently'?", options: ["articulate", "elaborate", "summarize", "perspective"], answer: "articulate", explanation: "'Articulate' fokus pada kefasihan & kejelasan menyampaikan ide. 'Elaborate' lebih ke menambah detail." },
            { type: "meaning", question: "What is the exact Bahasa Indonesia meaning of 'Perspective'?", options: ["Sudut pandang", "Menjelaskan lebih rinci", "Merangkum inti", "Relevan / berkaitan langsung"], answer: "Sudut pandang", explanation: "'Perspective' berarti sudut pandang. Hati-hati jangan tertukar dengan makna kata lain hari ini." },
            { type: "fill-in-blank", question: "At the end of the lecture, she tried to _____ the key points.", options: ["summarize", "elaborate", "articulate", "perspective"], answer: "summarize", explanation: "'Summarize' berarti merangkum inti di akhir kuliah, kebalikan dari 'elaborate' (memperluas detail)." },
            { type: "fill-in-blank", question: "Students should cite _____ sources when writing their papers.", options: ["relevant", "perspective", "elaborate", "articulate"], answer: "relevant", explanation: "'Relevant' adalah kata sifat (adjective) yang menerangkan 'sources', sedangkan opsi lainnya kata benda/kerja." },
            { type: "meaning", question: "Kata mana yang paling tepat untuk arti 'Menjelaskan lebih rinci'?", options: ["Elaborate", "Articulate", "Summarize", "Perspective"], answer: "Elaborate", explanation: "'Elaborate' = menguraikan lebih rinci; 'Articulate' = menyampaikan dengan jelas & fasih." },
            { type: "fill-in-blank", question: "The reviewer praised the paper for offering a fresh _____ on urban education.", options: ["perspective", "summarize", "elaborate", "relevant"], answer: "perspective", explanation: "Setelah kata sifat 'fresh' dibutuhkan kata benda (noun), yaitu 'perspective'." },
            { type: "fill-in-blank", question: "She can _____ difficult theories effortlessly in front of international audiences.", options: ["articulate", "elaborate", "summarize", "relevant"], answer: "articulate", explanation: "'Articulate' menekankan kemampuan mengungkapkan teori sulit secara fasih di depan audiens." },
            { type: "meaning", question: "What is the exact meaning of 'Summarize'?", options: ["Merangkum inti", "Menjelaskan lebih rinci", "Menyampaikan dengan jelas & fasih", "Sudut pandang"], answer: "Merangkum inti", explanation: "'Summarize' = meringkas poin utama, bukan memperinci ('elaborate')." },
            { type: "fill-in-blank", question: "In one minute, please _____ the entire chapter for your classmates.", options: ["summarize", "elaborate", "articulate", "perspective"], answer: "summarize", explanation: "Karena dibatasi 'in one minute', kata kerja yang tepat adalah 'summarize' (merangkum)." },
            { type: "definition", question: "Which word means 'closely connected or appropriate to the current topic'?", options: ["relevant", "perspective", "elaborate", "summarize"], answer: "relevant", explanation: "'Relevant' berarti berkaitan langsung dengan topik yang sedang dibahas." },
            { type: "fill-in-blank", question: "The dean asked me to _____ further on the budget proposal before voting.", options: ["elaborate", "summarize", "articulate", "relevant"], answer: "elaborate", explanation: "Frasa '_____ further on' selalu mengarah ke 'elaborate' (menjelaskan lebih jauh)." },
            { type: "meaning", question: "Arti paling akurat untuk 'Articulate' (sebagai kata kerja) adalah...", options: ["Menyampaikan dengan jelas & fasih", "Menjelaskan lebih rinci", "Merangkum inti", "Relevan / berkaitan langsung"], answer: "Menyampaikan dengan jelas & fasih", explanation: "'Articulate' berarti mengungkapkan pikiran dengan artikulasi jelas & fasih." },
            { type: "fill-in-blank", question: "From a historical _____, this policy has evolved significantly.", options: ["perspective", "relevant", "elaborate", "summarize"], answer: "perspective", explanation: "Kolokasi akademik yang tepat adalah 'from a historical perspective'." },
            { type: "definition", question: "Which word means 'to give a brief statement of the main points'?", options: ["summarize", "elaborate", "articulate", "perspective"], answer: "summarize", explanation: "'Brief statement of the main points' adalah definisi langsung dari 'summarize'." },
            { type: "fill-in-blank", question: "Please make sure your interview questions remain _____ to the research objective.", options: ["relevant", "perspective", "articulate", "elaborate"], answer: "relevant", explanation: "Setelah 'remain' diikuti adjective 'relevant to...' (relevan terhadap)." },
            { type: "meaning", question: "Kata mana yang memiliki arti 'Relevan / berkaitan langsung'?", options: ["Relevant", "Perspective", "Articulate", "Elaborate"], answer: "Relevant", explanation: "'Relevant' berasal dari makna keterkaitan langsung dengan pokok bahasan." },
            { type: "fill-in-blank", question: "He struggled to _____ his emotions during the farewell speech.", options: ["articulate", "summarize", "elaborate", "relevant"], answer: "articulate", explanation: "Mengungkapkan perasaan dengan kata-kata yang jelas menggunakan 'articulate'." },
            { type: "definition", question: "Which word means 'to add more detail concerning what has already been said'?", options: ["elaborate", "summarize", "articulate", "perspective"], answer: "elaborate", explanation: "'Add more detail' adalah ciri khas kata 'elaborate', kebalikan dari 'summarize'." },
            { type: "fill-in-blank", question: "Hearing a student's _____ often helps lecturers evaluate their own teaching.", options: ["perspective", "relevant", "summarize", "elaborate"], answer: "perspective", explanation: "Setelah possessive 'student's' dibutuhkan kata benda (noun), yaitu 'perspective'." }
        ], `${getJakartaDateKey()}:vocab`)
    });
}
