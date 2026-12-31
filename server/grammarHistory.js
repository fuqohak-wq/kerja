import fs from 'fs';
import { getJakartaDateKey } from './dailyLessonLock.js';

const GRAMMAR_HISTORY_FILE = '/tmp/inggrisku_grammar_history.json';
const LEVELS = ['dasar', 'menengah', 'lanjut'];
const LEVEL_SHORT = { dasar: 'd', menengah: 'm', lanjut: 'l' };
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
    'Countable vs Uncountable (some, any, many, much, a lot of)',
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

// Topics already confirmed learned by the user so they never reset after Vercel redeploys:
// Dasar #0: Simple Present Tense
// Dasar #7: Prepositions of Time & Place (in, on, at)
// Dasar #11: Countable vs Uncountable (some, any, many, much, a lot of)
export const SEEDED_COMPLETED_INDICES = {
  dasar: [0, 7, 11],
  menengah: [],
  lanjut: []
};

let diskLoaded = false;
const historyState = {
  dasar: [],
  menengah: [],
  lanjut: []
};
// Tracks indices explicitly unchecked by user so seeded topics can still be unchecked intentionally
const unmarkedIndices = {
  dasar: new Set(),
  menengah: new Set(),
  lanjut: new Set()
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

function findThemeIndex(level, topic) {
  const themes = GRAMMAR_THEMES_BY_LEVEL[level] || [];
  const tk = normalizeTopicKey(topic);
  if (!tk) return -1;
  let idx = themes.findIndex((t) => normalizeTopicKey(t) === tk);
  if (idx !== -1) return idx;
  idx = themes.findIndex((t) => {
    const ck = normalizeTopicKey(t);
    return ck && tk.length >= 8 && (ck.includes(tk) || tk.includes(ck));
  });
  return idx;
}

function ensureSeededTopics() {
  for (const lv of LEVELS) {
    const themes = GRAMMAR_THEMES_BY_LEVEL[lv] || [];
    const seen = new Set(historyState[lv].map((x) => normalizeTopicKey(x.topic)));
    for (const idx of SEEDED_COMPLETED_INDICES[lv] || []) {
      if (unmarkedIndices[lv].has(idx)) continue;
      const topic = themes[idx];
      if (!topic) continue;
      const key = normalizeTopicKey(topic);
      if (seen.has(key)) continue;
      seen.add(key);
      historyState[lv].push({
        topic,
        date: '2026-12-29',
        score: null,
        seeded: true
      });
    }
  }
}

function loadFromDisk() {
  if (diskLoaded) return;
  diskLoaded = true;
  try {
    if (fs.existsSync(GRAMMAR_HISTORY_FILE)) {
      const raw = fs.readFileSync(GRAMMAR_HISTORY_FILE, 'utf8');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const lv of LEVELS) {
            if (Array.isArray(parsed[lv])) {
              historyState[lv] = parsed[lv]
                .filter((it) => it && it.topic)
                .slice(-60);
            }
            if (parsed.unmarked && Array.isArray(parsed.unmarked[lv])) {
              unmarkedIndices[lv] = new Set(
                parsed.unmarked[lv].map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 0)
              );
            }
          }
        }
      }
    }
  } catch {
    // Ignore disk read errors
  }
  ensureSeededTopics();
}

function saveToDisk() {
  try {
    const payload = {
      dasar: historyState.dasar,
      menengah: historyState.menengah,
      lanjut: historyState.lanjut,
      unmarked: {
        dasar: Array.from(unmarkedIndices.dasar),
        menengah: Array.from(unmarkedIndices.menengah),
        lanjut: Array.from(unmarkedIndices.lanjut)
      }
    };
    fs.writeFileSync(GRAMMAR_HISTORY_FILE, JSON.stringify(payload), 'utf8');
  } catch {
    // Ignore disk write errors
  }
}

export function getGrammarHistory() {
  loadFromDisk();
  ensureSeededTopics();
  return {
    dasar: [...historyState.dasar],
    menengah: [...historyState.menengah],
    lanjut: [...historyState.lanjut]
  };
}

// Ultra-compact representation stored directly inside Telegram's pinned #SYNC message
// so Grammar progress survives EVERY Vercel deploy, cold start, and day rollover permanently!
export function exportCompactGrammarHistory() {
  loadFromDisk();
  ensureSeededTopics();
  const out = {};
  for (const lv of LEVELS) {
    const short = LEVEL_SHORT[lv];
    const themes = GRAMMAR_THEMES_BY_LEVEL[lv] || [];
    const idxSet = new Set();
    for (const item of historyState[lv]) {
      const idx = findThemeIndex(lv, item.topic);
      if (idx >= 0 && idx < themes.length) idxSet.add(idx);
    }
    const sorted = Array.from(idxSet).sort((a, b) => a - b);
    if (sorted.length > 0) out[short] = sorted;
    const uSorted = Array.from(unmarkedIndices[lv]).sort((a, b) => a - b);
    if (uSorted.length > 0) out[`${short}u`] = uSorted;
  }
  return out;
}

export function applyCompactGrammarHistory(compact) {
  if (!compact || typeof compact !== 'object') return false;
  loadFromDisk();
  let changed = false;
  for (const lv of LEVELS) {
    const short = LEVEL_SHORT[lv];
    const themes = GRAMMAR_THEMES_BY_LEVEL[lv] || [];

    // Apply explicit unmarks first
    const uArr = Array.isArray(compact[`${short}u`]) ? compact[`${short}u`] : [];
    for (const rawIdx of uArr) {
      const idx = Number(rawIdx);
      if (Number.isInteger(idx) && idx >= 0 && idx < themes.length) {
        if (!unmarkedIndices[lv].has(idx)) {
          unmarkedIndices[lv].add(idx);
          const tk = normalizeTopicKey(themes[idx]);
          const before = historyState[lv].length;
          historyState[lv] = historyState[lv].filter((x) => normalizeTopicKey(x.topic) !== tk);
          if (historyState[lv].length !== before) changed = true;
          changed = true;
        }
      }
    }

    // Merge completed curriculum indices
    const arr = Array.isArray(compact[short]) ? compact[short] : [];
    const seen = new Set(historyState[lv].map((x) => normalizeTopicKey(x.topic)));
    for (const rawIdx of arr) {
      const idx = Number(rawIdx);
      if (!Number.isInteger(idx) || idx < 0 || idx >= themes.length) continue;
      if (unmarkedIndices[lv].has(idx)) continue;
      const topic = themes[idx];
      const key = normalizeTopicKey(topic);
      if (seen.has(key)) continue;
      seen.add(key);
      historyState[lv].push({
        topic,
        date: getJakartaDateKey(),
        score: null
      });
      changed = true;
    }
  }
  ensureSeededTopics();
  if (changed) saveToDisk();
  return changed;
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
      const idx = findThemeIndex(lv, topic);
      if (idx >= 0 && unmarkedIndices[lv].has(idx)) continue;
      seen.add(key);
      historyState[lv].push({
        topic: idx >= 0 ? GRAMMAR_THEMES_BY_LEVEL[lv][idx] : topic,
        date: typeof item === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(item?.date || '') ? item.date : getJakartaDateKey(),
        score: typeof item === 'object' && Number.isFinite(Number(item?.score)) ? Number(item.score) : null
      });
      changed = true;
    }
    if (historyState[lv].length > 60) {
      historyState[lv] = historyState[lv].slice(-60);
    }
  }
  ensureSeededTopics();
  if (changed) saveToDisk();
  return changed;
}

export function recordGrammarTopic(level, topic, dateKey = getJakartaDateKey(), score = null) {
  const lv = normLevel(level);
  const cleanTopic = String(topic || '').trim();
  const key = normalizeTopicKey(cleanTopic);
  if (!key) return false;
  loadFromDisk();
  const idx = findThemeIndex(lv, cleanTopic);
  const canonicalTopic = idx >= 0 ? GRAMMAR_THEMES_BY_LEVEL[lv][idx] : cleanTopic;
  const canonicalKey = normalizeTopicKey(canonicalTopic);
  if (idx >= 0) unmarkedIndices[lv].delete(idx);

  const existing = historyState[lv].find((x) => {
    const xk = normalizeTopicKey(x.topic);
    return xk === canonicalKey || xk === key;
  });
  if (existing) {
    if (Number.isFinite(Number(score))) {
      existing.score = Math.max(Number(existing.score || 0), Number(score));
      saveToDisk();
      return true;
    }
    return false;
  }
  historyState[lv].push({
    topic: canonicalTopic,
    date: /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : getJakartaDateKey(),
    score: Number.isFinite(Number(score)) ? Number(score) : null
  });
  if (historyState[lv].length > 60) historyState[lv] = historyState[lv].slice(-60);
  saveToDisk();
  return true;
}

export function toggleGrammarTopic(level, topicOrIndex, forceState = null) {
  const lv = normLevel(level);
  const themes = GRAMMAR_THEMES_BY_LEVEL[lv] || [];
  loadFromDisk();

  let idx = -1;
  let topic = '';
  if (typeof topicOrIndex === 'number' || /^\d+$/.test(String(topicOrIndex))) {
    idx = Number(topicOrIndex);
    if (idx < 0 || idx >= themes.length) return { changed: false, completed: false, topic: '' };
    topic = themes[idx];
  } else {
    topic = String(topicOrIndex || '').trim();
    idx = findThemeIndex(lv, topic);
    if (idx >= 0) topic = themes[idx];
  }
  if (!topic) return { changed: false, completed: false, topic: '' };

  const key = normalizeTopicKey(topic);
  const isCurrentlyDone = historyState[lv].some((x) => normalizeTopicKey(x.topic) === key);
  const nextDone = forceState === null ? !isCurrentlyDone : Boolean(forceState);

  if (nextDone) {
    if (idx >= 0) unmarkedIndices[lv].delete(idx);
    if (!isCurrentlyDone) {
      historyState[lv].push({ topic, date: getJakartaDateKey(), score: null });
      saveToDisk();
    }
    return { changed: !isCurrentlyDone, completed: true, topic, index: idx };
  }

  // Unmark topic
  if (idx >= 0) unmarkedIndices[lv].add(idx);
  const before = historyState[lv].length;
  historyState[lv] = historyState[lv].filter((x) => normalizeTopicKey(x.topic) !== key);
  saveToDisk();
  return { changed: before !== historyState[lv].length || idx >= 0, completed: false, topic, index: idx };
}

export function getLearnedTopicsForLevel(level, extraExclude = []) {
  const lv = normLevel(level);
  loadFromDisk();
  ensureSeededTopics();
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
  for (const ex of excludeKeys) {
    if (ex.length >= 8 && (ck.includes(ex) || ex.includes(ck))) return true;
  }
  return false;
}

export function getTopicStatusList(level) {
  const lv = normLevel(level);
  const themes = GRAMMAR_THEMES_BY_LEVEL[lv] || [];
  const learned = getLearnedTopicsForLevel(lv);
  const excludeKeys = new Set(learned.map((t) => normalizeTopicKey(t)).filter(Boolean));
  return themes.map((topic, index) => ({
    index,
    topic,
    completed: isTopicExcluded(topic, excludeKeys)
  }));
}

export function pickNextGrammarTopic(level, { excludeTopics = [], requestedTopic = '' } = {}) {
  const lv = normLevel(level);
  const themes = GRAMMAR_THEMES_BY_LEVEL[lv] || GRAMMAR_THEMES_BY_LEVEL.menengah;
  const learnedList = getLearnedTopicsForLevel(lv, excludeTopics);
  const excludeKeys = new Set(learnedList.map((t) => normalizeTopicKey(t)).filter(Boolean));

  const completedCount = themes.filter((t) => isTopicExcluded(t, excludeKeys)).length;

  let chosenTopic = String(requestedTopic || '').trim();
  if (!chosenTopic || isTopicExcluded(chosenTopic, excludeKeys)) {
    const nextUnlearned = themes.find((t) => !isTopicExcluded(t, excludeKeys));
    if (nextUnlearned) {
      chosenTopic = nextUnlearned;
    } else {
      const lastKey = learnedList.length > 0 ? normalizeTopicKey(learnedList[learnedList.length - 1]) : '';
      chosenTopic = themes.find((t) => normalizeTopicKey(t) !== lastKey) || themes[1] || themes[0];
    }
  }

  const chosenIndex = Math.max(0, themes.findIndex((t) => normalizeTopicKey(t) === normalizeTopicKey(chosenTopic)));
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
