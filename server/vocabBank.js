import fs from 'fs';
import { getJakartaDateKey, balanceQuizItems } from './dailyLessonLock.js';

const VOCAB_BANK_FILE = '/tmp/inggrisku_vocab_bank.json';
const MAX_BANK_SIZE = 500;
const vocabBankMap = new Map();
let diskLoaded = false;

export const VOCAB_CATEGORY_META = {
  kampus: {
    id: 'kampus',
    label: 'Vocab Kampus',
    shortLabel: 'Kampus',
    icon: '🎓',
    desc: 'Kuliah, riset, jurnal, seminar & bimbingan',
    promptFocus: 'university campus life, teaching, thesis defense, academic journals, research methodology, and scholarly seminars'
  },
  harian: {
    id: 'harian',
    label: 'Vocab Harian',
    shortLabel: 'Harian',
    icon: '☕',
    desc: 'Obrolan santai, rumah, belanja, travel & emosi',
    promptFocus: 'natural everyday conversations, daily routines, family, shopping, travel, dining, feelings, and friendly chats'
  },
  kerja: {
    id: 'kerja',
    label: 'Vocab Kerja',
    shortLabel: 'Kerja',
    icon: '💼',
    desc: 'Rapat, email kantor, negosiasi & manajemen proyek',
    promptFocus: 'workplace meetings, professional emails, deadlines, teamwork, client communication, leadership, and project management'
  }
};

export const VOCAB_LEVEL_META = {
  mudah: {
    id: 'mudah',
    label: 'Mudah (A1–A2)',
    shortLabel: 'Mudah',
    icon: '🌱',
    cefr: 'A1–A2',
    guide: 'high-frequency foundational words (A1–A2) with very short, clear everyday meanings and simple sentences'
  },
  sedang: {
    id: 'sedang',
    label: 'Sedang (B1–B2)',
    shortLabel: 'Sedang',
    icon: '📘',
    cefr: 'B1–B2',
    guide: 'practical intermediate words (B1–B2) used often in real speech, emails, and articles'
  },
  sulit: {
    id: 'sulit',
    label: 'Sulit (C1)',
    shortLabel: 'Sulit',
    icon: '🔥',
    cefr: 'C1',
    guide: 'nuanced advanced words (C1) that elevate presentations, negotiations, essays, and academic writing'
  }
};

export function normalizeVocabCategory(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'kampus';
  if (/(harian|daily|sehari|everyday|santai|casual)/.test(s)) return 'harian';
  if (/(kerja|work|kantor|office|bisnis|business|karir|career|profesional)/.test(s)) return 'kerja';
  return 'kampus';
}

export function normalizeVocabLevel(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'sedang';
  if (/(mudah|easy|dasar|beginner|pemula|^a1|^a2)/.test(s)) return 'mudah';
  if (/(sulit|hard|lanjut|advanced|mahir|^c1|^c2)/.test(s)) return 'sulit';
  return 'sedang';
}

export function normalizeVocabKey(word) {
  return String(word || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, '')
    .replace(/\s+/g, ' ');
}

function getWordStem(word) {
  let w = normalizeVocabKey(word).split(' ')[0] || '';
  if (w.length <= 4) return w;
  if (w.endsWith('ation') && w.length > 7) w = w.slice(0, -5);
  else if (w.endsWith('ition') && w.length > 7) w = w.slice(0, -5);
  else if (w.endsWith('ment') && w.length > 6) w = w.slice(0, -4);
  else if (w.endsWith('ness') && w.length > 6) w = w.slice(0, -4);
  else if (w.endsWith('ing') && w.length > 6) w = w.slice(0, -3);
  else if (w.endsWith('ies') && w.length > 5) w = `${w.slice(0, -3)}y`;
  else if (w.endsWith('ied') && w.length > 5) w = `${w.slice(0, -3)}y`;
  else if (w.endsWith('ed') && w.length > 5) w = w.slice(0, -2);
  else if (w.endsWith('ly') && w.length > 5) w = w.slice(0, -2);
  else if (w.endsWith('es') && w.length > 5) w = w.slice(0, -2);
  else if (w.endsWith('s') && !w.endsWith('ss') && w.length > 4) w = w.slice(0, -1);
  if (w.endsWith('e') && w.length > 5) w = w.slice(0, -1);
  if (w.endsWith('at') && w.length > 6) w = w.slice(0, -2);
  return w;
}

export function isWordDuplicate(word, excludeSet) {
  const key = normalizeVocabKey(word);
  if (!key) return true;
  if (excludeSet.has(key)) return true;
  const stem = getWordStem(key);
  if (stem.length >= 5) {
    for (const ex of excludeSet) {
      if (getWordStem(ex) === stem && Math.abs(ex.length - key.length) <= 4) {
        return true;
      }
    }
  }
  return false;
}

function loadVocabBankFromDisk() {
  if (diskLoaded) return;
  diskLoaded = true;
  try {
    if (!fs.existsSync(VOCAB_BANK_FILE)) return;
    const raw = fs.readFileSync(VOCAB_BANK_FILE, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.words) ? parsed.words : [];
    for (const entry of items) {
      upsertEntry(entry, entry?.date || '');
    }
  } catch {
    // Ignore read errors
  }
}

function saveVocabBankToDisk() {
  try {
    const list = Array.from(vocabBankMap.values()).slice(-MAX_BANK_SIZE);
    fs.writeFileSync(VOCAB_BANK_FILE, JSON.stringify({ words: list }), 'utf8');
  } catch {
    // Ignore write errors
  }
}

function sanitizeEntry(raw, fallbackDate = getJakartaDateKey()) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const cleanWord = raw.trim();
    const key = normalizeVocabKey(cleanWord);
    if (!key) return null;
    return {
      word: cleanWord.charAt(0).toUpperCase() + cleanWord.slice(1),
      pronunciation: '',
      meaning: '',
      example: '',
      synonym: '',
      antonym: '',
      date: /^\d{4}-\d{2}-\d{2}$/.test(fallbackDate) ? fallbackDate : getJakartaDateKey()
    };
  }
  if (typeof raw !== 'object') return null;
  const cleanWord = String(raw.word || '').trim().slice(0, 60);
  const key = normalizeVocabKey(cleanWord);
  if (!key) return null;
  return {
    word: cleanWord.charAt(0).toUpperCase() + cleanWord.slice(1),
    pronunciation: String(raw.pronunciation || '').trim().slice(0, 80),
    meaning: String(raw.meaning || '').trim().slice(0, 140),
    example: String(raw.example || '').trim().slice(0, 260),
    synonym: String(raw.synonym || '').trim().slice(0, 60),
    antonym: String(raw.antonym || '').trim().slice(0, 60),
    date: /^\d{4}-\d{2}-\d{2}$/.test(raw.date || '') ? raw.date : (/^\d{4}-\d{2}-\d{2}$/.test(fallbackDate) ? fallbackDate : getJakartaDateKey())
  };
}

function upsertEntry(raw, fallbackDate = '') {
  const clean = sanitizeEntry(raw, fallbackDate || getJakartaDateKey());
  if (!clean) return false;
  const key = normalizeVocabKey(clean.word);
  const existing = vocabBankMap.get(key);
  if (!existing) {
    vocabBankMap.set(key, clean);
    return true;
  }
  let changed = false;
  if (!existing.meaning && clean.meaning) { existing.meaning = clean.meaning; changed = true; }
  if (!existing.pronunciation && clean.pronunciation) { existing.pronunciation = clean.pronunciation; changed = true; }
  if (!existing.example && clean.example) { existing.example = clean.example; changed = true; }
  if (!existing.synonym && clean.synonym) { existing.synonym = clean.synonym; changed = true; }
  if (!existing.antonym && clean.antonym) { existing.antonym = clean.antonym; changed = true; }
  if (clean.date && (!existing.date || clean.date < existing.date)) { existing.date = clean.date; changed = true; }
  return changed;
}

export function getVocabBankList({ days = 0 } = {}) {
  loadVocabBankFromDisk();
  const list = Array.from(vocabBankMap.values()).sort((a, b) => {
    const da = String(a.date || '');
    const db = String(b.date || '');
    if (da !== db) return db.localeCompare(da);
    return String(a.word || '').localeCompare(String(b.word || ''));
  });
  if (days > 0) {
    const today = new Date(`${getJakartaDateKey()}T00:00:00+07:00`);
    const cutoffMs = today.getTime() - (days - 1) * 86400000;
    const cutoffKey = getJakartaDateKey(new Date(cutoffMs));
    return list.filter((item) => !item.date || item.date >= cutoffKey);
  }
  return list;
}

export function getExcludedWordNames(extraList = []) {
  loadVocabBankFromDisk();
  const seen = new Set();
  for (const key of vocabBankMap.keys()) {
    if (key) seen.add(key);
  }
  if (Array.isArray(extraList)) {
    for (const item of extraList) {
      const k = normalizeVocabKey(typeof item === 'string' ? item : item?.word);
      if (k) seen.add(k);
    }
  }
  return Array.from(seen);
}

export function mergeVocabEntries(entries, defaultDate = getJakartaDateKey()) {
  if (!Array.isArray(entries) || entries.length === 0) return false;
  loadVocabBankFromDisk();
  let changed = false;
  for (const entry of entries) {
    if (upsertEntry(entry, defaultDate)) changed = true;
  }
  if (vocabBankMap.size > MAX_BANK_SIZE) {
    const sorted = Array.from(vocabBankMap.entries()).sort((a, b) =>
      String(a[1].date || '').localeCompare(String(b[1].date || ''))
    );
    const excess = sorted.length - MAX_BANK_SIZE;
    for (let i = 0; i < excess; i++) {
      vocabBankMap.delete(sorted[i][0]);
    }
  }
  if (changed) saveVocabBankToDisk();
  return changed;
}

export function recordVocabBatch(words, dateKey = getJakartaDateKey()) {
  return mergeVocabEntries(words, dateKey);
}

export function getVocabBankCount() {
  loadVocabBankFromDisk();
  return vocabBankMap.size;
}

// Curated diverse bank: 3 categories (kampus, harian, kerja) × 3 levels (mudah, sedang, sulit)
// Every entry includes synonym, antonym, definitionEn, AND altExample (strictly DIFFERENT from example!)
const CURATED_FALLBACK_POOL = [
  // ======================== KAMPUS — MUDAH (A1–A2) ========================
  { category: 'kampus', level: 'mudah', word: 'Borrow', pronunciation: 'bo-rou', meaning: 'Meminjam', synonym: 'Rent', antonym: 'Lend', definitionEn: 'To take something temporarily and return it later', example: 'Students can borrow three books from the library.', altExample: 'May I borrow your pen to sign the attendance sheet?' },
  { category: 'kampus', level: 'mudah', word: 'Attend', pronunciation: 'e-tend', meaning: 'Menghadiri', synonym: 'Join', antonym: 'Skip', definitionEn: 'To be present at a class, event, or meeting', example: 'All freshmen must attend the morning orientation.', altExample: 'She forgot to attend the extra math session on Friday.' },
  { category: 'kampus', level: 'mudah', word: 'Review', pronunciation: 'ri-vyu', meaning: 'Mengulang / meninjau', synonym: 'Check', antonym: 'Ignore', definitionEn: 'To look over notes or work again carefully', example: 'Please review Chapter Two before tomorrow’s quiz.', altExample: 'Let us review the main points before leaving the room.' },
  { category: 'kampus', level: 'mudah', word: 'Prepare', pronunciation: 'pri-per', meaning: 'Mempersiapkan', synonym: 'Ready', antonym: 'Neglect', definitionEn: 'To make yourself or something ready for a task', example: 'We need to prepare our slides for class.', altExample: 'Did you prepare a short outline for your talk?' },
  { category: 'kampus', level: 'mudah', word: 'Explain', pronunciation: 'iks-plein', meaning: 'Menjelaskan', synonym: 'Describe', antonym: 'Confuse', definitionEn: 'To make an idea clear and easy to understand', example: 'The teacher will explain the new grammar rule.', altExample: 'Could you explain that example in simpler words?' },
  { category: 'kampus', level: 'mudah', word: 'Discuss', pronunciation: 'dis-kas', meaning: 'Mendiskusikan', synonym: 'Talk over', antonym: 'Avoid', definitionEn: 'To talk about a topic with other people', example: 'Groups will discuss the short story for ten minutes.', altExample: 'We plan to discuss your topic after lunch today.' },

  // ======================== KAMPUS — SEDANG (B1–B2) ========================
  { category: 'kampus', level: 'sedang', word: 'Clarify', pronunciation: 'kle-ri-fai', meaning: 'Memperjelas', synonym: 'Explain', antonym: 'Confuse', definitionEn: 'To make a confusing statement easy to understand', example: 'Please clarify your methodology before data collection.', altExample: 'A quick diagram can clarify how the survey stages connect.' },
  { category: 'kampus', level: 'sedang', word: 'Evaluate', pronunciation: 'i-val-yu-eit', meaning: 'Mengevaluasi / menilai', synonym: 'Assess', antonym: 'Overlook', definitionEn: 'To judge the quality or value of something carefully', example: 'We evaluate each proposal using clear academic criteria.', altExample: 'Panelists will evaluate the posters during the afternoon break.' },
  { category: 'kampus', level: 'sedang', word: 'Consistent', pronunciation: 'ken-sis-ten', meaning: 'Konsisten / ajeg', synonym: 'Steady', antonym: 'Irregular', definitionEn: 'Happening in the same reliable way over time', example: 'Consistent feedback helps students improve every week.', altExample: 'Her study routine stays consistent even during holiday breaks.' },
  { category: 'kampus', level: 'sedang', word: 'Relevant', pronunciation: 're-le-ven', meaning: 'Relevan / berkaitan', synonym: 'Related', antonym: 'Irrelevant', definitionEn: 'Closely connected to the topic being discussed', example: 'Cite only relevant journals from the last five years.', altExample: 'Please keep your comments relevant to the chapter question.' },
  { category: 'kampus', level: 'sedang', word: 'Acknowledge', pronunciation: 'ek-no-lij', meaning: 'Mengakui / mengapresiasi', synonym: 'Admit', antonym: 'Deny', definitionEn: 'To accept or state openly that something is true', example: 'Good researchers acknowledge the limits of their study.', altExample: 'The speaker paused to acknowledge the volunteers who helped.' },
  { category: 'kampus', level: 'sedang', word: 'Facilitate', pronunciation: 'fe-si-li-teit', meaning: 'Memfasilitasi', synonym: 'Assist', antonym: 'Hinder', definitionEn: 'To make a process or discussion easier to happen', example: 'Small groups facilitate deeper reading discussions.', altExample: 'Digital whiteboards facilitate live brainstorming in large halls.' },

  // ======================== KAMPUS — SULIT (C1) ========================
  { category: 'kampus', level: 'sulit', word: 'Scrutinize', pronunciation: 'skru-ti-nais', meaning: 'Meneliti sangat cermat', synonym: 'Examine', antonym: 'Glance over', definitionEn: 'To inspect details closely and critically', example: 'Reviewers scrutinize every table before publishing a paper.', altExample: 'Auditors decided to scrutinize the grant receipts line by line.' },
  { category: 'kampus', level: 'sulit', word: 'Synthesize', pronunciation: 'sin-the-sais', meaning: 'Mensintesis / memadukan', synonym: 'Combine', antonym: 'Separate', definitionEn: 'To merge ideas from different sources into one whole', example: 'Your review must synthesize studies across three decades.', altExample: 'Strong conclusions synthesize theory with fresh field evidence.' },
  { category: 'kampus', level: 'sulit', word: 'Ambiguous', pronunciation: 'em-bi-gyu-es', meaning: 'Ambigu / makna ganda', synonym: 'Vague', antonym: 'Explicit', definitionEn: 'Open to more than one possible interpretation', example: 'Avoid ambiguous wording when writing final exam prompts.', altExample: 'The treaty clause sounded ambiguous to both legal teams.' },
  { category: 'kampus', level: 'sulit', word: 'Plausible', pronunciation: 'plo-ze-bel', meaning: 'Masuk akal', synonym: 'Believable', antonym: 'Absurd', definitionEn: 'Seeming reasonable or likely to be true', example: 'That is a plausible explanation for the survey gap.', altExample: 'She offered a plausible hypothesis backed by pilot data.' },
  { category: 'kampus', level: 'sulit', word: 'Implicit', pronunciation: 'im-pli-sit', meaning: 'Tersirat', synonym: 'Implied', antonym: 'Explicit', definitionEn: 'Suggested indirectly without being stated directly', example: 'Spot the implicit assumption inside the author’s claim.', altExample: 'There was an implicit agreement to respect everyone’s time.' },
  { category: 'kampus', level: 'sulit', word: 'Substantial', pronunciation: 'seb-sten-syel', meaning: 'Besar / substansial', synonym: 'Significant', antonym: 'Minimal', definitionEn: 'Large in amount, importance, or real impact', example: 'The team collected a substantial set of interviews.', altExample: 'Solar panels led to a substantial drop in electricity bills.' },

  // ======================== HARIAN — MUDAH (A1–A2) ========================
  { category: 'harian', level: 'mudah', word: 'Tidy', pronunciation: 'tai-di', meaning: 'Rapi dan bersih', synonym: 'Neat', antonym: 'Messy', definitionEn: 'Arranged neatly with everything in its proper place', example: 'Please keep the kitchen table tidy after dinner.', altExample: 'His bedroom looks very tidy before guests arrive.' },
  { category: 'harian', level: 'mudah', word: 'Polite', pronunciation: 'pe-lait', meaning: 'Sopan', synonym: 'Courteous', antonym: 'Rude', definitionEn: 'Showing good manners and respect to others', example: 'The waiter was very polite when taking our order.', altExample: 'Always give a polite reply when neighbors greet you.' },
  { category: 'harian', level: 'mudah', word: 'Crowded', pronunciation: 'krau-did', meaning: 'Ramai / penuh sesak', synonym: 'Packed', antonym: 'Empty', definitionEn: 'Full of too many people in one space', example: 'The morning train is usually crowded on Mondays.', altExample: 'Let us eat elsewhere because that cafe is crowded.' },
  { category: 'harian', level: 'mudah', word: 'Fresh', pronunciation: 'fresh', meaning: 'Segar / baru', synonym: 'Crisp', antonym: 'Stale', definitionEn: 'Clean, newly made, or full of natural energy', example: 'I bought fresh vegetables at the local market.', altExample: 'Open the window to let some fresh air inside.' },
  { category: 'harian', level: 'mudah', word: 'Quiet', pronunciation: 'kwai-et', meaning: 'Tenang / sunyi', synonym: 'Calm', antonym: 'Noisy', definitionEn: 'Making very little sound or disturbance', example: 'Our neighborhood gets quiet after nine at night.', altExample: 'She prefers a quiet corner when drinking morning tea.' },
  { category: 'harian', level: 'mudah', word: 'Cheap', pronunciation: 'chip', meaning: 'Murah', synonym: 'Affordable', antonym: 'Expensive', definitionEn: 'Costing very little money to buy', example: 'That small bakery sells cheap and tasty bread.', altExample: 'Taking the city bus is cheap during rush hour.' },

  // ======================== HARIAN — SEDANG (B1–B2) ========================
  { category: 'harian', level: 'sedang', word: 'Convenient', pronunciation: 'ken-vi-nyen', meaning: 'Praktis / mudah dijangkau', synonym: 'Handy', antonym: 'Inconvenient', definitionEn: 'Easy to reach or fitting your schedule smoothly', example: 'Online grocery delivery is convenient for busy parents.', altExample: 'This hotel sits in a convenient spot near the station.' },
  { category: 'harian', level: 'sedang', word: 'Reliable', pronunciation: 'ri-lai-e-bel', meaning: 'Dapat diandalkan', synonym: 'Dependable', antonym: 'Unreliable', definitionEn: 'Always able to be trusted to work or help well', example: 'He is a reliable friend who keeps every promise.', altExample: 'We need a reliable mechanic before driving out of town.' },
  { category: 'harian', level: 'sedang', word: 'Exhausted', pronunciation: 'ig-zos-tid', meaning: 'Sangat lelah', synonym: 'Drained', antonym: 'Energetic', definitionEn: 'Feeling completely out of physical or mental energy', example: 'After the long hike, everyone felt exhausted.', altExample: 'I am exhausted today because I slept only four hours.' },
  { category: 'harian', level: 'sedang', word: 'Generous', pronunciation: 'je-ne-res', meaning: 'Dermawan / murah hati', synonym: 'Kind', antonym: 'Stingy', definitionEn: 'Happy to give time, help, or money freely', example: 'Our neighbor was generous with fresh mangoes from her tree.', altExample: 'Thanks for your generous offer to drive me home.' },
  { category: 'harian', level: 'sedang', word: 'Cheerful', pronunciation: 'chir-ful', meaning: 'Ceria / gembira', synonym: 'Joyful', antonym: 'Gloomy', definitionEn: 'Noticeably happy, smiling, and positive in mood', example: 'Her cheerful laugh brightened the whole living room.', altExample: 'Stay cheerful even when the rain cancels our picnic.' },
  { category: 'harian', level: 'sedang', word: 'Cautious', pronunciation: 'ko-syes', meaning: 'Berhati-hati', synonym: 'Careful', antonym: 'Reckless', definitionEn: 'Taking care to avoid risks or sudden mistakes', example: 'Be cautious when riding a scooter on wet roads.', altExample: 'Travelers stay cautious with their bags inside busy markets.' },

  // ======================== HARIAN — SULIT (C1) ========================
  { category: 'harian', level: 'sulit', word: 'Resilient', pronunciation: 'ri-zi-li-en', meaning: 'Tangguh / cepat bangkit', synonym: 'Adaptable', antonym: 'Fragile', definitionEn: 'Able to recover quickly from setbacks or stress', example: 'Resilient people learn calmly from difficult days.', altExample: 'The small coastal town proved remarkably resilient after the storm.' },
  { category: 'harian', level: 'sulit', word: 'Tactful', pronunciation: 'takt-ful', meaning: 'Bijak menjaga perasaan', synonym: 'Diplomatic', antonym: 'Blunt', definitionEn: 'Sensitive when speaking so you do not offend others', example: 'She gave a tactful answer about the salty soup.', altExample: 'Being tactful helps families resolve disagreements peacefully.' },
  { category: 'harian', level: 'sulit', word: 'Spontaneous', pronunciation: 'spon-tei-ni-es', meaning: 'Spontan / tanpa rencana', synonym: 'Impulsive', antonym: 'Planned', definitionEn: 'Done naturally on the spot without prior planning', example: 'We took a spontaneous road trip to the beach.', altExample: 'Their spontaneous applause surprised the street musician.' },
  { category: 'harian', level: 'sulit', word: 'Reluctant', pronunciation: 'ri-lak-ten', meaning: 'Enggan / ragu-ragu', synonym: 'Hesitant', antonym: 'Eager', definitionEn: 'Unwilling to do something right away', example: 'He felt reluctant to try the spicy chili sauce.', altExample: 'Many guests were reluctant to leave the cozy campfire.' },
  { category: 'harian', level: 'sulit', word: 'Diligent', pronunciation: 'di-li-jent', meaning: 'Tekun dan teliti', synonym: 'Hardworking', antonym: 'Lazy', definitionEn: 'Showing steady care and effort in everything done', example: 'Diligent practice turned her hobby into a skill.', altExample: 'A diligent gardener checks the soil every single morning.' },
  { category: 'harian', level: 'sulit', word: 'Grateful', pronunciation: 'greit-ful', meaning: 'Penuh rasa syukur', synonym: 'Thankful', antonym: 'Ungrateful', definitionEn: 'Feeling warm appreciation for kindness received', example: 'I am deeply grateful for my family’s daily support.', altExample: 'The lost hiker felt grateful when rescuers spotted his light.' },

  // ======================== KERJA — MUDAH (A1–A2) ========================
  { category: 'kerja', level: 'mudah', word: 'Reply', pronunciation: 'ri-plai', meaning: 'Membalas pesan', synonym: 'Respond', antonym: 'Ignore', definitionEn: 'To answer an email, call, or question', example: 'Please reply to the client email before five.', altExample: 'I will reply to your text once the call ends.' },
  { category: 'kerja', level: 'mudah', word: 'Confirm', pronunciation: 'ken-ferm', meaning: 'Mengonfirmasi', synonym: 'Verify', antonym: 'Cancel', definitionEn: 'To state clearly that a plan or detail is true', example: 'Can you confirm our meeting time tomorrow?', altExample: 'The hotel texted to confirm our room booking.' },
  { category: 'kerja', level: 'mudah', word: 'Schedule', pronunciation: 'ske-jul', meaning: 'Menjadwalkan', synonym: 'Arrange', antonym: 'Postpone', definitionEn: 'To plan an exact date and time for an event', example: 'Let us schedule a quick call for Tuesday.', altExample: 'HR will schedule your interview next week.' },
  { category: 'kerja', level: 'mudah', word: 'Update', pronunciation: 'ap-deit', meaning: 'Memperbarui info', synonym: 'Refresh', antonym: 'Outdate', definitionEn: 'To give the newest facts or improve a file', example: 'Please update the sales chart every Friday.', altExample: 'Send a short update once the package arrives.' },
  { category: 'kerja', level: 'mudah', word: 'Assist', pronunciation: 'e-sist', meaning: 'Membantu', synonym: 'Support', antonym: 'Block', definitionEn: 'To help someone complete a task smoothly', example: 'New staff assist customers at the front desk.', altExample: 'Happy to assist you with the printer setup.' },
  { category: 'kerja', level: 'mudah', word: 'Approve', pronunciation: 'e-pruv', meaning: 'Menyetujui', synonym: 'Accept', antonym: 'Reject', definitionEn: 'To officially say yes to a plan or request', example: 'My manager must approve the travel budget.', altExample: 'The board voted to approve the new office layout.' },

  // ======================== KERJA — SEDANG (B1–B2) ========================
  { category: 'kerja', level: 'sedang', word: 'Postpone', pronunciation: 'pous-poun', meaning: 'Menunda jadwal', synonym: 'Delay', antonym: 'Advance', definitionEn: 'To move a meeting or deadline to a later time', example: 'We must postpone the product launch until May.', altExample: 'Heavy rain forced them to postpone the outdoor workshop.' },
  { category: 'kerja', level: 'sedang', word: 'Collaborate', pronunciation: 'ke-la-be-reit', meaning: 'Berkolaborasi', synonym: 'Cooperate', antonym: 'Compete', definitionEn: 'To work jointly with others toward one shared goal', example: 'Design and marketing teams collaborate on every campaign.', altExample: 'Two branches will collaborate to serve regional clients.' },
  { category: 'kerja', level: 'sedang', word: 'Prioritize', pronunciation: 'prai-o-ri-tais', meaning: 'Memprioritaskan', synonym: 'Rank first', antonym: 'Neglect', definitionEn: 'To decide which tasks matter most and do them first', example: 'Always prioritize urgent client bugs before small tweaks.', altExample: 'Learning to prioritize keeps your workday calm and focused.' },
  { category: 'kerja', level: 'sedang', word: 'Negotiate', pronunciation: 'ni-gou-syi-eit', meaning: 'Bernegosiasi', synonym: 'Bargain', antonym: 'Dictate', definitionEn: 'To discuss terms in order to reach a fair agreement', example: 'Both firms met to negotiate the shipping contract.', altExample: 'She tried to negotiate flexible hours for her team.' },
  { category: 'kerja', level: 'sedang', word: 'Delegate', pronunciation: 'de-li-geit', meaning: 'Mendelegasikan tugas', synonym: 'Assign', antonym: 'Hoard', definitionEn: 'To pass responsibility for a task to another teammate', example: 'Effective leaders delegate routine tasks with clear goals.', altExample: 'Feel free to delegate data entry so you can draft the deck.' },
  { category: 'kerja', level: 'sedang', word: 'Resolve', pronunciation: 'ri-zolv', meaning: 'Menyelesaikan masalah', synonym: 'Settle', antonym: 'Worsen', definitionEn: 'To find a clear solution to a problem or conflict', example: 'Support worked fast to resolve the billing error.', altExample: 'An honest chat can resolve misunderstandings early.' },

  // ======================== KERJA — SULIT (C1) ========================
  { category: 'kerja', level: 'sulit', word: 'Streamline', pronunciation: 'strim-lain', meaning: 'Menyederhanakan proses', synonym: 'Simplify', antonym: 'Complicate', definitionEn: 'To make a workflow faster and far more efficient', example: 'Shared templates streamline weekly reporting across offices.', altExample: 'Automation helped streamline invoice approval from days to minutes.' },
  { category: 'kerja', level: 'sulit', word: 'Mitigate', pronunciation: 'mi-ti-geit', meaning: 'Mengurangi risiko/dampak', synonym: 'Reduce', antonym: 'Aggravate', definitionEn: 'To make a risk, loss, or problem less severe', example: 'Backup servers mitigate downtime during peak traffic.', altExample: 'Clear written briefs mitigate costly project misunderstandings.' },
  { category: 'kerja', level: 'sulit', word: 'Allocate', pronunciation: 'a-lo-keit', meaning: 'Mengalokasikan sumber daya', synonym: 'Assign', antonym: 'Withhold', definitionEn: 'To distribute budget, staff, or time purposefully', example: 'Please allocate ten minutes for Q&A after the pitch.', altExample: 'Directors will allocate extra funds to staff training next quarter.' },
  { category: 'kerja', level: 'sulit', word: 'Endorse', pronunciation: 'en-dors', meaning: 'Mendukung secara resmi', synonym: 'Support', antonym: 'Oppose', definitionEn: 'To publicly approve or back a plan or policy', example: 'The executives chose to endorse the remote-work policy.', altExample: 'Several industry partners endorse the new safety standard.' },
  { category: 'kerja', level: 'sulit', word: 'Feasible', pronunciation: 'fi-ze-bel', meaning: 'Layak dilaksanakan', synonym: 'Practical', antonym: 'Impossible', definitionEn: 'Possible to complete realistically with current resources', example: 'Is launching the app by Friday truly feasible?', altExample: 'Consultants proposed a feasible budget for the expansion.' },
  { category: 'kerja', level: 'sulit', word: 'Consensus', pronunciation: 'ken-sen-ses', meaning: 'Kesepakatan bersama', synonym: 'Agreement', antonym: 'Dispute', definitionEn: 'General agreement reached by most people in a group', example: 'The board reached a consensus on next year’s targets.', altExample: 'After two hours of debate, consensus still seemed far away.' }
];

const EXTRA_SYN_ANT_DISTRACTORS = [
  'Forget', 'Delay', 'Break', 'Shout', 'Close', 'Quiet', 'Simple', 'Hidden',
  'Loud', 'Weak', 'Slow', 'Tiny', 'Risky', 'Broad', 'Harsh', 'Polite',
  'Clear', 'Sharp', 'Calm', 'Rough', 'Stiff', 'Loose', 'Bright', 'Dark'
];

function deterministicShuffle(arr, seedKey) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedKey.length; i++) {
    h ^= seedKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = (h >>> 0) || 1;
  const rng = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function escapeBlankRegex(word) {
  const safe = String(word || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${safe}\\w*\\b`, 'i');
}

function pickUniqueStrings(candidates, correctVal, count, seedKey) {
  const seen = new Set([String(correctVal || '').trim().toLowerCase()]);
  const filtered = [];
  for (const raw of candidates) {
    const val = String(raw || '').trim();
    const low = val.toLowerCase();
    if (!val || seen.has(low)) continue;
    seen.add(low);
    filtered.push(val);
  }
  return deterministicShuffle(filtered, seedKey).slice(0, count);
}

function buildDiverseMcqsFromWordSet(targetWords, distractorPool, seedKey, totalQuestions = 20) {
  const usable = targetWords.filter((w) => w && w.word && w.meaning);
  if (usable.length < 2) return [];
  const pool = (Array.isArray(distractorPool) && distractorPool.length >= 4 ? distractorPool : usable)
    .filter((w) => w && w.word && w.meaning);

  const pickWordOpts = (correctItem, mode, qIdx) => {
    const correctVal = mode === 'meaning-id' ? correctItem.meaning : correctItem.word;
    const otherVals = pool
      .filter((p) => normalizeVocabKey(p.word) !== normalizeVocabKey(correctItem.word))
      .map((p) => (mode === 'meaning-id' ? p.meaning : p.word));
    const distractors = pickUniqueStrings(otherVals, correctVal, 3, `${seedKey}:d:${qIdx}:${correctItem.word}`);
    return { options: [correctVal, ...distractors], answer: correctVal };
  };

  const quizzes = [];
  // Diverse 6-type rotation: fill_blank, synonym, antonym, en_to_id, id_to_en, definition_en
  const typeOrder = ['fill_blank', 'synonym', 'antonym', 'en_to_id', 'id_to_en', 'definition_en'];
  const allWordCandidates = CURATED_FALLBACK_POOL.flatMap((c) => [c.synonym, c.antonym].filter(Boolean));
  const fallbackDistractors = [...allWordCandidates, ...EXTRA_SYN_ANT_DISTRACTORS];

  for (let i = 0; i < totalQuestions; i++) {
    const w = usable[i % usable.length];
    const qType = typeOrder[i % typeOrder.length];
    const pron = w.pronunciation ? ` (/${w.pronunciation}/)` : '';
    // Strictly prefer altExample so fill_blank NEVER copies the explanation sentence!
    const freshEx = String(w.altExample || '').trim() && String(w.altExample).trim() !== String(w.example || '').trim()
      ? String(w.altExample).trim()
      : String(w.example || `In practice, people often use "${w.word.toLowerCase()}" in conversation.`).trim();
    const blanked = freshEx.replace(escapeBlankRegex(w.word), '_____');

    if (qType === 'fill_blank' && blanked !== freshEx) {
      const { options, answer } = pickWordOpts(w, 'word', i);
      quizzes.push({
        type: 'fill_blank',
        question: `Lengkapi kalimat baru ini:\n"${blanked}"`,
        options,
        answer,
        explanation: `• Kenapa benar: "${w.word}"${pron} berarti "${w.meaning}" dan paling pas mengisi konteks kalimat tersebut.\n• Kenapa salah: Opsi lain punya arti berbeda sehingga kalimat menjadi janggal.`
      });
    } else if (qType === 'synonym' && w.synonym) {
      const poolSyns = pool
        .filter((p) => normalizeVocabKey(p.word) !== normalizeVocabKey(w.word))
        .flatMap((p) => [p.antonym, p.synonym, p.word].filter(Boolean));
      const distractors = pickUniqueStrings([...poolSyns, ...fallbackDistractors], w.synonym, 3, `${seedKey}:syn:${i}:${w.word}`);
      quizzes.push({
        type: 'synonym',
        question: `Sinonim terdekat dari "${w.word}" adalah:`,
        options: [w.synonym, ...distractors],
        answer: w.synonym,
        explanation: `• Kenapa benar: "${w.word}"${pron} (${w.meaning}) bersinonim erat dengan "${w.synonym}".${w.antonym ? `\n• Kenapa salah: Perhatikan lawan katanya adalah "${w.antonym}", bukan "${w.synonym}".` : '\n• Kenapa salah: Opsi lain tidak memiliki kedekatan makna dengan kata tersebut.'}`
      });
    } else if (qType === 'antonym' && w.antonym) {
      const poolAnts = pool
        .filter((p) => normalizeVocabKey(p.word) !== normalizeVocabKey(w.word))
        .flatMap((p) => [p.synonym, p.word, p.antonym].filter(Boolean));
      const distractors = pickUniqueStrings([...poolAnts, w.synonym, ...fallbackDistractors], w.antonym, 3, `${seedKey}:ant:${i}:${w.word}`);
      quizzes.push({
        type: 'antonym',
        question: `Antonim (lawan kata) dari "${w.word}" adalah:`,
        options: [w.antonym, ...distractors],
        answer: w.antonym,
        explanation: `• Kenapa benar: Lawan kata dari "${w.word}"${pron} (${w.meaning}) adalah "${w.antonym}".${w.synonym ? `\n• Kenapa salah: Hati-hati, "${w.synonym}" adalah SINONIM (sama arti), bukan lawan kata!` : '\n• Kenapa salah: Opsi lain tidak berlawanan makna dengan kata kunci.'}`
      });
    } else if (qType === 'definition_en' && w.definitionEn) {
      const { options, answer } = pickWordOpts(w, 'word', i);
      quizzes.push({
        type: 'definition_en',
        question: `Pilih kata untuk definisi ini:\n"${w.definitionEn}"`,
        options,
        answer,
        explanation: `• Kenapa benar: Definisi tersebut tepat menjelaskan kata "${w.word}"${pron} (${w.meaning}).\n• Kenapa salah: Kata lain memiliki arti dan fungsi yang berbeda.`
      });
    } else if (qType === 'id_to_en') {
      const { options, answer } = pickWordOpts(w, 'word', i);
      const idPrompts = [
        `Kata Inggris yang tepat untuk "${w.meaning}" adalah:`,
        `Terjemahkan ke kata Inggris: "${w.meaning}"`,
        `Padanan Inggris paling pas untuk "${w.meaning}"?`
      ];
      quizzes.push({
        type: 'id_to_en',
        question: idPrompts[i % idPrompts.length],
        options,
        answer,
        explanation: `• Kenapa benar: "${w.meaning}" padanan Inggrisnya adalah "${w.word}"${pron}.\n• Kenapa salah: Opsi lain punya terjemahan Bahasa Indonesia yang berbeda.`
      });
    } else {
      const { options, answer } = pickWordOpts(w, 'meaning-id', i);
      const enPrompts = [
        `Arti paling tepat dari "${w.word}" adalah:`,
        `Dalam Bahasa Indonesia, "${w.word}" berarti:`,
        `Apa makna kata "${w.word}"?`
      ];
      quizzes.push({
        type: 'en_to_id',
        question: enPrompts[i % enPrompts.length],
        options,
        answer,
        explanation: `• Kenapa benar: "${w.word}"${pron} berarti "${w.meaning}".${w.synonym ? ` Sinonimnya: "${w.synonym}".` : ''}\n• Kenapa salah: Opsi lain adalah arti dari kosakata yang berbeda.`
      });
    }
  }

  // Truly randomize question order so types are thoroughly mixed!
  const shuffledQuizzes = deterministicShuffle(quizzes, `${seedKey}:qorder`);
  return balanceQuizItems(shuffledQuizzes, `${seedKey}:opts`);
}

export function buildFallbackVocabBatch(excludeList = [], seedKey = getJakartaDateKey(), opts = {}) {
  const category = normalizeVocabCategory(opts.category);
  const level = normalizeVocabLevel(opts.level);
  const catMeta = VOCAB_CATEGORY_META[category];
  const lvMeta = VOCAB_LEVEL_META[level];

  const excludeSet = new Set(
    (Array.isArray(excludeList) ? excludeList : [])
      .map((w) => normalizeVocabKey(typeof w === 'string' ? w : w?.word))
      .filter(Boolean)
  );

  // Narrow by category + level first, widen gracefully if user exhausted all words in that bucket
  const exactBucket = CURATED_FALLBACK_POOL.filter((w) => w.category === category && w.level === level);
  const exactFresh = exactBucket.filter((w) => !isWordDuplicate(w.word, excludeSet));
  const sameCatFresh = CURATED_FALLBACK_POOL.filter((w) => w.category === category && !isWordDuplicate(w.word, excludeSet));
  const anyFresh = CURATED_FALLBACK_POOL.filter((w) => !isWordDuplicate(w.word, excludeSet));

  let candidatePool = exactFresh;
  if (candidatePool.length < 5) candidatePool = sameCatFresh;
  if (candidatePool.length < 5) candidatePool = anyFresh;
  if (candidatePool.length < 5) candidatePool = exactBucket.length >= 5 ? exactBucket : CURATED_FALLBACK_POOL;

  const words = deterministicShuffle(candidatePool, `vocab-fallback:${category}:${level}:${seedKey}`).slice(0, 5);
  const quizzes = buildDiverseMcqsFromWordSet(words, words, `${seedKey}:vocab:${category}:${level}`, 20);
  return {
    category,
    categoryLabel: catMeta.label,
    level,
    levelLabel: lvMeta.label,
    words,
    quizzes,
    fallbackUsed: true
  };
}

export function buildLocalWeeklyReviewQuizzes(bankWords = [], seedKey = `${getJakartaDateKey()}:weekly`, maxQuestions = 20) {
  const valid = (Array.isArray(bankWords) ? bankWords : []).filter((w) => w && w.word && w.meaning);
  if (valid.length === 0) return [];
  const chosenPool = valid.length >= 4
    ? valid
    : [...valid, ...CURATED_FALLBACK_POOL.filter((f) => !valid.some((v) => normalizeVocabKey(v.word) === normalizeVocabKey(f.word))).slice(0, 4 - valid.length)];
  const totalQ = Math.min(maxQuestions, Math.max(5, valid.length * 2));
  const targetOrder = deterministicShuffle(valid, `weekly-targets:${seedKey}`).slice(0, Math.min(totalQ, valid.length));
  const repeatedTargets = [];
  while (repeatedTargets.length < totalQ) {
    repeatedTargets.push(...targetOrder);
  }
  return buildDiverseMcqsFromWordSet(repeatedTargets.slice(0, totalQ), chosenPool, seedKey, totalQ);
}
