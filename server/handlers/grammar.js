import { getJakartaDateKey, balanceQuizItems } from '../dailyLessonLock.js';
import { generateTextWithGemini, extractJsonFromText } from '../gemini.js';

export const GRAMMAR_LEVEL_META = {
  dasar: {
    id: 'dasar',
    label: 'Dasar (A1–A2)',
    shortLabel: 'Dasar',
    icon: '🌱',
    cefr: 'A1–A2',
    audience: 'an Indonesian adult learner rebuilding strong, clear everyday English foundations',
    styleGuide: 'Use VERY clear, simple, friendly Bahasa Indonesia explanations and short everyday English sentences (daily routines, campus basics, travel, family, simple emails). Avoid heavy linguistics jargon.'
  },
  menengah: {
    id: 'menengah',
    label: 'Menengah (B1–B2)',
    shortLabel: 'Menengah',
    icon: '📘',
    cefr: 'B1–B2',
    audience: 'an Indonesian university lecturer practicing natural workplace, seminar, and everyday English communication',
    styleGuide: 'Use clear Bahasa Indonesia explanations with practical campus, conversation, and writing examples. Include realistic intermediate grammar traps (tense contrast, prepositions, active vs passive, gerund vs infinitive).'
  },
  lanjut: {
    id: 'lanjut',
    label: 'Lanjut (C1)',
    shortLabel: 'Lanjut',
    icon: '🔥',
    cefr: 'C1',
    audience: 'an Indonesian university lecturer mastering polished academic, conference, and journal-grade English',
    styleGuide: 'Provide rigorous Bahasa Indonesia explanations covering nuance, register, and subtle structural exceptions with sharp academic/formal C1 traps (minimal pairs, inversion, subjunctive, clefts).'
  }
};

export function normalizeGrammarLevel(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'menengah';
  if (/(dasar|beginner|basic|pemula|^a1|^a2)/.test(s)) return 'dasar';
  if (/(lanjut|advanced|mahir|tinggi|^c1|^c2)/.test(s)) return 'lanjut';
  return 'menengah';
}

const GRAMMAR_THEMES_BY_LEVEL = {
  dasar: [
    'Simple Present Tense (Kebiasaan & Fakta Sehari-hari)',
    'Simple Past Tense (Kegiatan Lampau: V2 & did)',
    'Present Continuous Tense (Sedang Berlangsung: am/is/are + V-ing)',
    'Simple Future (will vs be going to)',
    'Articles Dasar (a, an, the, dan tanpa artikel)',
    'Pronouns & Possessives (I/me/my/mine)',
    'There Is / There Are & Kata Benda Jamak',
    'Prepositions of Time & Place (in, on, at)',
    'Basic Modal Verbs (can, could, must, should)',
    'Comparative & Superlative Dasar (bigger, more useful)',
    'Yes/No Questions & Wh- Questions (do/does/did)',
    'Countable vs Uncountable (much, many, some, any)',
    'Adverbs of Frequency (always, usually, sometimes, never)',
    'Basic Conjunctions (and, but, because, so)',
    'Basic Subject-Verb Agreement (is/are, has/have)'
  ],
  menengah: [
    'Present Perfect vs Simple Past',
    'Passive Voice (Kalimat Aktif ke Pasif)',
    'First & Second Conditionals (If Clauses)',
    'Past Continuous vs Past Simple (when / while)',
    'Gerunds vs Infinitives (V-ing vs to + V1)',
    'Relative Clauses (who, which, that, where)',
    'Modal Verbs of Advice, Obligation & Possibility',
    'Reported Speech Basics (Indirect Statements)',
    'Past Perfect Tense (had + V3)',
    'Used To vs Be Used To vs Get Used To',
    'Linking Words of Contrast & Reason (although, despite, because of)',
    'Indirect Questions & Polite Requests',
    'Tag Questions in Everyday English',
    'Quantifiers (few, a few, little, a little, enough, too)',
    'Present Perfect Continuous (has/have been + V-ing)'
  ],
  lanjut: [
    'Inversion after Negative Adverbials',
    'Mixed Conditionals & Alternatives to "If"',
    'The Subjunctive Mood & Unreal Past',
    'Cleft Sentences for Emphasis (It is... / What...)',
    'Participle Clauses for Concession and Time',
    'Causative Passive & Impersonal Passive',
    'Gerunds vs Infinitives with Meaning Change',
    'Relative Clauses with Prepositions',
    'Modal Verbs of Deduction & Speculation in the Past',
    'Reported Speech with Advanced Reporting Verbs',
    'Dependent Prepositions & Complex Academic Phrases',
    'Subject-Verb Agreement Exceptions',
    'Emphatic Structures & Fronting',
    'Grammatical Ellipsis & Substitution',
    'Advanced Article Usage & Abstract Nouns'
  ]
};

const GRAMMAR_SCHEMA = {
  type: 'object',
  properties: {
    topic: { type: 'string' },
    explanation: { type: 'string' },
    formula: { type: 'string' },
    examples: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          en: { type: 'string' },
          id: { type: 'string' }
        },
        required: ['en', 'id']
      }
    },
    usageNotes: { type: 'string' },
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
  required: ['topic', 'explanation', 'formula', 'examples', 'usageNotes', 'quizzes']
};

function getFallbackForLevel(level, todayKey) {
  if (level === 'dasar') {
    return {
      level: 'dasar',
      levelLabel: GRAMMAR_LEVEL_META.dasar.label,
      topic: 'Simple Present Tense (Kebiasaan & Fakta Sehari-hari)',
      explanation: 'Simple Present Tense dipakai untuk menyatakan kebiasaan rutin, jadwal tetap, dan fakta umum. Kata kuncinya sederhana: subjek tunggal (he, she, it) menambahkan -s/-es pada kata kerja positif, sedangkan kalimat negatif dan tanya memakai do/does dan kata kerja kembali ke bentuk dasar (V1).',
      formula: '(+) S + V1(s/es)  |  (-) S + do/does + not + V1  |  (?) Do/Does + S + V1?',
      examples: [
        { en: 'I teach two English classes every Monday.', id: 'Saya mengajar dua kelas bahasa Inggris setiap hari Senin.' },
        { en: 'She arrives at campus before 8 a.m.', id: 'Dia tiba di kampus sebelum jam 8 pagi.' },
        { en: 'They do not drink coffee at night.', id: 'Mereka tidak minum kopi pada malam hari.' }
      ],
      usageNotes: 'Kesalahan yang paling sering terjadi: menulis "She don\'t" (seharusnya "She doesn\'t") atau tetap menambah -s setelah "does" (salah: "Does he teaches?", benar: "Does he teach?").',
      quizzes: balanceQuizItems([
        { question: 'My colleague _____ to campus by motorcycle every morning.', options: ['goes', 'go', 'going', 'is go'], answer: 'goes', explanation: 'Subjek tunggal "My colleague" (he/she) memerlukan tambahan -es pada "go" menjadi "goes".' },
        { question: 'Students _____ usually study in the library on Sundays.', options: ["don't", "doesn't", "isn't", "not"], answer: "don't", explanation: 'Subjek jamak "Students" memakai auxiliary negatif "don\'t", bukan "doesn\'t".' },
        { question: '_____ your brother work in Jakarta?', options: ['Does', 'Do', 'Is', 'Are'], answer: 'Does', explanation: 'Untuk kalimat tanya dengan kata kerja utama "work" dan subjek tunggal "your brother", gunakan "Does".' },
        { question: 'The sun _____ in the east every day.', options: ['rises', 'rise', 'rising', 'is rise'], answer: 'rises', explanation: 'Fakta umum memakai Simple Present. Subjek tunggal "The sun" membutuhkan "rises".' },
        { question: 'She _____ not like very spicy food.', options: ['does', 'do', 'is', 'has'], answer: 'does', explanation: 'Kalimat negatif verbal untuk subjek "she" memakai "does not + V1 (like)".' },
        { question: 'We _____ breakfast together at seven o\'clock.', options: ['have', 'has', 'having', 'are have'], answer: 'have', explanation: 'Subjek "we" selalu berpasangan dengan "have", bukan "has".' },
        { question: 'Does Budi _____ English at home?', options: ['practice', 'practices', 'practiced', 'practicing'], answer: 'practice', explanation: 'Setelah "Does", kata kerja selalu kembali ke bentuk dasar (V1) tanpa -s.' },
        { question: 'I _____ always tired after a three-hour meeting.', options: ['am', 'is', 'are', 'do'], answer: 'am', explanation: 'Kata sifat "tired" tidak memiliki verb, sehingga subjek "I" memerlukan to be "am".' },
        { question: 'Our department _____ a seminar every semester.', options: ['holds', 'hold', 'holding', 'is hold'], answer: 'holds', explanation: '"Our department" dianggap subjek tunggal sehingga kata kerja menjadi "holds".' },
        { question: '_____ they live near the university?', options: ['Do', 'Does', 'Are', 'Is'], answer: 'Do', explanation: 'Subjek "they" dengan kata kerja "live" memakai kata tanya bantu "Do".' },
        { question: 'He never _____ late to morning lectures.', options: ['comes', 'come', 'coming', 'do come'], answer: 'comes', explanation: '"Never" tidak menghilangkan aturan -s/-es untuk subjek tunggal "he".' },
        { question: 'Water _____ at 100 degrees Celsius.', options: ['boils', 'boil', 'boiling', 'is boil'], answer: 'boils', explanation: 'Fakta ilmiah memakai Simple Present dengan subjek tak terhitung/tunggal "water" -> "boils".' },
        { question: 'My parents _____ in Surabaya.', options: ['live', 'lives', 'living', 'are live'], answer: 'live', explanation: '"My parents" jamak (lebih dari satu orang), sehingga kata kerjanya "live" tanpa -s.' },
        { question: 'Choose the correct sentence:', options: ["She doesn't eat meat.", "She don't eat meat.", "She doesn't eats meat.", "She not eats meat."], answer: "She doesn't eat meat.", explanation: 'Bentuk benar: She + doesn\'t + V1 (eat tanpa -s).' },
        { question: 'The library _____ at 8 a.m. every weekday.', options: ['opens', 'open', 'opening', 'do open'], answer: 'opens', explanation: 'Jadwal rutin dengan subjek tunggal "The library" memakai "opens".' },
        { question: 'What time _____ your class start?', options: ['does', 'do', 'is', 'are'], answer: 'does', explanation: 'Kata kerja utama "start" + subjek tunggal "your class" memakai "does".' },
        { question: 'Children _____ to play outside in the afternoon.', options: ['love', 'loves', 'loving', 'is love'], answer: 'love', explanation: '"Children" adalah bentuk jamak tidak beraturan dari "child", maka gunakan "love".' },
        { question: 'Rina _____ her email every evening.', options: ['checks', 'check', 'checking', 'is check'], answer: 'checks', explanation: 'Subjek tunggal "Rina" + kebiasaan rutin -> "checks".' },
        { question: 'I _____ understand this question yet.', options: ["don't", "doesn't", "am not", "not"], answer: "don't", explanation: 'Subjek "I" dalam kalimat negatif verbal selalu memakai "don\'t + V1".' },
        { question: 'Choose the sentence with NO grammar mistake:', options: ['He washes his car every Sunday.', 'He wash his car every Sunday.', 'He washs his car every Sunday.', 'He does washes his car every Sunday.'], answer: 'He washes his car every Sunday.', explanation: 'Kata kerja berakhiran -sh ditambah -es untuk subjek tunggal "he" -> "washes".' }
      ], `${todayKey}:grammar:dasar`),
      source: 'fallback'
    };
  }

  if (level === 'menengah') {
    return {
      level: 'menengah',
      levelLabel: GRAMMAR_LEVEL_META.menengah.label,
      topic: 'Present Perfect vs Simple Past',
      explanation: 'Simple Past (V2) dipakai untuk kejadian yang waktunya sudah selesai dan jelas di masa lampau (yesterday, last week, in 2020). Present Perfect (have/has + V3) dipakai saat waktu pastinya tidak disebut atau hasilnya masih berdampak sampai sekarang (already, yet, just, since, for).',
      formula: 'Simple Past: S + V2  |  Present Perfect: S + have/has + V3',
      examples: [
        { en: 'I submitted the journal article yesterday.', id: 'Saya mengirim artikel jurnal itu kemarin. (waktu selesai jelas)' },
        { en: 'I have already submitted the journal article.', id: 'Saya sudah mengirim artikel jurnal itu. (hasilnya relevan sekarang)' },
        { en: 'She has taught at this university since 2018.', id: 'Dia sudah mengajar di universitas ini sejak 2018. (masih berlangsung)' }
      ],
      usageNotes: 'Hindari memasangkan Present Perfect dengan keterangan waktu lampau yang sudah selesai seperti "yesterday" atau "last year" (salah: "I have visited Bali last year", benar: "I visited Bali last year").',
      quizzes: balanceQuizItems([
        { question: 'I _____ my research proposal last Friday.', options: ['submitted', 'have submitted', 'had submit', 'am submitted'], answer: 'submitted', explanation: '"Last Friday" adalah waktu lampau yang sudah selesai, sehingga wajib memakai Simple Past "submitted".' },
        { question: 'Dr. Hasan _____ at this campus for ten years, and he still loves it.', options: ['has taught', 'taught', 'teaches', 'had taught'], answer: 'has taught', explanation: 'Tindakan dimulai di masa lalu dan masih berlangsung hingga sekarang ("still loves it") -> Present Perfect "has taught".' },
        { question: 'Have you _____ the final exam papers yet?', options: ['graded', 'grade', 'grading', 'grades'], answer: 'graded', explanation: 'Setelah "Have + subject", kata kerja harus berbentuk V3 (past participle): "graded".' },
        { question: 'They _____ the new curriculum two months ago.', options: ['launched', 'have launched', 'launch', 'have been launched'], answer: 'launched', explanation: 'Kata kunci "two months ago" selalu membutuhkan Simple Past "launched".' },
        { question: 'I _____ three cups of coffee so far today.', options: ['have drunk', 'drank', 'have drank', 'drink'], answer: 'have drunk', explanation: '"So far today" masih dalam rentang waktu sekarang -> Present Perfect "have drunk" (bukan "drank").' },
        { question: 'She _____ to Singapore in 2022 for an international conference.', options: ['went', 'has gone', 'have gone', 'gone'], answer: 'went', explanation: 'Tahun spesifik yang sudah lewat ("in 2022") memakai Simple Past "went".' },
        { question: 'We _____ any reply from the journal editor since Monday.', options: ["haven't received", "didn't receive", "don't receive", "hasn't received"], answer: "haven't received", explanation: '"Since Monday" menghubungkan masa lalu ke sekarang, jadi gunakan "haven\'t received".' },
        { question: 'My students _____ just finished their group presentation.', options: ['have', 'did', 'are', 'had been'], answer: 'have', explanation: '"Just + V3 (finished)" menandakan kejadian baru saja selesai -> Present Perfect "have".' },
        { question: 'When _____ you complete your doctoral degree?', options: ['did', 'have', 'were', 'had'], answer: 'did', explanation: 'Pertanyaan dengan "When" menanyakan titik waktu spesifik lampau -> gunakan "did + S + V1".' },
        { question: 'Choose the ONLY grammatically correct sentence:', options: ['I saw her yesterday afternoon.', 'I have seen her yesterday afternoon.', 'I have saw her yesterday afternoon.', 'I seen her yesterday afternoon.'], answer: 'I saw her yesterday afternoon.', explanation: '"Yesterday afternoon" wajib berpasangan dengan Simple Past "saw".' },
        { question: 'He _____ his laptop key, so he cannot open his presentation file right now.', options: ['has lost', 'lost', 'loses', 'was losing'], answer: 'has lost', explanation: 'Dampak langsung di masa kini ("cannot open right now") menunjukkan Present Perfect "has lost".' },
        { question: 'I have lived in Yogyakarta _____ 2019.', options: ['since', 'for', 'ago', 'from'], answer: 'since', explanation: '"Since" diikuti titik awal waktu (2019), sedangkan "for" diikuti durasi (five years).' },
        { question: 'We have discussed this policy _____ two hours.', options: ['for', 'since', 'ago', 'during'], answer: 'for', explanation: '"Two hours" adalah durasi waktu, sehingga pasangan tepatnya adalah "for".' },
        { question: 'She _____ never read a novel in English before.', options: ['has', 'did', 'is', 'was'], answer: 'has', explanation: 'Pengalaman hidup dengan "never + V3 (read)" memakai "has" untuk subjek "she".' },
        { question: 'The meeting _____ already started when I walked in? Wait — look at the tense: "Look, the meeting _____ already started!"', options: ['has', 'did', 'was', 'is'], answer: 'has', explanation: '"Look!" menunjukkan kondisi saat ini, sehingga tepat memakai "has already started".' },
        { question: 'Did you _____ the seminar notes to the group chat?', options: ['send', 'sent', 'sended', 'sending'], answer: 'send', explanation: 'Setelah "Did", kata kerja selalu kembali ke V1 dasar: "send".' },
        { question: 'How long _____ you known Professor Hadi?', options: ['have', 'did', 'are', 'do'], answer: 'have', explanation: '"How long" dengan V3 "known" menanyakan durasi sampai sekarang -> "have".' },
        { question: 'Last semester, our class _____ three case studies.', options: ['analyzed', 'has analyzed', 'have analyzed', 'analyzes'], answer: 'analyzed', explanation: '"Last semester" adalah periode lampau yang sudah selesai -> Simple Past "analyzed".' },
        { question: 'She _____ two books already, and she is writing a third.', options: ['has written', 'wrote', 'has wrote', 'writes'], answer: 'has written', explanation: 'Karya yang masih terus berlanjut hingga kini memakai "has written" (V3 dari write).' },
        { question: 'Choose the sentence with NO grammar mistake:', options: ['Have you ever attended a workshop abroad?', 'Did you ever attended a workshop abroad?', 'Have you ever attend a workshop abroad?', 'Have you attended a workshop abroad last year?'], answer: 'Have you ever attended a workshop abroad?', explanation: 'Pengalaman hidup memakai "Have + S + ever + V3 (attended)" tanpa waktu lampau spesifik.' }
      ], `${todayKey}:grammar:menengah`),
      source: 'fallback'
    };
  }

  return {
    level: 'lanjut',
    levelLabel: GRAMMAR_LEVEL_META.lanjut.label,
    topic: 'Inversion after Negative Adverbials',
    explanation: 'PENGGUNAAN INVERSION: Pembalikan posisi subjek dan auxiliary verb (kata kerja bantu) yang dilakukan ketika kalimat diawali oleh kata keterangan bernada negatif atau terbatas untuk penekanan gaya formal/akademik.',
    formula: 'Negative Adverb + Auxiliary Verb (do/does/did/have/had/should/is) + Subject + Main Verb',
    examples: [
      { en: 'Not only did he finish the report, but he also presented it.', id: 'Dia tidak hanya menyelesaikan laporan, tetapi juga mempresentasikannya.' },
      { en: 'Rarely have I seen such a dedicated student.', id: 'Jarang sekali saya melihat mahasiswa yang sededikasi itu.' },
      { en: 'Under no circumstances should you leave the door unlocked.', id: 'Dalam kondisi bagaimanapun Anda tidak boleh membiarkan pintu tidak terkunci.' }
    ],
    usageNotes: 'Ingat! Setelah adverb negatif, pola kalimat berubah seperti bentuk kalimat tanya (auxiliary ditaruh sebelum subjek), dan kata kerja utamanya tetap dasar (bukan V2 setelah "did").',
    quizzes: balanceQuizItems([
      { question: 'Hardly _____ the house when it started to rain heavily.', options: ['had I left', 'I had left', 'did I left', 'I left'], answer: 'had I left', explanation: 'Inversi past perfect memakai "had + S + V3". "Did I left" salah karena setelah "did" harus V1.' },
      { question: 'Seldom _____ such an inspiring speech.', options: ['do we hear', 'we hear', 'we do hear', 'did we heard'], answer: 'do we hear', explanation: '"Seldom" di awal kalimat mewajibkan auxiliary "do" sebelum subjek "we".' },
      { question: 'Never _____ such a confusing research methodology before.', options: ['have I encountered', 'I have encountered', 'did I encountered', 'had I encounter'], answer: 'have I encountered', explanation: '"Never ... before" memakai present perfect inversion "have I encountered".' },
      { question: 'Not only _____ late, but he also forgot the presentation slides.', options: ['did he arrive', 'he arrived', 'did he arrived', 'he did arrive'], answer: 'did he arrive', explanation: 'Setelah "Not only" di awal klausa: did + subjek + V1 ("arrive").' },
      { question: 'Under no circumstances _____ students share their exam passwords.', options: ['should', 'students should', 'do should', "mustn't"], answer: 'should', explanation: 'Modal "should" ditaruh sebelum subjek. Jangan gunakan "mustn\'t" karena "under no circumstances" sudah negatif.' },
      { question: 'Little _____ that his small article would change the entire field.', options: ['did he realize', 'he realized', 'did he realized', 'he did realize'], answer: 'did he realize', explanation: '"Little" bermakna negatif ("tidak menyangka"), maka diinversi menjadi "did he realize".' },
      { question: 'No sooner _____ the lecture than the microphone stopped working.', options: ['had she begun', 'she had begun', 'did she begun', 'had she began'], answer: 'had she begun', explanation: '"No sooner ... than" memakai "had + S + V3 (begun)", bukan "began".' },
      { question: 'Only after reading the full journal _____ the contradiction.', options: ['did I notice', 'I noticed', 'I did notice', 'did I noticed'], answer: 'did I notice', explanation: 'Inversi terjadi pada klausa utama ("did I notice"), bukan setelah "only after".' },
      { question: 'Rarely _____ students question the assumptions in their textbook.', options: ['do', 'are', 'does', 'have'], answer: 'do', explanation: 'Subjek jamak "students" + verb dasar "question" membutuhkan auxiliary "do".' },
      { question: 'At no time _____ permission to record the confidential meeting.', options: ['was he given', 'he was given', 'did he given', 'was given he'], answer: 'was he given', explanation: 'Kalimat pasif dengan inversi menempatkan "was" tepat sebelum subjek "he".' },
      { question: 'Scarcely _____ asleep when the morning alarm rang.', options: ['had he fallen', 'he had fallen', 'did he fell', 'had he fell'], answer: 'had he fallen', explanation: '"Scarcely ... when" memakai "had + S + V3 (fallen)".' },
      { question: 'Not until the deadline passed _____ the missing appendix.', options: ['did they submit', 'they submitted', 'did they submitted', 'they did submit'], answer: 'did they submit', explanation: 'Setelah "Not until + klausa waktu", klausa utama wajib diinversi: "did they submit".' },
      { question: 'On no account _____ this draft be distributed before review.', options: ['must', 'must not', 'it must', 'does must'], answer: 'must', explanation: '"On no account" sudah bermakna negatif, jadi cukup "must" (bukan "must not").' },
      { question: 'Choose the ONLY grammatically correct sentence:', options: ['Never has she missed a seminar.', 'Never she has missed a seminar.', 'Never has missed she a seminar.', 'Never did she missed a seminar.'], answer: 'Never has she missed a seminar.', explanation: 'Struktur benar: Negative Adverb + Auxiliary (has) + Subject (she) + V3 (missed).' },
      { question: 'In no way _____ responsible for the software outage.', options: ['is our department', 'our department is', 'does our department', 'are our department'], answer: 'is our department', explanation: 'Subjek tunggal "our department" dengan adjective "responsible" memakai "is" sebelum subjek.' },
      { question: 'Only by practicing daily _____ genuine speaking fluency.', options: ['can you build', 'you can build', 'do you can build', 'can build you'], answer: 'can you build', explanation: 'Setelah "Only by + V-ing", modal "can" ditaruh sebelum subjek "you".' },
      { question: 'Neither the dean nor the lecturers _____ informed of the schedule shift.', options: ['were', 'was', 'have', 'had been'], answer: 'were', explanation: 'Pada "neither ... nor", kata kerja mengikuti subjek terdekat ("the lecturers" -> jamak -> "were").' },
      { question: 'So complex _____ that even experienced scholars debated it.', options: ['was the theorem', 'the theorem was', 'did the theorem', 'were the theorem'], answer: 'was the theorem', explanation: 'Setelah "So + adjective", to be tunggal "was" ditaruh sebelum subjek "the theorem".' },
      { question: 'Choose the sentence that contains NO grammar error:', options: ['Seldom does he speak without solid evidence.', 'Seldom he speaks without solid evidence.', 'Seldom does he speaks without solid evidence.', 'Seldom did he spoke without solid evidence.'], answer: 'Seldom does he speak without solid evidence.', explanation: 'Setelah "does", kata kerja kembali ke bentuk dasar "speak" (tanpa -s).' },
      { question: 'Not once _____ an apology for arriving half an hour late.', options: ['did he offer', 'he offered', 'did he offered', 'offered he'], answer: 'did he offer', explanation: '"Not once" di awal kalimat memicu inversi past simple: "did he offer".' }
    ], `${todayKey}:grammar:lanjut`),
    source: 'fallback'
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak diizinkan.' });

  const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
  const todayKey = /^\d{4}-\d{2}-\d{2}$/.test(body.date || '') ? body.date : getJakartaDateKey();
  const level = normalizeGrammarLevel(body.level || req.query?.level);
  const meta = GRAMMAR_LEVEL_META[level];
  const dayOfMonth = Number(todayKey.split('-')[2]) || 1;
  const themes = GRAMMAR_THEMES_BY_LEVEL[level] || GRAMMAR_THEMES_BY_LEVEL.menengah;
  const activeTheme = String(body.topic || '').trim() || themes[(dayOfMonth - 1) % themes.length];

  const prompt = `You are a Master English Grammar Educator coaching ${meta.audience}.
Selected Difficulty Level: ${meta.label} (${meta.cefr}).
Target Focus Topic: "${activeTheme}".

Teaching Style Requirement:
${meta.styleGuide}

Generate ONE clear, focused grammar lesson on this topic, followed by **EXACTLY 20 well-crafted quiz questions** strictly calibrated to **${meta.label} (${meta.cefr})**.

CRITICAL RULES:
1. Keep the difficulty strictly matched to **${meta.label}**:
   - If Dasar (A1–A2): short, clear everyday sentences; do NOT introduce advanced clauses, inversion, or C1 vocabulary.
   - If Menengah (B1–B2): practical everyday/campus communication sentences with realistic intermediate traps.
   - If Lanjut (C1): nuanced formal/academic structures with sharp minimal-pair traps.
2. Mix question formats: sentence completion, spotting the ONLY grammatically correct sentence, choosing the right verb form/tense/auxiliary/preposition.
3. Make all 4 options (A, B, C, D) plausible for that level — avoid silly/unrelated options.
4. Every "answer" MUST exactly match one string inside "options".
5. Write "explanation", "usageNotes", and every quiz "explanation" in clear, friendly Bahasa Indonesia explaining why the answer is right and why the closest wrong option is wrong.
6. Balance the correct answer evenly across positions A, B, C, and D.`;

  try {
    const raw = await generateTextWithGemini({
      systemInstruction: 'You are an expert English Grammar educator for Indonesian learners. Return strictly valid JSON matching the schema.',
      input: prompt,
      model: 'gemini-helium',
      expectJson: true,
      jsonSchema: GRAMMAR_SCHEMA,
      timeoutMs: 18000
    });
    const parsed = extractJsonFromText(raw);
    if (parsed?.topic && Array.isArray(parsed.quizzes) && parsed.quizzes.length >= 15) {
      const quizzes = balanceQuizItems(parsed.quizzes.slice(0, 25), `${todayKey}:grammar:${level}`);
      return res.status(200).json({
        ...parsed,
        level,
        levelLabel: meta.label,
        quizzes,
        source: 'ai'
      });
    }
  } catch (err) {
    console.warn(`[Grammar ${level} AI Fallback]:`, err?.message || err);
  }

  return res.status(200).json(getFallbackForLevel(level, todayKey));
}
