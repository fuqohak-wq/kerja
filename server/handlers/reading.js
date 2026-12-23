import { getJakartaDateKey, balanceQuizItems } from '../dailyLessonLock.js';

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak diizinkan.' });

    // 1. Ambil Semua Key yang Tersedia
    const keys = [
        process.env.GEMINI_KEY_1, 
        process.env.GEMINI_KEY_2, 
        process.env.GEMINI_KEY_3,
        process.env.GEMINI_API_KEY
    ].filter(Boolean);

    if (keys.length === 0) return res.status(500).json({ error: "API Keys tidak ditemukan di Environment Variables." });

    // Model resmi dan stabil
    const models = ["gemini-3.5-flash", "gemini-2.5-flash"];

    const bodyData = req.body || {};
    
    const availableThemes = [
        "Space Exploration & Mars Rovers", 
        "Artificial Intelligence in Daily Life", 
        "Ocean Mysteries & Deep Sea Creatures", 
        "The Science of Healthy Sleep", 
        "History of Ancient Egyptian Pyramids", 
        "Sustainable Living & Eco-Friendly Habits", 
        "The Culture of Coffee Around the World", 
        "Benefits of Learning a Second Language",
        "The Evolution of Video Games",
        "Extreme Weather Events & Nature",
        "Famous Modern Architecture",
        "Culinary Traditions in Asia"
    ];

    const todayKeyForSeed = getJakartaDateKey();
    const dateSeedNum = todayKeyForSeed.split('-').reduce((acc, part) => acc * 31 + Number(part || 0), 0);
    const selectedTheme = bodyData.theme || availableThemes[Math.abs(dateSeedNum) % availableThemes.length];
    const seed = bodyData.forceRefresh ? `${todayKeyForSeed}_${Date.now()}` : todayKeyForSeed;

    const prompt = `You are an expert English reading comprehension test creator. Generate an interesting English reading article (3 rich paragraphs) and EXACTLY 5 CHALLENGING comprehension questions tailored to this theme: "${selectedTheme}" (Seed: ${seed}).
CRITICAL LANGUAGE RULE:
- Even if the theme name is in Bahasa Indonesia (e.g., Fiqih, Tauhid, Berita Indonesia, Politik, Asmara), ALWAYS write "paragraph1", "paragraph2", "paragraph3", "vocabularyMap" keys, "question", "options", and "answer" in 100% fluent, natural ENGLISH ONLY.
- Write "vocabularyMap" values and "explanation" in clear Bahasa Indonesia.

Requirements for the 5 questions inside "quizzes":
1. Test: main idea, specific detail, logical inference, vocabulary-in-context, and author's tone/purpose.
2. Make all 4 options (A, B, C, D) plausible and subtly grounded in the article so the reader must actually read carefully (avoid silly distractors).
3. "answer" must exactly match one option string.
4. "explanation" must be clear Bahasa Indonesia explaining the textual clue.
5. Balance the correct answer evenly across A, B, C, and D.

Respond strictly in JSON format matching this schema:
{
  "theme": "${selectedTheme}",
  "paragraph1": "First paragraph (2-3 sentences)",
  "paragraph2": "Second paragraph expanding on the topic (3 sentences)",
  "paragraph3": "Third paragraph conclusion (2-3 sentences)",
  "vocabularyMap": {
    "word1": "arti kata 1 dalam Bahasa Indonesia",
    "word2": "arti kata 2 dalam Bahasa Indonesia",
    "word3": "arti kata 3 dalam Bahasa Indonesia",
    "word4": "arti kata 4 dalam Bahasa Indonesia",
    "word5": "arti kata 5 dalam Bahasa Indonesia"
  },
  "quizzes": [
    {
      "question": "Reading comprehension question in English?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answer": "Exact matching text of the correct option",
      "explanation": "Penjelasan singkat dalam Bahasa Indonesia"
    }
  ]
}`;

    let lastError = null;

    // 2. Loop Failover: Coba Setiap Key dan Setiap Model sampai berhasil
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
                            temperature: 0.65,
                            responseMimeType: "application/json" // Memaksa output berupa JSON murni
                        }
                    })
                });

                if (!response.ok) {
                    const errData = await response.json().catch(() => ({}));
                    lastError = errData.error?.message || `HTTP ${response.status}`;
                    console.warn(`[Failover] Key ...${key.slice(-4)} & Model ${modelName} gagal: ${lastError}`);
                    continue; // Pindah ke kombinasi berikutnya
                }

                const data = await response.json();
                let rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
                if (!rawText) continue;

                // Pembersihan JSON
                rawText = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
                const firstOpen = rawText.indexOf('{');
                const lastClose = rawText.lastIndexOf('}');
                if (firstOpen !== -1 && lastClose !== -1) {
                    rawText = rawText.substring(firstOpen, lastClose + 1);
                }

                const parsedData = JSON.parse(rawText);
                const todayKey = getJakartaDateKey();
                const rawQuizzes = Array.isArray(parsedData.quizzes) && parsedData.quizzes.length > 0
                    ? parsedData.quizzes
                    : parsedData.question
                        ? [{
                            question: parsedData.question,
                            options: parsedData.options,
                            answer: parsedData.answer,
                            explanation: parsedData.explanation
                        }]
                        : [];
                if (rawQuizzes.length < 3) {
                    lastError = 'Reading quizzes fewer than 3';
                    continue;
                }
                const balancedQuizzes = balanceQuizItems(rawQuizzes.slice(0, 5), `${todayKey}:reading`);
                const firstQ = balancedQuizzes[0] || {};
                return res.status(200).json({
                    ...parsedData,
                    quizzes: balancedQuizzes,
                    question: firstQ.question || parsedData.question || '',
                    options: firstQ.options || parsedData.options || [],
                    answer: firstQ.answer || parsedData.answer || '',
                    explanation: firstQ.explanation || parsedData.explanation || ''
                });

            } catch (err) {
                lastError = err.message;
                console.warn(`[Reading API Exception] (${modelName}):`, err.message);
            }
        }
    }

    console.error("Semua API Key & Model gagal. Menggunakan fallback lokal:", lastError);

    // 3. Fallback Cadangan jika API mati total (5 soal lengkap!)
    const fallbackArticles = [
        {
            theme: "Space & Mars",
            paragraph1: "Scientists around the world are studying Mars to understand whether human life could ever exist there in the future. Because the planet has a thin atmosphere and freezing temperatures, preparation requires decades of careful engineering.",
            paragraph2: "Robotic rovers currently explore the red planet, collecting soil samples and capturing high-resolution photographs of its dry landscape. These findings allow engineers on Earth to test shelter designs and solar equipment before astronauts arrive.",
            paragraph3: "Discovering evidence of ancient water on Mars suggests that the planet might have supported tiny organisms billions of years ago. Even so, most researchers agree that Earth remains far more hospitable for human survival.",
            vocabularyMap: { "explore": "menjelajahi", "evidence": "bukti", "organisms": "organisme", "hospitable": "layak huni", "engineering": "rekayasa teknik" },
            quizzes: [
                {
                    question: "What is the main focus of the article?",
                    options: ["Ongoing research into whether Mars could support future human life", "A recent astronaut mission already living permanently on Mars", "Building faster rockets to leave the solar system", "Comparing Earth's oceans with modern deserts"],
                    answer: "Ongoing research into whether Mars could support future human life",
                    explanation: "Paragraf 1 menegaskan fokus riset untuk mengetahui apakah manusia bisa tinggal di Mars di masa depan."
                },
                {
                    question: "What are robotic rovers currently doing on Mars?",
                    options: ["Collecting soil samples and taking high-resolution photos", "Constructing permanent shelters for future astronauts", "Pumping liquid drinking water to the surface", "Planting experimental crops in the dry soil"],
                    answer: "Collecting soil samples and taking high-resolution photos",
                    explanation: "Paragraf 2 menyebutkan bahwa rover mengumpulkan sampel tanah dan foto beresolusi tinggi."
                },
                {
                    question: "Why are rover findings important for engineers on Earth?",
                    options: ["They help test shelters and solar equipment before humans go", "They prove Mars is warmer than previously assumed", "They replace the need for decades of careful planning", "They allow tourists to visit Mars without special gear"],
                    answer: "They help test shelters and solar equipment before humans go",
                    explanation: "Paragraf 2 menjelaskan temuan rover dipakai untuk menguji desain hunian dan panel surya."
                },
                {
                    question: "In paragraph 3, the word 'hospitable' is closest in meaning to:",
                    options: ["Suitable for living", "Completely frozen", "Extremely distant", "Scientifically mysterious"],
                    answer: "Suitable for living",
                    explanation: "'Hospitable' berarti ramah/layak untuk dihuni makhluk hidup."
                },
                {
                    question: "What can be inferred from the final sentence?",
                    options: ["Researchers do not expect Mars to be easier to live on than Earth", "Tiny organisms currently dominate the Martian surface", "Mars will soon replace Earth as humanity's primary home", "Engineers have stopped studying ancient Martian water"],
                    answer: "Researchers do not expect Mars to be easier to live on than Earth",
                    explanation: "Kalimat terakhir menegaskan Earth 'remains far more hospitable', sehingga Mars jauh lebih sulit dihuni."
                }
            ]
        },
        {
            theme: "Artificial Intelligence",
            paragraph1: "Artificial Intelligence is rapidly changing how people work, learn, and communicate in modern society. From automated translation tools to smart scheduling assistants, digital systems now handle many repetitive daily tasks.",
            paragraph2: "Smart algorithms can assist doctors in diagnosing diseases earlier and help students practice new languages interactively. However, researchers stress that these tools still rely on accurate human judgment and clean datasets to avoid costly mistakes.",
            paragraph3: "Consequently, experts emphasize the importance of using technology responsibly to protect privacy and data security. Balanced adoption allows society to enjoy faster innovation while keeping ethical standards intact.",
            vocabularyMap: { "diagnosing": "mendiagnosis", "interactively": "secara interaktif", "emphasize": "menekankan", "repetitive": "berulang", "ethical": "etis" },
            quizzes: [
                {
                    question: "What is the central idea of the passage?",
                    options: ["AI offers practical benefits but must be guided responsibly and ethically", "AI will completely replace doctors and teachers within a year", "Automated systems never make mistakes when trained once", "Privacy laws prevent modern society from using any AI tools"],
                    answer: "AI offers practical benefits but must be guided responsibly and ethically",
                    explanation: "Ketiga paragraf menyoroti manfaat AI sekaligus pentingnya tanggung jawab, privasi, dan etika."
                },
                {
                    question: "According to paragraph 2, how does AI support healthcare?",
                    options: ["By helping doctors diagnose diseases earlier", "By performing complex surgeries without supervision", "By reducing the need for clean medical datasets", "By replacing hospital scheduling staff entirely"],
                    answer: "By helping doctors diagnose diseases earlier",
                    explanation: "Paragraf 2 menyebutkan algoritma cerdas membantu dokter mendiagnosis penyakit lebih dini."
                },
                {
                    question: "What limitation of AI is implied in paragraph 2?",
                    options: ["It depends on human judgment and accurate data to avoid errors", "It cannot operate interactively for language practice", "It only works for repetitive scheduling tasks", "It automatically guarantees error-free medical decisions"],
                    answer: "It depends on human judgment and accurate data to avoid errors",
                    explanation: "Disebutkan bahwa AI tetap bergantung pada penilaian manusia dan data yang bersih."
                },
                {
                    question: "The word 'repetitive' in paragraph 1 most nearly means:",
                    options: ["Done over and over again", "Extremely dangerous", "Difficult to measure", "Completely creative"],
                    answer: "Done over and over again",
                    explanation: "'Repetitive' berarti berulang-ulang dan rutin."
                },
                {
                    question: "What does the author recommend in paragraph 3?",
                    options: ["Balancing innovation with privacy protection and ethical standards", "Slowing down all technological progress immediately", "Sharing personal datasets openly to train better algorithms", "Using AI only in universities and hospitals"],
                    answer: "Balancing innovation with privacy protection and ethical standards",
                    explanation: "Paragraf 3 menyarankan adopsi seimbang agar inovasi berjalan berdampingan dengan standar etika."
                }
            ]
        }
    ];

    const todayKey = getJakartaDateKey();
    const fallbackIdx = Math.abs(dateSeedNum) % fallbackArticles.length;
    const selectedFallback = fallbackArticles[fallbackIdx];
    const balancedFallbackQuizzes = balanceQuizItems(selectedFallback.quizzes, `${todayKey}:reading`);
    const firstFallbackQ = balancedFallbackQuizzes[0];
    return res.status(200).json({
        ...selectedFallback,
        quizzes: balancedFallbackQuizzes,
        question: firstFallbackQ.question,
        options: firstFallbackQ.options,
        answer: firstFallbackQ.answer,
        explanation: firstFallbackQ.explanation
    });
}
