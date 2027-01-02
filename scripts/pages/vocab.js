import {
    getTodayKey,
    loadDailyLesson,
    saveDailyLesson,
    balanceQuizOptions,
    loadAllLearnedVocabFromFirestore
} from '../services/progressStore.js';
import {
    getActiveLang,
    getActiveDialect,
    getCompareMode,
    setCompareMode,
    getLangMeta,
    getDialectMeta,
    getLangStorageSuffix,
    collectSeenEnglishWords,
    speakTextSmart,
    isRtlLang
} from '../config/langConfig.js';

const SEEN_WORDS_KEY = 'inggrisku_seen_vocab';
const VOCAB_BANK_KEY = 'inggrisku_vocab_bank_v1';
const VOCAB_PREF_KEY = 'inggrisku_vocab_pref_v1';

const VOCAB_CATEGORIES = [
    { id: 'kampus', icon: '🎓', label: 'Vocab Kampus', short: 'Kampus', desc: 'Kuliah, riset, jurnal & seminar' },
    { id: 'harian', icon: '☕', label: 'Vocab Harian', short: 'Harian', desc: 'Obrolan santai, rumah & travel' },
    { id: 'kerja', icon: '💼', label: 'Vocab Kerja', short: 'Kerja', desc: 'Rapat, email & proyek kantor' }
];

const VOCAB_LEVELS = [
    { id: 'mudah', icon: '🌱', label: 'Mudah', cefr: 'A1–A2', full: 'Mudah (A1–A2)' },
    { id: 'sedang', icon: '📘', label: 'Sedang', cefr: 'B1–B2', full: 'Sedang (B1–B2)' },
    { id: 'sulit', icon: '🔥', label: 'Sulit', cefr: 'C1', full: 'Sulit (C1)' }
];

const VOCAB_TYPE_BADGES = {
    fill_blank: { label: '✏️ Lengkapi Kalimat', bg: '#e37400' },
    'fill-in-blank': { label: '✏️ Lengkapi Kalimat', bg: '#e37400' },
    synonym: { label: '🔁 Sinonim', bg: '#7b1fa2' },
    antonym: { label: '⚖️ Antonim', bg: '#c5221f' },
    en_to_id: { label: '🇬🇧→🇮🇩 Arti Kata', bg: '#1a73e8' },
    meaning: { label: '🇬🇧→🇮🇩 Arti Kata', bg: '#1a73e8' },
    id_to_en: { label: '🇮🇩→🇬🇧 Kata Inggris', bg: '#0f766e' },
    definition_en: { label: '📘 Definisi (English)', bg: '#137333' },
    definition: { label: '📘 Definisi (English)', bg: '#137333' }
};

function getCatMeta(id) {
    return VOCAB_CATEGORIES.find((c) => c.id === id) || VOCAB_CATEGORIES[0];
}

function getLvMeta(id) {
    return VOCAB_LEVELS.find((l) => l.id === id) || VOCAB_LEVELS[1];
}

function readVocabPref() {
    try {
        const parsed = JSON.parse(localStorage.getItem(VOCAB_PREF_KEY) || 'null');
        const category = parsed?.category && VOCAB_CATEGORIES.some((c) => c.id === parsed.category) ? parsed.category : 'kampus';
        const level = parsed?.level && VOCAB_LEVELS.some((l) => l.id === parsed.level) ? parsed.level : 'sedang';
        return { category, level };
    } catch {
        return { category: 'kampus', level: 'sedang' };
    }
}

function saveVocabPref(category, level) {
    try {
        localStorage.setItem(VOCAB_PREF_KEY, JSON.stringify({ category, level }));
    } catch {}
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function normWord(word) {
    return String(word || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z\s'-]/g, '')
        .replace(/\s+/g, ' ');
}

function readLocalVocabBank() {
    const map = new Map();
    const upsert = (raw, fallbackDate = '') => {
        if (!raw) return;
        const obj = typeof raw === 'string'
            ? { word: raw.trim(), pronunciation: '', meaning: '', example: '', synonym: '', antonym: '', date: fallbackDate }
            : raw;
        const key = normWord(obj?.word);
        if (!key) return;
        const prev = map.get(key);
        const entryDate = /^\d{4}-\d{2}-\d{2}$/.test(obj.date || '') ? obj.date : (fallbackDate || '');
        if (!prev) {
            map.set(key, {
                word: String(obj.word).trim(),
                pronunciation: String(obj.pronunciation || '').trim(),
                meaning: String(obj.meaning || '').trim(),
                synonym: String(obj.synonym || '').trim(),
                antonym: String(obj.antonym || '').trim(),
                example: String(obj.example || '').trim(),
                date: entryDate
            });
        } else {
            if (!prev.meaning && obj.meaning) prev.meaning = String(obj.meaning).trim();
            if (!prev.pronunciation && obj.pronunciation) prev.pronunciation = String(obj.pronunciation).trim();
            if (!prev.synonym && obj.synonym) prev.synonym = String(obj.synonym).trim();
            if (!prev.antonym && obj.antonym) prev.antonym = String(obj.antonym).trim();
            if (!prev.example && obj.example) prev.example = String(obj.example).trim();
            if (entryDate && (!prev.date || entryDate < prev.date)) prev.date = entryDate;
        }
    };

    try {
        const rawBank = JSON.parse(localStorage.getItem(VOCAB_BANK_KEY) || '[]');
        if (Array.isArray(rawBank)) rawBank.forEach((it) => upsert(it));
    } catch {}

    try {
        const rawSeen = JSON.parse(localStorage.getItem(SEEN_WORDS_KEY) || '[]');
        if (Array.isArray(rawSeen)) rawSeen.forEach((w) => upsert(w, ''));
    } catch {}

    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || !k.endsWith('_vocab') || !k.includes('lesson')) continue;
            const dateMatch = k.match(/(\d{4}-\d{2}-\d{2})/);
            const dKey = dateMatch ? dateMatch[1] : '';
            try {
                const parsed = JSON.parse(localStorage.getItem(k) || 'null');
                if (Array.isArray(parsed?.words)) {
                    parsed.words.forEach((w) => upsert(w, dKey));
                }
            } catch {}
        }
    } catch {}

    return Array.from(map.values());
}

function saveLocalVocabBank(entries) {
    const map = new Map();
    for (const raw of entries || []) {
        if (!raw) continue;
        const obj = typeof raw === 'string'
            ? { word: raw.trim(), pronunciation: '', meaning: '', synonym: '', antonym: '', example: '', date: '' }
            : raw;
        const key = normWord(obj?.word);
        if (!key) continue;
        const prev = map.get(key);
        if (!prev) {
            map.set(key, {
                word: String(obj.word).trim(),
                pronunciation: String(obj.pronunciation || '').trim(),
                meaning: String(obj.meaning || '').trim(),
                synonym: String(obj.synonym || '').trim(),
                antonym: String(obj.antonym || '').trim(),
                example: String(obj.example || '').trim(),
                date: String(obj.date || '')
            });
        } else {
            if (!prev.meaning && obj.meaning) prev.meaning = String(obj.meaning).trim();
            if (!prev.pronunciation && obj.pronunciation) prev.pronunciation = String(obj.pronunciation).trim();
            if (!prev.synonym && obj.synonym) prev.synonym = String(obj.synonym).trim();
            if (!prev.antonym && obj.antonym) prev.antonym = String(obj.antonym).trim();
            if (!prev.example && obj.example) prev.example = String(obj.example).trim();
            if (obj.date && (!prev.date || obj.date < prev.date)) prev.date = String(obj.date);
        }
    }

    const sorted = Array.from(map.values()).sort((a, b) => {
        if ((a.date || '') !== (b.date || '')) return String(b.date || '').localeCompare(String(a.date || ''));
        return a.word.localeCompare(b.word);
    }).slice(0, 500);

    try {
        localStorage.setItem(VOCAB_BANK_KEY, JSON.stringify(sorted));
        localStorage.setItem(SEEN_WORDS_KEY, JSON.stringify(sorted.map((w) => w.word.toLowerCase())));
    } catch {}
    return sorted;
}

async function syncFullVocabBank(today) {
    let merged = readLocalVocabBank();
    try {
        const fsWords = await loadAllLearnedVocabFromFirestore();
        if (fsWords.length > 0) {
            merged = saveLocalVocabBank([...merged, ...fsWords]);
        }
    } catch {}

    try {
        const res = await fetch('/api/vocab', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'syncBank',
                date: today,
                words: merged
            })
        });
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data?.vocabBank)) {
                merged = saveLocalVocabBank([...merged, ...data.vocabBank]);
            }
        }
    } catch {}

    return merged;
}

export function renderVocab(container) {
    const activeLang = getActiveLang();
    const activeDialect = getActiveDialect();
    const langMeta = getLangMeta(activeLang);
    const dialectMeta = getDialectMeta(activeDialect);
    const compareOn = activeLang !== 'en' ? true : getCompareMode('en');

    const subtitle = activeLang === 'zh'
        ? `Mandarin (${langMeta.nativeName}) + Pinyin • Perbandingan Arab • Inggris • Mandarin`
        : activeLang === 'ar'
            ? `Arab Suqiyyah (${dialectMeta.flag} ${dialectMeta.label}) • Perbandingan Arab • Inggris • Mandarin`
            : 'Pilih kategori & level dulu, lalu taklukkan 20 soal acak (Sinonim, Antonim, Definisi & Kalimat Baru)!';

    container.innerHTML = `
        <div class="welcome-section">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px;">
                <h2 style="margin:0;">📚 Daily Vocabulary Challenge</h2>
                <span class="ml-badge">${langMeta.flag} ${escapeHtml(langMeta.label)}${activeLang === 'ar' ? ` (${escapeHtml(dialectMeta.shortLabel)})` : ''}</span>
            </div>
            <p>${escapeHtml(subtitle)}</p>
        </div>

        <div class="compare-toggle-bar" style="max-width:800px; margin:0 auto 12px auto;">
            <span style="font-size:0.8rem; font-weight:700; color:#1e3a8a;">
                🔁 Mode Perbandingan 3 Bahasa (Arab Yaman·Saudi·Mesir ↔ EN ↔ ZH)
            </span>
            <button id="btn-toggle-vocab-compare" type="button" style="border:1px solid ${compareOn ? '#1a73e8' : '#cbd5e1'}; background:${compareOn ? '#1a73e8' : '#fff'}; color:${compareOn ? '#fff' : '#334155'}; border-radius:999px; padding:5px 12px; font-size:0.76rem; font-weight:700; cursor:pointer;">
                ${activeLang !== 'en' ? '✅ Aktif (Default)' : (compareOn ? '✅ ON' : 'OFF')}
            </button>
        </div>

        <div style="max-width:800px; margin:0 auto 14px auto; display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
            <button id="tab-vocab-daily" type="button" style="padding:9px 18px; border-radius:999px; border:1px solid #1a73e8; background:#1a73e8; color:#fff; font-weight:700; cursor:pointer; font-size:0.9rem;">📘 Kosakata Harian</button>
            ${activeLang === 'en' && !compareOn ? `<button id="tab-vocab-weekly" type="button" style="padding:9px 18px; border-radius:999px; border:1px solid #dadce0; background:#fff; color:#3c4043; font-weight:700; cursor:pointer; font-size:0.9rem;">🗓️ Evaluasi Mingguan</button>` : ''}
        </div>

        <div class="reading-container" style="background:#fff; padding:20px; border-radius:12px; border:1px solid #dadce0; max-width:800px; margin:0 auto;">
            <div id="vocab-content" style="text-align:center; padding:10px 4px;"></div>
        </div>
    `;

    const vocabContent = container.querySelector('#vocab-content');
    const dailyBtn = container.querySelector('#tab-vocab-daily');
    const weeklyBtn = container.querySelector('#tab-vocab-weekly');
    const cmpBtn = container.querySelector('#btn-toggle-vocab-compare');

    if (cmpBtn && activeLang === 'en') {
        cmpBtn.onclick = () => {
            setCompareMode(!getCompareMode('en'));
        };
    }

    const setActiveTab = (tab) => {
        const isDaily = tab === 'daily';
        dailyBtn.style.background = isDaily ? '#1a73e8' : '#fff';
        dailyBtn.style.color = isDaily ? '#fff' : '#3c4043';
        dailyBtn.style.borderColor = isDaily ? '#1a73e8' : '#dadce0';
        if (weeklyBtn) {
            weeklyBtn.style.background = !isDaily ? '#137333' : '#fff';
            weeklyBtn.style.color = !isDaily ? '#fff' : '#3c4043';
            weeklyBtn.style.borderColor = !isDaily ? '#137333' : '#dadce0';
        }
    };

    dailyBtn.onclick = () => {
        setActiveTab('daily');
        openDailyVocabOrPicker(vocabContent);
    };
    if (weeklyBtn) {
        weeklyBtn.onclick = () => {
            setActiveTab('weekly');
            loadWeeklyReviewPanel(vocabContent);
        };
    }

    openDailyVocabOrPicker(vocabContent);
}

async function openDailyVocabOrPicker(vocabContent) {
    const lang = getActiveLang();
    const dialect = getActiveDialect();
    const compare = lang !== 'en' ? true : getCompareMode('en');
    vocabContent.innerHTML = `<p style="color:#1a73e8; font-weight:bold;">⏳ Memeriksa materi Vocab hari ini...</p>`;
    const locked = await loadDailyLesson('vocab', { lang, dialect, compare }).catch(() => null);
    if (locked && Array.isArray(locked.words) && locked.words.length >= 3) {
        loadVocabBatch(vocabContent, {
            category: locked.category || 'kampus',
            level: locked.level || 'sedang',
            lockedBatch: locked
        });
        return;
    }
    renderVocabPicker(vocabContent);
}

async function renderVocabPicker(vocabContent) {
    const pref = readVocabPref();
    let selectedCategory = pref.category;
    let selectedLevel = pref.level;
    const hasLockedToday = false;
    const lockedCatMeta = null;
    const lockedLvMeta = null;

    const paint = () => {
        vocabContent.innerHTML = `
            <div style="text-align:left; max-width:680px; margin:0 auto;">
                ${hasLockedToday ? `
                    <button id="btn-resume-vocab" type="button" style="width:100%; margin-bottom:18px; padding:12px 16px; border-radius:10px; border:1px solid #ceead6; background:#e6f4ea; color:#137333; font-weight:700; font-size:0.93rem; cursor:pointer; text-align:left; display:flex; justify-content:space-between; align-items:center; gap:8px;">
                        <span>▶️ Lanjut Sesi Hari Ini: ${lockedCatMeta.icon} ${escapeHtml(lockedCatMeta.label)} • ${lockedLvMeta.icon} ${escapeHtml(lockedLvMeta.label)}</span>
                        <span>→</span>
                    </button>
                ` : ''}

                <div style="font-size:0.86rem; font-weight:700; color:#202124; margin:0 0 8px 0;">1. Pilih Kategori Kosakata:</div>
                <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px; margin-bottom:18px;">
                    ${VOCAB_CATEGORIES.map((c) => {
                        const active = c.id === selectedCategory;
                        return `<button type="button" class="vocab-cat-btn" data-cat="${c.id}" style="padding:12px 8px; border-radius:12px; border:2px solid ${active ? '#1a73e8' : '#dadce0'}; background:${active ? '#e8f0fe' : '#fff'}; color:${active ? '#1557b0' : '#202124'}; cursor:pointer; text-align:center; transition:all 0.16s ease;">
                            <div style="font-size:1.35rem; margin-bottom:3px;">${c.icon}</div>
                            <div style="font-size:0.85rem; font-weight:700; line-height:1.25;">${escapeHtml(c.label)}</div>
                            <div style="font-size:0.7rem; opacity:0.78; margin-top:2px; line-height:1.25;">${escapeHtml(c.desc)}</div>
                        </button>`;
                    }).join('')}
                </div>

                <div style="font-size:0.86rem; font-weight:700; color:#202124; margin:0 0 8px 0;">2. Pilih Tingkat Kesulitan:</div>
                <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px; margin-bottom:20px;">
                    ${VOCAB_LEVELS.map((l) => {
                        const active = l.id === selectedLevel;
                        return `<button type="button" class="vocab-lv-btn" data-lv="${l.id}" style="padding:11px 8px; border-radius:12px; border:2px solid ${active ? '#137333' : '#dadce0'}; background:${active ? '#e6f4ea' : '#fff'}; color:${active ? '#137333' : '#202124'}; cursor:pointer; text-align:center; transition:all 0.16s ease;">
                            <div style="font-size:0.9rem; font-weight:700;">${l.icon} ${escapeHtml(l.label)}</div>
                            <div style="font-size:0.73rem; opacity:0.82; margin-top:2px;">${escapeHtml(l.cefr)}</div>
                        </button>`;
                    }).join('')}
                </div>

                <button id="btn-start-vocab" type="button" style="width:100%; padding:14px 18px; border:none; border-radius:12px; background:#1a73e8; color:#fff; font-size:0.98rem; font-weight:700; cursor:pointer; box-shadow:0 3px 8px rgba(26,115,232,0.22);">
                    🚀 Mulai ${getCatMeta(selectedCategory).icon} ${escapeHtml(getCatMeta(selectedCategory).label)} • ${getLvMeta(selectedLevel).icon} ${escapeHtml(getLvMeta(selectedLevel).label)}
                </button>
                <p style="margin:10px 0 0 0; font-size:0.78rem; color:#5f6368; text-align:center;">
                    🔒 Pilihan pertama Anda hari ini akan dikunci seharian penuh di Web &amp; Telegram agar bisa diulangi sampai dikuasai. Besok otomatis terbuka pilihan baru!
                </p>
            </div>
        `;

        vocabContent.querySelectorAll('.vocab-cat-btn').forEach((btn) => {
            btn.onclick = (e) => {
                selectedCategory = e.currentTarget.getAttribute('data-cat') || 'kampus';
                saveVocabPref(selectedCategory, selectedLevel);
                paint();
            };
        });

        vocabContent.querySelectorAll('.vocab-lv-btn').forEach((btn) => {
            btn.onclick = (e) => {
                selectedLevel = e.currentTarget.getAttribute('data-lv') || 'sedang';
                saveVocabPref(selectedCategory, selectedLevel);
                paint();
            };
        });

        vocabContent.querySelector('#btn-start-vocab').onclick = () => {
            saveVocabPref(selectedCategory, selectedLevel);
            loadVocabBatch(vocabContent, {
                category: selectedCategory,
                level: selectedLevel,
                forceRefresh: false
            });
        };
    };

    paint();
}

async function loadVocabBatch(vocabContent, { category = 'kampus', level = 'sedang', lockedBatch = null } = {}) {
    const today = getTodayKey();
    const lang = getActiveLang();
    const dialect = getActiveDialect();
    const compare = lang !== 'en' ? true : getCompareMode('en');
    const isDefaultEn = lang === 'en' && !compare;
    const catMeta = getCatMeta(category);
    const lvMeta = getLvMeta(level);
    const langMeta = getLangMeta(lang);
    const dialectMeta = getDialectMeta(dialect);
    const suffix = getLangStorageSuffix(lang, dialect);
    const seenNsKey = `inggrisku_seen_vocab${suffix}`;

    const readNsSeen = () => {
        try {
            const arr = JSON.parse(localStorage.getItem(seenNsKey) || '[]');
            return Array.isArray(arr) ? arr : [];
        } catch {
            return [];
        }
    };
    const saveNsSeen = (words) => {
        try {
            const prev = new Set(readNsSeen().map((x) => String(x || '').trim()));
            (words || []).forEach((w) => {
                const text = String(w?.word || w || '').trim();
                if (text) prev.add(text);
            });
            localStorage.setItem(seenNsKey, JSON.stringify(Array.from(prev).slice(-250)));
        } catch {}
    };

    vocabContent.innerHTML = `<p style="color:#1a73e8; font-weight:bold;">⏳ Menyinkronkan bank kosakata anti-ulang...</p>`;

    let bank = isDefaultEn ? await syncFullVocabBank(today) : [];
    const excludeEn = collectSeenEnglishWords();
    let localBatch = (lockedBatch && Array.isArray(lockedBatch.words) && lockedBatch.words.length >= 3)
        ? lockedBatch
        : await loadDailyLesson('vocab', { lang, dialect, compare });

    if (!(localBatch && Array.isArray(localBatch.words) && localBatch.words.length >= 3)) {
        localBatch = null;
    }

    if (!localBatch) {
        const labelLang = lang === 'en' ? 'English' : lang === 'zh' ? 'Mandarin (中文)' : `Arab (${dialectMeta.shortLabel})`;
        vocabContent.innerHTML = `<p style="color:${langMeta.accent}; font-weight:bold;" id="vocab-status-text">🤖 Meracik 5 kosakata ${escapeHtml(labelLang)} ${compare ? '+ Perbandingan 3 Bahasa ' : ''}(${escapeHtml(catMeta.label)})...</p>`;

        const excludeNames = isDefaultEn ? bank.map((w) => w.word.toLowerCase()) : readNsSeen();
        const maxRetries = 2;
        let attempt = 0;
        let success = false;

        while (attempt <= maxRetries && !success) {
            try {
                attempt++;
                const statusEl = vocabContent.querySelector('#vocab-status-text');
                if (statusEl && attempt > 1) {
                    statusEl.innerText = `🤖 Mencoba ulang terhubung ke AI (Percobaan ${attempt}/${maxRetries + 1})...`;
                }

                const res = await fetch('/api/vocab', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        category,
                        level,
                        lang,
                        dialect: lang === 'ar' ? dialect : undefined,
                        compare,
                        exclude: excludeNames,
                        excludeEn,
                        knownWords: isDefaultEn ? bank : undefined,
                        date: today
                    })
                });

                const data = await res.json();
                if (!res.ok || !data.words || data.words.length === 0) {
                    throw new Error(data.error || 'Gagal mendapatkan data dari AI');
                }

                localBatch = {
                    date: today,
                    lang,
                    dialect: lang === 'ar' ? dialect : undefined,
                    compare,
                    category: data.category || category,
                    categoryLabel: data.categoryLabel || catMeta.label,
                    level: data.level || level,
                    levelLabel: data.levelLabel || lvMeta.full,
                    dailyTheme: data.dailyTheme || '',
                    words: data.words.slice(0, 5),
                    quizzes: Array.isArray(data.quizzes) ? data.quizzes : []
                };
                await saveDailyLesson('vocab', localBatch, { lang, dialect, compare });
                if (isDefaultEn) {
                    bank = saveLocalVocabBank([
                        ...bank,
                        ...localBatch.words.map((w) => ({ ...w, date: today }))
                    ]);
                } else {
                    saveNsSeen(localBatch.words);
                }
                success = true;
            } catch (err) {
                console.warn(`[Vocab Retry Warning] Percobaan ke-${attempt} gagal:`, err.message);
                if (attempt > maxRetries) {
                    vocabContent.innerHTML = `
                        <div style="padding:15px; background:#fdf5f5; border:1px solid #f5c6cb; border-radius:8px; color:#721c24;">
                            <p style="margin:0 0 10px 0; font-weight:bold;">⚠️ Kendala Koneksi AI</p>
                            <p style="margin:0 0 15px 0; font-size:0.9rem;">${escapeHtml(err.message)}</p>
                            <button id="btn-reload-vocab" style="background:#1a73e8; color:#fff; border:none; padding:8px 16px; border-radius:6px; cursor:pointer; font-weight:bold;">🔄 Coba Lagi</button>
                        </div>
                    `;
                    const btnReload = vocabContent.querySelector('#btn-reload-vocab');
                    if (btnReload) btnReload.onclick = () => loadVocabBatch(vocabContent, { category, level });
                    return;
                }
                await new Promise((r) => setTimeout(r, 1000));
            }
        }
    } else if (isDefaultEn) {
        bank = saveLocalVocabBank([
            ...bank,
            ...localBatch.words.map((w) => ({ ...w, date: w.date || today }))
        ]);
    } else {
        saveNsSeen(localBatch.words);
    }

    const displayWords = localBatch.words;
    const activeCatMeta = getCatMeta(localBatch.category || category);
    const activeLvMeta = getLvMeta(localBatch.level || level);
    const displayQuizzes = balanceQuizOptions(localBatch.quizzes || [], `${today}:vocab:${lang}:${dialect}:${activeCatMeta.id}:${activeLvMeta.id}`);
    const seenCount = isDefaultEn ? bank.length : readNsSeen().length;
    const rtlClass = isRtlLang(lang) ? 'rtl-text' : '';

    let html = `<div style="text-align:left; margin-bottom:20px;">`;
    html += `<div style="background:#fef7e0; color:#8c6d00; border:1px solid #ffe082; border-radius:10px; padding:9px 12px; font-size:0.82rem; font-weight:600; margin-bottom:12px;">
        🔒 <strong>Terkunci Hari Ini (${escapeHtml(today)})</strong> — Materi ${langMeta.flag} ${escapeHtml(langMeta.label)} ini tetap sama seharian penuh agar bisa diulangi sampai dikuasai.${lang !== 'en' ? ' Kata Inggris pembanding dipilih segar (anti-ulang).' : ''}
    </div>`;
    html += `<div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:space-between; margin-bottom:12px;">
        <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
            <span style="background:${langMeta.accentSoft}; color:${langMeta.accentDark}; font-size:0.8rem; font-weight:700; padding:5px 10px; border-radius:8px; border:1px solid ${langMeta.accentBorder};">${langMeta.flag} ${activeCatMeta.icon} ${escapeHtml(localBatch.categoryLabel || activeCatMeta.label)} • ${activeLvMeta.icon} ${escapeHtml(localBatch.levelLabel || activeLvMeta.label)}</span>
            <span style="background:#e6f4ea; color:#137333; font-size:0.78rem; font-weight:600; padding:5px 10px; border-radius:999px; border:1px solid #ceead6;">🧠 Anti-Ulang: ${seenCount} kata</span>
        </div>
    </div>`;

    html += `<h3 style="color:${langMeta.accent}; margin:0 0 10px 0;">🌟 5 Kosakata Hari Ini (${escapeHtml(localBatch.dailyTheme || activeCatMeta.label)})</h3><ol style="padding-left:20px; line-height:1.75; margin:0;">`;

    displayWords.forEach((w, idx) => {
        const pronText = w.pronunciation ? ` <span style="color:#5f6368; font-style:italic; font-weight:normal; font-size:0.88rem;">(${escapeHtml(w.pronunciation)})</span>` : '';
        const synAnt = (w.synonym || w.antonym)
            ? `<br><small style="color:#5f6368;">${w.synonym ? `🔁 Sin: <strong>${escapeHtml(w.synonym)}</strong>` : ''}${w.synonym && w.antonym ? ' &nbsp;•&nbsp; ' : ''}${w.antonym ? `⚖️ Ant: <strong>${escapeHtml(w.antonym)}</strong>` : ''}</small>`
            : '';
        const exTrans = w.exampleTranslation ? `<br><small style="color:#475569;">Arti: ${escapeHtml(w.exampleTranslation)}</small>` : '';

        let compareHtml = '';
        if (w.compare && typeof w.compare === 'object') {
            const cEn = w.compare.en || {};
            const cZh = w.compare.zh || {};
            const cAr = w.compare.ar || {};
            compareHtml = `
                <div class="compare-grid-3">
                    <div class="compare-cell cell-en">
                        <div class="compare-cell-label" style="display:flex; justify-content:space-between; align-items:center;">
                            <span>🇬🇧 English</span>
                            <button type="button" class="tts-mini-btn" data-tts-text="${escapeHtml(cEn.word || '')}" data-tts-lang="en">🔊</button>
                        </div>
                        <strong style="color:#1d4ed8;">${escapeHtml(cEn.word || '-')}</strong>
                        ${cEn.pron ? `<div style="font-size:0.74rem; color:#64748b;">${escapeHtml(cEn.pron)}</div>` : ''}
                        ${cEn.example ? `<div style="font-size:0.74rem; color:#475569; margin-top:3px;"><em>${escapeHtml(cEn.example)}</em></div>` : ''}
                    </div>
                    <div class="compare-cell cell-zh">
                        <div class="compare-cell-label" style="display:flex; justify-content:space-between; align-items:center;">
                            <span>🇨🇳 Mandarin</span>
                            <button type="button" class="tts-mini-btn" data-tts-text="${escapeHtml(cZh.word || '')}" data-tts-lang="zh">🔊</button>
                        </div>
                        <strong style="color:#b91c1c; font-size:1.05rem;">${escapeHtml(cZh.word || '-')}</strong>
                        ${cZh.pinyin ? `<div style="font-size:0.76rem; color:#7f1d1d;">${escapeHtml(cZh.pinyin)}</div>` : ''}
                        ${cZh.example ? `<div style="font-size:0.73rem; color:#475569; margin-top:3px;">${escapeHtml(cZh.example)}</div>` : ''}
                    </div>
                    <div class="compare-cell cell-ar">
                        <div class="compare-cell-label" style="display:flex; justify-content:space-between; align-items:center;">
                            <span>🇸🇦 Arab Suqiyyah</span>
                            <button type="button" class="tts-mini-btn" data-tts-text="${escapeHtml(cAr[dialect] || cAr.yemen || '')}" data-tts-lang="ar" data-tts-dialect="${escapeHtml(dialect)}">🔊</button>
                        </div>
                        <div style="font-size:0.78rem; line-height:1.5;">
                            <div>🇾🇪 <strong>${escapeHtml(cAr.yemen || '-')}</strong> <small style="color:#64748b;">(${escapeHtml(cAr.yemenPron || '')})</small></div>
                            <div>🇸🇦 <strong>${escapeHtml(cAr.saudi || '-')}</strong> <small style="color:#64748b;">(${escapeHtml(cAr.saudiPron || '')})</small></div>
                            <div>🇪🇬 <strong>${escapeHtml(cAr.egypt || '-')}</strong> <small style="color:#64748b;">(${escapeHtml(cAr.egyptPron || '')})</small></div>
                        </div>
                        ${cAr.fushaNote ? `<div style="font-size:0.7rem; color:#047857; margin-top:3px;">Fusha: ${escapeHtml(cAr.fushaNote)}</div>` : ''}
                    </div>
                </div>
            `;
        }

        html += `<li style="margin-bottom:14px; padding-bottom:12px; border-bottom:1px solid #f1f5f9;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                <div>
                    <strong class="${rtlClass}" style="color:${langMeta.accent}; font-size:1.12rem;">${escapeHtml(w.word)}</strong>${pronText}: <strong>${escapeHtml(w.meaning)}</strong>
                </div>
                <button type="button" class="tts-mini-btn" data-tts-text="${escapeHtml(w.word)}" data-tts-lang="${escapeHtml(lang)}" data-tts-dialect="${escapeHtml(dialect)}" data-word-idx="${idx}">🔊 Dengar</button>
            </div>
            ${synAnt}
            <br><small class="${rtlClass}" style="color:#5f6368; display:inline-block; width:100%;">Contoh: <em>"${escapeHtml(w.example)}"</em></small>
            ${exTrans}
            ${compareHtml}
        </li>`;
    });

    html += `</ol></div><hr style="margin:20px 0; border:0; border-top:1px solid #eee;"><div id="quiz-area"></div>`;

    vocabContent.innerHTML = html;
    vocabContent.querySelectorAll('[data-tts-text]').forEach((btn) => {
        btn.onclick = () => {
            const text = btn.getAttribute('data-tts-text') || '';
            const tLang = btn.getAttribute('data-tts-lang') || lang;
            const tDialect = btn.getAttribute('data-tts-dialect') || dialect;
            speakTextSmart(text, { lang: tLang, dialect: tDialect });
        };
    });
    renderQuizSystem(displayQuizzes, 'vocab', vocabContent.querySelector('#quiz-area'), { isWeeklyReview: false });
}

async function loadWeeklyReviewPanel(vocabContent) {
    const today = getTodayKey();
    vocabContent.innerHTML = `<p style="color:#137333; font-weight:bold;">⏳ Mengumpulkan seluruh kosakata yang pernah Anda pelajari...</p>`;

    const bank = await syncFullVocabBank(today);
    const detailedWords = bank.filter((w) => w && w.word && w.meaning);

    if (detailedWords.length === 0) {
        vocabContent.innerHTML = `
            <div style="padding:20px; background:#f8f9fa; border:1px solid #e0e0e0; border-radius:10px;">
                <h3 style="margin:0 0 8px 0; color:#3c4043;">🗓️ Evaluasi Mingguan Kosakata</h3>
                <p style="margin:0; color:#5f6368; font-size:0.95rem;">Belum ada riwayat kosakata yang tersimpan. Kerjakan <strong>Kosakata Harian</strong> terlebih dahulu agar bank kosakata mulai terisi.</p>
            </div>
        `;
        return;
    }

    const cutoff = new Date(`${today}T00:00:00+07:00`).getTime() - 6 * 86400000;
    const sevenDayWords = detailedWords.filter((w) => {
        if (!w.date) return false;
        const ts = new Date(`${w.date}T00:00:00+07:00`).getTime();
        return Number.isFinite(ts) && ts >= cutoff;
    });

    const previewItems = detailedWords.slice(0, 40).map((w) => `
        <div style="padding:8px 10px; background:#fff; border:1px solid #e6e9ec; border-radius:8px; text-align:left;">
            <div style="display:flex; justify-content:space-between; gap:8px;">
                <strong style="color:#137333;">${escapeHtml(w.word)}</strong>
                ${w.date ? `<span style="font-size:0.72rem; color:#80868b;">${escapeHtml(w.date)}</span>` : ''}
            </div>
            <div style="font-size:0.84rem; color:#3c4043;">${escapeHtml(w.meaning)}</div>
        </div>
    `).join('');

    vocabContent.innerHTML = `
        <div style="text-align:left;">
            <div style="background:#e6f4ea; color:#137333; padding:12px 14px; border-radius:10px; margin-bottom:14px; border:1px solid #ceead6;">
                <h3 style="margin:0 0 4px 0;">🗓️ Evaluasi Mingguan Kosakata</h3>
                <p style="margin:0; font-size:0.88rem; line-height:1.5;">
                    Khusus di menu ini, AI menguji kembali kosakata lama Anda dengan soal acak (sinonim, antonim, kalimat baru, definisi) untuk menyegarkan ingatan.
                </p>
            </div>

            <div style="display:flex; flex-wrap:wrap; gap:10px; margin-bottom:16px;">
                <button id="btn-start-weekly-7" type="button" style="flex:1; min-width:200px; background:#137333; color:#fff; border:none; padding:12px 16px; border-radius:8px; font-weight:700; cursor:pointer;">
                    🚀 Uji 7 Hari Terakhir (${sevenDayWords.length || detailedWords.length} kata)
                </button>
                <button id="btn-start-weekly-all" type="button" style="flex:1; min-width:200px; background:#1a73e8; color:#fff; border:none; padding:12px 16px; border-radius:8px; font-weight:700; cursor:pointer;">
                    🧠 Uji Semua Kosakata (${detailedWords.length} kata)
                </button>
            </div>

            <h4 style="margin:0 0 8px 0; color:#3c4043;">🗄️ Bank Kosakata Tersimpan (${detailedWords.length} kata)</h4>
            <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(210px, 1fr)); gap:8px; max-height:280px; overflow-y:auto; padding:8px; background:#f8f9fa; border:1px solid #e0e0e0; border-radius:10px;">
                ${previewItems}
            </div>
            ${detailedWords.length > 40 ? `<p style="font-size:0.8rem; color:#5f6368; margin:6px 0 0 0;">Menampilkan 40 kata terbaru dari total ${detailedWords.length} kosakata tersimpan.</p>` : ''}
            <div id="weekly-quiz-area" style="margin-top:18px;"></div>
        </div>
    `;

    const runReview = async (days) => {
        const area = vocabContent.querySelector('#weekly-quiz-area');
        if (!area) return;
        area.innerHTML = `<p style="text-align:center; color:#137333; font-weight:bold; padding:16px;">🤖 AI sedang menyusun 20 soal evaluasi acak (sinonim, antonim, kalimat baru)...</p>`;
        try {
            const res = await fetch('/api/vocab', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'weeklyReview',
                    date: today,
                    days,
                    maxQuestions: 20,
                    words: detailedWords
                })
            });
            const data = await res.json();
            if (!res.ok || !Array.isArray(data.quizzes) || data.quizzes.length === 0) {
                throw new Error(data.message || data.error || 'Soal evaluasi belum tersedia.');
            }
            const title = data.reviewTitle || 'Evaluasi Mingguan Kosakata';
            area.innerHTML = `
                <div style="margin-bottom:10px; font-size:0.88rem; color:#137333; font-weight:700;">
                    ✅ ${escapeHtml(title)} siap! Menguji ${data.reviewedWordCount || detailedWords.length} kosakata lama (${data.quizzes.length} soal).
                </div>
                <div id="weekly-quiz-inner"></div>
            `;
            renderQuizSystem(
                data.quizzes,
                'vocab',
                area.querySelector('#weekly-quiz-inner'),
                { isWeeklyReview: true, reviewTitle: title }
            );
        } catch (err) {
            area.innerHTML = `<div style="padding:12px; background:#fdf5f5; border:1px solid #f5c6cb; border-radius:8px; color:#721c24;">⚠️ ${escapeHtml(err.message)}</div>`;
        }
    };

    const btn7 = vocabContent.querySelector('#btn-start-weekly-7');
    const btnAll = vocabContent.querySelector('#btn-start-weekly-all');
    if (btn7) btn7.onclick = () => runReview(sevenDayWords.length > 0 ? 7 : 0);
    if (btnAll) btnAll.onclick = () => runReview(0);
}

function renderQuizSystem(quizzes, scoreKey, container, opts = {}) {
    const isWeeklyReview = Boolean(opts.isWeeklyReview);
    if (!quizzes || quizzes.length === 0) {
        container.innerHTML = `<p style="color:gray;">Kuis tidak tersedia saat ini.</p>`;
        return;
    }

    let currentIndex = 0;
    let correctCount = 0;

    function showQuestion() {
        const q = quizzes[currentIndex];
        const metaBadge = VOCAB_TYPE_BADGES[String(q.type || '').trim()] || { label: '💡 Latihan Soal', bg: '#1a73e8' };
        const badgeLabel = isWeeklyReview ? `🗓️ ${metaBadge.label}` : metaBadge.label;

        container.innerHTML = `
            <div style="text-align:left; background:#f8f9fa; padding:18px; border-radius:12px; border:1px solid #e0e0e0;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px; flex-wrap:wrap;">
                    <span style="font-size:0.85rem; color:${isWeeklyReview ? '#137333' : '#1a73e8'}; font-weight:bold;">🎯 Soal ${currentIndex + 1} dari ${quizzes.length}</span>
                    <span style="background:${metaBadge.bg}; color:#fff; font-size:0.74rem; padding:3px 9px; border-radius:999px; font-weight:bold;">${badgeLabel}</span>
                </div>
                <p style="margin:0 0 15px 0; font-weight:bold; font-size:1.02rem; color:#202124; line-height:1.5; white-space:pre-line; overflow-wrap:anywhere;">${escapeHtml(q.question)}</p>

                <div style="display:flex; flex-direction:column; gap:8px;">
                    ${q.options.map((o, oIdx) => `<button type="button" class="opt-btn" data-val="${escapeHtml(o)}" style="text-align:left; padding:11px 14px; background:#fff; border:1px solid #ccc; border-radius:8px; cursor:pointer; font-size:0.95rem; font-weight:500; overflow-wrap:anywhere;"><strong style="color:#1a73e8; margin-right:6px;">${String.fromCharCode(65 + oIdx)}.</strong>${escapeHtml(o)}</button>`).join('')}
                </div>

                <div id="expl-box" style="margin-top:12px;"></div>
                <button id="btn-next-q" type="button" style="display:none; margin-top:15px; background:${isWeeklyReview ? '#137333' : '#1a73e8'}; color:white; border:none; padding:10px 22px; border-radius:6px; cursor:pointer; float:right; font-weight:bold;">Soal Berikutnya ➡️</button>
                <div style="clear:both;"></div>
            </div>
        `;

        const btns = container.querySelectorAll('.opt-btn');
        btns.forEach((btn) => {
            btn.onclick = (e) => {
                btns.forEach((b) => {
                    b.disabled = true;
                    if (b.getAttribute('data-val') === String(q.answer)) {
                        b.style.background = '#e6f4ea';
                        b.style.borderColor = '#34a853';
                        b.style.color = '#137333';
                    }
                });
                const val = e.currentTarget.getAttribute('data-val');

                if (val === String(q.answer)) {
                    correctCount++;
                    container.querySelector('#expl-box').innerHTML = `
                        <div style="color:#137333; font-size:0.92rem; line-height:1.65; background:#e6f4ea; border-left:4px solid #34a853; padding:12px 14px; border-radius:8px; overflow-wrap:anywhere;">
                            <div style="font-weight:700; margin-bottom:6px;">🎉 Benar!</div>
                            <div style="color:#1e4620; white-space:pre-line;"><strong>💡 Pembahasan Lengkap:</strong>\n${escapeHtml(q.explanation || '')}</div>
                        </div>`;
                } else {
                    e.currentTarget.style.background = '#fce8e6';
                    e.currentTarget.style.borderColor = '#ea4335';
                    e.currentTarget.style.color = '#c5221f';
                    container.querySelector('#expl-box').innerHTML = `
                        <div style="color:#c5221f; font-size:0.92rem; line-height:1.65; background:#fce8e6; border-left:4px solid #ea4335; padding:12px 14px; border-radius:8px; overflow-wrap:anywhere;">
                            <div style="font-weight:700; margin-bottom:4px;">❌ Kurang Tepat</div>
                            <div style="margin-bottom:6px;"><strong>✅ Jawaban Tepat:</strong> ${escapeHtml(q.answer)}</div>
                            <div style="color:#5f2120; white-space:pre-line;"><strong>💡 Pembahasan Lengkap:</strong>\n${escapeHtml(q.explanation || '')}</div>
                        </div>`;
                }
                container.querySelector('#btn-next-q').style.display = 'block';
            };
        });

        container.querySelector('#btn-next-q').onclick = () => {
            currentIndex++;
            if (currentIndex < quizzes.length) {
                showQuestion();
            } else {
                const finalScore = Math.round((correctCount / quizzes.length) * 100);
                if (!isWeeklyReview && window.updateGlobalScore) {
                    window.updateGlobalScore(scoreKey, finalScore);
                }
                container.innerHTML = `
                    <div style="text-align:center; padding:25px; background:${isWeeklyReview ? '#e6f4ea' : '#e8f0fe'}; border-radius:12px; color:${isWeeklyReview ? '#137333' : '#1a73e8'};">
                        <h3 style="margin:0 0 10px 0;">${isWeeklyReview ? '🏆 Evaluasi Mingguan Selesai!' : '🏆 Latihan Vocabulary Selesai!'}</h3>
                        <p style="font-size:1.1rem; margin:5px 0;">Jawaban Benar: <strong>${correctCount} / ${quizzes.length}</strong></p>
                        <p style="font-size:1.8rem; font-weight:bold; margin:10px 0;">NILAI AKHIR: ${finalScore}</p>
                        <p style="font-size:0.85rem; color:#5f6368; margin:0 0 16px 0;">
                            ${isWeeklyReview
                                ? 'Sesi penyegaran selesai! Nilai Daily Vocab hari ini tetap aman.'
                                : '🔒 Materi hari ini tetap dikunci seharian penuh agar bisa diulangi sampai dikuasai. Pilihan baru terbuka besok!'}
                        </p>
                        ${!isWeeklyReview ? `<button id="btn-repeat-vocab-quiz" type="button" style="background:#1a73e8; color:#fff; border:none; padding:10px 20px; border-radius:8px; cursor:pointer; font-weight:700;">🔁 Ulangi Materi Hari Ini</button>` : ''}
                    </div>
                `;
                const btnRepeat = container.querySelector('#btn-repeat-vocab-quiz');
                if (btnRepeat) {
                    btnRepeat.onclick = () => {
                        currentIndex = 0;
                        correctCount = 0;
                        showQuestion();
                    };
                }
            }
        };
    }
    showQuestion();
}
