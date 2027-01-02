import { getJakartaDateKey, balanceQuizItems } from '../dailyLessonLock.js';
import { generateTextWithGemini, extractJsonFromText } from '../gemini.js';
import { normalizeLang, normalizeDialect } from '../langConfig.js';
import { generateMultilangReadingLesson } from './multilang.js';

const READING_SCHEMA = {
    type: 'object',
    properties: {
        theme: { type: 'string' },
        paragraph1: { type: 'string' },
        paragraph2: { type: 'string' },
        paragraph3: { type: 'string' },
        vocabularyMap: { type: 'object' },
        quizzes: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    question: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    answer: { type: 'string' },
                    explanation: { type: 'string' }
                },
                required: ['question', 'options', 'answer', 'explanation']
            }
        }
    },
    required: ['theme', 'paragraph1', 'paragraph2', 'paragraph3', 'quizzes']
};

export const READING_LEVEL_META = {
    mudah: {
        id: 'mudah',
        label: 'Mudah (A1–A2)',
        shortLabel: 'Mudah',
        icon: '🌱',
        cefr: 'A1–A2',
        audience: 'an Indonesian beginner reading clear, simple everyday English',
        passageGuide: 'Write 3 SHORT, friendly paragraphs (2 simple sentences each, ~90–120 words total) using high-frequency A1–A2 everyday vocabulary and short sentences. Avoid complex academic jargon or idioms.'
    },
    sedang: {
        id: 'sedang',
        label: 'Sedang (B1–B2)',
        shortLabel: 'Sedang',
        icon: '📘',
        cefr: 'B1–B2',
        audience: 'an Indonesian intermediate learner practicing practical news, campus, and daily English',
        passageGuide: 'Write 3 clear, engaging paragraphs (2–3 sentences each, ~130–170 words total) using natural B1–B2 vocabulary.'
    },
    sulit: {
        id: 'sulit',
        label: 'Sulit (C1)',
        shortLabel: 'Sulit',
        icon: '🔥',
        cefr: 'C1',
        audience: 'an Indonesian university lecturer reading polished analytical and journal-grade English',
        passageGuide: 'Write 3 rich, nuanced paragraphs (3 sentences each, ~170–220 words total) with advanced C1 academic vocabulary, subtle arguments, and inference opportunities.'
    }
};

export function normalizeReadingLevel(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return 'sedang';
    if (/(mudah|easy|dasar|beginner|pemula|^a1|^a2)/.test(s)) return 'mudah';
    if (/(sulit|hard|lanjut|advanced|mahir|^c1|^c2)/.test(s)) return 'sulit';
    return 'sedang';
}

function getFallbackForLevel(level, todayKey, selectedTheme = '') {
    const dateSeedNum = todayKey.split('-').reduce((acc, part) => acc * 31 + Number(part || 0), 0);
    const meta = READING_LEVEL_META[level] || READING_LEVEL_META.sedang;

    const fallbacksByLevel = {
        mudah: [
            {
                theme: selectedTheme || "Morning Routine & Healthy Life",
                paragraph1: "Every morning, Rina wakes up at six o'clock. She drinks a glass of water and walks in the park near her house.",
                paragraph2: "After her walk, she eats a simple breakfast with eggs and fruit. This healthy habit gives her energy for work and study.",
                paragraph3: "At night, Rina goes to bed early at ten o'clock. Good sleep helps her feel fresh and happy the next day.",
                vocabularyMap: { "wakes up": "bangun tidur", "park": "taman", "habit": "kebiasaan", "energy": "energi", "fresh": "segar" },
                quizzes: [
                    {
                        question: "What time does Rina wake up?",
                        options: ["At six o'clock", "At seven o'clock", "At eight o'clock", "At ten o'clock"],
                        answer: "At six o'clock",
                        explanation: "• Bukti teks (Paragraf 1): \"Rina wakes up at six o'clock\" (Rina bangun pukul enam).\n• Kenapa benar: Waktu bangun Rina disebutkan langsung di kalimat pertama.\n• Kenapa salah: Pukul sepuluh adalah waktu tidurnya, bukan waktu bangun; pukul tujuh dan delapan tidak ada di bacaan."
                    },
                    {
                        question: "Where does Rina walk every morning?",
                        options: ["In the park", "At the market", "Inside her office", "Near the station"],
                        answer: "In the park",
                        explanation: "• Bukti teks (Paragraf 1): \"walks in the park near her house\" (berjalan di taman dekat rumahnya).\n• Kenapa benar: Lokasi jalan pagi Rina adalah di taman.\n• Kenapa salah: Pasar, kantor, dan stasiun tidak disebutkan dalam teks."
                    },
                    {
                        question: "What does Rina eat for breakfast?",
                        options: ["Eggs and fruit", "Rice and fish", "Bread and cheese", "Noodles and soup"],
                        answer: "Eggs and fruit",
                        explanation: "• Bukti teks (Paragraf 2): \"she eats a simple breakfast with eggs and fruit\" (dia makan sarapan sederhana berupa telur dan buah).\n• Kenapa benar: Sama persis dengan informasi di paragraf kedua.\n• Kenapa salah: Menu nasi, roti, dan mi tidak disebut di artikel."
                    },
                    {
                        question: "The word 'fresh' in paragraph 3 means:",
                        options: ["Rested and bright", "Tired and sleepy", "Angry and loud", "Hungry and weak"],
                        answer: "Rested and bright",
                        explanation: "• Bukti teks (Paragraf 3): \"Good sleep helps her feel fresh and happy\" (tidur yang baik membantunya merasa segar dan bahagia).\n• Kenapa benar: \"Fresh\" dalam konteks bangun tidur berarti bugar dan bersemangat.\n• Kenapa salah: Lelah (tired), marah (angry), dan lapar (hungry) justru berlawanan arti."
                    },
                    {
                        question: "Why does Rina go to bed early?",
                        options: ["To feel fresh tomorrow", "To skip her breakfast", "To watch late movies", "To walk at midnight"],
                        answer: "To feel fresh tomorrow",
                        explanation: "• Bukti teks (Paragraf 3): \"Good sleep helps her feel fresh and happy the next day.\"\n• Kenapa benar: Tidur awal bertujuan agar keesokan hari terasa segar.\n• Kenapa salah: Rina justru rutin sarapan dan tidak berjalan tengah malam."
                    }
                ]
            },
            {
                theme: selectedTheme || "Reading Books Every Day",
                paragraph1: "Budi loves reading books in the evening. He sits on his favorite chair and reads for thirty minutes after dinner.",
                paragraph2: "Reading teaches him new words and fun stories about the world. He often borrows books from the town library for free.",
                paragraph3: "His friends say he speaks clearly because he reads so much. Budi believes one small habit can bring big progress.",
                vocabularyMap: { "evening": "sore / malam", "teaches": "mengajarkan", "borrows": "meminjam", "clearly": "dengan jelas", "progress": "kemajuan" },
                quizzes: [
                    {
                        question: "When does Budi read books?",
                        options: ["In the evening", "Before breakfast", "During lunchtime", "At midnight"],
                        answer: "In the evening",
                        explanation: "• Bukti teks (Paragraf 1): \"Budi loves reading books in the evening\" (Budi suka membaca buku di malam hari).\n• Kenapa benar: Disebutkan langsung setelah makan malam.\n• Kenapa salah: Sarapan, makan siang, dan tengah malam tidak sesuai isi teks."
                    },
                    {
                        question: "How long does he read each day?",
                        options: ["Thirty minutes", "Ten minutes", "Two hours", "Three hours"],
                        answer: "Thirty minutes",
                        explanation: "• Bukti teks (Paragraf 1): \"reads for thirty minutes after dinner\" (membaca selama tiga puluh menit setelah makan malam).\n• Kenapa benar: Durasi membaca tercatat jelas yaitu 30 menit.\n• Kenapa salah: Sepuluh menit, dua jam, dan tiga jam tidak ada dalam teks."
                    },
                    {
                        question: "Where does Budi get his books?",
                        options: ["The town library", "A coffee shop", "A clothing store", "His neighbor's car"],
                        answer: "The town library",
                        explanation: "• Bukti teks (Paragraf 2): \"borrows books from the town library for free\" (meminjam buku gratis dari perpustakaan kota).\n• Kenapa benar: Perpustakaan kota adalah sumber bukunya.\n• Kenapa salah: Kafe, toko baju, dan mobil tetangga bukan tempat meminjam buku."
                    },
                    {
                        question: "The word 'borrows' means:",
                        options: ["Takes temporarily", "Throws away", "Sells quickly", "Writes secretly"],
                        answer: "Takes temporarily",
                        explanation: "• Bukti teks (Paragraf 2): \"borrows books from the town library\" (meminjam buku dari perpustakaan).\n• Kenapa benar: \"Borrow\" berarti mengambil sementara untuk dikembalikan lagi.\n• Kenapa salah: Membuang, menjual, dan menulis tidak sesuai arti meminjam."
                    },
                    {
                        question: "What is the main message?",
                        options: ["Small habits help us grow", "Books are too expensive", "Libraries should close early", "Reading makes people tired"],
                        answer: "Small habits help us grow",
                        explanation: "• Bukti teks (Paragraf 3): \"one small habit can bring big progress\" (satu kebiasaan kecil dapat membawa kemajuan besar).\n• Kenapa benar: Merangkum pesan penutup artikel.\n• Kenapa salah: Budi meminjam buku gratis dan justru makin lancar berbicara."
                    }
                ]
            }
        ],
        sedang: [
            {
                theme: selectedTheme || "Space & Mars",
                paragraph1: "Scientists around the world are studying Mars to understand whether human life could ever exist there in the future. Because the planet has a thin atmosphere and freezing temperatures, preparation requires decades of careful engineering.",
                paragraph2: "Robotic rovers currently explore the red planet, collecting soil samples and capturing high-resolution photographs of its dry landscape. These findings allow engineers on Earth to test shelter designs and solar equipment before astronauts arrive.",
                paragraph3: "Discovering evidence of ancient water on Mars suggests that the planet might have supported tiny organisms billions of years ago. Even so, most researchers agree that Earth remains far more hospitable for human survival.",
                vocabularyMap: { "explore": "menjelajahi", "evidence": "bukti", "organisms": "organisme", "hospitable": "layak huni", "engineering": "rekayasa teknik" },
                quizzes: [
                    {
                        question: "What is the main focus?",
                        options: ["Future human life on Mars", "Tourists already living there", "Leaving our solar system", "Comparing Earth's oceans"],
                        answer: "Future human life on Mars",
                        explanation: "• Bukti teks (Paragraf 1): \"whether human life could ever exist there in the future\" (apakah kehidupan manusia bisa ada di sana di masa depan).\n• Kenapa benar: Seluruh paragraf membahas penelitian untuk kemungkinan hunian manusia di Mars.\n• Kenapa salah: Belum ada turis yang tinggal di sana, dan teks tidak membahas perjalanan keluar tata surya."
                    },
                    {
                        question: "What do robotic rovers collect?",
                        options: ["Soil samples & photos", "Fresh liquid water", "Rare precious metals", "Growing green plants"],
                        answer: "Soil samples & photos",
                        explanation: "• Bukti teks (Paragraf 2): \"collecting soil samples and capturing high-resolution photographs\" (mengumpulkan sampel tanah dan foto resolusi tinggi).\n• Kenapa benar: Tugas langsung rover di permukaan Mars.\n• Kenapa salah: Air cair, logam mulia, dan tanaman tidak disebut diambil oleh rover."
                    },
                    {
                        question: "How do rover findings help?",
                        options: ["Testing shelters & solar gear", "Warming up the atmosphere", "Ending long-term planning", "Building tourist hotels now"],
                        answer: "Testing shelters & solar gear",
                        explanation: "• Bukti teks (Paragraf 2): \"test shelter designs and solar equipment before astronauts arrive.\"\n• Kenapa benar: Data rover dipakai insinyur Bumi untuk menguji alat sebelum astronaut berangkat.\n• Kenapa salah: Mars tetap sangat dingin dan persiapan tetap butuh puluhan tahun."
                    },
                    {
                        question: "'Hospitable' in paragraph 3 means:",
                        options: ["Suitable for living", "Completely frozen", "Extremely distant", "Deeply mysterious"],
                        answer: "Suitable for living",
                        explanation: "• Bukti teks (Paragraf 3): \"Earth remains far more hospitable for human survival.\"\n• Kenapa benar: Dalam konteks tempat tinggal, \"hospitable\" berarti layak huni.\n• Kenapa salah: Beku total (frozen) adalah kebalikannya; jauh dan misterius bukan artinya."
                    },
                    {
                        question: "What can we conclude?",
                        options: ["Earth is easier to live on", "Organisms live there today", "Mars will replace Earth soon", "Water studies have stopped"],
                        answer: "Earth is easier to live on",
                        explanation: "• Bukti teks (Paragraf 3): \"Earth remains far more hospitable for human survival.\"\n• Kenapa benar: Para peneliti sepakat Bumi jauh lebih mudah untuk bertahan hidup dibanding Mars.\n• Kenapa salah: Organisme diduga ada miliaran tahun lalu, bukan hari ini."
                    }
                ]
            },
            {
                theme: selectedTheme || "Artificial Intelligence",
                paragraph1: "Artificial Intelligence is rapidly changing how people work, learn, and communicate in modern society. From automated translation tools to smart scheduling assistants, digital systems now handle many repetitive daily tasks.",
                paragraph2: "Smart algorithms can assist doctors in diagnosing diseases earlier and help students practice new languages interactively. However, researchers stress that these tools still rely on accurate human judgment and clean datasets to avoid costly mistakes.",
                paragraph3: "Consequently, experts emphasize the importance of using technology responsibly to protect privacy and data security. Balanced adoption allows society to enjoy faster innovation while keeping ethical standards intact.",
                vocabularyMap: { "diagnosing": "mendiagnosis", "interactively": "secara interaktif", "emphasize": "menekankan", "repetitive": "berulang", "ethical": "etis" },
                quizzes: [
                    {
                        question: "What is the main idea?",
                        options: ["Use AI wisely & ethically", "AI will replace all doctors", "AI never makes mistakes", "Stop using digital tools"],
                        answer: "Use AI wisely & ethically",
                        explanation: "• Bukti teks: Paragraf 1–2 membahas manfaat AI, lalu paragraf 2–3 menegaskan perlunya etika dan privasi.\n• Kenapa benar: Merangkum pesan seimbang seluruh artikel.\n• Kenapa salah: AI hanya membantu dokter dan tetap butuh data bersih agar tidak salah."
                    },
                    {
                        question: "How does AI help doctors?",
                        options: ["Earlier disease diagnosis", "Unsupervised surgery", "Replacing hospital staff", "Deleting patient records"],
                        answer: "Earlier disease diagnosis",
                        explanation: "• Bukti teks (Paragraf 2): \"assist doctors in diagnosing diseases earlier.\"\n• Kenapa benar: Sesuai persis dengan isi paragraf kedua.\n• Kenapa salah: Teks tidak menyebut operasi tanpa pengawasan atau menghapus rekam medis."
                    },
                    {
                        question: "What does AI still depend on?",
                        options: ["Human judgment & clean data", "Faster internet cables only", "Larger mobile phone screens", "Higher monthly subscriptions"],
                        answer: "Human judgment & clean data",
                        explanation: "• Bukti teks (Paragraf 2): \"rely on accurate human judgment and clean datasets.\"\n• Kenapa benar: Faktor kunci agar AI tidak membuat kesalahan mahal.\n• Kenapa salah: Kabel internet, layar HP, dan biaya langganan tidak dibahas."
                    },
                    {
                        question: "'Repetitive' in paragraph 1 means:",
                        options: ["Done over and over", "Very dangerous", "Hard to measure", "Highly creative"],
                        answer: "Done over and over",
                        explanation: "• Bukti teks (Paragraf 1): \"handle many repetitive daily tasks.\"\n• Kenapa benar: \"Repetitive\" berarti pekerjaan yang dilakukan berulang-ulang.\n• Kenapa salah: Tidak berkaitan dengan bahaya atau kreativitas."
                    },
                    {
                        question: "What do experts advise?",
                        options: ["Protect privacy & ethics", "Share private data openly", "Halt all innovation now", "Ban AI from classrooms"],
                        answer: "Protect privacy & ethics",
                        explanation: "• Bukti teks (Paragraf 3): \"protect privacy and data security\" dan \"keeping ethical standards intact.\"\n• Kenapa benar: Inti rekomendasi para pakar.\n• Kenapa salah: Pakar justru mendorong inovasi yang seimbang, bukan pelarangan total."
                    }
                ]
            }
        ],
        sulit: [
            {
                theme: selectedTheme || "Academic Integrity & Digital Policy",
                paragraph1: "Indonesia's push toward renewable energy illustrates the delicate interplay between economic ambition and infrastructural reality. Although generous tax incentives have attracted international stakeholders, intermittent sunlight and aging transmission grids remain formidable hurdles for policymakers.",
                paragraph2: "Even so, analysts note that clean energy transitions rarely unfold linearly; early bottlenecks often catalyze domestic innovation and long-term cost reductions. Across several provinces, pilot geothermal hubs are already demonstrating how localized grids can mitigate energy losses during peak demand.",
                paragraph3: "Ultimately, whether Indonesia achieves its net-zero commitments will hinge less on initial pledges than on sustained regulatory coherence. A transparent policy framework could set a compelling benchmark for developing economies striving to decouple industrial growth from fossil fuel dependency.",
                vocabularyMap: { "interplay": "interaksi dinamis", "formidable": "sangat menantang", "catalyze": "memicu percepatan", "mitigate": "mengurangi dampak", "decouple": "memisahkan" },
                quizzes: [
                    {
                        question: "What is the central argument?",
                        options: ["Coherent policy drives transition", "Tax incentives failed entirely", "Coal mining must expand now", "Solar energy lacks public support"],
                        answer: "Coherent policy drives transition",
                        explanation: "• Bukti teks (Paragraf 3): \"will hinge less on initial pledges than on sustained regulatory coherence.\"\n• Kenapa benar: Artikel menekankan konsistensi regulasi sebagai kunci sukses transisi energi.\n• Kenapa salah: Insentif pajak disebut sudah menarik investor, bukan gagal total."
                    },
                    {
                        question: "Which hurdle is cited in para 1?",
                        options: ["Aging transmission grids", "Severe labor strikes", "Lack of investor interest", "Falling global electricity use"],
                        answer: "Aging transmission grids",
                        explanation: "• Bukti teks (Paragraf 1): \"intermittent sunlight and aging transmission grids remain formidable hurdles.\"\n• Kenapa benar: Jaringan transmisi yang menua secara eksplisit menjadi hambatan.\n• Kenapa salah: Investor justru tertarik berkat insentif pajak."
                    },
                    {
                        question: "What can pilot hubs mitigate?",
                        options: ["Peak-demand energy losses", "Foreign currency inflation", "Geothermal exploration fees", "Rural population growth"],
                        answer: "Peak-demand energy losses",
                        explanation: "• Bukti teks (Paragraf 2): \"mitigate energy losses during peak demand.\"\n• Kenapa benar: Jaringan lokal mengurangi kehilangan daya saat beban puncak.\n• Kenapa salah: Inflasi, biaya eksplorasi, dan pertumbuhan penduduk tidak dibahas."
                    },
                    {
                        question: "'Decouple' in paragraph 3 means:",
                        options: ["Separate two linked trends", "Merge conflicting policies", "Postpone annual targets", "Finance heavy industry"],
                        answer: "Separate two linked trends",
                        explanation: "• Bukti teks (Paragraf 3): \"decouple industrial growth from fossil fuel dependency.\"\n• Kenapa benar: \"Decouple\" berarti memisahkan dua hal yang sebelumnya saling bergantung.\n• Kenapa salah: \"Merge\" (menggabungkan) adalah antonimnya; menunda dan membiayai bukan artinya."
                    },
                    {
                        question: "What is the author's tone?",
                        options: ["Analytical yet hopeful", "Openly pessimistic", "Sarcastically dismissive", "Indifferent and vague"],
                        answer: "Analytical yet hopeful",
                        explanation: "• Bukti teks: Penulis mengakui hambatan teknis secara objektif namun menutup dengan potensi menjadi teladan (compelling benchmark).\n• Kenapa benar: Keseimbangan kritik dan optimisme mencerminkan nada analitis yang optimistis.\n• Kenapa salah: Tidak ada sinisme, pesimisme mutlak, atau sikap masa bodoh."
                    }
                ]
            }
        ]
    };

    const list = fallbacksByLevel[level] || fallbacksByLevel.sedang;
    const selected = list[Math.abs(dateSeedNum) % list.length];
    const balancedQuizzes = balanceQuizItems(selected.quizzes, `${todayKey}:reading:${level}`);
    const firstQ = balancedQuizzes[0];
    return {
        ...selected,
        level,
        levelLabel: meta.label,
        quizzes: balancedQuizzes,
        question: firstQ.question,
        options: firstQ.options,
        answer: firstQ.answer,
        explanation: firstQ.explanation,
        source: 'fallback'
    };
}

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak diizinkan.' });

    const bodyData = typeof req.body === 'string'
        ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })()
        : (req.body || {});

    const level = normalizeReadingLevel(bodyData.level || req.query?.level);
    const meta = READING_LEVEL_META[level];
    const reqLang = normalizeLang(bodyData.lang || req.query?.lang);
    const reqDialect = normalizeDialect(bodyData.dialect || req.query?.dialect);

    if (reqLang !== 'en') {
        const mlReading = await generateMultilangReadingLesson({
            lang: reqLang,
            dialect: reqDialect,
            level,
            theme: String(bodyData.theme || '').trim()
        });
        return res.status(200).json({
            ...mlReading,
            levelLabel: meta.label
        });
    }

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

    const todayKeyForSeed = /^\d{4}-\d{2}-\d{2}$/.test(bodyData.date || '') ? bodyData.date : getJakartaDateKey();
    const dateSeedNum = todayKeyForSeed.split('-').reduce((acc, part) => acc * 31 + Number(part || 0), 0);
    const selectedTheme = String(bodyData.theme || '').trim() || availableThemes[Math.abs(dateSeedNum) % availableThemes.length];
    const seed = bodyData.forceRefresh ? `${todayKeyForSeed}_${level}_${Date.now()}` : `${todayKeyForSeed}_${level}`;

    // 1. Ambil Semua Key yang Tersedia
    const keys = [
        process.env.GEMINI_KEY_1,
        process.env.GEMINI_KEY_2,
        process.env.GEMINI_KEY_3,
        process.env.GEMINI_API_KEY
    ].filter(Boolean);

    if (keys.length === 0) {
        return res.status(200).json(getFallbackForLevel(level, todayKeyForSeed, selectedTheme));
    }

    const models = ["gemini-3.5-flash", "gemini-2.5-flash"];

    const prompt = `You are an expert English reading comprehension test creator coaching ${meta.audience}.
Selected Difficulty Level: ${meta.label} (${meta.cefr}).
Target Theme: "${selectedTheme}" (Seed: ${seed}).

PASSAGE DIFFICULTY REQUIREMENT:
${meta.passageGuide}

CRITICAL LANGUAGE RULE:
- Even if the theme name is in Bahasa Indonesia (e.g., Fiqih, Tauhid, Berita Indonesia, Politik, Asmara), ALWAYS write "paragraph1", "paragraph2", "paragraph3", "vocabularyMap" keys, "question", "options", and "answer" in 100% fluent, natural ENGLISH ONLY.
- Write "vocabularyMap" values and "explanation" in clear Bahasa Indonesia.

CRITICAL SHORT-OPTION RULE (MANDATORY FOR MOBILE & TELEGRAM):
- Keep every "question" concise (max 10 words).
- Keep EVERY option in "options" VERY SHORT — **strictly 2 to 6 words (maximum ~38 characters)** so each option fits cleanly on ONE single line and never wraps or truncates!
  - GOOD short options: ["At six o'clock", "Aging transmission grids", "Suitable for living", "Coherent policy matters"]
  - BAD long options: ["Lucrative tax incentives in Sumatra and Java are failing to attract international investors."] (DO NOT DO THIS!)

Requirements for the 5 questions inside "quizzes":
1. Test: main idea, specific detail, logical inference, vocabulary-in-context, and author's tone/purpose (strictly matched to ${meta.label}).
2. Make all 4 options (A, B, C, D) plausible and subtly grounded in the article.
3. "answer" must exactly match one option string.
4. "explanation" MUST be rich, detailed Bahasa Indonesia formatted with "\\n" covering 3 clear parts:
   - • Bukti teks: sebutkan paragraf & kutipan frasa singkat beserta terjemahan Indonesianya.
   - • Kenapa benar: jelaskan hubungan bukti teks dengan jawaban benar.
   - • Kenapa salah: jelaskan mengapa opsi pengecoh lain keliru (sebutkan kata/frasa opsinya, JANGAN sebut huruf "Opsi A/B/C/D" karena urutan opsi diacak).
5. Balance the correct answer evenly across A, B, C, and D.

Respond strictly in JSON format matching this schema:
{
  "theme": "${selectedTheme}",
  "paragraph1": "First paragraph",
  "paragraph2": "Second paragraph",
  "paragraph3": "Third paragraph",
  "vocabularyMap": {
    "word1": "arti kata 1 dalam Bahasa Indonesia",
    "word2": "arti kata 2 dalam Bahasa Indonesia",
    "word3": "arti kata 3 dalam Bahasa Indonesia",
    "word4": "arti kata 4 dalam Bahasa Indonesia",
    "word5": "arti kata 5 dalam Bahasa Indonesia"
  },
  "quizzes": [
    {
      "question": "Short comprehension question?",
      "options": ["Short option 1", "Short option 2", "Short option 3", "Short option 4"],
      "answer": "Exact matching text of the correct option",
      "explanation": "• Bukti teks: ...\\n• Kenapa benar: ...\\n• Kenapa salah: ..."
    }
  ]
}`;

    try {
        const raw = await generateTextWithGemini({
            systemInstruction: 'You are an expert English reading comprehension test creator for Indonesian learners. Return strictly valid JSON matching the schema.',
            input: prompt,
            model: 'gemini-helium',
            expectJson: true,
            jsonSchema: READING_SCHEMA,
            thinkingLevel: 'minimal',
            timeoutMs: 18000,
            totalTimeoutMs: 22000
        });
        const parsedData = extractJsonFromText(raw);
        const rawQuizzes = Array.isArray(parsedData?.quizzes) && parsedData.quizzes.length > 0
            ? parsedData.quizzes
            : parsedData?.question
                ? [{
                    question: parsedData.question,
                    options: parsedData.options,
                    answer: parsedData.answer,
                    explanation: parsedData.explanation
                }]
                : [];
        if (parsedData?.paragraph1 && rawQuizzes.length >= 3) {
            const balancedQuizzes = balanceQuizItems(rawQuizzes.slice(0, 5), `${todayKeyForSeed}:reading:${level}`);
            const firstQ = balancedQuizzes[0] || {};
            return res.status(200).json({
                ...parsedData,
                level,
                levelLabel: meta.label,
                quizzes: balancedQuizzes,
                question: firstQ.question || parsedData.question || '',
                options: firstQ.options || parsedData.options || [],
                answer: firstQ.answer || parsedData.answer || '',
                explanation: firstQ.explanation || parsedData.explanation || '',
                source: 'ai'
            });
        }
    } catch (err) {
        console.warn(`[Reading ${level} AI Fallback]:`, err?.message || err);
    }

    return res.status(200).json(getFallbackForLevel(level, todayKeyForSeed, selectedTheme));
}
