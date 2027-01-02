import { generateTextWithGemini, extractJsonFromText } from '../gemini.js';
import { normalizeLang, normalizeDialect, getDialectInfo } from '../langConfig.js';

const WRITING_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-helium'];

const TRANSLATION_FALLBACKS = {
  id_to_en: {
    easy: [
      {
        topic: 'Kehidupan Harian',
        sourceText: 'Saya biasanya minum secangkir kopi hangat sebelum mulai mengajar di pagi hari.',
        contextHint: 'Gunakan bentuk simple present tense untuk kebiasaan rutin.',
        keyVocab: [
          { word: 'usually', meaning: 'biasanya' },
          { word: 'warm cup of coffee', meaning: 'secangkir kopi hangat' },
          { word: 'before teaching', meaning: 'sebelum mengajar' }
        ],
        sampleAnswer: 'I usually drink a warm cup of coffee before I start teaching in the morning.'
      },
      {
        topic: 'Aktivitas Kampus',
        sourceText: 'Mahasiswa saya terlihat sangat antusias ketika membahas topik penelitian baru hari ini.',
        contextHint: 'Ceritakan kejadian yang baru terjadi dengan past tense.',
        keyVocab: [
          { word: 'enthusiastic', meaning: 'antusias' },
          { word: 'discuss', meaning: 'membahas' },
          { word: 'research topic', meaning: 'topik penelitian' }
        ],
        sampleAnswer: 'My students looked very enthusiastic when we discussed the new research topic today.'
      },
      {
        topic: 'Komunikasi Santai',
        sourceText: 'Terima kasih banyak atas waktu dan bantuan Anda sepanjang minggu ini.',
        contextHint: 'Ungkapan sopan yang cocok untuk email atau pesan WhatsApp.',
        keyVocab: [
          { word: 'thank you so much for', meaning: 'terima kasih banyak atas' },
          { word: 'throughout the week', meaning: 'sepanjang minggu ini' }
        ],
        sampleAnswer: 'Thank you so much for your time and help throughout this week.'
      }
    ],
    medium: [
      {
        topic: 'Dunia Kampus',
        sourceText: 'Meskipun jadwal mengajar cukup padat, saya selalu berusaha meluangkan waktu untuk membaca artikel terbaru.',
        contextHint: 'Gunakan kata hubung "although" atau "even though".',
        keyVocab: [
          { word: 'tight teaching schedule', meaning: 'jadwal mengajar padat' },
          { word: 'make time for', meaning: 'meluangkan waktu untuk' },
          { word: 'latest articles', meaning: 'artikel terbaru' }
        ],
        sampleAnswer: 'Although my teaching schedule is quite tight, I always try to make time to read the latest articles.'
      },
      {
        topic: 'Pendidikan & Teknologi',
        sourceText: 'Kecerdasan buatan dapat membantu proses belajar, tetapi berpikir kritis tetap menjadi tanggung jawab utama mahasiswa.',
        contextHint: 'Kalimat kontras yang seimbang dan jelas.',
        keyVocab: [
          { word: 'artificial intelligence', meaning: 'kecerdasan buatan' },
          { word: 'critical thinking', meaning: 'berpikir kritis' },
          { word: 'primary responsibility', meaning: 'tanggung jawab utama' }
        ],
        sampleAnswer: 'Artificial intelligence can support the learning process, but critical thinking remains the students’ primary responsibility.'
      },
      {
        topic: 'Pertemuan & Seminar',
        sourceText: 'Saya akan mengirimkan ringkasan diskusi kita segera setelah saya menyelesaikan revisi presentasi ini.',
        contextHint: 'Perhatikan penggunaan "as soon as" diikuti present tense.',
        keyVocab: [
          { word: 'summary of our discussion', meaning: 'ringkasan diskusi kita' },
          { word: 'as soon as', meaning: 'segera setelah' },
          { word: 'revise the presentation', meaning: 'merevisi presentasi' }
        ],
        sampleAnswer: 'I will send you a summary of our discussion as soon as I finish revising this presentation.'
      }
    ],
    hard: [
      {
        topic: 'Akademik & Riset',
        sourceText: 'Kualitas pendidikan tinggi tidak hanya ditentukan oleh kelengkapan fasilitas, melainkan juga oleh kemampuan dosen menginspirasi rasa ingin tahu mahasiswa.',
        contextHint: 'Gunakan struktur paralel "not only ..., but also ...".',
        keyVocab: [
          { word: 'determined by', meaning: 'ditentukan oleh' },
          { word: 'curiosity', meaning: 'rasa ingin tahu' },
          { word: 'adequacy of facilities', meaning: 'kelengkapan fasilitas' }
        ],
        sampleAnswer: 'The quality of higher education is determined not only by adequate facilities, but also by lecturers’ ability to inspire students’ curiosity.'
      },
      {
        topic: 'Kolaborasi Internasional',
        sourceText: 'Kami berharap kerja sama riset ini dapat menghasilkan publikasi bereputasi sekaligus memberikan dampak nyata bagi masyarakat lokal.',
        contextHint: 'Gunakan nada formal akademik yang elegan.',
        keyVocab: [
          { word: 'research collaboration', meaning: 'kerja sama riset' },
          { word: 'reputable publications', meaning: 'publikasi bereputasi' },
          { word: 'tangible impact', meaning: 'dampak nyata' }
        ],
        sampleAnswer: 'We hope this research collaboration will produce reputable publications while creating a tangible impact on local communities.'
      }
    ]
  },
  en_to_id: {
    easy: [
      {
        topic: 'Daily Life',
        sourceText: 'She always takes short notes while listening to a podcast on her way to work.',
        contextHint: 'Terjemahkan dengan bahasa Indonesia yang luwes dan alami.',
        keyVocab: [
          { word: 'takes short notes', meaning: 'mencatat hal penting secara singkat' },
          { word: 'on her way to work', meaning: 'dalam perjalanan ke tempat kerja' }
        ],
        sampleAnswer: 'Dia selalu membuat catatan singkat sambil mendengarkan podcast dalam perjalanan menuju tempat kerja.'
      },
      {
        topic: 'Campus Routine',
        sourceText: 'Please submit your revised outline before Friday afternoon so I can give you feedback.',
        contextHint: 'Kalimat instruksi sopan kepada mahasiswa.',
        keyVocab: [
          { word: 'submit', meaning: 'mengumpulkan / mengirimkan' },
          { word: 'revised outline', meaning: 'kerangka yang sudah direvisi' },
          { word: 'feedback', meaning: 'umpan balik / masukan' }
        ],
        sampleAnswer: 'Silakan kumpulkan kerangka yang sudah direvisi sebelum Jumat sore agar saya bisa memberikan masukan.'
      }
    ],
    medium: [
      {
        topic: 'Teaching Reflection',
        sourceText: 'Good teachers do not merely deliver information; they help learners ask better questions.',
        contextHint: 'Pertahankan makna kontrasnya agar tetap enak dibaca.',
        keyVocab: [
          { word: 'merely', meaning: 'hanya / sekadar' },
          { word: 'deliver information', meaning: 'menyampaikan informasi' },
          { word: 'learners', meaning: 'peserta didik / pembelajar' }
        ],
        sampleAnswer: 'Guru yang baik tidak sekadar menyampaikan informasi; mereka membantu pembelajar mengajukan pertanyaan yang lebih baik.'
      },
      {
        topic: 'Professional Communication',
        sourceText: 'I would appreciate it if we could reschedule tomorrow’s meeting to next Tuesday morning.',
        contextHint: 'Ungkapan sopan untuk meminta perubahan jadwal.',
        keyVocab: [
          { word: 'appreciate', meaning: 'menghargai / berterima kasih' },
          { word: 'reschedule', meaning: 'menjadwalkan ulang' }
        ],
        sampleAnswer: 'Saya akan sangat menghargai jika kita bisa menjadwalkan ulang rapat besok ke Selasa pagi minggu depan.'
      }
    ],
    hard: [
      {
        topic: 'Academic Discourse',
        sourceText: 'While quantitative data reveals measurable trends, qualitative interviews are often essential for understanding the human stories behind the numbers.',
        contextHint: 'Tangkap nuansa kontras antara "while" dan frasa akhir.',
        keyVocab: [
          { word: 'measurable trends', meaning: 'tren yang dapat diukur' },
          { word: 'essential', meaning: 'sangat penting' },
          { word: 'behind the numbers', meaning: 'di balik angka-angka tersebut' }
        ],
        sampleAnswer: 'Meskipun data kuantitatif mengungkap tren yang dapat diukur, wawancara kualitatif sering kali sangat penting untuk memahami kisah manusia di balik angka-angka tersebut.'
      },
      {
        topic: 'Higher Education',
        sourceText: 'Bridging the gap between classroom theory and real-world challenges requires continuous dialogue between universities and communities.',
        contextHint: 'Terjemahkan istilah metafora "bridging the gap" secara natural.',
        keyVocab: [
          { word: 'bridging the gap', meaning: 'menjembatani kesenjangan' },
          { word: 'continuous dialogue', meaning: 'dialog berkelanjutan' }
        ],
        sampleAnswer: 'Menjembatani kesenjangan antara teori di kelas dan tantangan dunia nyata membutuhkan dialog berkelanjutan antara universitas dan masyarakat.'
      }
    ]
  }
};

const CHALLENGE_FALLBACKS = [
  {
    id: 'email-student-extension',
    title: 'Balas Email Perpanjangan Tugas Mahasiswa',
    category: 'Email Kampus',
    difficulty: 'medium',
    scenario: 'Seorang mahasiswa mengirim email bahwa ia sakit dan meminta tambahan waktu 3 hari untuk mengumpulkan tugas makalah.',
    instruction: 'Tulis balasan email singkat dalam bahasa Inggris yang menunjukkan empati, memberikan perpanjangan sampai Jumat pukul 17.00, dan mengingatkan agar tetap menjaga kualitas referensi.',
    targetWords: 40,
    requiredKeywords: ['extension', 'Friday'],
    tone: 'Hangat & Profesional',
    tip: 'Awali dengan menanyakan kabar / mendoakan cepat sembuh sebelum menyampaikan keputusan.',
    exampleStarter: 'Dear [Name], I am sorry to hear that you are not feeling well...'
  },
  {
    id: 'seminar-invitation',
    title: 'Undang Kolega Asing Jadi Pembicara',
    category: 'Kolaborasi Global',
    difficulty: 'hard',
    scenario: 'Fakultas Anda akan mengadakan webinar internasional bulan depan dan Anda ingin mengundang seorang dosen dari Malaysia sebagai pembicara tamu.',
    instruction: 'Tulis pesan undangan singkat dalam bahasa Inggris yang menjelaskan topik webinar, durasi bicara (20 menit), dan menanyakan ketersediaan waktunya.',
    targetWords: 45,
    requiredKeywords: ['honored', 'available'],
    tone: 'Sopan & Akademik',
    tip: 'Gunakan frasa "We would be honored to invite you..." agar terdengar sangat natural.',
    exampleStarter: 'Dear Dr. [Name], I hope this message finds you well...'
  },
  {
    id: 'opinion-phone-class',
    title: 'Opini 4 Kalimat: HP di Ruang Kelas',
    category: 'Opini Cepat',
    difficulty: 'medium',
    scenario: 'Dalam rapat dosen muncul perdebatan: apakah ponsel sebaiknya dilarang total selama perkuliahan atau dimanfaatkan sebagai alat belajar?',
    instruction: 'Sampaikan sikap Anda dalam minimal 35 kata dengan satu alasan pendukung dan satu contoh praktis di kelas.',
    targetWords: 35,
    requiredKeywords: ['believe', 'example'],
    tone: 'Tegas & Argumentatif',
    tip: 'Struktur mudah: Pendapat -> Alasan -> Contoh nyata -> Kesimpulan pendek.',
    exampleStarter: 'In my view, smartphones in the classroom should be...'
  },
  {
    id: 'morning-reflection',
    title: 'Catatan Syukur & Target Minggu Ini',
    category: 'Refleksi Harian',
    difficulty: 'easy',
    scenario: 'Pagi ini Anda punya 5 menit tenang sebelum memulai aktivitas mengajar dan membimbing mahasiswa.',
    instruction: 'Tulis 1 hal yang Anda syukuri minggu lalu dan 2 target kecil yang ingin Anda capai minggu ini dalam bahasa Inggris.',
    targetWords: 30,
    requiredKeywords: ['grateful', 'focus'],
    tone: 'Santai & Reflektif',
    tip: 'Tidak perlu bahasa rumit — yang penting kalimat mengalir alami dan jelas.',
    exampleStarter: 'This week, I feel truly grateful for...'
  },
  {
    id: 'research-summary',
    title: 'Ringkas Ide Riset untuk Abstrak',
    category: 'Akademik',
    difficulty: 'hard',
    scenario: 'Anda baru menemukan topik penelitian menarik tentang kebiasaan membaca mahasiswa di era media sosial.',
    instruction: 'Tulis ringkasan mini dalam bahasa Inggris berisi: latar belakang masalah singkat, tujuan penelitian, dan manfaat yang diharapkan.',
    targetWords: 50,
    requiredKeywords: ['study', 'impact'],
    tone: 'Akademik & Jelas',
    tip: 'Gunakan kalimat aktif yang ringkas seperti "This study aims to explore...".',
    exampleStarter: 'In the digital era, many university students spend more time...'
  },
  {
    id: 'whatsapp-conference',
    title: 'Pesan WhatsApp ke Rekan di Konferensi',
    category: 'Percakapan Nyata',
    difficulty: 'easy',
    scenario: 'Anda menghadiri seminar nasional dan ingin mengajak kenalan dosen baru untuk ngopi santai saat jeda istirahat guna bertukar ide riset.',
    instruction: 'Tulis pesan singkat yang ramah, perkenalkan diri ulang secara halus, dan ajak bertemu di kafe depan aula pukul 12.15.',
    targetWords: 28,
    requiredKeywords: ['coffee', 'break'],
    tone: 'Ramah & Kasual',
    tip: 'Singkat, hangat, dan langsung ke inti ajakan.',
    exampleStarter: 'Hi Dr. [Name], it was great meeting you during the morning session...'
  },
  {
    id: 'book-recommend',
    title: 'Rekomendasikan Buku Favorit ke Mahasiswa',
    category: 'Inspirasi',
    difficulty: 'medium',
    scenario: 'Mahasiswa bimbingan Anda bertanya buku atau artikel apa yang paling membantu membangun pola pikir kritis.',
    instruction: 'Tulis rekomendasi singkat dalam bahasa Inggris: sebutkan alasan Anda menyukai bacaan itu dan satu pelajaran penting yang bisa dipetik.',
    targetWords: 38,
    requiredKeywords: ['recommend', 'lesson'],
    tone: 'Inspiratif & Mengajak',
    tip: 'Tidak masalah menulis judul umum atau fiktif jika sedang berlatih struktur.',
    exampleStarter: 'If you want to sharpen your thinking, I strongly recommend...'
  },
  {
    id: 'polite-decline',
    title: 'Menolak Ajakan Panitia dengan Sangat Sopan',
    category: 'Komunikasi Elegan',
    difficulty: 'medium',
    scenario: 'Anda diminta menjadi ketua panitia acara mendadak minggu depan, padahal Anda sedang menyelesaikan tenggat penelitian penting.',
    instruction: 'Tulis penolakan yang halus tanpa menyinggung, tetap hargai kepercayaannya, dan tawarkan bantuan kecil alternatif.',
    targetWords: 35,
    requiredKeywords: ['appreciate', 'unfortunately'],
    tone: 'Diplomatis & Sopan',
    tip: 'Rumus elegan: Terima kasih atas kepercayaan -> Alasan singkat -> Alternatif dukungan.',
    exampleStarter: 'Thank you so much for trusting me with this role...'
  }
];

function clampScore(value, fallback = 70) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(100, Math.max(0, Math.round(num)));
}

function countWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function checkKeywords(text, keywords) {
  const normalized = String(text || '').toLowerCase();
  const list = Array.isArray(keywords) ? keywords.map((k) => String(k || '').trim()).filter(Boolean) : [];
  return list.map((kw) => {
    const escaped = kw.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\w*`, 'i');
    return { keyword: kw, hit: regex.test(normalized) };
  });
}

function pickRandomExcluding(items, excludeList = []) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const excludeSet = new Set(
    (Array.isArray(excludeList) ? excludeList : [excludeList])
      .map((s) => String(s || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const fresh = items.filter((item) => {
    const key = String(item.sourceText || item.title || item.id || '').trim().toLowerCase();
    return !excludeSet.has(key);
  });
  const pool = fresh.length > 0 ? fresh : items;
  return pool[Math.floor(Math.random() * pool.length)];
}

async function runWritingJson({ input, systemInstruction = '', timeoutMs = 8000 }) {
  let lastError = null;
  for (const model of WRITING_MODELS) {
    try {
      const raw = await generateTextWithGemini({
        model,
        input,
        systemInstruction,
        expectJson: true,
        thinkingLevel: 'low',
        timeoutMs,
        totalTimeoutMs: timeoutMs + 2000
      });
      const parsed = extractJsonFromText(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Semua model writing gagal merespons.');
}

async function handleEvaluateEssay(body, res) {
  const text = String(body?.text || '').trim().slice(0, 3500);
  if (!text) {
    return res.status(400).json({ error: 'Teks tulisan tidak boleh kosong.' });
  }

  const writingTopic = String(body?.prompt || 'General Writing').trim().slice(0, 600);
  const stageTitle = String(body?.stageTitle || '').trim().slice(0, 160);
  const challengeGoal = String(body?.challengeGoal || '').trim().slice(0, 500);
  const tone = String(body?.tone || '').trim().slice(0, 100);
  const minWords = Math.max(0, Math.min(200, Number(body?.minWords || 0) || 0));
  const requiredKeywords = Array.isArray(body?.requiredKeywords)
    ? body.requiredKeywords.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 6)
    : [];

  const wordCount = countWords(text);
  const keywordHits = checkKeywords(text, requiredKeywords);
  const hitCount = keywordHits.filter((k) => k.hit).length;
  const allKeywordsHit = requiredKeywords.length === 0 || hitCount === requiredKeywords.length;
  const metMinWords = minWords === 0 || wordCount >= minWords;

  const extraCriteria = [
    stageTitle ? `Stage/Level Title: ${stageTitle}` : '',
    challengeGoal ? `Challenge Mission: ${challengeGoal}` : '',
    tone ? `Expected Tone: ${tone}` : '',
    minWords > 0 ? `Target minimum words: ${minWords} (User wrote ${wordCount} words)` : '',
    requiredKeywords.length > 0
      ? `Required keywords: ${requiredKeywords.join(', ')} (Matched: ${hitCount}/${requiredKeywords.length})`
      : ''
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = `You are a fair, encouraging, and rigorous English Writing Evaluator for an Indonesian university lecturer.
Analyze and grade the user's English writing.

TOPIC / PROMPT:
"${writingTopic}"
${extraCriteria ? `\nREQUIREMENTS:\n${extraCriteria}` : ''}

USER WRITING (${wordCount} words):
"${text}"

GRADING RUBRIC (REALISTIC 0-100):
- 90–100: Excellent! Very clear, natural English, accurate grammar (at most 1 tiny slip), rich/fitting vocabulary, well-structured, AND fulfills all prompt requirements (word target & keywords if any).
- 80–89: Strong and clear communication with minor grammar or phrasing issues, or slightly repetitive vocabulary.
- 65–79: Understandable ideas, noticeable grammar/tense/article errors, or awkward direct-translation phrasing.
- 0–64: Very short, incomplete, off-topic, mostly Indonesian, or frequent errors blocking clarity.
IMPORTANT: Only give >= 90 if the English truly deserves mastery level AND meets the requirements! Never inflate scores out of politeness.

ALL explanation fields MUST be written in clear, natural Bahasa Indonesia so the learner understands easily.
Only "improvedVersion" must be in polished, natural English.

Return STRICTLY valid JSON matching:
{
  "score": 82,
  "grammarCorrection": "Penjelasan spesifik tata bahasa (grammar) dalam Bahasa Indonesia, sebutkan bagian kalimat yang perlu diperbaiki atau diapresiasi.",
  "vocabCorrection": "Saran peningkatan kosakata yang lebih kuat atau alami dalam Bahasa Indonesia.",
  "naturalExpression": "Saran agar alur kalimat terdengar lebih seperti penutur asli (native) dalam Bahasa Indonesia.",
  "challengeFeedback": "Evaluasi apakah misi/target kata/kata kunci dan nada tulisan sudah tercapai (dalam Bahasa Indonesia).",
  "improvedVersion": "Polished natural English version of the user's writing preserving their original ideas.",
  "indonesianTranslation": "Terjemahan Bahasa Indonesia yang luwes dari improvedVersion."
}`;

  try {
    const parsed = await runWritingJson({ input: prompt, timeoutMs: 9000 });
    if (parsed.improvedVersion) {
      let score = clampScore(parsed.score, 72);
      // Enforce objective requirements fairly so a locked stage can't be skipped with missing words/keywords
      if (!metMinWords && minWords >= 15 && wordCount < Math.floor(minWords * 0.75)) {
        score = Math.min(score, 78);
      } else if (!allKeywordsHit && requiredKeywords.length > 0) {
        score = Math.min(score, 85);
      }
      const challengePassed = score >= 75 && allKeywordsHit && metMinWords;

      return res.status(200).json({
        score,
        grammarCorrection: parsed.grammarCorrection || 'Struktur kalimat sudah cukup baik dan dapat dipahami.',
        vocabCorrection: parsed.vocabCorrection || 'Pilihan kosakata sudah cukup relevan dengan topik.',
        naturalExpression: parsed.naturalExpression || 'Alur kalimat sudah mengalir dengan cukup jelas.',
        challengeFeedback:
          parsed.challengeFeedback ||
          (challengePassed
            ? 'Hebat! Target utama dan misi tulisan sudah terpenuhi dengan baik.'
            : 'Perhatikan kembali target jumlah kata dan kata kunci wajib agar hasilnya maksimal.'),
        improvedVersion: String(parsed.improvedVersion).trim(),
        indonesianTranslation: String(parsed.indonesianTranslation || '').trim(),
        challengePassed,
        keywordHits,
        wordCount,
        usedFallback: false
      });
    }
  } catch (err) {
    console.warn('[Writing evaluate_essay fallback]:', err.message);
  }

  // Conservative smart fallback (capped at 84 so fallback never falsely unlocks >= 90 levels)
  const sentenceCount = text.split(/[.!?]+/).filter((s) => s.trim().length > 3).length;
  const keywordBonus = hitCount * 3;
  const base = 58 + Math.min(16, Math.floor(wordCount * 0.45)) + Math.min(6, sentenceCount * 2) + keywordBonus;
  const score = Math.min(84, Math.max(45, base));
  const challengePassed = allKeywordsHit && metMinWords && score >= 72;

  return res.status(200).json({
    score,
    grammarCorrection:
      'Koneksi evaluator AI sedang sibuk sehingga ini adalah penilaian cepat otomatis. Secara umum struktur dasar sudah terlihat — periksa kembali kesesuaian subjek-kata kerja (subject-verb agreement) dan tenses.',
    vocabCorrection:
      'Coba variasikan kata kerja dan kata hubung seperti "furthermore", "however", "therefore", atau "consequently" agar tulisan lebih hidup.',
    naturalExpression:
      'Pastikan setiap paragraf memiliki satu ide utama yang jelas dengan contoh pendukung yang konkret.',
    challengeFeedback: challengePassed
      ? `Target kata (${wordCount}/${minWords || wordCount}) dan kata kunci wajib sudah terpenuhi! Kirim ulang nanti saat AI normal untuk koreksi detail.`
      : `Saat ini tercatat ${wordCount} kata${minWords ? ` (target ${minWords} kata)` : ''} dan ${hitCount}/${requiredKeywords.length} kata kunci wajib terpakai.`,
    improvedVersion: text,
    indonesianTranslation: `(Mode evaluasi cepat aktif — teks asli Anda tetap tersimpan: "${text.slice(0, 180)}${text.length > 180 ? '...' : ''}")`,
    challengePassed,
    keywordHits,
    wordCount,
    usedFallback: true
  });
}

async function handleGenerateTranslation(body, res) {
  const direction = body?.direction === 'en_to_id' ? 'en_to_id' : 'id_to_en';
  const difficulty = ['easy', 'medium', 'hard'].includes(body?.difficulty) ? body.difficulty : 'medium';
  const topicHint = String(body?.topicHint || '').trim().slice(0, 120);
  const exclude = Array.isArray(body?.exclude) ? body.exclude.slice(0, 12) : [];

  const directionDesc =
    direction === 'id_to_en'
      ? 'sourceText MUST be natural Bahasa Indonesia. sampleAnswer MUST be natural, idiomatic English.'
      : 'sourceText MUST be natural, idiomatic English. sampleAnswer MUST be natural Bahasa Indonesia.';

  const diffDesc =
    difficulty === 'easy'
      ? 'Easy (B1): 1 clear practical sentence, 10–15 words.'
      : difficulty === 'hard'
      ? 'Hard / Academic (B2–C1): 1 rich compound/complex sentence or 2 short sentences, 18–28 words, academic/seminar/professional nuance.'
      : 'Medium (B1+–B2): 1 natural compound sentence, 14–20 words.';

  const variedAreas = [
    'daily campus life as a university lecturer',
    'everyday travel, café, or family conversation',
    'advising students on thesis or study habits',
    'education & technology reflections',
    'international seminar or polite email exchange',
    'Islamic values & modern ethics in daily life',
    'reading books, research insights, and curiosity',
    'health, work-life balance, and productivity'
  ];
  const randomArea = topicHint || variedAreas[Math.floor(Math.random() * variedAreas.length)];

  const prompt = `Create ONE fresh, engaging translation practice sentence for an Indonesian university lecturer learning English.
Direction: ${direction} (${directionDesc})
Difficulty: ${diffDesc}
Theme area: ${randomArea}
Avoid repeating these recent sentences: ${exclude.join(' | ') || 'none'}

Return STRICTLY valid JSON:
{
  "topic": "Short 2-3 word label",
  "sourceText": "The sentence to translate",
  "contextHint": "Short helpful tip in Bahasa Indonesia (grammar focus or nuance, without giving away the full answer)",
  "keyVocab": [
    { "word": "English key phrase or word", "meaning": "Arti singkat dalam Bahasa Indonesia" }
  ],
  "sampleAnswer": "Ideal natural translation in the target language"
}
Provide 2–3 helpful items in keyVocab.`;

  try {
    const parsed = await runWritingJson({ input: prompt, timeoutMs: 7500 });
    if (parsed.sourceText && parsed.sampleAnswer) {
      return res.status(200).json({
        direction,
        difficulty,
        topic: String(parsed.topic || randomArea).slice(0, 60),
        sourceText: String(parsed.sourceText).trim(),
        contextHint: String(parsed.contextHint || '').trim(),
        keyVocab: Array.isArray(parsed.keyVocab)
          ? parsed.keyVocab
              .filter((v) => v && v.word && v.meaning)
              .slice(0, 4)
              .map((v) => ({ word: String(v.word).trim(), meaning: String(v.meaning).trim() }))
          : [],
        sampleAnswer: String(parsed.sampleAnswer).trim(),
        usedFallback: false
      });
    }
  } catch (err) {
    console.warn('[Writing generate_translation fallback]:', err.message);
  }

  const bank = TRANSLATION_FALLBACKS[direction]?.[difficulty] || TRANSLATION_FALLBACKS.id_to_en.medium;
  const chosen = pickRandomExcluding(bank, exclude) || bank[0];
  return res.status(200).json({
    direction,
    difficulty,
    ...chosen,
    usedFallback: true
  });
}

async function handleEvaluateTranslation(body, res) {
  const direction = body?.direction === 'en_to_id' ? 'en_to_id' : 'id_to_en';
  const sourceText = String(body?.sourceText || '').trim().slice(0, 800);
  const userTranslation = String(body?.userTranslation || '').trim().slice(0, 1200);
  const sampleAnswer = String(body?.sampleAnswer || '').trim().slice(0, 1000);

  if (!sourceText || !userTranslation) {
    return res.status(400).json({ error: 'Kalimat sumber dan hasil terjemahan wajib diisi.' });
  }

  const dirLabel =
    direction === 'id_to_en'
      ? 'Bahasa Indonesia → English'
      : 'English → Bahasa Indonesia';

  const prompt = `You are a supportive, accurate translation coach for an Indonesian university lecturer.
Evaluate the user's translation (${dirLabel}).

SOURCE:
"${sourceText}"

USER TRANSLATION:
"${userTranslation}"

REFERENCE (for nuance comparison only — accept valid natural alternatives!):
"${sampleAnswer || 'N/A'}"

SCORING RUBRIC (0-100):
- 90–100: Accurate meaning, natural phrasing, great grammar/register.
- 80–89: Accurate meaning, minor awkwardness or small grammar slip.
- 65–79: Main idea captured, noticeable mistranslation, missing nuance, or grammar issues.
- 0–64: Major meaning error, incomplete, or left in the wrong language.

ALL explanation fields MUST be in clear, warm Bahasa Indonesia.
Return STRICTLY valid JSON:
{
  "score": 86,
  "accuracyFeedback": "Penilaian ketepatan makna dibanding kalimat asli (Bahasa Indonesia).",
  "grammarCorrection": "Koreksi tata bahasa/ejaan/pilihan kata (Bahasa Indonesia).",
  "naturalnessFeedback": "Penilaian apakah terjemahan terdengar alami dan sesuai konteks (Bahasa Indonesia).",
  "improvedVersion": "Terjemahan ideal paling alami dalam bahasa target.",
  "alternativePhrasing": "Satu alternatif ungkapan lain yang juga natural dalam bahasa target.",
  "keyTip": "Satu tips singkat yang mudah diingat untuk latihan berikutnya (Bahasa Indonesia)."
}`;

  try {
    const parsed = await runWritingJson({ input: prompt, timeoutMs: 8500 });
    if (parsed.improvedVersion) {
      return res.status(200).json({
        score: clampScore(parsed.score, 74),
        accuracyFeedback: parsed.accuracyFeedback || 'Makna utama sudah cukup tertangkap.',
        grammarCorrection: parsed.grammarCorrection || 'Struktur kalimat sudah cukup baik.',
        naturalnessFeedback: parsed.naturalnessFeedback || 'Pilihan kalimat sudah cukup natural.',
        improvedVersion: String(parsed.improvedVersion).trim(),
        alternativePhrasing: String(parsed.alternativePhrasing || sampleAnswer || '').trim(),
        keyTip: String(parsed.keyTip || 'Fokus pada makna utuh kalimat, bukan menerjemahkan kata demi kata.').trim(),
        usedFallback: false
      });
    }
  } catch (err) {
    console.warn('[Writing evaluate_translation fallback]:', err.message);
  }

  // Fallback rough similarity check
  const refWords = new Set(
    (sampleAnswer || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
  const userWords = userTranslation
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 2);
  let overlap = 0;
  for (const w of userWords) {
    if (refWords.has(w)) overlap++;
  }
  const ratio = refWords.size > 0 ? overlap / refWords.size : 0.6;
  const fallbackScore = Math.min(86, Math.max(52, Math.round(52 + ratio * 34)));

  return res.status(200).json({
    score: fallbackScore,
    accuracyFeedback: 'Evaluasi cepat otomatis aktif (koneksi AI sedang padat). Bandingkan langsung jawaban Anda dengan terjemahan referensi di bawah.',
    grammarCorrection: 'Perhatikan ketepatan tenses, kata depan (prepositions), dan susunan frasa.',
    naturalnessFeedback: 'Usahakan menerjemahkan makna secara utuh agar enak dibaca oleh penutur asli.',
    improvedVersion: sampleAnswer || userTranslation,
    alternativePhrasing: '',
    keyTip: 'Baca ulang hasil terjemahan Anda dengan suara pelan untuk mengecek keluwesannya.',
    usedFallback: true
  });
}

async function handleGenerateChallenge(body, res) {
  const difficulty = ['easy', 'medium', 'hard'].includes(body?.difficulty) ? body.difficulty : 'medium';
  const exclude = Array.isArray(body?.exclude) ? body.exclude.slice(0, 12) : [];

  const targetRange =
    difficulty === 'easy'
      ? '25-35 words'
      : difficulty === 'hard'
      ? '50-65 words'
      : '35-50 words';

  const categories = [
    'Email Kampus',
    'Opini Pendidikan',
    'Kolaborasi Global',
    'Refleksi Mengajar',
    'Ringkasan Seminar',
    'Percakapan Sehari-hari',
    'Ulasan Singkat',
    'Komunikasi Elegan'
  ];
  const chosenCat = String(body?.category || categories[Math.floor(Math.random() * categories.length)]).slice(0, 40);

  const prompt = `Create ONE fun, motivating, practical English writing mission for an Indonesian university lecturer (dosen).
Category: ${chosenCat}
Difficulty: ${difficulty} (targetWords around ${targetRange})
Do NOT repeat these titles: ${exclude.join(' | ') || 'none'}

The title, scenario, instruction, tone, and tip MUST be written in warm, engaging Bahasa Indonesia.
The 2 requiredKeywords MUST be useful, natural single English words (lowercase) that fit the mission naturally.
exampleStarter MUST be 6-10 words in English to spark confidence.

Return STRICTLY valid JSON:
{
  "title": "Judul misi yang menarik (Bahasa Indonesia)",
  "category": "${chosenCat}",
  "scenario": "Situasi nyata singkat yang relevan & menyenangkan (Bahasa Indonesia)",
  "instruction": "Instruksi spesifik apa yang harus ditulis dalam bahasa Inggris (Bahasa Indonesia)",
  "targetWords": 40,
  "requiredKeywords": ["word1", "word2"],
  "tone": "Contoh: Hangat & Profesional",
  "tip": "Tips singkat menulis dalam Bahasa Indonesia",
  "exampleStarter": "Short English opening phrase..."
}`;

  try {
    const parsed = await runWritingJson({ input: prompt, timeoutMs: 7500 });
    if (parsed.title && parsed.instruction && Array.isArray(parsed.requiredKeywords)) {
      const cleanKeywords = parsed.requiredKeywords
        .map((k) => String(k || '').toLowerCase().replace(/[^a-z-]/g, '').trim())
        .filter((k) => k.length >= 3)
        .slice(0, 3);
      return res.status(200).json({
        id: `ai-${Date.now()}`,
        title: String(parsed.title).trim(),
        category: String(parsed.category || chosenCat).trim(),
        difficulty,
        scenario: String(parsed.scenario || '').trim(),
        instruction: String(parsed.instruction).trim(),
        targetWords: Math.max(20, Math.min(90, Number(parsed.targetWords) || 40)),
        requiredKeywords: cleanKeywords.length > 0 ? cleanKeywords : ['however', 'learning'],
        tone: String(parsed.tone || 'Jelas & Natural').trim(),
        tip: String(parsed.tip || 'Fokus menyampaikan ide utama dengan kalimat singkat dan jelas.').trim(),
        exampleStarter: String(parsed.exampleStarter || '').trim(),
        usedFallback: false
      });
    }
  } catch (err) {
    console.warn('[Writing generate_challenge fallback]:', err.message);
  }

  const diffMatches = CHALLENGE_FALLBACKS.filter((c) => c.difficulty === difficulty);
  const pool = diffMatches.length > 0 ? diffMatches : CHALLENGE_FALLBACKS;
  const chosen = pickRandomExcluding(pool, exclude) || CHALLENGE_FALLBACKS[0];
  return res.status(200).json({
    ...chosen,
    usedFallback: true
  });
}

function getTargetWritingMeta(body) {
  const lang = normalizeLang(body?.lang);
  const dialect = normalizeDialect(body?.dialect);
  const dialectInfo = getDialectInfo(dialect);
  const targetLabel =
    lang === 'zh'
      ? 'Mandarin Chinese (普通话, Hanzi + Pinyin bernada)'
      : lang === 'ar'
        ? `Arab Suqiyyah dialek ${dialectInfo.label}`
        : 'English';
  return { lang, dialect, dialectInfo, targetLabel };
}

async function handleMultilangWriting(mode, body, res) {
  const { lang, dialect, dialectInfo, targetLabel } = getTargetWritingMeta(body);
  const isZh = lang === 'zh';

  if (mode === 'generate_translation') {
    const direction = body?.direction === 'en_to_id' ? 'en_to_id' : 'id_to_en';
    const difficulty = ['easy', 'medium', 'hard'].includes(body?.difficulty) ? body.difficulty : 'medium';
    const dirDesc =
      direction === 'id_to_en'
        ? `sourceText dalam Bahasa Indonesia, sampleAnswer dalam ${targetLabel} (${isZh ? 'Hanzi + Pinyin' : 'tulisan Arab + transliterasi Latin'})`
        : `sourceText dalam ${targetLabel}, sampleAnswer dalam Bahasa Indonesia natural`;
    const prompt = `Buatkan 1 soal latihan terjemahan untuk pelajar Indonesia yang belajar ${targetLabel}.
${isZh ? '' : dialectInfo.promptGuide}
Arah: ${dirDesc}
Kesulitan: ${difficulty}

Jawab HANYA JSON valid:
{
  "topic": "label topik 2-3 kata",
  "sourceText": "kalimat yang harus diterjemahkan",
  "contextHint": "petunjuk tata bahasa/kosakata singkat dalam Bahasa Indonesia",
  "keyVocab": [
    { "word": "kata kunci ${isZh ? 'Hanzi (Pinyin)' : 'Arab (transliterasi)'}", "meaning": "arti Bahasa Indonesia" }
  ],
  "sampleAnswer": "contoh terjemahan natural"
}`;
    try {
      const parsed = await runWritingJson({ input: prompt, timeoutMs: 8500 });
      if (parsed.sourceText && parsed.sampleAnswer) {
        return res.status(200).json({
          lang,
          dialect: isZh ? undefined : dialect,
          direction,
          difficulty,
          topic: String(parsed.topic || 'Latihan Harian'),
          sourceText: String(parsed.sourceText).trim(),
          contextHint: String(parsed.contextHint || '').trim(),
          keyVocab: Array.isArray(parsed.keyVocab) ? parsed.keyVocab.slice(0, 4) : [],
          sampleAnswer: String(parsed.sampleAnswer).trim(),
          usedFallback: false
        });
      }
    } catch (err) {
      console.warn('[Writing Multilang Translation Fallback]:', err?.message || err);
    }
    const fbSource = direction === 'id_to_en'
      ? 'Saya mau membeli buah segar dan minum teh hangat di pasar pagi hari ini.'
      : isZh
        ? '我今天想去早市买新鲜的水果。 (Wǒ jīntiān xiǎng qù zǎoshì mǎi xīnxiān de shuǐguǒ.)'
        : dialect === 'egypt'
          ? 'أنا عايز أشتري فاكهة طازة وأشرب شاي سخن النهارده.'
          : dialect === 'saudi'
            ? 'أنا أبغى أشتري فواكه طازجة وأشرب شاي حار اليوم.'
            : 'أنا اشتي أشتري فواكه طازجة وأشرب شاي حار ذلحين.';
    const fbAnswer = direction === 'id_to_en'
      ? (isZh
        ? '我今天想去早市买新鲜的水果，再喝一杯热茶。 (Wǒ jīntiān xiǎng qù zǎoshì mǎi xīnxiān de shuǐguǒ, zài hē yì bēi rè chá.)'
        : dialect === 'egypt'
          ? 'أنا عايز أشتري فاكهة طازة وأشرب كوباية شاي سخن النهارده. (Ana ayez ashtiri fakha taza wi ashrab kubbayet shay sukhn in-naharda.)'
          : dialect === 'saudi'
            ? 'أبغى أشتري فواكه طازجة وأشرب كاسة شاي حار اليوم. (Abgha ashtiri fawakih tazija wi ashrab kasat shay har al-yawm.)'
            : 'اشتي أشتري فواكه طازجة وأشرب كاس شاي حار ذلحين. (Ashti ashtiri fawakih tazija wi ashrab kas shay har dhalhin.)')
      : 'Saya hari ini mau membeli buah segar dan minum teh hangat.';
    return res.status(200).json({
      lang,
      dialect: isZh ? undefined : dialect,
      direction,
      difficulty,
      topic: 'Belanja & Kuliner',
      sourceText: fbSource,
      contextHint: isZh ? 'Gunakan 想 (xiǎng) atau 要 (yào) untuk menyatakan keinginan.' : `Gunakan kata "mau" khas ${dialectInfo.shortLabel}.`,
      keyVocab: isZh
        ? [{ word: '想 (xiǎng)', meaning: 'ingin' }, { word: '新鲜 (xīnxiān)', meaning: 'segar' }]
        : [{ word: dialect === 'egypt' ? 'عايز (ayez)' : dialect === 'saudi' ? 'أبغى (abgha)' : 'اشتي (ashti)', meaning: 'mau / ingin' }],
      sampleAnswer: fbAnswer,
      usedFallback: true
    });
  }

  if (mode === 'evaluate_translation') {
    const sourceText = String(body?.sourceText || '').trim().slice(0, 800);
    const userTranslation = String(body?.userTranslation || '').trim().slice(0, 1200);
    const sampleAnswer = String(body?.sampleAnswer || '').trim().slice(0, 1000);
    if (!sourceText || !userTranslation) {
      return res.status(400).json({ error: 'Kalimat sumber dan hasil terjemahan wajib diisi.' });
    }
    const prompt = `Nilai hasil terjemahan siswa Indonesia untuk bahasa ${targetLabel}.
${isZh ? 'Terima Hanzi maupun Pinyin yang benar.' : 'Terima tulisan Arab maupun Arabizi/transliterasi Latin yang akurat.'}
SUMBER: "${sourceText}"
TERJEMAHAN SISWA: "${userTranslation}"
REFERENSI: "${sampleAnswer || 'N/A'}"

Seluruh penjelasan WAJIB dalam Bahasa Indonesia. Jawab HANYA JSON:
{
  "score": 84,
  "accuracyFeedback": "...",
  "grammarCorrection": "...",
  "naturalnessFeedback": "...",
  "improvedVersion": "versi ideal (+ ${isZh ? 'Pinyin' : 'transliterasi Latin'})",
  "alternativePhrasing": "alternatif lain",
  "keyTip": "tips singkat"
}`;
    try {
      const parsed = await runWritingJson({ input: prompt, timeoutMs: 8500 });
      if (parsed.improvedVersion) {
        return res.status(200).json({
          score: clampScore(parsed.score, 76),
          accuracyFeedback: parsed.accuracyFeedback || 'Makna utama sudah tertangkap.',
          grammarCorrection: parsed.grammarCorrection || 'Struktur sudah cukup baik.',
          naturalnessFeedback: parsed.naturalnessFeedback || 'Pilihan kata cukup natural.',
          improvedVersion: String(parsed.improvedVersion).trim(),
          alternativePhrasing: String(parsed.alternativePhrasing || '').trim(),
          keyTip: String(parsed.keyTip || 'Latih pengucapan dan pola kalimatnya bersama-sama.').trim(),
          usedFallback: false
        });
      }
    } catch (err) {
      console.warn('[Writing Multilang Eval Translation Fallback]:', err?.message || err);
    }
    return res.status(200).json({
      score: 76,
      accuracyFeedback: 'Terjemahanmu sudah tercatat. Bandingkan langsung dengan contoh referensi di bawah.',
      grammarCorrection: isZh ? 'Periksa urutan Subjek + Waktu + Kata Kerja + Objek.' : `Pastikan kosakata sesuai dialek ${dialectInfo.shortLabel}.`,
      naturalnessFeedback: 'Teruskan latihan menerjemahkan secara utuh.',
      improvedVersion: sampleAnswer || userTranslation,
      alternativePhrasing: '',
      keyTip: 'Bandingkan dengan padanan Inggrisnya juga agar makin cepat hafal.',
      usedFallback: true
    });
  }

  if (mode === 'generate_challenge') {
    const difficulty = ['easy', 'medium', 'hard'].includes(body?.difficulty) ? body.difficulty : 'medium';
    const prompt = `Buatkan 1 misi menulis praktis untuk pelajar Indonesia dalam bahasa ${targetLabel}.
${isZh ? '' : dialectInfo.promptGuide}
Level: ${difficulty}.
Jawab HANYA JSON valid:
{
  "title": "Judul misi Bahasa Indonesia",
  "category": "Percakapan Harian",
  "scenario": "Situasi singkat (Bahasa Indonesia)",
  "instruction": "Instruksi menulis (Bahasa Indonesia)",
  "targetWords": ${isZh ? 25 : 20},
  "requiredKeywords": ["kata1", "kata2"],
  "tone": "Ramah & Natural",
  "tip": "Tips singkat Bahasa Indonesia",
  "exampleStarter": "kalimat pembuka singkat dalam ${targetLabel}"
}`;
    try {
      const parsed = await runWritingJson({ input: prompt, timeoutMs: 8500 });
      if (parsed.title && parsed.instruction) {
        return res.status(200).json({
          id: `ml-${lang}-${Date.now()}`,
          lang,
          dialect: isZh ? undefined : dialect,
          difficulty,
          title: String(parsed.title).trim(),
          category: String(parsed.category || 'Percakapan Harian').trim(),
          scenario: String(parsed.scenario || '').trim(),
          instruction: String(parsed.instruction).trim(),
          targetWords: Math.max(10, Number(parsed.targetWords) || 20),
          requiredKeywords: Array.isArray(parsed.requiredKeywords) ? parsed.requiredKeywords.slice(0, 3) : [],
          tone: String(parsed.tone || 'Ramah & Natural').trim(),
          tip: String(parsed.tip || '').trim(),
          exampleStarter: String(parsed.exampleStarter || '').trim(),
          usedFallback: false
        });
      }
    } catch (err) {
      console.warn('[Writing Multilang Challenge Fallback]:', err?.message || err);
    }
    return res.status(200).json({
      id: `ml-fb-${lang}-${dialect}`,
      lang,
      dialect: isZh ? undefined : dialect,
      difficulty,
      title: isZh ? 'Memesan Minuman & Menyapa Penjual' : `Ngobrol Santai di Pasar (${dialectInfo.shortLabel})`,
      category: 'Percakapan Harian',
      scenario: isZh ? 'Kamu sedang di kedai kopi di Shanghai dan ingin memesan minuman hangat.' : `Kamu sedang belanja buah di pasar menggunakan dialek ${dialectInfo.label}.`,
      instruction: isZh ? 'Tulis 2-3 kalimat pendek dalam Mandarin (boleh Hanzi atau Pinyin).' : `Tulis 2-3 kalimat singkat dalam dialek ${dialectInfo.shortLabel} (boleh Arab atau transliterasi Latin).`,
      targetWords: 20,
      requiredKeywords: isZh ? ['你好', '想'] : dialect === 'egypt' ? ['عايز', 'بكام'] : dialect === 'saudi' ? ['أبغى', 'بكم'] : ['اشتي', 'كم'],
      tone: 'Ramah & Sopan',
      tip: isZh ? 'Awali dengan 你好 dan tutup dengan 谢谢!' : 'Sapa dulu dengan salam hangat sebelum menanyakan harga.',
      exampleStarter: isZh ? '你好！我想买一杯热茶...' : dialect === 'egypt' ? 'السلام عليكم، لو سمحت عايز...' : dialect === 'saudi' ? 'السلام عليكم، لو سمحت أبغى...' : 'السلام عليكم، لو سمحت اشتي...',
      usedFallback: true
    });
  }

  // evaluate_essay
  const text = String(body?.text || '').trim().slice(0, 3500);
  if (!text) return res.status(400).json({ error: 'Teks tulisan tidak boleh kosong.' });
  const writingTopic = String(body?.prompt || 'General Writing').trim().slice(0, 600);
  const lengthCount = isZh ? text.replace(/\s+/g, '').length : countWords(text);
  const prompt = `Nilai tulisan pelajar Indonesia berikut dalam bahasa ${targetLabel}.
${isZh ? 'Terima Hanzi maupun Pinyin.' : 'Terima tulisan Arab maupun transliterasi Latin/Arabizi.'}
TOPIK: "${writingTopic}"
TULISAN SISWA: "${text}"

Seluruh penjelasan WAJIB Bahasa Indonesia. Jawab HANYA JSON valid:
{
  "score": 82,
  "grammarCorrection": "koreksi struktur kalimat (Bahasa Indonesia)",
  "vocabCorrection": "saran kosakata lebih natural (Bahasa Indonesia)",
  "naturalExpression": "saran agar terdengar seperti penutur asli (Bahasa Indonesia)",
  "challengeFeedback": "evaluasi pencapaian topik (Bahasa Indonesia)",
  "improvedVersion": "versi lebih natural dalam ${targetLabel} (+ ${isZh ? 'Pinyin' : 'transliterasi Latin'})",
  "indonesianTranslation": "terjemahan Bahasa Indonesia dari improvedVersion"
}`;
  try {
    const parsed = await runWritingJson({ input: prompt, timeoutMs: 9000 });
    if (parsed.improvedVersion) {
      const score = clampScore(parsed.score, 76);
      return res.status(200).json({
        score,
        grammarCorrection: parsed.grammarCorrection || 'Struktur kalimat sudah cukup baik.',
        vocabCorrection: parsed.vocabCorrection || 'Kosakata sudah relevan.',
        naturalExpression: parsed.naturalExpression || 'Alur kalimat cukup alami.',
        challengeFeedback: parsed.challengeFeedback || 'Bagus! Pesan utamamu tersampaikan.',
        improvedVersion: String(parsed.improvedVersion).trim(),
        indonesianTranslation: String(parsed.indonesianTranslation || '').trim(),
        challengePassed: score >= 75,
        keywordHits: [],
        wordCount: lengthCount,
        usedFallback: false
      });
    }
  } catch (err) {
    console.warn('[Writing Multilang Eval Fallback]:', err?.message || err);
  }
  return res.status(200).json({
    score: 76,
    grammarCorrection: 'Tulisanmu tercatat dengan baik. Perhatikan urutan kalimat dan partikel penting.',
    vocabCorrection: 'Coba tambahkan kata sapaan dan penanda waktu yang natural.',
    naturalExpression: 'Latih membaca ulang tulisanmu dengan lantang agar terasa lebih luwes.',
    challengeFeedback: 'Misi tercatat — teruskan latihan rutin harian!',
    improvedVersion: text,
    indonesianTranslation: `(Mode evaluasi cepat aktif — teks tersimpan: "${text.slice(0, 160)}")`,
    challengePassed: true,
    keywordHits: [],
    wordCount: lengthCount,
    usedFallback: true
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak diizinkan.' });

  const body = req.body || {};
  const mode = String(body.mode || 'evaluate_essay').trim();
  const reqLang = normalizeLang(body.lang || req.query?.lang);

  try {
    if (reqLang !== 'en') {
      return await handleMultilangWriting(mode, body, res);
    }
    if (mode === 'generate_translation') {
      return await handleGenerateTranslation(body, res);
    }
    if (mode === 'evaluate_translation') {
      return await handleEvaluateTranslation(body, res);
    }
    if (mode === 'generate_challenge') {
      return await handleGenerateChallenge(body, res);
    }
    return await handleEvaluateEssay(body, res);
  } catch (err) {
    console.error('[Writing Handler Error]:', err);
    return res.status(500).json({ error: err?.message || 'Terjadi gangguan pada layanan Writing AI.' });
  }
}
