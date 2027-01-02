export const LANG_STORAGE_KEYS = {
  lang: 'inggrisku_active_lang_v1',
  dialect: 'inggrisku_active_dialect_v1',
  compare: 'inggrisku_compare_mode_v1'
};

export const ARABIC_DIALECTS = [
  {
    id: 'yemen',
    flag: '🇾🇪',
    label: 'Yaman',
    shortLabel: 'Yaman',
    nativeName: 'يمني',
    desc: 'Dialek Sana’a & Aden (Suqiyyah)',
    ttsLang: 'ar-YE',
    fallbackTtsLang: 'ar-SA',
    speechLang: 'ar-SA'
  },
  {
    id: 'saudi',
    flag: '🇸🇦',
    label: 'Saudi',
    shortLabel: 'Saudi',
    nativeName: 'سعودي',
    desc: 'Dialek Hijazi & Najdi (Suqiyyah)',
    ttsLang: 'ar-SA',
    fallbackTtsLang: 'ar-SA',
    speechLang: 'ar-SA'
  },
  {
    id: 'egypt',
    flag: '🇪🇬',
    label: 'Mesir',
    shortLabel: 'Mesir',
    nativeName: 'مصري',
    desc: 'Dialek Masri / ‘Ammiyah',
    ttsLang: 'ar-EG',
    fallbackTtsLang: 'ar-SA',
    speechLang: 'ar-EG'
  }
];

export const LANGS = [
  {
    id: 'en',
    flag: '🇬🇧',
    label: 'English',
    nativeName: 'English',
    brandTitle: 'Inggris',
    brandAccent: 'ku',
    subtitle: 'Daily AI English Studio',
    accent: '#2563eb',
    accentSoft: '#eff6ff',
    accentBorder: '#bfdbfe',
    accentDark: '#1d4ed8',
    rtl: false,
    ttsLang: 'en-US',
    speechLang: 'en-US',
    pairLang: 'en|id',
    shortLabel: 'EN'
  },
  {
    id: 'zh',
    flag: '🇨🇳',
    label: 'Mandarin',
    nativeName: '中文',
    brandTitle: 'Mandarin',
    brandAccent: 'ku',
    subtitle: '普通话 • Pinyin • Bandingkan 3 Bahasa',
    accent: '#dc2626',
    accentSoft: '#fef2f2',
    accentBorder: '#fecaca',
    accentDark: '#b91c1c',
    rtl: false,
    ttsLang: 'zh-CN',
    speechLang: 'zh-CN',
    pairLang: 'zh-CN|id',
    shortLabel: 'ZH'
  },
  {
    id: 'ar',
    flag: '🇸🇦',
    label: 'Arab Suqiyyah',
    nativeName: 'عربي سوقية',
    brandTitle: 'Arab',
    brandAccent: 'ku',
    subtitle: 'Yaman • Saudi • Mesir',
    accent: '#059669',
    accentSoft: '#ecfdf5',
    accentBorder: '#a7f3d0',
    accentDark: '#047857',
    rtl: true,
    ttsLang: 'ar-SA',
    speechLang: 'ar-SA',
    pairLang: 'ar|id',
    shortLabel: 'AR'
  }
];

const listeners = new Set();

function normalizeLangClient(raw) {
  const v = String(raw || '').toLowerCase().trim();
  if (v === 'zh' || v === 'mandarin' || v === 'cn') return 'zh';
  if (v === 'ar' || v === 'arab' || v === 'arabic') return 'ar';
  return 'en';
}

function normalizeDialectClient(raw) {
  const v = String(raw || '').toLowerCase().trim();
  if (v === 'saudi' || v === 'hijazi' || v === 'najdi') return 'saudi';
  if (v === 'egypt' || v === 'mesir' || v === 'masri') return 'egypt';
  return 'yemen';
}

export function getActiveLang() {
  try {
    return normalizeLangClient(localStorage.getItem(LANG_STORAGE_KEYS.lang));
  } catch {
    return 'en';
  }
}

export function getActiveDialect() {
  try {
    return normalizeDialectClient(localStorage.getItem(LANG_STORAGE_KEYS.dialect));
  } catch {
    return 'yemen';
  }
}

export function getCompareMode(lang = getActiveLang()) {
  try {
    const raw = localStorage.getItem(LANG_STORAGE_KEYS.compare);
    if (raw === 'true' || raw === '1') return true;
    if (raw === 'false' || raw === '0') return false;
    // Default ON for Mandarin & Arabic so learner always gets side-by-side comparison;
    // default OFF for English so existing English hub stays identical unless toggled on.
    return lang !== 'en';
  } catch {
    return lang !== 'en';
  }
}

function notifyListeners() {
  const snapshot = {
    lang: getActiveLang(),
    dialect: getActiveDialect(),
    compare: getCompareMode()
  };
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // ignore subscriber errors
    }
  });
  try {
    window.dispatchEvent(new CustomEvent('inggrisku:langchange', { detail: snapshot }));
  } catch {
    // ignore in non-browser context
  }
}

export function setActiveLang(lang) {
  const normalized = normalizeLangClient(lang);
  try {
    localStorage.setItem(LANG_STORAGE_KEYS.lang, normalized);
    // Keep compare preference intuitive when switching languages if user hasn't explicitly overridden for this lang
    if (normalized !== 'en' && localStorage.getItem(LANG_STORAGE_KEYS.compare) === null) {
      localStorage.setItem(LANG_STORAGE_KEYS.compare, 'true');
    }
  } catch {
    // ignore storage errors
  }
  applyThemeVars(normalized);
  notifyListeners();
  return normalized;
}

export function setActiveDialect(dialect) {
  const normalized = normalizeDialectClient(dialect);
  try {
    localStorage.setItem(LANG_STORAGE_KEYS.dialect, normalized);
  } catch {
    // ignore storage errors
  }
  notifyListeners();
  return normalized;
}

export function setCompareMode(enabled) {
  const flag = Boolean(enabled);
  try {
    localStorage.setItem(LANG_STORAGE_KEYS.compare, flag ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
  notifyListeners();
  return flag;
}

export function subscribeLang(callback) {
  if (typeof callback !== 'function') return () => {};
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function getLangMeta(lang = getActiveLang()) {
  const id = normalizeLangClient(lang);
  return LANGS.find((l) => l.id === id) || LANGS[0];
}

export function getDialectMeta(dialect = getActiveDialect()) {
  const id = normalizeDialectClient(dialect);
  return ARABIC_DIALECTS.find((d) => d.id === id) || ARABIC_DIALECTS[0];
}

export function isRtlLang(lang = getActiveLang()) {
  return normalizeLangClient(lang) === 'ar';
}

export function getBcp47Lang(lang = getActiveLang(), dialect = getActiveDialect()) {
  const id = normalizeLangClient(lang);
  if (id === 'zh') return 'zh-CN';
  if (id === 'ar') return getDialectMeta(dialect).ttsLang || 'ar-SA';
  return 'en-US';
}

export function getSpeechRecognitionLang(lang = getActiveLang(), dialect = getActiveDialect()) {
  const id = normalizeLangClient(lang);
  if (id === 'zh') return 'zh-CN';
  if (id === 'ar') return getDialectMeta(dialect).speechLang || 'ar-SA';
  return 'en-US';
}

export function getLangStorageSuffix(lang = getActiveLang(), dialect = getActiveDialect()) {
  const id = normalizeLangClient(lang);
  if (id === 'en') return '';
  if (id === 'zh') return '_zh';
  return `_ar_${normalizeDialectClient(dialect)}`;
}

export function getDailyLockKey(skill, lang = getActiveLang(), dialect = getActiveDialect(), compare = false) {
  const id = normalizeLangClient(lang);
  const s = String(skill || '').toLowerCase();
  if (id === 'en' && !compare) {
    return `inggrisku_daily_lesson_v1_${s}`;
  }
  const d = id === 'ar' ? `_${normalizeDialectClient(dialect)}` : '';
  const c = compare ? '_cmp' : '';
  return `inggrisku_daily_lesson_v1_${s}_${id}${d}${c}`;
}

export function getActiveLangLabel(lang = getActiveLang(), dialect = getActiveDialect()) {
  const meta = getLangMeta(lang);
  if (meta.id === 'ar') {
    const dMeta = getDialectMeta(dialect);
    return `${meta.flag} Arab (${dMeta.label})`;
  }
  return `${meta.flag} ${meta.label}`;
}

export function applyThemeVars(lang = getActiveLang()) {
  try {
    const meta = getLangMeta(lang);
    document.documentElement.style.setProperty('--lang-accent', meta.accent);
    document.documentElement.style.setProperty('--lang-accent-soft', meta.accentSoft);
    document.documentElement.style.setProperty('--lang-accent-border', meta.accentBorder);
    document.documentElement.style.setProperty('--lang-accent-dark', meta.accentDark);
    document.documentElement.setAttribute('data-active-lang', meta.id);
  } catch {
    // ignore in non-DOM context
  }
}

export function buildLangQueryParams(opts = {}) {
  const lang = normalizeLangClient(opts.lang ?? getActiveLang());
  const dialect = normalizeDialectClient(opts.dialect ?? getActiveDialect());
  const compare = opts.compare !== undefined ? Boolean(opts.compare) : getCompareMode(lang);
  const params = new URLSearchParams();
  if (lang !== 'en') params.set('lang', lang);
  if (lang === 'ar') params.set('dialect', dialect);
  if (compare) params.set('compare', '1');
  return params;
}

/**
 * Collect previously learned English words from existing localStorage keys
 * so comparative mode (Arab / Mandarin / English) never repeats learned English words.
 */
export function collectSeenEnglishWords() {
  const out = new Set();
  try {
    const seenRaw = localStorage.getItem('inggrisku_seen_vocab');
    if (seenRaw) {
      const parsed = JSON.parse(seenRaw);
      if (Array.isArray(parsed)) {
        parsed.forEach((w) => {
          const clean = String(w || '').trim().toLowerCase();
          if (clean) out.add(clean);
        });
      }
    }
  } catch {
    // ignore
  }
  try {
    const bankRaw = localStorage.getItem('inggrisku_vocab_bank_v1');
    if (bankRaw) {
      const parsed = JSON.parse(bankRaw);
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.words) ? parsed.words : [];
      list.forEach((entry) => {
        const clean = String(entry?.word || entry || '').trim().toLowerCase();
        if (clean) out.add(clean);
      });
    }
  } catch {
    // ignore
  }
  return Array.from(out).slice(-250);
}

/**
 * Collect previously learned English grammar topics from existing localStorage key
 * so comparative grammar stays fresh and never repeats already-completed English topics.
 */
export function collectSeenEnglishGrammarTopics() {
  const out = new Set();
  try {
    const raw = localStorage.getItem('inggrisku_grammar_history_v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed?.completed)
      ? parsed.completed
      : Array.isArray(parsed?.topics)
        ? parsed.topics
        : [];
    items.forEach((item) => {
      const title = typeof item === 'string' ? item : item?.title || item?.code || '';
      if (title) out.add(String(title).trim());
    });
  } catch {
    // ignore
  }
  return Array.from(out).slice(-80);
}

/**
 * Helper to fetch server-side Gemini TTS audio when browser speechSynthesis
 * lacks a Mandarin or Arabic voice (especially common on Android/desktop Chrome).
 */
export async function playServerTtsFallback(text, lang = getActiveLang(), dialect = getActiveDialect()) {
  const cleanText = String(text || '').trim();
  if (!cleanText) return false;
  try {
    const resp = await fetch('/api/speaking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ttsOnly: true,
        text: cleanText,
        lang,
        dialect
      })
    });
    if (!resp.ok) return false;
    const contentType = String(resp.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json')) {
      const data = await resp.json().catch(() => null);
      if (!data?.audioBase64) return false;
      const mime = data.mimeType || 'audio/wav';
      const audio = new Audio(`data:${mime};base64,${data.audioBase64}`);
      await audio.play();
      return true;
    }
    const blob = await resp.blob();
    if (!blob || blob.size < 100) return false;
    const objectUrl = URL.createObjectURL(blob);
    const audio = new Audio(objectUrl);
    const cleanup = () => {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
    };
    audio.onended = cleanup;
    audio.onerror = cleanup;
    await audio.play();
    return true;
  } catch {
    return false;
  }
}

/**
 * Smart multilingual TTS player: tries Gemini TTS for Arabic/Mandarin when browser
 * lacks native voices, otherwise uses Web Speech API smoothly.
 */
export async function speakTextSmart(text, opts = {}) {
  const cleanText = String(text || '').trim();
  if (!cleanText) return false;
  const lang = normalizeLangClient(opts.lang ?? getActiveLang());
  const dialect = normalizeDialectClient(opts.dialect ?? getActiveDialect());
  const rate = Number(opts.rate) || (lang === 'en' ? 0.92 : 0.88);
  const bcp47 = getBcp47Lang(lang, dialect);

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      const exactPrefix = bcp47.split('-')[0].toLowerCase();
      const hasVoice =
        lang === 'en'
          ? true
          : voices.some((v) => String(v.lang || '').toLowerCase().startsWith(exactPrefix));

      if (hasVoice) {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(cleanText);
        utt.lang = bcp47;
        utt.rate = rate;
        const matchedVoice =
          voices.find((v) => String(v.lang || '').toLowerCase() === bcp47.toLowerCase()) ||
          voices.find((v) => String(v.lang || '').toLowerCase().startsWith(exactPrefix));
        if (matchedVoice) utt.voice = matchedVoice;
        return await new Promise((resolve) => {
          utt.onend = () => resolve(true);
          utt.onerror = async () => {
            const ok = await playServerTtsFallback(cleanText, lang, dialect);
            resolve(ok);
          };
          window.speechSynthesis.speak(utt);
        });
      }
    } catch {
      // fall through to Gemini TTS
    }
  }

  return await playServerTtsFallback(cleanText, lang, dialect);
}
