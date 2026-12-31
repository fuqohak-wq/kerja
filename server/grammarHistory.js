import fs from 'fs';
import { getJakartaDateKey } from './dailyLessonLock.js';

const GRAMMAR_HISTORY_FILE = '/tmp/inggrisku_grammar_history.json';
const LEVELS = ['dasar', 'menengah', 'lanjut'];
const NEXT_LEVEL_MAP = {
  dasar: { id: 'menengah', label: 'Menengah (B1–B2)', icon: '📘' },
  menengah: { id: 'lanjut', label: 'Lanjut (C1)', icon: '🔥' },
  lanjut: { id: 'lanjut', label: 'Lanjut (C1)', icon: '🔥' }
};

export const GRAMMAR_THEMES_BY_LEVEL = {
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

let diskLoaded = false;
const historyState = {
  dasar: [],
  menengah: [],
  lanjut: []
};

function normLevel(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (/(dasar|beginner|basic|pemula|^a1|^a2)/.test(s)) return 'dasar';
  if (/(lanjut|advanced|mahir|tinggi|^c1|^c2)/.test(s)) return 'lanjut';
  return 'menengah';
}

export function normalizeTopicKey(topic) {
  return String(topic || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadFromDisk() {
  if (diskLoaded) return;
  diskLoaded = true;
  try {
    if (!fs.existsSync(GRAMMAR_HISTORY_FILE)) return;
    const raw = fs.readFileSync(GRAMMAR_HISTORY_FILE, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    for (const lv of LEVELS) {
      if (Array.isArray(parsed[lv])) {
        historyState[lv] = parsed[lv]
          .filter((it) => it && it.topic)
          .slice(-60);
      }
    }
  } catch {
    // Ignore disk read errors
  }
}

function saveToDisk() {
  try {
    fs.writeFileSync(GRAMMAR_HISTORY_FILE, JSON.stringify(historyState), 'utf8');
  } catch {
    // Ignore disk write errors
  }
}

export function getGrammarHistory() {
  loadFromDisk();
  return {
    dasar: [...historyState.dasar],
    menengah: [...historyState.menengah],
    lanjut: [...historyState.lanjut]
  };
}

export function mergeGrammarHistory(incoming) {
  if (!incoming || typeof incoming !== 'object') return false;
  loadFromDisk();
  let changed = false;
  for (const lv of LEVELS) {
    const arr = Array.isArray(incoming[lv]) ? incoming[lv] : [];
    const seen = new Set(historyState[lv].map((x) => normalizeTopicKey(x.topic)));
    for (const item of arr) {
      const topic = typeof item === 'string' ? item.trim() : String(item?.topic || '').trim();
      const key = normalizeTopicKey(topic);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      historyState[lv].push({
        topic,
        date: typeof item === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(item?.date || '') ? item.date : getJakartaDateKey(),
        score: typeof item === 'object' && Number.isFinite(Number(item?.score)) ? Number(item.score) : null
      });
      changed = true;
    }
    if (historyState[lv].length > 60) {
      historyState[lv] = historyState[lv].slice(-60);
    }
  }
  if (changed) saveToDisk();
  return changed;
}

export function recordGrammarTopic(level, topic, dateKey = getJakartaDateKey(), score = null) {
  const lv = normLevel(level);
  const cleanTopic = String(topic || '').trim();
  const key = normalizeTopicKey(cleanTopic);
  if (!key) return false;
  loadFromDisk();
  const existing = historyState[lv].find((x) => normalizeTopicKey(x.topic) === key);
  if (existing) {
    if (Number.isFinite(Number(score))) {
      existing.score = Math.max(Number(existing.score || 0), Number(score));
      saveToDisk();
      return true;
    }
    return false;
  }
  historyState[lv].push({
    topic: cleanTopic,
    date: /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : getJakartaDateKey(),
    score: Number.isFinite(Number(score)) ? Number(score) : null
  });
  if (historyState[lv].length > 60) historyState[lv] = historyState[lv].slice(-60);
  saveToDisk();
  return true;
}

export function getLearnedTopicsForLevel(level, extraExclude = []) {
  const lv = normLevel(level);
  loadFromDisk();
  const out = [];
  const seen = new Set();
  for (const item of historyState[lv]) {
    const k = normalizeTopicKey(item.topic);
    if (k && !seen.has(k)) {
      seen.add(k);
      out.push(item.topic);
    }
  }
  for (const raw of Array.isArray(extraExclude) ? extraExclude : []) {
    const t = typeof raw === 'string' ? raw.trim() : String(raw?.topic || '').trim();
    const k = normalizeTopicKey(t);
    if (k && !seen.has(k)) {
      seen.add(k);
      out.push(t);
    }
  }
  return out;
}

function isTopicExcluded(candidate, excludeKeys) {
  const ck = normalizeTopicKey(candidate);
  if (!ck) return false;
  if (excludeKeys.has(ck)) return true;
  // Also match core phrase prefix so "Simple Present Tense (Kebiasaan...)" matches "Simple Present"
  for (const ex of excludeKeys) {
    if (ex.length >= 8 && (ck.includes(ex) || ex.includes(ck))) return true;
  }
  return false;
}

export function pickNextGrammarTopic(level, { excludeTopics = [], requestedTopic = '' } = {}) {
  const lv = normLevel(level);
  const themes = GRAMMAR_THEMES_BY_LEVEL[lv] || GRAMMAR_THEMES_BY_LEVEL.menengah;
  const learnedList = getLearnedTopicsForLevel(lv, excludeTopics);
  const excludeKeys = new Set(learnedList.map((t) => normalizeTopicKey(t)).filter(Boolean));

  // Count how many curriculum topics are already learned
  const completedCount = themes.filter((t) => isTopicExcluded(t, excludeKeys)).length;

  let chosenTopic = String(requestedTopic || '').trim();
  if (!chosenTopic || isTopicExcluded(chosenTopic, excludeKeys)) {
    const nextUnlearned = themes.find((t) => !isTopicExcluded(t, excludeKeys));
    if (nextUnlearned) {
      chosenTopic = nextUnlearned;
    } else {
      // All 15 completed in this level — start cycle from the oldest un-recent topic
      const lastKey = learnedList.length > 0 ? normalizeTopicKey(learnedList[learnedList.length - 1]) : '';
      chosenTopic = themes.find((t) => normalizeTopicKey(t) !== lastKey) || themes[1] || themes[0];
    }
  }

  const chosenIndex = Math.max(0, themes.findIndex((t) => normalizeTopicKey(t) === normalizeTopicKey(chosenTopic)));
  // Exclude current chosen topic too when computing the NEXT recommended topic
  const afterKeys = new Set(excludeKeys);
  afterKeys.add(normalizeTopicKey(chosenTopic));

  const nextTopicInLevel = themes.find((t, idx) => idx > chosenIndex && !isTopicExcluded(t, afterKeys))
    || themes.find((t) => !isTopicExcluded(t, afterKeys))
    || '';

  const levelCompleted = !nextTopicInLevel;
  const nextLv = NEXT_LEVEL_MAP[lv] || NEXT_LEVEL_MAP.lanjut;
  const nextRecommendedLevel = levelCompleted && lv !== 'lanjut' ? nextLv.id : lv;
  const nextRecommendedLevelLabel = levelCompleted && lv !== 'lanjut' ? nextLv.label : '';
  const nextRecommendedTopic = nextTopicInLevel
    || (lv !== 'lanjut'
      ? (GRAMMAR_THEMES_BY_LEVEL[nextLv.id]?.[0] || '')
      : themes[0]);

  return {
    level: lv,
    topic: chosenTopic,
    topicIndex: chosenIndex + 1,
    totalTopics: themes.length,
    completedCount,
    learnedTopics: learnedList,
    nextRecommendedTopic,
    nextRecommendedLevel,
    nextRecommendedLevelLabel,
    levelCompleted
  };
}
