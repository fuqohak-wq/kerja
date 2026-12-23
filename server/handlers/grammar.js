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

    let requestDate = "";
    try {
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
        if (body && body.date) requestDate = body.date;
    } catch (e) {}

    if (!requestDate) requestDate = new Date().toISOString().split('T')[0];
    const dayOfMonth = new Date(requestDate).getDate() || 1;

    const grammarThemes = [
        "Advanced Future Forms & Temporal Clauses",
        "Modal Verbs of Obligation, Deduction, and Speculation",
        "Mixed Conditionals & Alternatives to 'If'",
        "The Subjunctive Mood & Unreal Past",
        "Inversion after Negative Adverbials",
        "Causative Passive & Impersonal Passive",
        "Gerunds vs Infinitives with Meaning Change",
        "Relative Clauses with Prepositions",
        "Cleft Sentences for Emphasis",
        "Double Comparatives and Nuances",
        "Conjunctions of Concession and Contrast",
        "Advanced Article Usage & Noun Rules",
        "Reflexive and Distributive Pronouns",
        "Dependent Prepositions & Complex Phrases",
        "Reported Speech with Advanced Reporting Verbs",
        "Participle Clauses for Concession and Time",
        "Subject-Verb Agreement Exceptions",
        "Advanced Tag Questions",
        "Grammar of Phrasal Verbs",
        "Verb Patterns & Complements",
        "Degree Modifiers & Adverbial Qualifiers",
        "Emphatic Structures & Fronting",
        "Irregular Plurals & Collective Concord",
        "Introductory 'It' vs Existential 'There'",
        "Grammatical Ellipsis & Substitution",
        "Word Formation & Syntactic Shifts",
        "Indirect Questions & Diplomatic Language",
        "Expressing Past Habits (used to vs would)",
        "Adjective Order & Compound Adjectives",
        "Advanced Quantifiers & Distributives",
        "Prepositions in Complex Metaphoric Usages"
    ];

    const activeTheme = grammarThemes[(dayOfMonth - 1) % grammarThemes.length];

    const prompt = `You are a Master English Grammar Educator coaching an Indonesian university lecturer.
Target Focus: "${activeTheme}".

Generate ONE SINGLE highly-detailed grammar lesson on this topic, followed by **EXACTLY 20 CHALLENGING, TRICKY quiz questions** so the learner truly masters the rules.
CRITICAL RULES FOR THE 20 QUESTIONS:
1. Mix formats: sentence completion, spotting the ONLY grammatically correct sentence, spotting the subtle error, choosing the right nuance/tense/auxiliary/word order.
2. **TRICKY DISTRACTORS**: Make all 4 options (A, B, C, D) look VERY plausible (minimal-pair grammar traps: wrong word order, subtle tense mismatch, missing auxiliary, double negation, lookalike connector). NEVER use obviously silly wrong answers!
3. Every "answer" must exactly match one string inside "options".
4. Write every "explanation" clearly in Bahasa Indonesia, explaining why the answer is right AND why the closest trap option is wrong.
5. Randomize and balance the correct answer evenly across positions A, B, C, and D.

Output MUST be strictly valid JSON without markdown tags, matching this exact structure:
{
  "topic": "${activeTheme}",
  "explanation": "Penjelasan mendalam tentang aturan tata bahasa ini dalam Bahasa Indonesia.",
  "formula": "Rumus / Pola Kalimat Utama",
  "examples": [
    { "en": "Example sentence 1 in English", "id": "Terjemahan bahasa Indonesia" },
    { "en": "Example sentence 2 in English", "id": "Terjemahan bahasa Indonesia" },
    { "en": "Example sentence 3 in English", "id": "Terjemahan bahasa Indonesia" }
  ],
  "usageNotes": "Tips penting / kesalahan umum yang sering dilakukan pembelajar.",
  "quizzes": [
    {
      "question": "Question text in English?",
      "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
      "answer": "Exact matching text of the correct option",
      "explanation": "Penjelasan detail kenapa jawaban ini benar dan kenapa jebakan terdekat salah."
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
                            temperature: 0.45,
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
                if (parsed.topic && Array.isArray(parsed.quizzes) && parsed.quizzes.length >= 15) {
                    const todayKey = getJakartaDateKey();
                    parsed.quizzes = balanceQuizItems(parsed.quizzes.slice(0, 25), `${todayKey}:grammar`);
                    return res.status(200).json(parsed);
                }

            } catch (err) {
                lastError = err.message;
            }
        }
    }

    // Fallback Lokal Detail (20 soal menjebak tentang Inversion) jika API offline
    return res.status(200).json({
        topic: "Inversion after Negative Adverbials",
        explanation: "PENGGUNAAN INVERSION: Pembalikan posisi subjek dan auxiliary verb (kata kerja bantu) yang dilakukan ketika kalimat diawali oleh kata keterangan bernada negatif atau terbatas.",
        formula: "Negative Adverb + Auxiliary Verb (do/does/did/have/had/should/is) + Subject + Main Verb",
        examples: [
            { en: "Not only did he finish the report, but he also presented it.", id: "Dia tidak hanya menyelesaikan laporan, tetapi juga mempresentasikannya." },
            { en: "Rarely have I seen such a dedicated student.", id: "Jarang sekali saya melihat siswa yang sededikasi itu." },
            { en: "Under no circumstances should you leave the door unlocked.", id: "Dalam kondisi bagaimanapun Anda tidak boleh membiarkan pintu tidak terkunci." }
        ],
        usageNotes: "Ingat! Setelah adverb negatif, pola kalimat berubah seperti bentuk kalimat tanya (auxiliary ditaruh sebelum subjek), dan kata kerja utamanya tetap dasar (bukan V2 setelah 'did').",
        quizzes: balanceQuizItems([
            { question: "Hardly _____ the house when it started to rain heavily.", options: ["had I left", "I had left", "did I left", "I left"], answer: "had I left", explanation: "Inversi past perfect memakai 'had + S + V3'. 'Did I left' salah karena setelah 'did' harus V1." },
            { question: "Seldom _____ such an inspiring speech.", options: ["do we hear", "we hear", "we do hear", "did we heard"], answer: "do we hear", explanation: "'Seldom' di awal kalimat mewajibkan auxiliary 'do' sebelum subjek 'we'." },
            { question: "Never _____ such a confusing research methodology before.", options: ["have I encountered", "I have encountered", "did I encountered", "had I encounter"], answer: "have I encountered", explanation: "'Never ... before' memakai present perfect inversion 'have I encountered'." },
            { question: "Not only _____ late, but he also forgot the presentation slides.", options: ["did he arrive", "he arrived", "did he arrived", "he did arrive"], answer: "did he arrive", explanation: "Setelah 'Not only' di awal klausa: did + subjek + V1 ('arrive')." },
            { question: "Under no circumstances _____ students share their exam passwords.", options: ["should", "students should", "do should", "mustn't"], answer: "should", explanation: "Modal 'should' ditaruh sebelum subjek. Jangan gunakan 'mustn't' karena 'under no circumstances' sudah negatif." },
            { question: "Little _____ that his small article would change the entire field.", options: ["did he realize", "he realized", "did he realized", "he did realize"], answer: "did he realize", explanation: "'Little' bermakna negatif ('tidak menyangka'), maka diinversi menjadi 'did he realize'." },
            { question: "No sooner _____ the lecture than the microphone stopped working.", options: ["had she begun", "she had begun", "did she begun", "had she began"], answer: "had she begun", explanation: "'No sooner ... than' memakai 'had + S + V3 (begun)', bukan 'began'." },
            { question: "Only after reading the full journal _____ the contradiction.", options: ["did I notice", "I noticed", "I did notice", "did I noticed"], answer: "did I notice", explanation: "Inversi terjadi pada klausa utama ('did I notice'), bukan setelah 'only after'." },
            { question: "Rarely _____ students question the assumptions in their textbook.", options: ["do", "are", "does", "have"], answer: "do", explanation: "Subjek jamak 'students' + verb dasar 'question' membutuhkan auxiliary 'do'." },
            { question: "At no time _____ permission to record the confidential meeting.", options: ["was he given", "he was given", "did he given", "was given he"], answer: "was he given", explanation: "Kalimat pasif dengan inversi menempatkan 'was' tepat sebelum subjek 'he'." },
            { question: "Scarcely _____ asleep when the morning alarm rang.", options: ["had he fallen", "he had fallen", "did he fell", "had he fell"], answer: "had he fallen", explanation: "'Scarcely ... when' memakai 'had + S + V3 (fallen)'." },
            { question: "Not until the deadline passed _____ the missing appendix.", options: ["did they submit", "they submitted", "did they submitted", "they did submit"], answer: "did they submit", explanation: "Setelah 'Not until + klausa waktu', klausa utama wajib diinversi: 'did they submit'." },
            { question: "On no account _____ this draft be distributed before review.", options: ["must", "must not", "it must", "does must"], answer: "must", explanation: "'On no account' sudah bermakna negatif, jadi cukup 'must' (bukan 'must not')." },
            { question: "Choose the ONLY grammatically correct sentence:", options: ["Never has she missed a seminar.", "Never she has missed a seminar.", "Never has missed she a seminar.", "Never did she missed a seminar."], answer: "Never has she missed a seminar.", explanation: "Struktur benar: Negative Adverb + Auxiliary (has) + Subject (she) + V3 (missed)." },
            { question: "In no way _____ responsible for the software outage.", options: ["is our department", "our department is", "does our department", "are our department"], answer: "is our department", explanation: "Subjek tunggal 'our department' dengan adjective 'responsible' memakai 'is' sebelum subjek." },
            { question: "Only by practicing daily _____ genuine speaking fluency.", options: ["can you build", "you can build", "do you can build", "can build you"], answer: "can you build", explanation: "Setelah 'Only by + V-ing', modal 'can' ditaruh sebelum subjek 'you'." },
            { question: "Neither the dean nor the lecturers _____ informed of the schedule shift.", options: ["were", "was", "have", "had been"], answer: "were", explanation: "Pada 'neither ... nor', kata kerja mengikuti subjek terdekat ('the lecturers' -> jamak -> 'were')." },
            { question: "So complex _____ that even experienced scholars debated it.", options: ["was the theorem", "the theorem was", "did the theorem", "were the theorem"], answer: "was the theorem", explanation: "Setelah 'So + adjective', to be tunggal 'was' ditaruh sebelum subjek 'the theorem'." },
            { question: "Choose the sentence that contains NO grammar error:", options: ["Seldom does he speak without solid evidence.", "Seldom he speaks without solid evidence.", "Seldom does he speaks without solid evidence.", "Seldom did he spoke without solid evidence."], answer: "Seldom does he speak without solid evidence.", explanation: "Setelah 'does', kata kerja kembali ke bentuk dasar 'speak' (tanpa -s)." },
            { question: "Not once _____ an apology for arriving half an hour late.", options: ["did he offer", "he offered", "did he offered", "offered he"], answer: "did he offer", explanation: "'Not once' di awal kalimat memicu inversi past simple: 'did he offer'." }
        ], `${getJakartaDateKey()}:grammar`)
    });
}
