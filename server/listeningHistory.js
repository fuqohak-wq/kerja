import crypto from 'crypto';
import fs from 'fs';
import { getJakartaDateKey } from './dailyLessonLock.js';

const LISTENING_HISTORY_FILE = '/tmp/inggrisku_listening_history.json';
const MAX_STORED_ENTRIES = 160;
const MAX_COMPACT_HASHES = 60;

let diskLoaded = false;
// Each entry: { sig: 'a1b2c3d4', snippet: 'good morning my flight...', theme: '...', level: 'mudah', date: 'YYYY-MM-DD' }
let entries = [];
const sigSet = new Set();

function normalizeTextForHash(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeListeningSignature(item) {
  const transcriptNorm = normalizeTextForHash(item?.transcript || '');
  const questionNorm = normalizeTextForHash(item?.question || '');
  const base = transcriptNorm.slice(0, 120) || questionNorm.slice(0, 120);
  if (!base) return '';
  return crypto.createHash('sha1').update(base).digest('hex').slice(0, 8);
}

function makeSnippet(transcript) {
  return String(transcript || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72);
}

function loadFromDisk() {
  if (diskLoaded) return;
  diskLoaded = true;
  try {
    if (!fs.existsSync(LISTENING_HISTORY_FILE)) return;
    const raw = fs.readFileSync(LISTENING_HISTORY_FILE, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    entries = [];
    sigSet.clear();
    for (const it of parsed) {
      const sig = String(it?.sig || '').trim().toLowerCase().slice(0, 8);
      if (!sig || sigSet.has(sig)) continue;
      sigSet.add(sig);
      entries.push({
        sig,
        snippet: String(it?.snippet || '').slice(0, 72),
        theme: String(it?.theme || '').slice(0, 64),
        level: String(it?.level || '').slice(0, 16),
        date: /^\d{4}-\d{2}-\d{2}$/.test(it?.date || '') ? it.date : getJakartaDateKey()
      });
    }
    if (entries.length > MAX_STORED_ENTRIES) {
      entries = entries.slice(-MAX_STORED_ENTRIES);
      sigSet.clear();
      entries.forEach((e) => sigSet.add(e.sig));
    }
  } catch {
    // Ignore read errors
  }
}

function saveToDisk() {
  try {
    fs.writeFileSync(LISTENING_HISTORY_FILE, JSON.stringify(entries.slice(-MAX_STORED_ENTRIES)), 'utf8');
  } catch {
    // Ignore write errors
  }
}

export function getListeningHistory() {
  loadFromDisk();
  return entries.slice(-MAX_STORED_ENTRIES);
}

export function getListeningHistoryCount() {
  loadFromDisk();
  return entries.length;
}

export function getExcludedListeningSignatures(extraSigs = []) {
  loadFromDisk();
  const out = new Set(sigSet);
  for (const s of Array.isArray(extraSigs) ? extraSigs : []) {
    const clean = String(s || '').trim().toLowerCase().slice(0, 8);
    if (clean) out.add(clean);
  }
  return out;
}

export function getRecentListeningSnippets(theme = '', level = '', limit = 16) {
  loadFromDisk();
  const tNorm = normalizeTextForHash(theme);
  const lNorm = normalizeTextForHash(level);
  const matching = [];
  const other = [];
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (!e.snippet) continue;
    const et = normalizeTextForHash(e.theme);
    const el = normalizeTextForHash(e.level);
    if (tNorm && et && (et.includes(tNorm) || tNorm.includes(et)) && (!lNorm || !el || el === lNorm)) {
      matching.push(e.snippet);
    } else {
      other.push(e.snippet);
    }
  }
  return [...matching, ...other].slice(0, limit);
}

export function isListeningItemSeen(item, extraExcluded = null) {
  loadFromDisk();
  const sig = String(item?.sig || computeListeningSignature(item) || '').toLowerCase();
  if (!sig) return false;
  if (sigSet.has(sig)) return true;
  if (extraExcluded instanceof Set) return extraExcluded.has(sig);
  if (Array.isArray(extraExcluded)) return extraExcluded.includes(sig);
  return false;
}

export function filterUnseenListeningItems(items, extraExcluded = []) {
  const excluded = getExcludedListeningSignatures(extraExcluded);
  return (Array.isArray(items) ? items : []).filter((it) => {
    const sig = String(it?.sig || computeListeningSignature(it) || '').toLowerCase();
    return sig && !excluded.has(sig);
  });
}

export function recordListeningItems(items, theme = '', level = '', dateKey = getJakartaDateKey()) {
  loadFromDisk();
  let changed = false;
  for (const it of Array.isArray(items) ? items : []) {
    if (!it || typeof it !== 'object') continue;
    const sig = String(it.sig || computeListeningSignature(it) || '').trim().toLowerCase().slice(0, 8);
    if (!sig || sigSet.has(sig)) continue;
    sigSet.add(sig);
    entries.push({
      sig,
      snippet: makeSnippet(it.transcript || it.question || ''),
      theme: String(theme || '').slice(0, 64),
      level: String(level || '').slice(0, 16),
      date: /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : getJakartaDateKey()
    });
    changed = true;
  }
  if (entries.length > MAX_STORED_ENTRIES) {
    entries = entries.slice(-MAX_STORED_ENTRIES);
    sigSet.clear();
    entries.forEach((e) => sigSet.add(e.sig));
  }
  if (changed) saveToDisk();
  return changed;
}

export function mergeListeningHistory(incoming) {
  if (!Array.isArray(incoming) || incoming.length === 0) return false;
  loadFromDisk();
  let changed = false;
  for (const raw of incoming) {
    if (!raw) continue;
    const sig = typeof raw === 'string'
      ? raw.trim().toLowerCase().slice(0, 8)
      : String(raw.sig || '').trim().toLowerCase().slice(0, 8);
    if (!sig || sigSet.has(sig)) continue;
    sigSet.add(sig);
    entries.push({
      sig,
      snippet: typeof raw === 'object' ? String(raw.snippet || '').slice(0, 72) : '',
      theme: typeof raw === 'object' ? String(raw.theme || '').slice(0, 64) : '',
      level: typeof raw === 'object' ? String(raw.level || '').slice(0, 16) : '',
      date: typeof raw === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date || '') ? raw.date : getJakartaDateKey()
    });
    changed = true;
  }
  if (entries.length > MAX_STORED_ENTRIES) {
    entries = entries.slice(-MAX_STORED_ENTRIES);
    sigSet.clear();
    entries.forEach((e) => sigSet.add(e.sig));
  }
  if (changed) saveToDisk();
  return changed;
}

// Compact signature array stored inside Telegram's pinned #SYNC message so Listening memory
// survives EVERY Vercel deploy, cold start, and day rollover permanently!
export function exportCompactListeningHistory() {
  loadFromDisk();
  return entries.slice(-MAX_COMPACT_HASHES).map((e) => e.sig);
}

export function applyCompactListeningHistory(compactArr) {
  if (!Array.isArray(compactArr) || compactArr.length === 0) return false;
  return mergeListeningHistory(compactArr);
}
