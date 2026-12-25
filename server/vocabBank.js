import fs from 'fs';
import { getJakartaDateKey, balanceQuizItems } from './dailyLessonLock.js';

const VOCAB_BANK_FILE = '/tmp/inggrisku_vocab_bank.json';
const MAX_BANK_SIZE = 500;
const vocabBankMap = new Map();
let diskLoaded = false;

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
    // Ignore read errors in read-only or ephemeral environments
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
  if (!existing.meaning && clean.meaning) {
    existing.meaning = clean.meaning;
    changed = true;
  }
  if (!existing.pronunciation && clean.pronunciation) {
    existing.pronunciation = clean.pronunciation;
    changed = true;
  }
  if (!existing.example && clean.example) {
    existing.example = clean.example;
    changed = true;
  }
  // Keep earliest learned date so weekly review knows when the word was first introduced
  if (clean.date && (!existing.date || clean.date < existing.date)) {
    existing.date = clean.date;
    changed = true;
  }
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

// Rich non-repeating academic/lecturer vocabulary bank (65 high-utility B1–B2+ words)
// Used only when Gemini is unavailable so fallback lessons NEVER repeat yesterday's words.
const CURATED_FALLBACK_POOL = [
  { word: 'Clarify', pronunciation: 'kle-ri-fai', meaning: 'Mengklarifikasi / memperjelas', example: 'Please clarify your methodology before starting data collection.' },
  { word: 'Emphasize', pronunciation: 'em-fe-sais', meaning: 'Menekankan poin penting', example: 'The lecturer paused to emphasize the core principle of the theory.' },
  { word: 'Demonstrate', pronunciation: 'de-men-streit', meaning: 'Mendemonstrasikan / membuktikan', example: 'These findings demonstrate a clear link between reading habits and writing quality.' },
  { word: 'Consistent', pronunciation: 'ken-sis-ten', meaning: 'Konsisten / ajeg', example: 'Consistent feedback helps students improve across the semester.' },
  { word: 'Evaluate', pronunciation: 'i-val-yu-eit', meaning: 'Mengevaluasi / menilai', example: 'We evaluate each proposal using transparent academic criteria.' },
  { word: 'Coherent', pronunciation: 'kou-hi-ren', meaning: 'Runtut / padu dan logis', example: 'A coherent essay connects every paragraph smoothly to the thesis.' },
  { word: 'Justify', pronunciation: 'jas-ti-fai', meaning: 'Membenarkan dengan alasan logis', example: 'You need stronger evidence to justify that conclusion.' },
  { word: 'Facilitate', pronunciation: 'fe-si-li-teit', meaning: 'Memfasilitasi / mempermudah proses', example: 'Group discussions facilitate deeper understanding of complex texts.' },
  { word: 'Interpret', pronunciation: 'in-ter-pret', meaning: 'Menafsirkan / memaknai', example: 'Scholars may interpret the same survey data differently.' },
  { word: 'Significant', pronunciation: 'sig-ni-fi-ken', meaning: 'Signifikan / sangat berarti', example: 'There was a significant improvement in student participation this term.' },
  { word: 'Distinguish', pronunciation: 'dis-ting-gwis', meaning: 'Membedakan dengan jelas', example: 'Students must distinguish primary sources from secondary commentary.' },
  { word: 'Incorporate', pronunciation: 'in-kor-pe-reit', meaning: 'Memasukkan / mengintegrasikan', example: 'Try to incorporate reviewer suggestions into the revised draft.' },
  { word: 'Acknowledge', pronunciation: 'ek-no-lij', meaning: 'Mengakui / mengapresiasi', example: 'Good researchers acknowledge the limitations of their study.' },
  { word: 'Substantial', pronunciation: 'seb-sten-syel', meaning: 'Besar / substansial', example: 'The team collected a substantial amount of qualitative data.' },
  { word: 'Assess', pronunciation: 'e-ses', meaning: 'Mengukur / mengkaji mutu', example: 'Rubrics make it easier to assess student presentations fairly.' },
  { word: 'Pragmatic', pronunciation: 'preg-ma-tik', meaning: 'Pragmatis / praktis dan realistis', example: 'The faculty proposed a pragmatic schedule for hybrid classes.' },
  { word: 'Ambiguous', pronunciation: 'em-bi-gyu-es', meaning: 'Ambigu / bermakna ganda', example: 'Avoid ambiguous wording when drafting exam questions.' },
  { word: 'Synthesize', pronunciation: 'sin-the-sais', meaning: 'Mensintesis / memadukan berbagai sumber', example: 'Your literature review should synthesize findings from multiple journals.' },
  { word: 'Compelling', pronunciation: 'kem-pe-ling', meaning: 'Meyakinkan / kuat menarik perhatian', example: 'She presented a compelling argument supported by field interviews.' },
  { word: 'Reinforce', pronunciation: 'ri-in-fors', meaning: 'Memperkuat / menegaskan kembali', example: 'Real-world case studies reinforce the concepts taught in class.' },
  { word: 'Crucial', pronunciation: 'kru-syel', meaning: 'Sangat penting / krusial', example: 'Time management is crucial for completing a thesis on schedule.' },
  { word: 'Underlying', pronunciation: 'an-der-lai-ing', meaning: 'Mendasari / tersembunyi di balik', example: 'We should examine the underlying causes of student disengagement.' },
  { word: 'Validate', pronunciation: 'va-li-deit', meaning: 'Memvalidasi / mengesahkan kebenaran', example: 'Independent experts will validate the questionnaire before distribution.' },
  { word: 'Comprehensive', pronunciation: 'kom-pri-hen-sif', meaning: 'Menyeluruh / komprehensif', example: 'The report provides a comprehensive overview of campus accreditation.' },
  { word: 'Outline', pronunciation: 'aut-lain', meaning: 'Menguraikan kerangka / garis besar', example: 'Let me outline the three stages of our research project.' },
  { word: 'Nuance', pronunciation: 'nu-ans', meaning: 'Nuansa / perbedaan halus makna', example: 'Accurate translation preserves every cultural nuance of the text.' },
  { word: 'Resilient', pronunciation: 'ri-zi-li-en', meaning: 'Tangguh / cepat bangkit', example: 'Resilient learners treat mistakes as stepping stones to mastery.' },
  { word: 'Plausible', pronunciation: 'plo-ze-bel', meaning: 'Masuk akal / mungkin benar', example: 'That is a plausible explanation for the unexpected test scores.' },
  { word: 'Refine', pronunciation: 'ri-fain', meaning: 'Menyempurnakan / menghaluskan', example: 'Please refine your research question so it is more focused.' },
  { word: 'Contribute', pronunciation: 'ken-tri-byut', meaning: 'Berkontribusi / memberi sumbangsih', example: 'Every department can contribute fresh insights to the curriculum.' },
  { word: 'Preliminary', pronunciation: 'pri-li-mi-ne-ri', meaning: 'Awal / pendahuluan', example: 'Preliminary results indicate strong interest in the new course.' },
  { word: 'Implicit', pronunciation: 'im-pli-sit', meaning: 'Tersirat / tidak dinyatakan langsung', example: 'Notice the implicit assumption hidden inside the author’s premise.' },
  { word: 'Explicit', pronunciation: 'eks-pli-sit', meaning: 'Tersurat / jelas dan tegas', example: 'Clear grading policies require explicit guidelines for every task.' },
  { word: 'Mitigate', pronunciation: 'mi-ti-geit', meaning: 'Mengurangi dampak buruk / memitigasi', example: 'Clear instructions help mitigate confusion during online exams.' },
  { word: 'Feasible', pronunciation: 'fi-ze-bel', meaning: 'Layak dilaksanakan / realistis', example: 'Is this fieldwork plan feasible within two weeks?' },
  { word: 'Convey', pronunciation: 'ken-vei', meaning: 'Menyampaikan pesan / gagasan', example: 'Visual slides help convey dense statistics more clearly.' },
  { word: 'Discrepancy', pronunciation: 'dis-kre-pen-si', meaning: 'Ketidaksesuaian / selisih data', example: 'There is a discrepancy between the attendance sheet and the report.' },
  { word: 'Prevalent', pronunciation: 'pre-ve-len', meaning: 'Umum terjadi / meluas', example: 'Digital note-taking has become prevalent among university students.' },
  { word: 'Align', pronunciation: 'e-lain', meaning: 'Menyelaraskan / sejalan', example: 'Learning outcomes must align with the final assessment.' },
  { word: 'Consensus', pronunciation: 'ken-sen-ses', meaning: 'Kesepakatan bersama / konsensus', example: 'The committee reached a consensus on the revised syllabus.' },
  { word: 'Tangible', pronunciation: 'tan-ji-bel', meaning: 'Nyata / terukur dan berwujud', example: 'Community service courses produce tangible benefits for local schools.' },
  { word: 'Allocate', pronunciation: 'a-lo-keit', meaning: 'Mengalokasikan / membagi sumber daya', example: 'Please allocate ten minutes for questions at the end of your talk.' },
  { word: 'Scrutinize', pronunciation: 'skru-ti-nais', meaning: 'Meneliti dengan sangat cermat', example: 'Reviewers scrutinize every reference before accepting a manuscript.' },
  { word: 'Articulate', pronunciation: 'ar-ti-kyu-let', meaning: 'Menyampaikan dengan jelas & fasih', example: 'Strong speakers articulate complex arguments in plain English.' },
  { word: 'Elaborate', pronunciation: 'i-la-be-ret', meaning: 'Menjelaskan lebih rinci', example: 'Could you elaborate on that point during our seminar discussion?' },
  { word: 'Perspective', pronunciation: 'per-spek-tif', meaning: 'Sudut pandang', example: 'Comparing two cultures gives students a broader perspective.' },
  { word: 'Summarize', pronunciation: 'sa-me-rais', meaning: 'Merangkum inti', example: 'Let me summarize our main conclusions before closing the class.' },
  { word: 'Relevant', pronunciation: 're-le-ven', meaning: 'Relevan / berkaitan langsung', example: 'Cite only relevant journals published within the last five years.' },
  { word: 'Diligent', pronunciation: 'di-li-jent', meaning: 'Tekun / rajin dan teliti', example: 'Diligent preparation builds confidence before international conferences.' },
  { word: 'Streamline', pronunciation: 'strim-lain', meaning: 'Menyederhanakan agar efisien', example: 'Shared templates streamline administrative work across faculties.' },
  { word: 'Verify', pronunciation: 've-ri-fai', meaning: 'Memverifikasi / memastikan kebenaran', example: 'Always verify statistical figures against the original table.' },
  { word: 'Coincide', pronunciation: 'ko-in-said', meaning: 'Bertepatan / bersamaan', example: 'The workshop happens to coincide with midterm grading week.' },
  { word: 'Deduce', pronunciation: 'di-dyus', meaning: 'Menyimpulkan dari petunjuk', example: 'From the survey answers, we can deduce what motivates students.' },
  { word: 'Profound', pronunciation: 'pro-faund', meaning: 'Mendalam / sangat besar pengaruhnya', example: 'Mentorship can have a profound impact on a young scholar’s career.' },
  { word: 'Adhere', pronunciation: 'ed-hir', meaning: 'Mematuhi / berpegang teguh', example: 'All submissions must adhere strictly to the citation format.' },
  { word: 'Supplement', pronunciation: 'sap-le-ment', meaning: 'Melengkapi / tambahan pendukung', example: 'Podcasts supplement textbook lessons with natural spoken English.' },
  { word: 'Hypothesis', pronunciation: 'hai-po-the-sis', meaning: 'Hipotesis / dugaan ilmiah awal', example: 'Our field experiment was designed to test that hypothesis.' },
  { word: 'Versatile', pronunciation: 'ver-se-tail', meaning: 'Serbaguna / mudah disesuaikan', example: 'Case-based learning is a versatile method for many disciplines.' },
  { word: 'Endorse', pronunciation: 'en-dors', meaning: 'Mendukung secara resmi', example: 'The senate voted to endorse the new international exchange program.' },
  { word: 'Benchmark', pronunciation: 'bench-mark', meaning: 'Tolok ukur / standar pembanding', example: 'This rubric serves as a clear benchmark for thesis defense quality.' }
];

function deterministicPick(arr, count, seedKey) {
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
  return copy.slice(0, count);
}

function escapeBlankRegex(word) {
  const safe = String(word || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${safe}\\w*\\b`, 'i');
}

function buildTrickyMcqsFromWordSet(targetWords, distractorPool, seedKey, totalQuestions = 20) {
  const usable = targetWords.filter((w) => w && w.word && w.meaning);
  if (usable.length < 2) return [];
  const pool = (Array.isArray(distractorPool) && distractorPool.length >= 4 ? distractorPool : usable)
    .filter((w) => w && w.word && w.meaning);

  const pickOptions = (correctItem, mode, qIdx) => {
    const correctVal = mode === 'meaning-id' ? correctItem.meaning : correctItem.word;
    const otherCandidates = pool.filter((p) => normalizeVocabKey(p.word) !== normalizeVocabKey(correctItem.word));
    const chosen = deterministicPick(otherCandidates, 3, `${seedKey}:d:${qIdx}:${correctItem.word}`);
    const distractorVals = chosen.map((c) => (mode === 'meaning-id' ? c.meaning : c.word));
    return {
      options: [correctVal, ...distractorVals],
      answer: correctVal
    };
  };

  const quizzes = [];
  const patterns = ['fill-in-blank', 'meaning-en-to-id', 'meaning-id-to-en', 'context-check'];
  for (let i = 0; i < totalQuestions; i++) {
    const w = usable[i % usable.length];
    const pat = patterns[Math.floor(i / usable.length) % patterns.length];
    const ex = String(w.example || `In academic discussions, lecturers often use the word ${w.word.toLowerCase()}.`);
    const blanked = ex.replace(escapeBlankRegex(w.word), '_____');
    const pron = w.pronunciation ? ` (dibaca /${w.pronunciation}/)` : '';

    if (pat === 'fill-in-blank' && blanked !== ex) {
      const { options, answer } = pickOptions(w, 'word', i);
      quizzes.push({
        type: 'fill-in-blank',
        question: `Lengkapi kalimat berikut: "${blanked}"`,
        options,
        answer,
        explanation: `"${w.word}"${pron} berarti "${w.meaning}" dan paling tepat melengkapi konteks kalimat tersebut.`
      });
    } else if (pat === 'meaning-en-to-id') {
      const { options, answer } = pickOptions(w, 'meaning-id', i);
      quizzes.push({
        type: 'meaning',
        question: `Apa arti paling tepat dari kata "${w.word}"?`,
        options,
        answer,
        explanation: `"${w.word}"${pron} artinya "${w.meaning}". Contoh: "${ex}"`
      });
    } else if (pat === 'meaning-id-to-en') {
      const { options, answer } = pickOptions(w, 'word', i);
      quizzes.push({
        type: 'definition',
        question: `Kata Bahasa Inggris mana yang paling tepat untuk arti "${w.meaning}"?`,
        options,
        answer,
        explanation: `"${w.meaning}" padanan tepatnya adalah "${w.word}"${pron}.`
      });
    } else {
      const hint = w.date ? ` (dipelajari ${w.date})` : '';
      const { options, answer } = pickOptions(w, 'word', i);
      quizzes.push({
        type: 'fill-in-blank',
        question: blanked !== ex
          ? `Pilih kata paling akurat${hint}: "${blanked}"`
          : `Manakah kosakata akademik yang maknanya "${w.meaning}"?`,
        options,
        answer,
        explanation: `Jawaban tepat adalah "${w.word}"${pron} — "${w.meaning}".`
      });
    }
  }
  return balanceQuizItems(quizzes, seedKey);
}

export function buildFallbackVocabBatch(excludeList = [], seedKey = getJakartaDateKey()) {
  const excludeSet = new Set(
    (Array.isArray(excludeList) ? excludeList : [])
      .map((w) => normalizeVocabKey(typeof w === 'string' ? w : w?.word))
      .filter(Boolean)
  );
  const available = CURATED_FALLBACK_POOL.filter((item) => !isWordDuplicate(item.word, excludeSet));
  // If user eventually mastered all 60 fallback words, rotate deterministically so batch stays full
  const candidatePool = available.length >= 5 ? available : CURATED_FALLBACK_POOL;
  const words = deterministicPick(candidatePool, 5, `vocab-fallback:${seedKey}`);
  const quizzes = buildTrickyMcqsFromWordSet(words, words, `${seedKey}:vocab`, 20);
  return { words, quizzes, fallbackUsed: true };
}

export function buildLocalWeeklyReviewQuizzes(bankWords = [], seedKey = `${getJakartaDateKey()}:weekly`, maxQuestions = 20) {
  const valid = (Array.isArray(bankWords) ? bankWords : []).filter((w) => w && w.word && w.meaning);
  if (valid.length === 0) return [];
  const chosenPool = valid.length >= 4
    ? valid
    : [...valid, ...CURATED_FALLBACK_POOL.filter((f) => !valid.some((v) => normalizeVocabKey(v.word) === normalizeVocabKey(f.word))).slice(0, 4 - valid.length)];
  const totalQ = Math.min(maxQuestions, Math.max(5, valid.length * 2));
  const targetOrder = deterministicPick(valid, Math.min(totalQ, valid.length), `weekly-targets:${seedKey}`);
  const repeatedTargets = [];
  while (repeatedTargets.length < totalQ) {
    repeatedTargets.push(...targetOrder);
  }
  return buildTrickyMcqsFromWordSet(repeatedTargets.slice(0, totalQ), chosenPool, seedKey, totalQ);
}
