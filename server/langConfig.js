export const VALID_LANGS = new Set(['en', 'zh', 'ar']);
export const VALID_DIALECTS = new Set(['yemen', 'saudi', 'egypt']);

export const ARABIC_DIALECTS = {
  yemen: {
    id: 'yemen',
    label: 'Yaman (Sana’ani / ‘Adani)',
    shortLabel: 'Yaman',
    nativeName: 'اللهجة اليمنية السوقية',
    ttsLang: 'ar-YE',
    geminiTtsLang: 'ar-XA',
    promptGuide:
      "Yemeni colloquial Arabic (Suqiyyah — Sana'ani/Adani everyday market speech). Use authentic Yemeni words such as اشتي (ashti = mau), دحين/ذلحين (dhahin/dhalhin = sekarang), كم ذا؟ (kam dha? = berapa ini?), ايش معك؟ (esh ma'ak? = ada apa?), مافي (mafi = tidak ada), كيف حالك (kef halak), طيب (tayyib), يا خي (ya khi), والله (wallah)."
  },
  saudi: {
    id: 'saudi',
    label: 'Saudi (Hijazi / Najdi)',
    shortLabel: 'Saudi',
    nativeName: 'اللهجة السعودية السوقية',
    ttsLang: 'ar-SA',
    geminiTtsLang: 'ar-SA',
    promptGuide:
      "Saudi colloquial Arabic (Suqiyyah — Hijazi/Najdi everyday speech). Use authentic Saudi words such as أبغى (abgha = mau), دحين/الحين (dahin/alhin = sekarang), بكم هذا؟ (bikam hadha? = berapa ini?), ايش/وش (esh/wesh = apa), مرة (marra = sangat), يلا (yalla), زين/تمام (zein/tamam), كويس (kwayyes), يعطيك العافية (ya'tik al-'afiyah)."
  },
  egypt: {
    id: 'egypt',
    label: 'Mesir (Masri / ‘Ammiyah)',
    shortLabel: 'Mesir',
    nativeName: 'اللهجة المصرية العامية',
    ttsLang: 'ar-EG',
    geminiTtsLang: 'ar-EG',
    promptGuide:
      "Egyptian colloquial Arabic (Masri / 'Ammiyah everyday market speech). Use authentic Egyptian words such as عايز (ayez = mau), دلوقتي (dilwa'ti = sekarang), بكام ده؟ (bikam da? = berapa ini?), إيه ده؟ (eh da? = apa ini?), إزيك؟ (izzayak? = apa kabar?), مش (mish = tidak), قوي (awi = sangat), خلاص (khalas), ماشي (mashi)."
  }
};

export const LANG_META = {
  en: {
    id: 'en',
    label: 'English',
    shortLabel: 'EN',
    ttsLang: 'en-US',
    geminiTtsLang: 'en-US',
    styleNote: 'Warm, clear, friendly English conversation partner'
  },
  zh: {
    id: 'zh',
    label: 'Mandarin (中文)',
    shortLabel: 'ZH',
    ttsLang: 'zh-CN',
    geminiTtsLang: 'zh-CN',
    styleNote: 'Warm, clear, natural Mandarin Chinese (Putonghua) speaker with standard Beijing-like pronunciation'
  },
  ar: {
    id: 'ar',
    label: 'Arab Suqiyyah',
    shortLabel: 'AR',
    ttsLang: 'ar-SA',
    geminiTtsLang: 'ar-SA',
    styleNote: 'Warm, clear, natural colloquial Arabic speaker'
  }
};

export function normalizeLang(raw) {
  const v = String(raw || '').toLowerCase().trim();
  if (v === 'zh' || v === 'mandarin' || v === 'cn' || v === 'chinese') return 'zh';
  if (v === 'ar' || v === 'arab' || v === 'arabic') return 'ar';
  return 'en';
}

export function normalizeDialect(raw) {
  const v = String(raw || '').toLowerCase().trim();
  if (v === 'saudi' || v === 'hijazi' || v === 'najdi') return 'saudi';
  if (v === 'egypt' || v === 'mesir' || v === 'masri') return 'egypt';
  return 'yemen';
}

export function isCompareEnabled(raw) {
  if (raw === true || raw === 1) return true;
  const s = String(raw || '').toLowerCase().trim();
  return s === 'true' || s === '1' || s === 'yes';
}

export function getTtsLangCode(lang, dialect) {
  const l = normalizeLang(lang);
  if (l === 'zh') return 'zh-CN';
  if (l === 'ar') {
    const d = normalizeDialect(dialect);
    return ARABIC_DIALECTS[d]?.geminiTtsLang || 'ar-SA';
  }
  return 'en-US';
}

export function getDialectInfo(dialect) {
  return ARABIC_DIALECTS[normalizeDialect(dialect)] || ARABIC_DIALECTS.yemen;
}

export function isDefaultEnglishRequest({ lang, compare } = {}) {
  return normalizeLang(lang) === 'en' && !isCompareEnabled(compare);
}

/**
 * Computes the server daily-lock variant key.
 * Default English non-comparative requests ALWAYS return 'default' so Telegram
 * and existing English lock files remain 100% compatible.
 */
export function buildDailyVariant({ lang, dialect, compare } = {}) {
  const l = normalizeLang(lang);
  const cmp = isCompareEnabled(compare);
  if (l === 'en' && !cmp) return 'default';
  const d = l === 'ar' ? `_${normalizeDialect(dialect)}` : '';
  const c = cmp ? '_cmp' : '';
  return `${l}${d}${c}`;
}
