import { getJakartaDateKey, balanceQuizItems, hasIndonesianListeningLeak } from '../dailyLessonLock.js';
import { generateTextWithGemini, extractJsonFromText } from '../gemini.js';
import { normalizeLang, normalizeDialect } from '../langConfig.js';
import { generateMultilangListeningLesson } from './multilang.js';
import {
  computeListeningSignature,
  getExcludedListeningSignatures,
  getRecentListeningSnippets,
  mergeListeningHistory,
  recordListeningItems,
  filterUnseenListeningItems
} from '../listeningHistory.js';

export const LISTENING_LEVEL_META = {
  mudah: {
    id: 'mudah',
    label: 'Mudah (A1–A2)',
    shortLabel: 'Mudah',
    icon: '🌱',
    cefr: 'A1–A2',
    speechRate: 0.85,
    desc: 'Audio santai, kalimat pendek & situasi harian bervariasi',
    styleGuide: 'Use short, clear everyday spoken English (2 short sentences, ~20–32 words per audio). Keep vocabulary common and friendly (A1–A2), but vary contexts and question types heavily so it is NEVER monotonous.'
  },
  sedang: {
    id: 'sedang',
    label: 'Sedang (B1–B2)',
    shortLabel: 'Sedang',
    icon: '📘',
    cefr: 'B1–B2',
    speechRate: 0.95,
    desc: 'Kecepatan normal, percakapan praktis kampus, perjalanan & kerja',
    styleGuide: 'Use natural B1–B2 spoken English (2–3 sentences, ~30–48 words per audio) with realistic paraphrases, workplace/campus/travel situations, and plausible distractor options.'
  },
  sulit: {
    id: 'sulit',
    label: 'Sulit (C1)',
    shortLabel: 'Sulit',
    icon: '🔥',
    cefr: 'C1',
    speechRate: 1.05,
    desc: 'Kecepatan alami, seminar, nuansa makna & inferensi mendalam',
    styleGuide: 'Use polished C1 spoken English (2–4 sentences, ~40–62 words per audio) with academic/conference/policy nuances, implied meaning, speaker attitude, and subtle paraphrased options.'
  }
};

export const LISTENING_THEMES = [
  { id: 'daily', label: '💬 Percakapan Sehari-hari', en: 'Everyday English Conversation' },
  { id: 'travel', label: '✈️ Bandara & Perjalanan', en: 'Airport and Travel Conversations' },
  { id: 'office', label: '💼 Dunia Kerja & Kantor', en: 'Workplace and Office Communication' },
  { id: 'shopping', label: '🛍️ Belanja & Restoran', en: 'Shopping and Restaurant Dialogues' },
  { id: 'academic', label: '🎓 Perkuliahan & Pendidikan', en: 'University Lectures and Academic Life' },
  { id: 'seminar', label: '🎤 Konferensi & Seminar', en: 'International Conferences and Seminars' },
  { id: 'research', label: '📚 Jurnal & Metodologi', en: 'Research Methodology and Academic Writing' },
  { id: 'health', label: '🩺 Kesehatan & Klinik', en: 'Health, Wellness, and Clinic Conversations' },
  { id: 'tech', label: '💻 Sains & Teknologi Digital', en: 'Science and Digital Technology' },
  { id: 'tarikh', label: '🏛️ Tarikh & Peradaban Islam', en: 'History of Islamic Civilization' },
  { id: 'fikih', label: '⚖️ Fikih & Hukum Islam', en: 'Islamic Jurisprudence Discussions in English' },
  { id: 'quran', label: '📖 Al-Quran & Hadis', en: 'Quran and Hadith Studies Explained in English' },
  { id: 'akhlak', label: '🕌 Akhlak & Adab Santri', en: 'Character Building, Ethics, and Student Manners' },
  { id: 'dakwah', label: '🎙️ Public Speaking & Dakwah', en: 'Public Speaking and Effective Communication' },
  { id: 'pesantren', label: '🏰 Kehidupan Pesantren', en: 'Boarding School Life and Management' },
  { id: 'muamalah', label: '🤝 Ekonomi Syariah', en: 'Ethical Finance and Islamic Economics' },
  { id: 'kitab', label: '📜 Nahwu & Shorof', en: 'Arabic Grammar Concepts Explained in English' },
  { id: 'tajwid', label: '🎵 Seni Qira\'ah & Tajwid', en: 'Recitation Arts and Vocal Discipline' }
];

export function normalizeListeningLevel(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (/(mudah|easy|dasar|beginner|pemula|basic|^a1|^a2)/.test(s)) return 'mudah';
  if (/(sulit|hard|lanjut|advanced|mahir|^c1|^c2)/.test(s)) return 'sulit';
  return 'sedang';
}

export function resolveListeningTheme(rawThemeOrId) {
  const raw = String(rawThemeOrId || '').trim();
  if (!raw) return LISTENING_THEMES[0];
  const byId = LISTENING_THEMES.find((t) => t.id === raw.toLowerCase());
  if (byId) return byId;
  const byExactEn = LISTENING_THEMES.find((t) => t.en.toLowerCase() === raw.toLowerCase());
  if (byExactEn) return byExactEn;
  const matchers = [
    [/\b(bandara|penerbangan|pesawat|perjalanan|travel|airport|flight)\b/i, 'travel'],
    [/\b(tarikh|sejarah|peradaban|history)\b/i, 'tarikh'],
    [/\b(percakapan|daily|harian)\b/i, 'daily'],
    [/\b(nahwu|shorof|kitab)\b/i, 'kitab'],
    [/\b(fikih|fiqih)\b|hukum islam/i, 'fikih'],
    [/\b(quran|hadis|hadith)\b/i, 'quran'],
    [/\b(kerja|kantor|office|work)\b/i, 'office'],
    [/\b(belanja|restoran|shopping|cafe)\b/i, 'shopping'],
    [/\b(kuliah|pendidikan|academic|university)\b/i, 'academic'],
    [/\b(akhlak|tasawuf|adab)\b/i, 'akhlak'],
    [/\b(dakwah|retorika)\b|public speaking/i, 'dakwah'],
    [/\bpesantren\b/i, 'pesantren'],
    [/\b(ekonomi|muamalah|syariah|finance)\b/i, 'muamalah'],
    [/\b(qira|tajwid)\b/i, 'tajwid'],
    [/\b(jurnal|metodologi|research)\b/i, 'research'],
    [/\b(konferensi|seminar|conference)\b/i, 'seminar'],
    [/\b(kesehatan|thibbun|health|clinic)\b/i, 'health'],
    [/\b(sains|teknologi|digital|tech|technology)\b/i, 'tech']
  ];
  for (const [pattern, id] of matchers) {
    if (pattern.test(raw)) {
      return LISTENING_THEMES.find((t) => t.id === id) || LISTENING_THEMES[0];
    }
  }
  const clean = raw.replace(/[^\x20-\x7E]/g, '').trim();
  return { id: 'custom', label: `🎧 ${clean || 'Listening'}`, en: clean || 'Everyday English Conversation' };
}

// Rich, diverse fallback banks per level (including multiple DIFFERENT travel/airport scenarios!)
// so even if AI is unavailable, users get fresh non-monotonous items filtered against listeningHistory.
const FALLBACK_BY_LEVEL = {
  mudah: [
    // Varied travel / airport scenarios (NOT just one delay story!)
    {
      themeId: 'travel',
      type: 'next_action',
      transcript: 'Excuse me, passengers for Surabaya must go to Gate Twelve now. Gate Five is closed for cleaning.',
      question: 'Where should passengers for Surabaya go now?',
      options: ['To Gate Twelve', 'To Gate Five', 'To the baggage hall', 'To the ticket desk'],
      answer: 'To Gate Twelve',
      explanation: 'Pengumuman meminta penumpang tujuan Surabaya pindah ke Gate Twelve (Pintu 12) karena Gate Five sedang dibersihkan.'
    },
    {
      themeId: 'travel',
      type: 'time_number',
      transcript: 'Your suitcase weighs twenty-four kilograms, sir. The free limit is twenty kilograms, so please move four kilos to your backpack.',
      question: 'How many kilograms must the man move?',
      options: ['Four kilograms', 'Twenty kilograms', 'Twenty-four kilograms', 'Ten kilograms'],
      answer: 'Four kilograms',
      explanation: 'Batas bagasi gratis 20 kg dan koper 24 kg, jadi penumpang diminta memindahkan 4 kg (four kilos) ke ransel.'
    },
    {
      themeId: 'travel',
      type: 'who_where',
      transcript: 'Could I have a window seat near the front? I want to take photos of the clouds and leave the plane quickly.',
      question: 'Which seat does the traveler want?',
      options: ['Window seat near the front', 'Aisle seat at the back', 'Middle seat by the exit', 'Any seat on the second floor'],
      answer: 'Window seat near the front',
      explanation: 'Penumpang meminta kursi dekat jendela di bagian depan (window seat near the front).'
    },
    {
      themeId: 'travel',
      type: 'detail_fact',
      transcript: 'The shuttle bus leaves every fifteen minutes from Exit B. Please keep your ticket ready for the driver.',
      question: 'What should passengers keep ready?',
      options: ['Their ticket', 'Their passport photo', 'Their boarding meal', 'Their hotel key'],
      answer: 'Their ticket',
      explanation: 'Pembicara mengingatkan penumpang untuk menyiapkan tiket (keep your ticket ready) bagi sopir bus.'
    },
    {
      themeId: 'travel',
      type: 'reason_why',
      transcript: 'Please put your laptop and water bottle in the grey tray. You can keep your shoes on at this checkpoint.',
      question: 'What must go inside the grey tray?',
      options: ['Laptop and water bottle', 'Shoes and jacket only', 'Wallet and watch only', 'Passport and glasses'],
      answer: 'Laptop and water bottle',
      explanation: 'Petugas keamanan meminta laptop dan botol air ditaruh di nampan abu-abu (grey tray).'
    },
    // Everyday / varied A1–A2 items so Mudah is NEVER monotonous
    {
      themeId: 'daily',
      type: 'time_number',
      transcript: 'Hi Dina, I will reach the station at half past seven. Let us meet near the blue coffee stand.',
      question: 'What time will the speaker arrive?',
      options: ['At 7:30', 'At 6:30', 'At 8:00', 'At 7:15'],
      answer: 'At 7:30',
      explanation: 'Frasa "half past seven" berarti pukul tujuh lewat tiga puluh menit (7:30).'
    },
    {
      themeId: 'shopping',
      type: 'detail_fact',
      transcript: 'Welcome to Fresh Market! Apples are two dollars per bag today, and orange juice is half price until noon.',
      question: 'Which item is half price until noon?',
      options: ['Orange juice', 'Fresh apples', 'White bread', 'Brown eggs'],
      answer: 'Orange juice',
      explanation: 'Audio menyebutkan jus jeruk (orange juice) dijual setengah harga hingga siang.'
    },
    {
      themeId: 'office',
      type: 'reason_why',
      transcript: 'Sorry, the printer on the second floor has no paper. Please use the machine inside Room 104 instead.',
      question: 'Why should the listener go to Room 104?',
      options: ['To use another printer', 'To attend a lunch meeting', 'To borrow a marker', 'To fix the Wi-Fi router'],
      answer: 'To use another printer',
      explanation: 'Printer di lantai dua kehabisan kertas, jadi disarankan memakai mesin cetak di Ruang 104.'
    },
    {
      themeId: 'academic',
      type: 'next_action',
      transcript: 'Our Tuesday class will move to the main hall because we have a guest speaker. Please bring a notebook and pen.',
      question: 'What should students bring to the main hall?',
      options: ['A notebook and pen', 'A tablet and charger', 'Two thick dictionaries', 'A printed certificate'],
      answer: 'A notebook and pen',
      explanation: 'Dosen meminta mahasiswa membawa buku catatan dan pena (notebook and pen).'
    },
    {
      themeId: 'health',
      type: 'detail_fact',
      transcript: 'Take one tablet after breakfast and drink plenty of warm water. Call the clinic if your fever stays high tomorrow.',
      question: 'When should the patient take the medicine?',
      options: ['After breakfast', 'Before sleeping', 'Before breakfast', 'Twice every hour'],
      answer: 'After breakfast',
      explanation: 'Petunjuk minum obat adalah satu tablet sesudah sarapan (after breakfast).'
    },
    {
      themeId: 'daily',
      type: 'who_where',
      transcript: 'Mom, I left my umbrella on the kitchen chair. Could you put it inside my green bag before I leave?',
      question: 'Where is the umbrella right now?',
      options: ['On the kitchen chair', 'Inside the green bag', 'Behind the front door', 'Under the sofa'],
      answer: 'On the kitchen chair',
      explanation: 'Pembicara menyebut payungnya masih tertinggal di kursi dapur (on the kitchen chair).'
    },
    {
      themeId: 'shopping',
      type: 'reason_why',
      transcript: 'This soup tastes really delicious, thank you! Could I please get a small spoon and one glass of iced tea?',
      question: 'What drink does the customer order?',
      options: ['Iced tea', 'Hot coffee', 'Orange juice', 'Mineral water'],
      answer: 'Iced tea',
      explanation: 'Pelanggan memesan segelas es teh (one glass of iced tea) dan sendok kecil.'
    },
    {
      themeId: 'tech',
      type: 'next_action',
      transcript: 'Your phone battery is down to five percent. Turn on power-saving mode so it lasts until you get home.',
      question: 'What advice does the speaker give?',
      options: ['Turn on power-saving mode', 'Delete all photos now', 'Restart the Wi-Fi modem', 'Increase screen brightness'],
      answer: 'Turn on power-saving mode',
      explanation: 'Karena baterai tinggal 5%, disarankan mengaktifkan mode hemat daya (power-saving mode).'
    },
    {
      themeId: 'academic',
      type: 'time_number',
      transcript: 'The library returns policy gives you fourteen days for regular books, and seven days for new magazines.',
      question: 'How long can you borrow a new magazine?',
      options: ['Seven days', 'Fourteen days', 'Three days', 'One full month'],
      answer: 'Seven days',
      explanation: 'Buku biasa dipinjamkan 14 hari, sedangkan majalah baru hanya 7 hari (seven days).'
    },
    {
      themeId: 'daily',
      type: 'detail_fact',
      transcript: 'Look at those dark clouds over the park. Let us walk faster so we reach the bus stop before it rains.',
      question: 'Why do they want to walk faster?',
      options: ['To avoid getting caught in rain', 'To buy fresh fruit early', 'To meet a taxi driver', 'To catch a late movie'],
      answer: 'To avoid getting caught in rain',
      explanation: 'Mereka berjalan lebih cepat agar sampai di halte bus sebelum hujan turun.'
    }
  ],
  sedang: [
    {
      themeId: 'travel',
      type: 'reason_why',
      transcript: 'Good afternoon. Due to a sudden thunderstorm in Singapore, our connecting flight has been rescheduled to 6:40 p.m. Meal vouchers are available at Counter C.',
      question: 'What is offered to passengers at Counter C?',
      options: ['Meal vouchers', 'Free hotel rooms', 'Refunds in cash', 'Extra luggage tags'],
      answer: 'Meal vouchers',
      explanation: 'Penumpang yang penerbangannya dijadwal ulang dapat mengambil voucer makan (meal vouchers) di Counter C.'
    },
    {
      themeId: 'travel',
      type: 'detail_fact',
      transcript: 'I accidentally booked my return ticket for Thursday instead of Friday. Fortunately, the airline lets me change the date without a fee if I do it online tonight.',
      question: 'How can the speaker avoid paying a change fee?',
      options: ['By changing the date online tonight', 'By calling early Friday morning', 'By upgrading to business class', 'By buying a brand new ticket'],
      answer: 'By changing the date online tonight',
      explanation: 'Maskapai membebaskan biaya perubahan jadwal jika diubah secara daring malam ini (online tonight).'
    },
    {
      themeId: 'travel',
      type: 'next_action',
      transcript: 'Attention all international arrivals: please keep your customs declaration QR code ready on your phone screen before approaching the electronic gates.',
      question: 'What should travelers display before the e-gates?',
      options: ['Customs declaration QR code', 'Printed boarding stub', 'Hotel booking invoice', 'Vaccination paper card'],
      answer: 'Customs declaration QR code',
      explanation: 'Penumpang diminta menampilkan kode QR deklarasi bea cukai di layar ponsel sebelum masuk pintu elektronik.'
    },
    {
      themeId: 'travel',
      type: 'who_where',
      transcript: 'If you lost your blue cabin bag on the train from the airport, stop by the Lost and Found office beside Platform One with a copy of your receipt.',
      question: 'Where is the Lost and Found office located?',
      options: ['Beside Platform One', 'Inside Terminal Three', 'Behind the taxi lane', 'Opposite the cafe'],
      answer: 'Beside Platform One',
      explanation: 'Kantor barang hilang (Lost and Found) terletak tepat di sebelah Peron Satu (Platform One).'
    },
    {
      themeId: 'office',
      type: 'reason_why',
      transcript: 'We pushed the client presentation back to Wednesday morning so the design team can update the charts with the latest survey numbers.',
      question: 'Why was the presentation postponed?',
      options: ['To update charts with new data', 'Because the projector broke down', 'Because the client is traveling', 'To print longer handouts'],
      answer: 'To update charts with new data',
      explanation: 'Presentasi diundur agar tim desain bisa memperbarui grafik dengan data survei terbaru.'
    },
    {
      themeId: 'academic',
      type: 'detail_fact',
      transcript: 'Before submitting your thesis proposal, make sure your literature review compares at least three recent journal articles instead of relying solely on textbooks.',
      question: 'What must the literature review include?',
      options: ['At least three recent journal articles', 'Only classic printed textbooks', 'Five interviews with freshmen', 'A summary of every course'],
      answer: 'At least three recent journal articles',
      explanation: 'Proposal tesis harus membandingkan minimal tiga artikel jurnal terbaru, bukan hanya buku teks.'
    },
    {
      themeId: 'seminar',
      type: 'next_action',
      transcript: 'Thank you for that insightful question. Since our time is nearly up, let us continue that discussion during the coffee break right outside the auditorium.',
      question: 'What does the speaker suggest doing?',
      options: ['Talking during the coffee break', 'Extending the lecture by an hour', 'Sending a letter next month', 'Canceling the next panel'],
      answer: 'Talking during the coffee break',
      explanation: 'Karena waktu hampir habis, pembicara mengajak berdiskusi lanjutan saat rehat kopi di luar auditorium.'
    },
    {
      themeId: 'research',
      type: 'reason_why',
      transcript: 'Several reviewers noted that our sample size was too small to generalize across provinces. Adding two rural districts should strengthen our validity.',
      question: 'How will the team improve the study?',
      options: ['By adding two rural districts', 'By shortening the questionnaire', 'By removing older citations', 'By translating into Arabic'],
      answer: 'By adding two rural districts',
      explanation: 'Untuk memperkuat validitas sampel, tim berencana menambahkan dua kabupaten pedesaan.'
    },
    {
      themeId: 'health',
      type: 'detail_fact',
      transcript: 'Most people blame screen time for poor sleep, yet irregular meal hours and late afternoon caffeine often play an equally significant role.',
      question: 'What else can disturb sleep quality?',
      options: ['Irregular meals and late caffeine', 'Reading books in the morning', 'Drinking water after exercise', 'Taking short afternoon walks'],
      answer: 'Irregular meals and late caffeine',
      explanation: 'Selain layar ponsel, jam makan tak teratur dan kafein sore hari turut mengganggu tidur.'
    },
    {
      themeId: 'daily',
      type: 'time_number',
      transcript: 'I have been practicing English podcasts for twenty minutes every morning before work. Within six weeks, understanding natural speed felt far less stressful.',
      question: 'How long did it take to feel a clear change?',
      options: ['Within six weeks', 'Within two days', 'After one full year', 'After three months'],
      answer: 'Within six weeks',
      explanation: 'Pembicara merasakan perubahan signifikan dalam waktu enam minggu (within six weeks).'
    }
  ],
  sulit: [
    {
      themeId: 'travel',
      type: 'inference',
      transcript: 'Although the airline touted its seamless biometric boarding, the system froze during peak hours, forcing staff to revert to manual checks and frustrating business flyers.',
      question: 'What can be inferred about the new boarding system?',
      options: ['It struggled under heavy passenger demand', 'It eliminated every delay permanently', 'It replaced all airport security staff', 'It worked only on overnight flights'],
      answer: 'It struggled under heavy passenger demand',
      explanation: 'Sistem biometrik macet saat jam sibuk (peak hours), menyiratkan ia belum tangguh menghadapi lonjakan penumpang.'
    },
    {
      themeId: 'travel',
      type: 'attitude',
      transcript: 'While the carrier technically fulfilled its legal obligation by offering a partial voucher, passengers rightly felt shortchanged after spending nine hours stranded overnight.',
      question: 'How does the speaker view the airline\'s compensation?',
      options: ['Barely adequate for the hardship caused', 'Generous beyond passenger expectations', 'Illegal under international treaties', 'Completely unrelated to the delay'],
      answer: 'Barely adequate for the hardship caused',
      explanation: 'Penggunaan "technically fulfilled" dan "rightly felt shortchanged" menyiratkan kompensasi dirasa sangat kurang adil.'
    },
    {
      themeId: 'travel',
      type: 'detail_fact',
      transcript: 'Seasoned travelers advise booking early morning departures not merely for lower fares, but because weather disruptions tend to cascade exponentially later in the day.',
      question: 'Why are morning departures recommended?',
      options: ['Delays build up more later in the day', 'Airport lounges close before noon', 'Luggage checks are skipped at dawn', 'Afternoon planes carry less fuel'],
      answer: 'Delays build up more later in the day',
      explanation: 'Gangguan cuaca cenderung menumpuk berantai (cascade exponentially) seiring berjalannya hari.'
    },
    {
      themeId: 'seminar',
      type: 'inference',
      transcript: 'The keynote speaker praised the ambition of the national curriculum reform, yet pointedly questioned whether rural schools possess sufficient training capacity to implement it.',
      question: 'What is the speaker\'s main concern?',
      options: ['Lack of teacher readiness in rural areas', 'Too many students choosing engineering', 'Shortage of university dormitories', 'Declining interest in foreign travel'],
      answer: 'Lack of teacher readiness in rural areas',
      explanation: 'Pembicara mempertanyakan kesiapan/kapasitas pelatihan guru di sekolah pedesaan.'
    },
    {
      themeId: 'research',
      type: 'inference',
      transcript: 'Correlation between digital platform usage and exam gains appeared striking at first, yet vanished once we controlled for students\' baseline reading habits.',
      question: 'What did the deeper analysis reveal?',
      options: ['Reading habits drove the score difference', 'Digital apps directly doubled exam scores', 'Students stopped taking practice tests', 'The dataset lacked any exam results'],
      answer: 'Reading habits drove the score difference',
      explanation: 'Saat kebiasaan membaca awal dikontrol, korelasi aplikasi menghilang—artinya kebiasaan membaca adalah faktor utama.'
    },
    {
      themeId: 'muamalah',
      type: 'detail_fact',
      transcript: 'Transparency in profit-sharing contracts does more than fulfill ethical guidelines; it dramatically reduces litigation risk during unexpected market downturns.',
      question: 'What practical benefit does contract transparency bring?',
      options: ['It lowers the risk of legal disputes', 'It guarantees zero business losses', 'It removes the need for bookkeeping', 'It increases short-term inflation'],
      answer: 'It lowers the risk of legal disputes',
      explanation: 'Transparansi akad menurunkan risiko sengketa hukum (litigation risk) saat kondisi pasar memburuk.'
    },
    {
      themeId: 'tech',
      type: 'attitude',
      transcript: 'Automated summaries can accelerate initial literature screening, provided scholars resist the temptation to cite articles they have never scrutinized firsthand.',
      question: 'What tone does the speaker take toward AI summaries?',
      options: ['Cautiously supportive with clear limits', 'Completely hostile and dismissive', 'Overly enthusiastic without caveats', 'Indifferent to academic integrity'],
      answer: 'Cautiously supportive with clear limits',
      explanation: 'Pembicara mendukung penggunaannya sebagai alat bantu awal, namun mengingatkan batas kehati-hatian agar tetap membaca sumber asli.'
    },
    {
      themeId: 'tarikh',
      type: 'detail_fact',
      transcript: 'Far from merely preserving ancient Greek manuscripts, medieval scholars actively critiqued, tested, and extended them through empirical observation.',
      question: 'What misconception does the speaker challenge?',
      options: ['That scholars only copied old texts', 'That Greek texts were written in Arabic', 'That libraries lacked any astronomy books', 'That trade routes never reached Baghdad'],
      answer: 'That scholars only copied old texts',
      explanation: 'Pembicara membantah anggapan bahwa ilmuwan hanya menyalin teks kuno tanpa mengkritisi dan mengembangkannya.'
    },
    {
      themeId: 'dakwah',
      type: 'inference',
      transcript: 'Rhetorical polish rarely rescues a speech that lacks emotional honesty; audiences instinctively sense when a presenter performs rather than truly connects.',
      question: 'What makes a presentation truly effective?',
      options: ['Sincerity and genuine audience connection', 'Complex vocabulary and rapid delivery', 'Avoiding every personal anecdote', 'Reading directly from formal slides'],
      answer: 'Sincerity and genuine audience connection',
      explanation: 'Kalimat tersebut menekankan bahwa ketulusan dan koneksi nyata jauh lebih penting daripada retorika yang dipoles semata.'
    },
    {
      themeId: 'office',
      type: 'inference',
      transcript: 'Her proposal was met with polite applause during the board meeting, though several department heads noticeably avoided committing their budgets to the pilot phase.',
      question: 'How did the department heads really feel?',
      options: ['Hesitant to invest resources yet', 'Eager to fund the project immediately', 'Angry about the meeting schedule', 'Confused by the room location'],
      answer: 'Hesitant to invest resources yet',
      explanation: 'Menghindari komitmen anggaran meski bertepuk tangan sopan menunjukkan sikap ragu untuk berinvestasi.'
    }
  ]
};

function sanitizeListeningItems(rawItems, level) {
  if (!Array.isArray(rawItems)) return [];
  const valid = [];
  const seenLocal = new Set();
  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const transcript = String(item.transcript || '').trim();
    const question = String(item.question || '').trim();
    const rawOpts = Array.isArray(item.options) ? item.options.map((o) => String(o || '').trim()).filter(Boolean) : [];
    const answer = String(item.answer || '').trim();
    const explanation = String(item.explanation || '').trim();
    const type = String(item.type || 'detail_fact').trim() || 'detail_fact';
    if (!transcript || !question || rawOpts.length < 4 || !answer) continue;
    const opts = rawOpts.slice(0, 4);
    const matchedAnswer = opts.find((o) => o === answer) || opts.find((o) => o.toLowerCase() === answer.toLowerCase());
    if (!matchedAnswer) continue;
    const sig = computeListeningSignature({ transcript, question });
    if (seenLocal.has(sig)) continue;
    seenLocal.add(sig);
    valid.push({
      sig,
      type,
      level,
      transcript,
      question,
      options: opts,
      answer: matchedAnswer,
      explanation: explanation || `Jawaban tepat: "${matchedAnswer}" berdasarkan informasi di dalam audio.`
    });
  }
  return valid;
}

function shuffleWithSeed(arr, seedStr) {
  const out = [...arr];
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let state = hash >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function buildFallbackListeningItems(level, themeId, extraExcluded = [], seed = '') {
  const pool = (FALLBACK_BY_LEVEL[level] || FALLBACK_BY_LEVEL.sedang).map((it) => ({
    ...it,
    level,
    sig: computeListeningSignature(it)
  }));
  const excludedSet = getExcludedListeningSignatures(extraExcluded);

  const unseenTheme = pool.filter((it) => it.themeId === themeId && !excludedSet.has(it.sig));
  const unseenOther = pool.filter((it) => it.themeId !== themeId && !excludedSet.has(it.sig));
  const seenTheme = pool.filter((it) => it.themeId === themeId && excludedSet.has(it.sig));
  const seenOther = pool.filter((it) => it.themeId !== themeId && excludedSet.has(it.sig));

  // Strictly prioritize UNSEEN matching theme first, then unseen other themes so user never loops!
  const chosen = [
    ...shuffleWithSeed(unseenTheme, `${seed}:ut`),
    ...shuffleWithSeed(unseenOther, `${seed}:uo`),
    ...shuffleWithSeed(seenTheme, `${seed}:st`),
    ...shuffleWithSeed(seenOther, `${seed}:so`)
  ].slice(0, 10);

  return balanceQuizItems(chosen, `${seed}:fb`);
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

  // Merge client-supplied listening memory if provided
  if (Array.isArray(body.history) && body.history.length > 0) {
    mergeListeningHistory(body.history);
  }

  if (body.action === 'recordHistory' && Array.isArray(body.items)) {
    recordListeningItems(body.items, body.theme || '', body.level || '', todayKey);
    return res.status(200).json({ ok: true });
  }

  const level = normalizeListeningLevel(body.level || req.query?.level);
  const meta = LISTENING_LEVEL_META[level] || LISTENING_LEVEL_META.sedang;
  const resolvedTheme = resolveListeningTheme(body.themeId || body.theme || req.query?.theme);
  const reqLang = normalizeLang(body.lang || req.query?.lang);
  const reqDialect = normalizeDialect(body.dialect || req.query?.dialect);

  if (reqLang !== 'en') {
    const mlListening = await generateMultilangListeningLesson({
      lang: reqLang,
      dialect: reqDialect,
      level,
      theme: resolvedTheme.id,
      themeLabel: resolvedTheme.label
    });
    return res.status(200).json({
      ...mlListening,
      themeId: resolvedTheme.id,
      themeLabel: resolvedTheme.label,
      levelLabel: meta.label,
      speechRate: meta.speechRate
    });
  }

  const englishTheme = resolvedTheme.en;
  const excludeSigs = Array.isArray(body.excludeSigs) ? body.excludeSigs : [];
  const forceRefresh = Boolean(body.forceRefresh);
  const nonce = forceRefresh ? `${Date.now()}-${Math.floor(Math.random() * 9999)}` : `${todayKey}-${Math.floor(Math.random() * 9999)}`;

  const recentSnippets = getRecentListeningSnippets(englishTheme, level, 14);
  const avoidBlock = recentSnippets.length > 0
    ? `\nSTRICTLY FORBIDDEN — ALREADY HEARD SCENARIOS (NEVER repeat, paraphrase, or reuse these plots, flight delays, names, or numbers):\n${recentSnippets.map((s) => `- "${s}"`).join('\n')}\nEvery single one of the 10 items MUST be a 100% BRAND-NEW scenario with fresh settings, characters, times, prices, and situations!\n`
    : '';

  const typeVarietyGuide = level === 'mudah'
    ? `- Vary question types across the 10 items (do NOT repeat the same question pattern back-to-back!):
  * 2 "detail_fact" (specific item, color, rule, or fact)
  * 2 "time_number" (time, price, weight, gate, room, duration)
  * 2 "who_where" (speaker role, location, meeting spot, seat)
  * 2 "reason_why" (simple cause/reason)
  * 2 "next_action" (what the listener should do next)`
    : `- Vary question types across the 10 items (do NOT make them monotonous!):
  * 2 "detail_fact" (paraphrased key detail)
  * 2 "reason_why" (cause, motive, or problem)
  * 2 "next_action" (recommended action or solution)
  * 2 "inference" (implied meaning not stated word-for-word)
  * 2 "attitude" or "who_where" (speaker tone, intention, or context)`;

  const systemInstruction = `You are an expert English Listening Comprehension Test Creator for Indonesian university lecturers.
CRITICAL LANGUAGE RULE:
- "transcript", "question", "options", and "answer" MUST be written 100% strictly in natural, fluent ENGLISH ONLY. NEVER write Indonesian inside those 4 fields.
- "explanation" MUST be written in clear, helpful Bahasa Indonesia (2 short sentences) stating what the speaker said and why the correct answer fits.`;

  const prompt = `Generate exactly 10 BRAND-NEW multiple-choice English listening comprehension items about: "${englishTheme}".
Selected Difficulty Level: ${meta.label} (${meta.cefr}).
Unique Session Seed: ${nonce}.
${avoidBlock}
Level Calibration:
${meta.styleGuide}

Question Variety Rules:
${typeVarietyGuide}
Set each item's "type" field to one of: "detail_fact", "time_number", "who_where", "reason_why", "next_action", "inference", "attitude".

Strict Formatting Rules:
- Each "transcript" must be natural spoken English suitable for text-to-speech audio (use varied speakers, places, and fresh numbers/names).
- Each "question" must be written STRICTLY in English.
- Each "options" array must have exactly 4 distinct, plausible answers STRICTLY in English.
- KEEP EVERY OPTION CONCISE (2–8 words, strictly UNDER 52 characters per option) so every option displays cleanly inside Telegram inline buttons without truncation.
- "answer" must exactly match one string inside "options".
- "explanation" must briefly explain the clue in clear Bahasa Indonesia (1–2 sentences, do NOT reference option letters A/B/C/D).
- Balance correct answers evenly across A, B, C, and D.`;

  const jsonSchema = {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            type: { type: 'string' },
            transcript: { type: 'string' },
            question: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
            answer: { type: 'string' },
            explanation: { type: 'string' }
          },
          required: ['type', 'transcript', 'question', 'options', 'answer', 'explanation']
        }
      }
    },
    required: ['items']
  };

  const models = [
    { name: 'gemini-helium', thinkingLevel: 'minimal', timeoutMs: 15000, totalTimeoutMs: 18000 },
    { name: 'gemini-3.5-flash-lite', timeoutMs: 10000, totalTimeoutMs: 12000 }
  ];
  let lastError = '';

  for (const m of models) {
    try {
      const raw = await generateTextWithGemini({
        model: m.name,
        systemInstruction,
        input: prompt,
        expectJson: true,
        jsonSchema,
        ...(m.thinkingLevel ? { thinkingLevel: m.thinkingLevel } : {}),
        timeoutMs: m.timeoutMs,
        totalTimeoutMs: m.totalTimeoutMs
      });

      const parsed = extractJsonFromText(raw);
      const rawList = Array.isArray(parsed) ? parsed : parsed?.items;
      const cleaned = sanitizeListeningItems(rawList, level);
      const unseen = filterUnseenListeningItems(cleaned, excludeSigs);
      const chosenList = unseen.length >= 5 ? unseen : cleaned;

      if (chosenList.length >= 5) {
        const payload = { theme: englishTheme, items: chosenList };
        if (hasIndonesianListeningLeak(payload)) {
          lastError = `Model ${m.name} returned non-English text`;
          console.warn('[Listening Language Guard] Rejecting Indonesian leak from', m.name);
          continue;
        }
        const finalItems = balanceQuizItems(chosenList.slice(0, 10), `${nonce}:listening:${level}:${resolvedTheme.id}`);
        recordListeningItems(finalItems, englishTheme, level, todayKey);
        return res.status(200).json({
          theme: englishTheme,
          themeId: resolvedTheme.id,
          themeLabel: resolvedTheme.label,
          level,
          levelLabel: meta.label,
          speechRate: meta.speechRate,
          items: finalItems,
          source: 'ai'
        });
      }
    } catch (err) {
      lastError = err?.message || String(err);
      console.warn(`[Listening Failover] Model ${m.name} failed:`, lastError);
    }
  }

  console.warn('[Listening Fallback] Using diverse unseen fallback set:', lastError);
  const fallbackItems = buildFallbackListeningItems(level, resolvedTheme.id, excludeSigs, nonce);
  recordListeningItems(fallbackItems, englishTheme, level, todayKey);
  return res.status(200).json({
    theme: englishTheme,
    themeId: resolvedTheme.id,
    themeLabel: resolvedTheme.label,
    level,
    levelLabel: meta.label,
    speechRate: meta.speechRate,
    items: fallbackItems,
    source: 'fallback'
  });
}
