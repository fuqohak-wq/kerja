import { generateTextWithGemini, extractJsonFromText } from '../gemini.js';
import { balanceQuizItems, getJakartaDateKey } from '../dailyLessonLock.js';
import { normalizeLang, normalizeDialect, getDialectInfo, isCompareEnabled } from '../langConfig.js';

// ============================================================
// CURATED MULTILINGUAL ROADMAPS (MANDARIN & ARAB SUQIYYAH)
// ============================================================

export const MULTILANG_GRAMMAR_ROADMAPS = {
  zh: {
    dasar: [
      { code: 'ZH-D01', title: 'Pola Kalimat Dasar S-P-O & Kata 是 (shì)' },
      { code: 'ZH-D02', title: 'Kata Sifat dengan 很 (hěn) — Tanpa 是' },
      { code: 'ZH-D03', title: 'Kalimat Negatif: 不 (bù) vs 没 (méi)' },
      { code: 'ZH-D04', title: 'Kalimat Tanya dengan 吗 (ma) & 呢 (ne)' },
      { code: 'ZH-D05', title: 'Kata Tanya: 什么, 谁, 哪儿, 怎么, 多少' },
      { code: 'ZH-D06', title: 'Kata Penunjuk 这 (zhè) / 那 (nà) & Penggolong 个 (gè)' },
      { code: 'ZH-D07', title: 'Menyatakan Kepemilikan dengan 的 (de)' },
      { code: 'ZH-D08', title: 'Ada & Punya: 有 (yǒu) vs 在 (zài)' },
      { code: 'ZH-D09', title: 'Posisi Waktu: Subjek + Waktu + Kata Kerja' },
      { code: 'ZH-D10', title: 'Lokasi dengan 在 (zài) + Tempat + Aksi' },
      { code: 'ZH-D11', title: 'Kata Bantu Keinginan: 想 (xiǎng) vs 要 (yào)' },
      { code: 'ZH-D12', title: 'Kemampuan & Izin: 会 (huì), 能 (néng), 可以 (kěyǐ)' },
      { code: 'ZH-D13', title: 'Partikel Aksi Selesai: 了 (le) Dasar' },
      { code: 'ZH-D14', title: 'Angka, Uang, Harga & Jam Sehari-hari' },
      { code: 'ZH-D15', title: 'Ungkapan Ajak & Sopan: 吧 (ba) & 请 (qǐng)' }
    ],
    menengah: [
      { code: 'ZH-M01', title: 'Perbandingan dengan 比 (bǐ) & 没有 (méiyǒu)' },
      { code: 'ZH-M02', title: 'Pengalaman Lampau dengan 过 (guò)' },
      { code: 'ZH-M03', title: 'Sedang Berlangsung: 在 / 正在...呢' },
      { code: 'ZH-M04', title: 'Penekanan Waktu/Tempat: 是...的 (shì...de)' },
      { code: 'ZH-M05', title: 'Komplemen Hasil (Resultative): 完, 懂, 见, 到' },
      { code: 'ZH-M06', title: 'Komplemen Arah Dasar: 来 (lái) & 去 (qù)' },
      { code: 'ZH-M07', title: 'Struktur 把 (bǎ) untuk Memindahkan Objek' },
      { code: 'ZH-M08', title: 'Kalimat Pasif dengan 被 (bèi)' },
      { code: 'ZH-M09', title: 'Sebab-Akibat: 因为...所以...' },
      { code: 'ZH-M10', title: 'Kontras: 虽然...但是...' },
      { code: 'ZH-M11', title: 'Syarat & Pengandaian: 如果...就...' },
      { code: 'ZH-M12', title: 'Durasi Aksi (Berapa Lama) dengan 了' },
      { code: 'ZH-M13', title: 'Pilihan & Tambahan: 或者 vs 还是, 除了...以外' },
      { code: 'ZH-M14', title: 'Mengubah Aksi dengan 得 (de) Derajat' },
      { code: 'ZH-M15', title: 'Dua Aksi Bersamaan: 一边...一边...' }
    ],
    lanjut: [
      { code: 'ZH-L01', title: 'Struktur 越...越... (Semakin... Semakin...)' },
      { code: 'ZH-L02', title: 'Penekanan Negatif: 连...都/也...' },
      { code: 'ZH-L03', title: 'Pola 不仅...而且... (Tidak Hanya... Tetapi Juga...)' },
      { code: 'ZH-L04', title: 'Pola 无论/不管...都... (Apapun... Tetap...)' },
      { code: 'ZH-L05', title: 'Komplemen Potensi: 得 / 不 + Hasil' },
      { code: 'ZH-L06', title: 'Nuansa 把 (bǎ) + Komplemen Kompleks' },
      { code: 'ZH-L07', title: 'Pola 只要...就... vs 只有...才...' },
      { code: 'ZH-L08', title: 'Perbedaan 就 (jiù) vs 才 (cái)' },
      { code: 'ZH-L09', title: 'Kalimat Retoris: 不是...吗? & 哪儿/怎么' },
      { code: 'ZH-L10', title: 'Idiom Empat Karakter (Chengyu) Praktis' },
      { code: 'ZH-L11', title: 'Gaya Bahasa Bisnis & Negosiasi Mandarin' },
      { code: 'ZH-L12', title: 'Pola 既然...就... (Karena Sudah...)' },
      { code: 'ZH-L13', title: 'Pengandaian Sesal: 要是...就好了' },
      { code: 'ZH-L14', title: 'Penghubung Wacana Formal: 然而, 因此, 尽管' },
      { code: 'ZH-L15', title: 'Nuansa Partikel Akhir: 啊, 呢, 嘛, 吧' }
    ]
  },
  ar: {
    dasar: [
      { code: 'AR-D01', title: 'Sapaan & Kata Ganti (أنا / أنتَ / أنتِ / هو / هي)' },
      { code: 'AR-D02', title: 'Kalimat Nominal Tanpa "adalah" (Mubtada-Khabar)' },
      { code: 'AR-D03', title: 'Menyatakan "Mau / Ingin": اشتي (YE) / أبغى (SA) / عايز (EG)' },
      { code: 'AR-D04', title: 'Menyatakan "Sekarang": ذلحين (YE) / دحين (SA) / دلوقتي (EG)' },
      { code: 'AR-D05', title: 'Kata Tanya Pasar: ايش/إيه, كم/بكام, فين/وين, متى' },
      { code: 'AR-D06', title: 'Kepemilikan dengan Akhiran (-ي / -ك / -ه / -ها)' },
      { code: 'AR-D07', title: 'Ada & Tidak Ada: فيه / مافي / فيش' },
      { code: 'AR-D08', title: 'Punya: عندي / معي / معك' },
      { code: 'AR-D09', title: 'Kata Penunjuk: ذا/هذا/ده (Ini) & ذاك/داك (Itu)' },
      { code: 'AR-D10', title: 'Negasi Harian: ما / مش / مو' },
      { code: 'AR-D11', title: 'Kata Kerja Sekarang (Awalan بـ / يـ / تـ)' },
      { code: 'AR-D12', title: 'Kata Kerja Lampau Dasar (Selesai)' },
      { code: 'AR-D13', title: 'Angka, Harga & Tawar-menawar di Pasar' },
      { code: 'AR-D14', title: 'Kata Sambung Posisi: في, على, عند, جنب, قدام' },
      { code: 'AR-D15', title: 'Perintah Halus & Ajakan: ممكن, لو سمحت, يلا' }
    ],
    menengah: [
      { code: 'AR-M01', title: 'Masa Depan: با/شا (YE) / راح (SA) / هـ (EG)' },
      { code: 'AR-M02', title: 'Perbandingan: أكبر من / أحسن من / أغلى من' },
      { code: 'AR-M03', title: 'Sangat / Sekali: قوي (YE/EG) vs مرة (SA)' },
      { code: 'AR-M04', title: 'Alasan & Akibat: عشان / لأن / علشان' },
      { code: 'AR-M05', title: 'Kata Hubung "Yang": اللي (illi)' },
      { code: 'AR-M06', title: 'Kalimat Syarat: لو / إذا' },
      { code: 'AR-M07', title: 'Menyatakan Kepastian & Keraguan: أكيد, يمكن, شكله' },
      { code: 'AR-M08', title: 'Mengungkapkan "Harus / Perlu": لازم / يحتاج' },
      { code: 'AR-M09', title: 'Bisa & Mampu: أقدر / يقدر / ما أقدرش' },
      { code: 'AR-M10', title: 'Pola "Belum / Masih": لسه / ما قد / للحين' },
      { code: 'AR-M11', title: 'Mengungkapkan Waktu Lampau & Besok (أمس, بكرة)' },
      { code: 'AR-M12', title: 'Mengeluh & Minta Tolong dengan Sopan' },
      { code: 'AR-M13', title: 'Menyambung Cerita: وبعدين, بس, لكن, كمان' },
      { code: 'AR-M14', title: 'Menyatakan "Baru Saja / Sudah": قد / توّ / لسه' },
      { code: 'AR-M15', title: 'Beda Halus Yaman vs Saudi vs Mesir (Idiom Pasar)' }
    ],
    lanjut: [
      { code: 'AR-L01', title: 'Idiom & Pujian Khas Arab Suqiyyah' },
      { code: 'AR-L02', title: 'Negosiasi Harga & Bisnis Ala Lokal' },
      { code: 'AR-L03', title: 'Bercerita Panjang dengan Nuansa Emosi' },
      { code: 'AR-L04', title: 'Ungkapan Doa & Basi-basi Sosial (يعطيك العافية / تسلم)' },
      { code: 'AR-L05', title: 'Memahami Kontraksi Cepat Suqiyyah' },
      { code: 'AR-L06', title: 'Perbedaan Konotasi Sopan vs Santai 3 Dialek' },
      { code: 'AR-L07', title: 'Menyampaikan Opini & Debat Ringan' },
      { code: 'AR-L08', title: 'Pola Pasif & Impersonal dalam Percakapan' },
      { code: 'AR-L09', title: 'Humor & Sindiran Halus Sehari-hari' },
      { code: 'AR-L10', title: 'Beralih Mulus Antara Fusha & Suqiyyah' },
      { code: 'AR-L11', title: 'Istilah Kerja, Kantor & Transaksi' },
      { code: 'AR-L12', title: 'Menghadapi Kesalahpahaman & Klarifikasi' },
      { code: 'AR-L13', title: 'Menyusun Argumen dengan علشان كده / من ناحية' },
      { code: 'AR-L14', title: 'Ungkapan Kaget, Setuju & Takjub' },
      { code: 'AR-L15', title: 'Latihan Integrasi 3 Dialek (Yaman-Saudi-Mesir)' }
    ]
  }
};

export function getMultilangGrammarRoadmap(lang, level = 'dasar') {
  const l = normalizeLang(lang) === 'zh' ? 'zh' : 'ar';
  const lv = ['dasar', 'menengah', 'lanjut'].includes(level) ? level : 'dasar';
  return MULTILANG_GRAMMAR_ROADMAPS[l][lv] || MULTILANG_GRAMMAR_ROADMAPS[l].dasar;
}

// ============================================================
// FALLBACK VOCAB BANK (GUARANTEED VALID 3-WAY COMPARISON)
// ============================================================

const FALLBACK_MULTILANG_VOCAB = [
  {
    en: { word: 'affordable', pron: '/əˈfɔːrdəbl/', meaning: 'terjangkau / murah', example: 'This fresh fruit is very affordable at the morning market.' },
    zh: { word: '实惠', pinyin: 'shíhuì', meaning: 'terjangkau / hemat', example: '早市上的水果很实惠。 (Zǎoshì shàng de shuǐguǒ hěn shíhuì.)' },
    ar: {
      yemen: 'رخيص ومعقول', yemenPron: 'rakhīs wa ma‘qūl',
      saudi: 'سعره مناسب', saudiPron: 'si‘ruh munāsib',
      egypt: 'على قد الإيد', egyptPron: '‘ala qadd il-īd',
      fushaNote: 'مناسب / معقول السعر',
      example: 'ده سعره حلو قوي على قد الإيد.'
    },
    meaning: 'terjangkau / harganya masuk akal',
    partOfSpeech: 'Adjective',
    exampleId: 'Buah segar ini sangat terjangkau di pasar pagi.'
  },
  {
    en: { word: 'bargain', pron: '/ˈbɑːrɡən/', meaning: 'menawar / dapat harga murah', example: 'She knows how to bargain politely with local vendors.' },
    zh: { word: '砍价', pinyin: 'kǎnjià', meaning: 'menawar harga', example: '买东西的时候可以礼貌地砍价。 (Mǎi dōngxi de shíhou kěyǐ lǐmào de kǎnjià.)' },
    ar: {
      yemen: 'ينقص السعر / يفاصل', yemenPron: 'yunaqqis as-si‘r / yifāṣil',
      saudi: 'يكاسر', saudiPron: 'yikāsir',
      egypt: 'يفاصل', egyptPron: 'yifāṣil',
      fushaNote: 'يساوم في السعر',
      example: 'ينفع أفاصل شوية في السعر؟'
    },
    meaning: 'menawar harga',
    partOfSpeech: 'Verb / Noun',
    exampleId: 'Saat belanja, kamu bisa menawar dengan sopan.'
  },
  {
    en: { word: 'rush', pron: '/rʌʃ/', meaning: 'terburu-buru', example: 'Sorry, I am in a rush to catch the train.' },
    zh: { word: '赶时间', pinyin: 'gǎn shíjiān', meaning: 'terburu-buru', example: '不好意思，我现在赶时间。 (Bù hǎoyìsi, wǒ xiànzài gǎn shíjiān.)' },
    ar: {
      yemen: 'مستعجل', yemenPron: 'musta‘jil',
      saudi: 'مستعجل مرة', saudiPron: 'musta‘jil marra',
      egypt: 'مستعجل قوي', egyptPron: 'musta‘gil awi',
      fushaNote: 'مستعجل / في عجلة',
      example: 'آسف، أنا مستعجل ذلحين.'
    },
    meaning: 'terburu-buru / dikejar waktu',
    partOfSpeech: 'Verb / Expression',
    exampleId: 'Maaf, sekarang saya sedang terburu-buru.'
  },
  {
    en: { word: 'delicious', pron: '/dɪˈlɪʃəs/', meaning: 'enak / lezat', example: 'This homemade soup smells so delicious.' },
    zh: { word: '好吃', pinyin: 'hǎochī', meaning: 'enak / lezat', example: '这道菜真的很好吃！ (Zhè dào cài zhēn de hěn hǎochī!)' },
    ar: {
      yemen: 'حالي / لذيذ', yemenPron: 'ḥālī / ladhīdh',
      saudi: 'لذيذ مرة', saudiPron: 'ladhīdh marra',
      egypt: 'تحفة / حلو قوي', egyptPron: 'tuḥfa / ḥilw awi',
      fushaNote: 'لذيذ / شهي',
      example: 'الأكل اليوم لذيذ مرة!'
    },
    meaning: 'enak / lezat',
    partOfSpeech: 'Adjective',
    exampleId: 'Masakan ini benar-benar enak!'
  },
  {
    en: { word: 'straightforward', pron: '/ˌstreɪtˈfɔːrwərd/', meaning: 'jelas / langsung ke inti', example: 'The instructions were straightforward and easy to follow.' },
    zh: { word: '简单明了', pinyin: 'jiǎndān míngliǎo', meaning: 'sederhana dan jelas', example: '这个办法简单明了。 (Zhège bànfǎ jiǎndān míngliǎo.)' },
    ar: {
      yemen: 'واضح وصافي', yemenPron: 'wāḍiḥ wa ṣāfī',
      saudi: 'واضح وما فيه لف', saudiPron: 'wāḍiḥ wa mā fīh laff',
      egypt: 'واضح على طول', egyptPron: 'wāḍiḥ ‘ala ṭūl',
      fushaNote: 'واضح ومباشر',
      example: 'الشرح واضح وما فيه لف ودوران.'
    },
    meaning: 'jelas dan langsung ke inti',
    partOfSpeech: 'Adjective',
    exampleId: 'Cara ini sederhana dan jelas.'
  }
];

function buildFallbackVocabPayload({ lang, dialect, compare, categoryLabel, levelLabel }) {
  const words = FALLBACK_MULTILANG_VOCAB.map((entry, idx) => {
    const arMain = dialect === 'saudi' ? entry.ar.saudi : dialect === 'egypt' ? entry.ar.egypt : entry.ar.yemen;
    const arPron = dialect === 'saudi' ? entry.ar.saudiPron : dialect === 'egypt' ? entry.ar.egyptPron : entry.ar.yemenPron;
    const mainWord = lang === 'zh' ? entry.zh.word : lang === 'ar' ? arMain : entry.en.word;
    const mainPron = lang === 'zh' ? entry.zh.pinyin : lang === 'ar' ? arPron : entry.en.pron;
    const mainExample = lang === 'zh' ? entry.zh.example : lang === 'ar' ? entry.ar.example : entry.en.example;

    return {
      word: mainWord,
      pronunciation: mainPron,
      partOfSpeech: entry.partOfSpeech,
      meaning: entry.meaning,
      example: mainExample,
      exampleTranslation: entry.exampleId,
      compare: {
        en: entry.en,
        zh: entry.zh,
        ar: entry.ar
      },
      _idx: idx
    };
  });

  const quizzes = [];
  words.forEach((w, idx) => {
    const distractors = words.filter((_, i) => i !== idx).map((x) => x.meaning);
    quizzes.push({
      type: 'Pilihan Arti',
      question: `Apa arti dari "${w.word}" (${w.pronunciation})?`,
      options: [w.meaning, distractors[0], distractors[1], distractors[2]],
      answer: w.meaning,
      explanation: `${w.word} (${w.pronunciation}) berarti "${w.meaning}". Dalam bahasa Inggris: "${w.compare.en.word}", Mandarin: "${w.compare.zh.word} (${w.compare.zh.pinyin})".`
    });
    const wordDistractors = words.filter((_, i) => i !== idx).map((x) => x.word);
    quizzes.push({
      type: 'Pilih Kata',
      question: `Kata mana yang berarti "${w.meaning}"?`,
      options: [w.word, wordDistractors[0], wordDistractors[1], wordDistractors[2]],
      answer: w.word,
      explanation: `Jawaban tepat adalah "${w.word}" (${w.pronunciation}).`
    });
    quizzes.push({
      type: 'Lintas Bahasa',
      question: `Padanan dari bahasa Inggris "${w.compare.en.word}" adalah...`,
      options: [w.word, wordDistractors[0], wordDistractors[1], wordDistractors[2]],
      answer: w.word,
      explanation: `"${w.compare.en.word}" (EN) = "${w.compare.zh.word}" (ZH) = "${w.compare.ar.yemen} / ${w.compare.ar.saudi} / ${w.compare.ar.egypt}" (AR).`
    });
    quizzes.push({
      type: 'Konteks Kalimat',
      question: `Lengkapi arti kalimat: "${w.example}" — kata kunci "${w.word}" bermakna...`,
      options: [w.meaning, distractors[0], distractors[1], distractors[3] || distractors[2]],
      answer: w.meaning,
      explanation: `Arti kalimat: "${w.exampleTranslation}".`
    });
  });

  const cleanWords = words.map(({ _idx, ...rest }) => rest);
  return {
    lang,
    dialect: lang === 'ar' ? dialect : undefined,
    compare: Boolean(compare || lang !== 'en'),
    category: categoryLabel,
    level: levelLabel,
    dailyTheme: `Perbandingan 3 Bahasa: ${categoryLabel}`,
    words: cleanWords,
    quizzes: balanceQuizItems(quizzes.slice(0, 20), `${getJakartaDateKey()}:vocab:${lang}:${dialect}`),
    source: 'fallback'
  };
}

// ============================================================
// 1. COMPARATIVE VOCAB GENERATOR
// ============================================================

export async function generateMultilangVocabBatch({
  lang = 'zh',
  dialect = 'yemen',
  compare = true,
  category = 'daily',
  categoryLabel = 'Sehari-hari',
  level = 'menengah',
  levelLabel = 'Menengah',
  exclude = [],
  excludeEn = []
}) {
  const l = normalizeLang(lang);
  const d = normalizeDialect(dialect);
  const cmp = isCompareEnabled(compare) || l !== 'en';
  const dialectInfo = getDialectInfo(d);

  const excludeStr = Array.isArray(exclude) && exclude.length > 0
    ? `\nJANGAN ulangi kata target ini yang sudah dipelajari: ${exclude.slice(-80).join(', ')}.`
    : '';
  const excludeEnStr = Array.isArray(excludeEn) && excludeEn.length > 0
    ? `\nPENTING — JANGAN gunakan kata bahasa Inggris ini (sudah dipelajari di hub English, pilih padanan kata Inggris lain yang segar): ${excludeEn.slice(-100).join(', ')}.`
    : '';

  const targetDesc =
    l === 'zh'
      ? 'Bahasa Mandarin (普通话, Hanzi disederhanakan + Pinyin bernada)'
      : l === 'ar'
        ? `Bahasa Arab Suqiyyah — prioritas dialek ${dialectInfo.label} (${dialectInfo.promptGuide})`
        : 'Bahasa Inggris (fresh non-repeated English vocabulary) dibandingkan dengan Mandarin & Arab Suqiyyah (Yaman, Saudi, Mesir)';

  const prompt = `Kamu adalah guru multibahasa (Indonesia, Inggris, Mandarin, dan Arab Suqiyyah Yaman/Saudi/Mesir).
Buatkan 1 paket latihan KOSAKATA HARIAN bernilai perbandingan 3 bahasa!

Target bahasa utama: ${targetDesc}
Kategori: ${categoryLabel} (${category})
Level: ${levelLabel} (${level})
Mode perbandingan: ${cmp ? 'AKTIF (WAJIB isi perbandingan Arab Yaman/Saudi/Mesir, Inggris, dan Mandarin untuk setiap kata)' : 'Standar'}
${excludeStr}${excludeEnStr}

TUGAS:
1. Buat tepat 5 kosakata baru yang sangat berguna untuk percakapan nyata.
2. Untuk SETIAP kata, sertakan perbandingan akurat lintas bahasa:
   - en: { word, pron (IPA singkat), meaning (ID), example (kalimat singkat EN) }
   - zh: { word (Hanzi), pinyin (bernada), meaning (ID), example (kalimat Hanzi + Pinyin di dalam kurung) }
   - ar: { yemen, yemenPron, saudi, saudiPron, egypt, egyptPron, fushaNote (singkat), example (kalimat dialek utama ${dialectInfo.shortLabel}) }
3. Buat tepat 20 soal kuis pilihan ganda (4 opsi per soal, 1 benar, acak bervariasi: "Pilihan Arti", "Pilih Kata", "Lintas Bahasa", "Dialek & Konteks"). Seluruh penjelasan (explanation) WAJIB dalam Bahasa Indonesia yang mudah dipahami.

Jawab HANYA dengan JSON valid sesuai struktur:
{
  "dailyTheme": "Tema singkat hari ini",
  "words": [
    {
      "word": "kata utama sesuai target bahasa",
      "pronunciation": "cara baca (Pinyin / transliterasi Latin / IPA)",
      "partOfSpeech": "Noun / Verb / Adjective / Expression",
      "meaning": "arti bahasa Indonesia",
      "example": "contoh kalimat dalam bahasa utama",
      "exampleTranslation": "terjemahan contoh kalimat (Bahasa Indonesia)",
      "compare": {
        "en": { "word": "...", "pron": "...", "meaning": "...", "example": "..." },
        "zh": { "word": "...", "pinyin": "...", "meaning": "...", "example": "..." },
        "ar": {
          "yemen": "...", "yemenPron": "...",
          "saudi": "...", "saudiPron": "...",
          "egypt": "...", "egyptPron": "...",
          "fushaNote": "...",
          "example": "..."
        }
      }
    }
  ],
  "quizzes": [
    {
      "type": "Pilihan Arti",
      "question": "pertanyaan singkat",
      "options": ["opsi A", "opsi B", "opsi C", "opsi D"],
      "answer": "teks persis salah satu opsi",
      "explanation": "penjelasan dalam Bahasa Indonesia"
    }
  ]
}`;

  try {
    const raw = await generateTextWithGemini({
      input: prompt,
      model: 'gemini-helium',
      expectJson: true,
      thinkingLevel: 'low',
      timeoutMs: 14000,
      totalTimeoutMs: 24000
    });
    const parsed = extractJsonFromText(raw);
    if (parsed && Array.isArray(parsed.words) && parsed.words.length >= 3 && Array.isArray(parsed.quizzes) && parsed.quizzes.length >= 5) {
      const seed = `${getJakartaDateKey()}:vocab:${l}:${d}:${cmp ? 'cmp' : 'std'}:${category}`;
      return {
        lang: l,
        dialect: l === 'ar' ? d : undefined,
        compare: cmp,
        category: categoryLabel,
        level: levelLabel,
        dailyTheme: parsed.dailyTheme || `${categoryLabel} (${l.toUpperCase()})`,
        words: parsed.words.slice(0, 5),
        quizzes: balanceQuizItems(parsed.quizzes.slice(0, 20), seed),
        source: 'gemini'
      };
    }
  } catch (err) {
    console.warn(`[Multilang Vocab Fallback] (${l}/${d}):`, err?.message || err);
  }

  return buildFallbackVocabPayload({
    lang: l,
    dialect: d,
    compare: cmp,
    categoryLabel,
    levelLabel
  });
}

// ============================================================
// 2. COMPARATIVE GRAMMAR GENERATOR
// ============================================================

function buildFallbackGrammarPayload({ lang, dialect, compare, level, topic }) {
  const isZh = lang === 'zh';
  const isAr = lang === 'ar';
  const dialectInfo = getDialectInfo(dialect);

  const mainTitle = topic?.title || (isZh ? 'Pola Kalimat Dasar S-P-O & Kata 是 (shì)' : isAr ? 'Menyatakan "Mau / Ingin" (3 Dialek)' : 'Perbandingan Pola Kalimat Dasar');
  const mainFormula = isZh
    ? 'Subjek + 想 / 要 + Kata Kerja + Objek'
    : isAr
      ? 'Yaman: اشتي (ashti) | Saudi: أبغى (abgha) | Mesir: عايز (ayez) + Kata Kerja/Benda'
      : 'Subjek + want(s) to + Verb + Object';

  const examples = isZh
    ? [
        { target: '我想喝茶。', pron: 'Wǒ xiǎng hē chá.', translation: 'Saya ingin minum teh.' },
        { target: '他要去市场。', pron: 'Tā yào qù shìchǎng.', translation: 'Dia mau pergi ke pasar.' },
        { target: '我们今天买水果。', pron: 'Wǒmen jīntiān mǎi shuǐguǒ.', translation: 'Kami hari ini membeli buah.' }
      ]
    : [
        { target: 'اشتي أشرب شاي ذلحين.', pron: 'Ashti ashrab shay dhalhin. (Yaman)', translation: 'Saya mau minum teh sekarang.' },
        { target: 'أبغى أروح السوق دحين.', pron: 'Abgha aruh as-suq dahin. (Saudi)', translation: 'Saya mau pergi ke pasar sekarang.' },
        { target: 'عايز أشتري فاكهة دلوقتي.', pron: 'Ayez ashtiri fakiha dilwa’ti. (Mesir)', translation: 'Saya mau beli buah sekarang.' }
      ];

  const baseQuizzes = [
    {
      question: isZh
        ? 'Manakah cara paling sopan untuk mengatakan "Saya ingin minum teh" dalam Mandarin?'
        : 'Di dialek Yaman, kata sehari-hari untuk "saya mau" adalah...',
      options: isZh
        ? ['我想喝茶。(Wǒ xiǎng hē chá.)', '我喝想茶。', '茶想我喝。', '我是喝茶。']
        : ['اشتي (ashti)', 'عايز (ayez)', 'أبغى (abgha)', 'مش (mish)'],
      answer: isZh ? '我想喝茶。(Wǒ xiǎng hē chá.)' : 'اشتي (ashti)',
      explanation: isZh
        ? '想 (xiǎng) digunakan untuk keinginan sopan sebelum kata kerja 喝 (hē = minum).'
        : 'Yaman memakai اشتي (ashti), Saudi memakai أبغى (abgha), dan Mesir memakai عايز (ayez).'
    },
    {
      question: 'Padanan "mau / ingin" yang paling khas di Saudi (Hijazi/Najdi) adalah...',
      options: ['أبغى (abgha)', 'اشتي (ashti)', 'عايز (ayez)', 'دلوقتي (dilwa’ti)'],
      answer: 'أبغى (abgha)',
      explanation: 'أبغى (abgha) sangat umum di Saudi untuk menyatakan keinginan sehari-hari.'
    },
    {
      question: 'Dalam dialek Mesir (Masri), kata "sekarang" diucapkan...',
      options: ['دلوقتي (dilwa’ti)', 'ذلحين (dhalhin)', 'دحين (dahin)', 'بكرة (bukra)'],
      answer: 'دلوقتي (dilwa’ti)',
      explanation: 'Mesir: دلوقتي (dilwa’ti), Yaman: ذلحين/دحين (dhalhin/dahin), Saudi: دحين/الحين (dahin/alhin).'
    },
    {
      question: 'Dalam Mandarin, kata "ingin / mau" diletakkan di...',
      options: ['Sebelum kata kerja utama', 'Di paling akhir kalimat', 'Setelah objek', 'Di antara kata benda'],
      answer: 'Sebelum kata kerja utama',
      explanation: 'Urutan Mandarin mirip Inggris & Indonesia: Subjek + 想/要 + Kata Kerja + Objek.'
    },
    {
      question: 'Bandingkan: "I want to buy water." Dalam Mandarin adalah...',
      options: ['我想买水。(Wǒ xiǎng mǎi shuǐ.)', '我水买想。', '买我想水。', '水是我买。'],
      answer: '我想买水。(Wǒ xiǎng mǎi shuǐ.)',
      explanation: '我 (saya) + 想 (ingin) + 买 (beli) + 水 (air). Sangat mirip pola Inggris!'
    }
  ];

  // Expand cleanly to 15-20 varied items
  const quizzes = [];
  for (let i = 0; i < 15; i++) {
    const src = baseQuizzes[i % baseQuizzes.length];
    quizzes.push({
      question: i < baseQuizzes.length ? src.question : `[Latihan ${i + 1}] ${src.question}`,
      options: [...src.options],
      answer: src.answer,
      explanation: src.explanation
    });
  }

  return {
    lang,
    dialect: isAr ? dialect : undefined,
    compareMode: Boolean(compare || lang !== 'en'),
    level,
    topicCode: topic?.code || (isZh ? 'ZH-D01' : 'AR-D03'),
    topic: mainTitle,
    formula: mainFormula,
    explanation: isZh
      ? 'Mandarin tidak mengubah bentuk kata kerja untuk waktu atau subjek (tanpa konjugasi seperti bahasa Inggris). Cukup susun Subjek + Waktu + Kata Bantu + Kata Kerja + Objek.'
      : `Di Arab Suqiyyah (${dialectInfo.label}), struktur keinginan sangat langsung seperti bahasa Inggris & Mandarin. Kamu cukup mengenal kata kunci tiap dialek agar langsung nyambung di pasar.`,
    examples,
    commonMistake: isZh
      ? 'Jangan menaruh kata keterangan waktu (seperti 今天) di akhir kalimat — di Mandarin waktu ditaruh sebelum kata kerja.'
      : 'Jangan mencampur kata khas Mesir (عايز/دلوقتي) ke satu kalimat Yaman kalau ingin terdengar natural di satu daerah, meski orang Arab tetap saling paham.',
    compare: {
      en: {
        pattern: 'Subject + want(s) to + Verb + Object',
        example: 'I would like to buy fresh water right now.',
        note: 'Perhatikan penambahan -s untuk he/she/it (she wants).'
      },
      zh: {
        pattern: 'Subjek + 想/要 + Kata Kerja + Objek',
        example: '我现在想买水。(Wǒ xiànzài xiǎng mǎi shuǐ.)',
        note: 'Tidak ada konjugasi; cukup letakkan 现在 (sekarang) sebelum kata kerja.'
      },
      ar: {
        yemen: 'اشتي أشتري ماء ذلحين (Ashti ashtiri mā’ dhalhin)',
        saudi: 'أبغى أشتري موية دحين (Abgha ashtiri moya dahin)',
        egypt: 'عايز أشتري مية دلوقتي (Ayez ashtiri mayya dilwa’ti)',
        pattern: 'Kata Mau (Yaman/Saudi/Mesir) + Kata Kerja + Objek + Waktu',
        note: 'Struktur ketiga dialek identik! Hanya kosakata "mau", "air", dan "sekarang" yang berbeda.'
      }
    },
    quizzes: balanceQuizItems(quizzes, `${getJakartaDateKey()}:grammar:${lang}:${dialect}:${level}`),
    source: 'fallback'
  };
}

export async function generateMultilangGrammarLesson({
  lang = 'zh',
  dialect = 'yemen',
  compare = true,
  level = 'dasar',
  topic = null,
  excludeEnTopics = []
}) {
  const l = normalizeLang(lang);
  const d = normalizeDialect(dialect);
  const cmp = isCompareEnabled(compare) || l !== 'en';
  const dialectInfo = getDialectInfo(d);
  const chosenTopic = topic || (l !== 'en' ? getMultilangGrammarRoadmap(l, level)[0] : null);

  const excludeEnNote = Array.isArray(excludeEnTopics) && excludeEnTopics.length > 0
    ? `\nJANGAN ulangi topik/contoh bahasa Inggris yang sudah dikuasai siswa ini: ${excludeEnTopics.slice(-40).join('; ')}. Gunakan contoh kalimat Inggris baru yang segar.`
    : '';

  const targetDesc =
    l === 'zh'
      ? 'Bahasa Mandarin (普通话, Hanzi + Pinyin bernada)'
      : l === 'ar'
        ? `Bahasa Arab Suqiyyah — fokus utama ${dialectInfo.label} (${dialectInfo.promptGuide})`
        : 'Bahasa Inggris dengan perbandingan Mandarin & Arab Suqiyyah (Yaman, Saudi, Mesir)';

  const prompt = `Kamu adalah tutor tata bahasa multibahasa (Indonesia, Inggris, Mandarin, Arab Suqiyyah Yaman/Saudi/Mesir).
Buatkan materi GRAMMAR HARIAN lengkap dalam Bahasa Indonesia yang jelas dan perbandingan 3 bahasa!

Bahasa utama: ${targetDesc}
Level: ${level}
Topik: ${chosenTopic ? `${chosenTopic.code} - ${chosenTopic.title}` : 'Pilih pola grammar penting yang belum pernah dipelajari'}
${excludeEnNote}

TUGAS:
1. Jelaskan rumus/pola kalimat utama dengan ringkas dan mudah dicerna.
2. Berikan 3 contoh kalimat nyata dalam bahasa utama (sertakan cara baca Pinyin / transliterasi Latin + arti Indonesia).
3. Berikan perbandingan 3 bahasa yang sangat membantu siswa belajar sekaligus:
   - en: { pattern, example, note } (contoh Inggris BARU & segar)
   - zh: { pattern, example (Hanzi + Pinyin), note }
   - ar: { yemen, saudi, egypt, pattern, note } (masing-masing sertakan Arab + transliterasi Latin di dalam kurung)
4. Sebutkan 1 kesalahan umum yang sering dilakukan pelajar Indonesia.
5. Buat tepat 15 soal latihan pilihan ganda (4 opsi per soal, 1 benar, penjelasan WAJIB Bahasa Indonesia).

Jawab HANYA JSON valid:
{
  "topicCode": "${chosenTopic?.code || 'CMP-01'}",
  "topic": "Judul topik",
  "formula": "Rumus singkat",
  "explanation": "Penjelasan lengkap Bahasa Indonesia (2-3 kalimat padat)",
  "examples": [
    { "target": "kalimat target", "pron": "pinyin atau transliterasi Latin", "translation": "arti Bahasa Indonesia" }
  ],
  "commonMistake": "Kesalahan umum pelajar Indonesia + tips cepat",
  "compare": {
    "en": { "pattern": "...", "example": "...", "note": "..." },
    "zh": { "pattern": "...", "example": "...", "note": "..." },
    "ar": { "yemen": "...", "saudi": "...", "egypt": "...", "pattern": "...", "note": "..." }
  },
  "quizzes": [
    {
      "question": "pertanyaan",
      "options": ["A", "B", "C", "D"],
      "answer": "teks persis opsi benar",
      "explanation": "penjelasan Bahasa Indonesia"
    }
  ]
}`;

  try {
    const raw = await generateTextWithGemini({
      input: prompt,
      model: 'gemini-helium',
      expectJson: true,
      thinkingLevel: 'low',
      timeoutMs: 14000,
      totalTimeoutMs: 24000
    });
    const parsed = extractJsonFromText(raw);
    if (parsed && parsed.topic && Array.isArray(parsed.quizzes) && parsed.quizzes.length >= 5) {
      const seed = `${getJakartaDateKey()}:grammar:${l}:${d}:${level}:${parsed.topicCode || ''}`;
      return {
        lang: l,
        dialect: l === 'ar' ? d : undefined,
        compareMode: cmp,
        level,
        topicCode: parsed.topicCode || chosenTopic?.code || '',
        topic: parsed.topic,
        formula: parsed.formula || '',
        explanation: parsed.explanation || '',
        examples: Array.isArray(parsed.examples) ? parsed.examples : [],
        commonMistake: parsed.commonMistake || '',
        compare: parsed.compare || null,
        quizzes: balanceQuizItems(parsed.quizzes.slice(0, 20), seed),
        source: 'gemini'
      };
    }
  } catch (err) {
    console.warn(`[Multilang Grammar Fallback] (${l}/${d}):`, err?.message || err);
  }

  return buildFallbackGrammarPayload({ lang: l, dialect: d, compare: cmp, level, topic: chosenTopic });
}

// ============================================================
// 3. MULTILINGUAL READING GENERATOR
// ============================================================

function buildFallbackReadingPayload({ lang, dialect, level, theme }) {
  const isZh = lang === 'zh';
  const dialectInfo = getDialectInfo(dialect);

  if (isZh) {
    const quizzes = [
      {
        question: 'Di mana Lin pergi setiap pagi akhir pekan?',
        options: ['Ke pasar tradisional dekat rumahnya', 'Ke bandara internasional', 'Ke kantor pusat', 'Ke rumah sakit'],
        answer: 'Ke pasar tradisional dekat rumahnya',
        explanation: 'Dalam paragraf 1 disebutkan: 每周六早上，小张都会去家附近的菜市场 (setiap Sabtu pagi ke pasar dekat rumah).'
      },
      {
        question: 'Apa yang selalu dibeli Lin terlebih dahulu?',
        options: ['Buah segar dan sayuran', 'Buku pelajaran', 'Baju musim dingin', 'Sepatu olahraga'],
        answer: 'Buah segar dan sayuran',
        explanation: 'Dia membeli sayuran dan buah segar untuk keluarganya.'
      },
      {
        question: 'Mengapa Lin suka mengobrol dengan penjual?',
        options: ['Untuk berlatih bicara dan mendapat harga lebih hemat', 'Karena ia tidak bawa uang', 'Karena pasar akan tutup', 'Karena diminta bosnya'],
        answer: 'Untuk berlatih bicara dan mendapat harga lebih hemat',
        explanation: 'Dia menyapa penjual dengan ramah sambil menawar sedikit (礼貌地砍价).'
      },
      {
        question: 'Apa arti kata 实惠 (shíhuì)?',
        options: ['Terjangkau / hemat', 'Sangat mahal', 'Terlalu kecil', 'Sangat pedas'],
        answer: 'Terjangkau / hemat',
        explanation: '实惠 berarti harga yang masuk akal dan hemat.'
      },
      {
        question: 'Bagaimana perasaan Lin setelah pulang dari pasar?',
        options: ['Senang dan bersemangat', 'Lelah dan marah', 'Bingung', 'Sedih'],
        answer: 'Senang dan bersemangat',
        explanation: 'Dia pulang dengan perasaan gembira membawa bahan masakan segar.'
      }
    ];

    return {
      lang: 'zh',
      level,
      theme: theme || 'Kehidupan Pasar Pagi',
      title: '早市的一天 (Zǎoshì de Yì Tiān)',
      paragraph1: '每周六早上，小林都会去家附近的早市买菜。早市非常热闹，有很多新鲜的水果和蔬菜。',
      paragraph2: '他喜欢和老板打招呼，还会礼貌地砍价。有时候老板会笑着给他更实惠的价格，因为他们已经是老朋友了。',
      paragraph3: '买完东西以后，小林在路边喝了一杯热茶。他觉得这样简单的周末早上，让他心情非常开心。',
      pronunciationParagraphs: [
        'Měi zhōuliù zǎoshang, Xiǎo Lín dōu huì qù jiā fùjìn de zǎoshì mǎi cài. Zǎoshì fēicháng rènào, yǒu hěn duō xīnxiān de shuǐguǒ hé shūcài.',
        'Tā xǐhuan hé lǎobǎn dǎ zhāohu, hái huì lǐmào de kǎnjià. Yǒu shíhou lǎobǎn huì xiào zhe gěi tā gèng shíhuì de jiàgé, yīnwèi tāmen yǐjīng shì lǎo péngyou le.',
        'Mǎi wán dōngxi yǐhòu, Xiǎo Lín zài lùbiān hē le yì bēi rè chá. Tā juéde zhèyàng jiǎndān de zhōumò zǎoshang, ràng tā xīnqíng fēicháng kāixīn.'
      ],
      vocabularyMap: {
        '早市': 'pasar pagi (EN: morning market)',
        '热闹': 'ramai / meriah (EN: lively)',
        '新鲜': 'segar (EN: fresh)',
        '蔬菜': 'sayuran (EN: vegetables)',
        '水果': 'buah-buahan (EN: fruit)',
        '老板': 'pemilik toko / penjual (EN: shopkeeper)',
        '打招呼': 'menyapa (EN: greet)',
        '砍价': 'menawar harga (EN: bargain)',
        '实惠': 'terjangkau / hemat (EN: affordable)',
        '心情': 'suasana hati (EN: mood)'
      },
      quizzes: balanceQuizItems(quizzes, `${getJakartaDateKey()}:reading:zh:${level}`),
      source: 'fallback'
    };
  }

  // Arabic Suqiyyah fallback
  const arParas = dialect === 'egypt'
    ? [
        'كل يوم جمعة الصبح، أحمد بينزل السوق اللي جنب بيته. السوق دايماً زحمة وفيه فاكهة وخضار طازة قوي.',
        'أحمد بيحب يسلم على البياعين ويسألهم: إزيكم النهارده؟ وبكام ده؟ وساعات بيفاصل بلطف عشان ياخد سعر كويس.',
        'بعد ما يخلص، بيشرب كوباية شاي بالنعناع على القهوة. بيحس إن الصبح البسيط ده بيخلي يومه حلو ومريح.'
      ]
    : dialect === 'saudi'
      ? [
          'كل يوم جمعة الصباح، أحمد ينزل السوق اللي جنب بيته. السوق دايم زحمة وفيه فواكه وخضار طازجة مرة.',
          'أحمد يحب يسلم على البائعين ويسألهم: كيف حالكم؟ بكم هذا؟ وأحياناً يكاسر بأدب عشان ياخذ سعر مناسب.',
          'بعد ما يخلص، يشرب كاسة شاي بالنعناع مع أصحابه. يحس إن الصباح البسيط هذا يخلي يومه حلو ومرتاح.'
        ]
      : [
          'كل يوم جمعة الصبح، أحمد ينزل السوق اللي جنب بيته. السوق دايم زحمة وفيه فواكه وخضار طازجة قوي.',
          'أحمد يحب يسلم على البياعين ويسألهم: كيف حالكم؟ كم ذا؟ وأحياناً يفاصل بأدب عشان ياخذ سعر معقول.',
          'بعد ما يخلص، يشرب كاس شاي بالنعناع ذلحين. يحس إن الصبح البسيط ذا يخلي يومه حلو ومرتاح.'
        ];

  const arPron = dialect === 'egypt'
    ? [
        'Kull yōm gum‘a iṣ-ṣubḥ, Aḥmad biyinzil is-sūq illi ganb bēto. Is-sūq dayman zaḥma wi fīh fakha wi khudār ṭāza awi.',
        'Aḥmad biyiḥibb yisallim ‘ala il-bayyā‘īn wi yis’alhom: izzayyokom in-naharda? Wi bikām da? Wi sā‘āt biyifāṣil bi-luṭf ‘ashān yākhod si‘r kwayyis.',
        'Ba‘d ma yikhallaṣ, biyishrab kubbāyet shāy bin-na‘nā‘ ‘ala il-ahwa. Biyiḥiss inn iṣ-ṣubḥ il-basīṭ da biyikhalli yōmo ḥilw wi murīḥ.'
      ]
    : dialect === 'saudi'
      ? [
          'Kull yōm jum‘a aṣ-ṣabāḥ, Aḥmad yinzil as-sūq illi janb bētuh. As-sūq dāyim zaḥma wi fīh fawākih wi khuḍār ṭāzija marra.',
          'Aḥmad yiḥibb yisallim ‘ala al-bā’i‘īn wi yis’alhum: kēf ḥālkum? Bikam hādha? Wi aḥyānan yikāsir bi-adab ‘ashān yākhudh si‘r munāsib.',
          'Ba‘d ma yikhallaṣ, yishrab kāsat shāy bin-na‘nā‘ ma‘a aṣḥābuh. Yiḥiss inn aṣ-ṣabāḥ al-basīṭ hādha yikhalli yōmuh ḥilw wi murtāḥ.'
        ]
      : [
          'Kull yōm jum‘a aṣ-ṣubḥ, Aḥmad yinzil as-sūq illi janb bētuh. As-sūq dāyim zaḥma wi fīh fawākih wi khuḍār ṭāzija qawi.',
          'Aḥmad yiḥibb yisallim ‘ala al-bayyā‘īn wi yis’alhum: kēf ḥālkum? Kam dha? Wi aḥyānan yifāṣil bi-adab ‘ashān yākhudh si‘r ma‘qūl.',
          'Ba‘d ma yikhallaṣ, yishrab kās shāy bin-na‘nā‘ dhalḥīn. Yiḥiss inn aṣ-ṣubḥ al-basīṭ dha yikhalli yōmuh ḥilw wi murtāḥ.'
        ];

  const quizzes = [
    {
      question: 'Kapan Ahmad biasanya pergi ke pasar?',
      options: ['Setiap pagi hari Jumat', 'Setiap tengah malam', 'Setiap hari Senin sore', 'Hanya sekali setahun'],
      answer: 'Setiap pagi hari Jumat',
      explanation: 'Kalimat pembuka: كل يوم جمعة الصبح/الصباح (setiap pagi hari Jumat).'
    },
    {
      question: 'Apa yang dikatakan Ahmad untuk menanyakan harga?',
      options: [
        dialect === 'egypt' ? 'بكام ده؟ (Bikām da?)' : dialect === 'saudi' ? 'بكم هذا؟ (Bikam hādha?)' : 'كم ذا؟ (Kam dha?)',
        'كيف حالك؟',
        'مع السلامة',
        'شكراً جزيلاً'
      ],
      answer: dialect === 'egypt' ? 'بكام ده؟ (Bikām da?)' : dialect === 'saudi' ? 'بكم هذا؟ (Bikam hādha?)' : 'كم ذا؟ (Kam dha?)',
      explanation: `Dalam dialek ${dialectInfo.label}, ungkapan itu dipakai sehari-hari saat bertanya harga barang.`
    },
    {
      question: 'Apa yang dilakukan Ahmad setelah selesai belanja?',
      options: ['Minum segelas teh mint', 'Langsung tidur', 'Pergi ke bandara', 'Membeli mobil baru'],
      answer: 'Minum segelas teh mint',
      explanation: 'Di paragraf 3 Ahmad minum teh mint (شاي بالنعناع).'
    },
    {
      question: 'Apa arti kata "زحمة" (zaḥma)?',
      options: ['Ramai / padat', 'Kosong / sepi', 'Dingin', 'Gelap'],
      answer: 'Ramai / padat',
      explanation: 'زحمة dipakai di Yaman, Saudi, maupun Mesir untuk menggambarkan tempat yang ramai.'
    },
    {
      question: 'Mengapa Ahmad menawar dengan sopan?',
      options: ['Supaya mendapat harga yang bagus/masuk akal', 'Supaya tidak jadi membeli', 'Karena lupa membawa tas', 'Karena marah pada penjual'],
      answer: 'Supaya mendapat harga yang bagus/masuk akal',
      explanation: 'Tujuannya untuk mendapatkan harga yang cocok (سعر مناسب / معقول / كويس).'
    }
  ];

  return {
    lang: 'ar',
    dialect,
    level,
    theme: theme || `Suasana Pasar (${dialectInfo.shortLabel})`,
    title: `يوم في السوق (${dialectInfo.shortLabel})`,
    paragraph1: arParas[0],
    paragraph2: arParas[1],
    paragraph3: arParas[2],
    pronunciationParagraphs: arPron,
    vocabularyMap: {
      'السوق': 'pasar (EN: market)',
      'زحمة': 'ramai / padat (EN: crowded)',
      'طازجة': 'segar (EN: fresh)',
      'طازة': 'segar - Mesir (EN: fresh)',
      'فواكه': 'buah-buahan (EN: fruits)',
      'خضار': 'sayuran (EN: vegetables)',
      'بيفاصل': 'menawar - Mesir (EN: bargains)',
      'يكاسر': 'menawar - Saudi (EN: bargains)',
      'يفاصل': 'menawar - Yaman/Mesir (EN: bargains)',
      'شاي': 'teh (EN: tea)',
      'مناسب': 'cocok / pas (EN: reasonable)',
      'معقول': 'masuk akal (EN: fair)'
    },
    quizzes: balanceQuizItems(quizzes, `${getJakartaDateKey()}:reading:ar:${dialect}:${level}`),
    source: 'fallback'
  };
}

export async function generateMultilangReadingLesson({
  lang = 'zh',
  dialect = 'yemen',
  level = 'sedang',
  theme = ''
}) {
  const l = normalizeLang(lang) === 'zh' ? 'zh' : 'ar';
  const d = normalizeDialect(dialect);
  const dialectInfo = getDialectInfo(d);
  const levelGuide =
    level === 'mudah'
      ? 'Sederhana, kalimat pendek, kosakata dasar sehari-hari (sekitar 40-65 kata/karakter per paragraf).'
      : level === 'sulit'
        ? 'Natural, kaya ungkapan lokal, kalimat lebih kompleks (sekitar 80-120 kata/karakter per paragraf).'
        : 'Menengah, percakapan/narasi kehidupan nyata (sekitar 60-90 kata/karakter per paragraf).';

  const targetDesc =
    l === 'zh'
      ? 'Bahasa Mandarin (普通话, Hanzi disederhanakan)'
      : `Bahasa Arab Suqiyyah — dialek ${dialectInfo.label} (${dialectInfo.promptGuide})`;

  const prompt = `Kamu adalah penulis bacaan belajar bahasa ${targetDesc}.
Buatkan 1 artikel/cerita pendek terdiri dari tepat 3 paragraf.
Level: ${level} — ${levelGuide}
${theme ? `Tema: ${theme}` : 'Tema: Kehidupan sehari-hari, kerja, pasar, kuliner, atau budaya.'}

TUGAS:
1. Tulis title, paragraph1, paragraph2, paragraph3 dalam ${l === 'zh' ? 'Hanzi Mandarin natural' : `tulisan Arab dialek ${dialectInfo.shortLabel} natural`}.
2. Sertakan pronunciationParagraphs: array tepat 3 string berisi ${l === 'zh' ? 'Pinyin bernada lengkap' : 'transliterasi Latin mudah dibaca'} untuk masing-masing paragraf.
3. Sertakan vocabularyMap: 10-14 kata/frasa kunci -> arti Bahasa Indonesia + padanan Inggris singkat dalam kurung, contoh: "terjangkau (EN: affordable)".
4. Buat tepat 5 soal pilihan ganda (4 opsi per soal, 1 benar). Pertanyaan & penjelasan WAJIB dalam Bahasa Indonesia agar mudah dipahami.

Jawab HANYA JSON valid:
{
  "title": "judul bacaan",
  "theme": "tema singkat",
  "paragraph1": "...",
  "paragraph2": "...",
  "paragraph3": "...",
  "pronunciationParagraphs": ["...", "...", "..."],
  "vocabularyMap": { "kata1": "arti (EN: ...)" },
  "quizzes": [
    {
      "question": "pertanyaan Bahasa Indonesia",
      "options": ["A", "B", "C", "D"],
      "answer": "teks persis opsi benar",
      "explanation": "penjelasan Bahasa Indonesia"
    }
  ]
}`;

  try {
    const raw = await generateTextWithGemini({
      input: prompt,
      model: 'gemini-helium',
      expectJson: true,
      thinkingLevel: 'low',
      timeoutMs: 14000,
      totalTimeoutMs: 24000
    });
    const parsed = extractJsonFromText(raw);
    if (parsed && parsed.paragraph1 && parsed.paragraph2 && parsed.paragraph3 && Array.isArray(parsed.quizzes) && parsed.quizzes.length >= 3) {
      return {
        lang: l,
        dialect: l === 'ar' ? d : undefined,
        level,
        theme: parsed.theme || theme || 'Kehidupan Sehari-hari',
        title: parsed.title || 'Bacaan Harian',
        paragraph1: parsed.paragraph1,
        paragraph2: parsed.paragraph2,
        paragraph3: parsed.paragraph3,
        pronunciationParagraphs: Array.isArray(parsed.pronunciationParagraphs) ? parsed.pronunciationParagraphs.slice(0, 3) : [],
        vocabularyMap: parsed.vocabularyMap && typeof parsed.vocabularyMap === 'object' ? parsed.vocabularyMap : {},
        quizzes: balanceQuizItems(parsed.quizzes.slice(0, 5), `${getJakartaDateKey()}:reading:${l}:${d}:${level}`),
        source: 'gemini'
      };
    }
  } catch (err) {
    console.warn(`[Multilang Reading Fallback] (${l}/${d}):`, err?.message || err);
  }

  return buildFallbackReadingPayload({ lang: l, dialect: d, level, theme });
}

// ============================================================
// 4. MULTILINGUAL LISTENING GENERATOR
// ============================================================

function buildFallbackListeningPayload({ lang, dialect, level, themeLabel }) {
  const isZh = lang === 'zh';
  const dialectInfo = getDialectInfo(dialect);

  const items = isZh
    ? [
        {
          transcript: '请问，这个多少钱？太贵了，能便宜一点吗？',
          transliteration: 'Qǐngwèn, zhège duōshao qián? Tài guì le, néng piányi yìdiǎn ma?',
          question: 'Apa yang dilakukan pembicara?',
          options: ['Menanyakan harga dan menawar lebih murah', 'Memesan kamar hotel', 'Menanyakan jadwal kereta', 'Mencari apotek terdekat'],
          answer: 'Menanyakan harga dan menawar lebih murah',
          explanation: '多少钱 (berapa harganya?), 太贵了 (terlalu mahal), 能便宜一点吗? (bisa lebih murah sedikit?).'
        },
        {
          transcript: '我明天早上九点有会议，所以今天要早点睡觉。',
          transliteration: 'Wǒ míngtiān zǎoshang jiǔ diǎn yǒu huìyì, suǒyǐ jīntiān yào zǎodiǎn shuìjiào.',
          question: 'Mengapa pembicara ingin tidur lebih awal malam ini?',
          options: ['Karena ada rapat jam 9 pagi besok', 'Karena sakit kepala', 'Karena tidak ada listrik', 'Karena akan bepergian naik kapal'],
          answer: 'Karena ada rapat jam 9 pagi besok',
          explanation: '明天早上九点有会议 berarti "besok jam 9 pagi ada rapat".'
        },
        {
          transcript: '你好，我要一杯冰美式，不要加糖，谢谢。',
          transliteration: 'Nǐ hǎo, wǒ yào yì bēi bīng měishì, bú yào jiā táng, xièxie.',
          question: 'Minuman seperti apa yang dipesan?',
          options: ['Es Americano tanpa gula', 'Teh panas manis', 'Susu hangat cokelat', 'Jus jeruk tanpa es'],
          answer: 'Es Americano tanpa gula',
          explanation: '冰美式 (es Americano) dan 不要加糖 (jangan tambah gula).'
        },
        {
          transcript: '不好意思，去地铁站怎么走？一直往前走然后右转。',
          transliteration: 'Bù hǎoyìsi, qù dìtiě zhàn zěnme zǒu? Yìzhí wǎng qián zǒu ránhòu yòu zhuǎn.',
          question: 'Ke arah mana pembicara harus berbelok setelah berjalan lurus?',
          options: ['Belok kanan', 'Belok kiri', 'Putar balik', 'Masuk ke gedung di belakang'],
          answer: 'Belok kanan',
          explanation: '一直往前走 (jalan lurus ke depan) + 然后右转 (lalu belok kanan).'
        },
        {
          transcript: '今天的天气很好，我们周末一起去公园散步吧！',
          transliteration: 'Jīntiān de tiānqì hěn hǎo, wǒmen zhōumò yìqǐ qù gōngyuán sànbù ba!',
          question: 'Apa yang diajak oleh pembicara untuk akhir pekan?',
          options: ['Jalan-jalan santai di taman', 'Belanja di mall', 'Menonton film di rumah', 'Bekerja lembur di kantor'],
          answer: 'Jalan-jalan santai di taman',
          explanation: '去公园散步 berarti pergi jalan-jalan santai di taman.'
        }
      ]
    : dialect === 'egypt'
      ? [
          {
            transcript: 'لو سمحت، القميص ده بكام؟ غالي شوية، ممكن تنزل السعر؟',
            transliteration: 'Law samaḥt, il-qamīṣ da bikām? Ghāli shuwayya, mumkin tinazzil is-si‘r?',
            question: 'Apa tujuan pembicara di toko tersebut?',
            options: ['Bertanya harga kemeja dan menawar', 'Menanyakan alamat rumah sakit', 'Memesan taksi online', 'Menukar uang di bank'],
            answer: 'Bertanya harga kemeja dan menawar',
            explanation: 'بكام ده؟ (berapa ini?) dan ممكن تنزل السعر؟ (bisa turunin harganya?).'
          },
          {
            transcript: 'أنا مستعجل قوي دلوقتي عشان عندي اجتماع الساعة تسعة.',
            transliteration: 'Ana musta‘gil awi dilwa’ti ‘ashān ‘andi igtimā‘ is-sā‘a tis‘a.',
            question: 'Mengapa dia sedang terburu-buru?',
            options: ['Ada rapat jam sembilan', 'Pesawatnya sudah berangkat', 'Temannya lupa membawa kunci', 'Tokonya akan tutup'],
            answer: 'Ada rapat jam sembilan',
            explanation: 'مستعجل قوي دلوقتي (sangat buru-buru sekarang), اجتماع الساعة تسعة (rapat jam 9).'
          },
          {
            transcript: 'ممكن واحد شاي بالنعناع وسكر خفيف لو سمحت؟',
            transliteration: 'Mumkin wāḥid shāy bin-na‘nā‘ wi sukkar khafīf law samaḥt?',
            question: 'Apa yang dipesan pembicara?',
            options: ['Teh mint sedikit gula', 'Kopi hitam pahit', 'Air mineral dingin', 'Jus mangga kental'],
            answer: 'Teh mint sedikit gula',
            explanation: 'شاي بالنعناع (teh mint) + سكر خفيف (sedikit gula).'
          },
          {
            transcript: 'امشي على طول، وبعدين ادخل يمين هتلاقي الصيدلية قدامك.',
            transliteration: 'Imshi ‘ala ṭūl, wi ba‘dēn idkhul yamīn hatlā’i iṣ-ṣaydaliyya uddāmak.',
            question: 'Di mana letak apotek menurut petunjuk itu?',
            options: ['Setelah lurus lalu belok kanan', 'Di belakang stasiun', 'Lantai dua mall', 'Belok kiri di persimpangan pertama'],
            answer: 'Setelah lurus lalu belok kanan',
            explanation: 'امشي على طول (jalan lurus), ادخل يمين (belok kanan), الصيدلية (apotek).'
          },
          {
            transcript: 'إزيك يا صاحبي؟ تعال نتغدى سوا بعد الشغل النهارده.',
            transliteration: 'Izzayyak ya ṣāḥbi? Ta‘āla nitghadda sawa ba‘d ish-shughl in-naharda.',
            question: 'Kapan mereka diajak makan siang/makan bersama?',
            options: ['Setelah kerja hari ini', 'Besok pagi sebelum kerja', 'Minggu depan', 'Malam tahun baru'],
            answer: 'Setelah kerja hari ini',
            explanation: 'بعد الشغل النهارده berarti "setelah kerja hari ini".'
          }
        ]
      : [
          {
            transcript: dialect === 'saudi' ? 'لو سمحت، بكم هذا الثوب؟ غالي مرة، تقدر تنقص شوية؟' : 'لو سمحت، كم ذا القميص؟ غالي قوي، تقدر تنقص شوية؟',
            transliteration: dialect === 'saudi' ? 'Law samaḥt, bikam hādha ath-thawb? Ghāli marra, tiqdar tunaqqis shuwayya?' : 'Law samaḥt, kam dha al-qamīṣ? Ghāli qawi, tiqdar tunaqqis shuwayya?',
            question: 'Apa yang sedang dilakukan pembicara?',
            options: ['Menanyakan harga dan meminta diskon', 'Mencari hotel murah', 'Memesan makanan', 'Menanyakan arah masjid'],
            answer: 'Menanyakan harga dan meminta diskon',
            explanation: 'Pembicara bertanya harga dan meminta potongan (تنقص شوية).'
          },
          {
            transcript: dialect === 'saudi' ? 'أنا مستعجل دحين عشان عندي اجتماع الساعة تسعة الصباح.' : 'أنا مستعجل ذلحين عشان عندي اجتماع الساعة تسعة الصبح.',
            transliteration: dialect === 'saudi' ? 'Ana musta‘jil dahin ‘ashān ‘andi ijtima‘ as-sā‘a tis‘a aṣ-ṣabāḥ.' : 'Ana musta‘jil dhalḥīn ‘ashān ‘andi ijtima‘ as-sā‘a tis‘a aṣ-ṣubḥ.',
            question: 'Mengapa pembicara terburu-buru?',
            options: ['Karena ada rapat jam 9 pagi', 'Karena hujan deras', 'Karena lapar', 'Karena lupa dompet'],
            answer: 'Karena ada rapat jam 9 pagi',
            explanation: 'مستعجل (buru-buru) karena عندي اجتماع الساعة تسعة (ada rapat jam 9).'
          },
          {
            transcript: dialect === 'saudi' ? 'أبغى كاسة شاي بالنعناع، سكر خفيف يعطيك العافية.' : 'اشتي كاس شاي بالنعناع، سكر قليل لو سمحت.',
            transliteration: dialect === 'saudi' ? 'Abgha kāsat shāy bin-na‘nā‘, sukkar khafīf ya‘ṭīk al-‘āfiyah.' : 'Ashti kās shāy bin-na‘nā‘, sukkar qalīl law samaḥt.',
            question: 'Minuman apa yang dipesan?',
            options: ['Teh mint dengan sedikit gula', 'Kopi susu manis', 'Air panas saja', 'Jus jeruk'],
            answer: 'Teh mint dengan sedikit gula',
            explanation: `${dialect === 'saudi' ? 'أبغى (abgha)' : 'اشتي (ashti)'} artinya "saya mau", memesan شاي بالنعناع (teh mint) sedikit gula.`
          },
          {
            transcript: 'روح سيدة على طول وبعدين لف يمين، بتلاقي السوق هناك.',
            transliteration: 'Rūḥ sīda ‘ala ṭūl wi ba‘dēn liff yamīn, bitlāqi as-sūq hunāk.',
            question: 'Ke arah mana harus berbelok untuk ke pasar?',
            options: ['Belok kanan setelah jalan lurus', 'Belok kiri', 'Kembali ke belakang', 'Naik tangga'],
            answer: 'Belok kanan setelah jalan lurus',
            explanation: 'روح سيدة (jalan lurus) lalu لف يمين (belok kanan).'
          },
          {
            transcript: dialect === 'saudi' ? 'كيف حالك يا أخوي؟ يلا نروح نتغدى بعد الدوام.' : 'كيف حالك يا خي؟ يلا نروح نتغدى بعد الشغل.',
            transliteration: dialect === 'saudi' ? 'Kēf ḥālak ya akhūy? Yalla nirūḥ nitghadda ba‘d ad-dawām.' : 'Kēf ḥālak ya khi? Yalla nirūḥ nitghadda ba‘d ash-shughl.',
            question: 'Apa ajakan dalam kalimat tersebut?',
            options: ['Pergi makan setelah selesai kerja', 'Tidur siang di kantor', 'Membeli tiket pesawat', 'Belajar grammar bersama'],
            answer: 'Pergi makan setelah selesai kerja',
            explanation: 'يلا نروح نتغدى (ayo pergi makan) بعد الدوام/الشغل (setelah kerja).'
          }
        ];

  return {
    lang: isZh ? 'zh' : 'ar',
    dialect: isZh ? undefined : dialect,
    level,
    theme: themeLabel || (isZh ? 'Percakapan Harian Mandarin' : `Percakapan ${dialectInfo.shortLabel}`),
    items: balanceQuizItems(items, `${getJakartaDateKey()}:listening:${lang}:${dialect}:${level}`),
    source: 'fallback'
  };
}

export async function generateMultilangListeningLesson({
  lang = 'zh',
  dialect = 'yemen',
  level = 'menengah',
  theme = 'daily',
  themeLabel = 'Kehidupan Sehari-hari'
}) {
  const l = normalizeLang(lang) === 'zh' ? 'zh' : 'ar';
  const d = normalizeDialect(dialect);
  const dialectInfo = getDialectInfo(d);
  const targetDesc =
    l === 'zh'
      ? 'Bahasa Mandarin (普通话, Hanzi disederhanakan)'
      : `Bahasa Arab Suqiyyah — dialek ${dialectInfo.label} (${dialectInfo.promptGuide})`;

  const prompt = `Kamu adalah tutor listening ${targetDesc}.
Buatkan tepat 5 soal latihan LISTENING dengan skenario percakapan berbeda!

Level: ${level}
Tema: ${themeLabel} (${theme})

TUGAS:
1. transcript: 1-2 kalimat lisan natural dalam ${l === 'zh' ? 'Hanzi Mandarin' : `tulisan Arab dialek ${dialectInfo.shortLabel}`} yang akan dibacakan TTS.
2. transliteration: ${l === 'zh' ? 'Pinyin bernada lengkap' : 'transliterasi Latin akurat'} (akan ditampilkan SETELAH siswa menjawab agar mereka tetap belajar mendengar).
3. question, options (4 opsi, 1 benar), answer, explanation: WAJIB dalam Bahasa Indonesia yang jelas dan singkat.

Jawab HANYA JSON valid:
{
  "theme": "${themeLabel}",
  "items": [
    {
      "transcript": "...",
      "transliteration": "...",
      "question": "pertanyaan Bahasa Indonesia",
      "options": ["A", "B", "C", "D"],
      "answer": "teks persis opsi benar",
      "explanation": "penjelasan Bahasa Indonesia termasuk arti kata kunci"
    }
  ]
}`;

  try {
    const raw = await generateTextWithGemini({
      input: prompt,
      model: 'gemini-helium',
      expectJson: true,
      thinkingLevel: 'low',
      timeoutMs: 14000,
      totalTimeoutMs: 24000
    });
    const parsed = extractJsonFromText(raw);
    if (parsed && Array.isArray(parsed.items) && parsed.items.length >= 3) {
      return {
        lang: l,
        dialect: l === 'ar' ? d : undefined,
        level,
        theme: parsed.theme || themeLabel,
        items: balanceQuizItems(parsed.items.slice(0, 5), `${getJakartaDateKey()}:listening:${l}:${d}:${level}:${theme}`),
        source: 'gemini'
      };
    }
  } catch (err) {
    console.warn(`[Multilang Listening Fallback] (${l}/${d}):`, err?.message || err);
  }

  return buildFallbackListeningPayload({ lang: l, dialect: d, level, themeLabel });
}
