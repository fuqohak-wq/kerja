import { getTodayKey, loadDailyLesson, saveDailyLesson, balanceQuizOptions, getSnapshot } from '../services/progressStore.js';
import {
    getActiveLang,
    getActiveDialect,
    getCompareMode,
    setCompareMode,
    getLangMeta,
    getDialectMeta,
    collectSeenEnglishGrammarTopics,
    speakTextSmart,
    isRtlLang
} from '../config/langConfig.js';

const GRAMMAR_LEVEL_PREF_KEY = 'inggrisku_grammar_level_v1';
const GRAMMAR_HISTORY_KEY = 'inggrisku_grammar_history_v1';
const GRAMMAR_LEVEL_CACHE_PREFIX = 'inggrisku_daily_lesson_v1_';
const GRAMMAR_UNMARKED_KEY = 'inggrisku_grammar_unmarked_v1';

const GRAMMAR_THEMES_BY_LEVEL = {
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

const SEEDED_COMPLETED_INDICES = {
    dasar: [0, 7, 11],
    menengah: [],
    lanjut: []
};

const GRAMMAR_LEVELS = [
    {
        id: 'dasar',
        icon: '🌱',
        title: 'Dasar',
        cefr: 'A1–A2',
        desc: 'Pondasi kalimat harian yang mudah dipahami',
        color: '#137333',
        bg: '#e6f4ea',
        border: '#34a853'
    },
    {
        id: 'menengah',
        icon: '📘',
        title: 'Menengah',
        cefr: 'B1–B2',
        desc: 'Komunikasi praktis kampus, kerja & diskusi',
        color: '#185abc',
        bg: '#e8f0fe',
        border: '#1a73e8'
    },
    {
        id: 'lanjut',
        icon: '🔥',
        title: 'Lanjut',
        cefr: 'C1',
        desc: 'Struktur akademik, seminar & jurnal ilmiah',
        color: '#b06000',
        bg: '#fef7e0',
        border: '#f29900'
    }
];

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function normalizeLevel(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (s === 'dasar' || s === 'a1' || s === 'a2') return 'dasar';
    if (s === 'lanjut' || s === 'c1' || s === 'c2') return 'lanjut';
    if (s === 'menengah' || s === 'b1' || s === 'b2') return 'menengah';
    return '';
}

function normalizeTopicKey(topic) {
    return String(topic || '')
        .toLowerCase()
        .replace(/\([^)]*\)/g, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function getLevelMeta(levelId) {
    return GRAMMAR_LEVELS.find((l) => l.id === levelId) || GRAMMAR_LEVELS[1];
}

function loadUnmarked() {
    try {
        const raw = localStorage.getItem(GRAMMAR_UNMARKED_KEY);
        if (!raw) return { dasar: [], menengah: [], lanjut: [] };
        const parsed = JSON.parse(raw);
        return {
            dasar: Array.isArray(parsed?.dasar) ? parsed.dasar : [],
            menengah: Array.isArray(parsed?.menengah) ? parsed.menengah : [],
            lanjut: Array.isArray(parsed?.lanjut) ? parsed.lanjut : []
        };
    } catch {
        return { dasar: [], menengah: [], lanjut: [] };
    }
}

function saveUnmarked(u) {
    try {
        localStorage.setItem(GRAMMAR_UNMARKED_KEY, JSON.stringify(u));
    } catch {
        // Ignore
    }
}

function applySeedsToHistory(hist) {
    const unmarked = loadUnmarked();
    for (const lv of ['dasar', 'menengah', 'lanjut']) {
        const themes = GRAMMAR_THEMES_BY_LEVEL[lv] || [];
        const uSet = new Set(unmarked[lv] || []);
        const seen = new Set((hist[lv] || []).map((it) => normalizeTopicKey(it?.topic || it)));
        for (const idx of SEEDED_COMPLETED_INDICES[lv] || []) {
            if (uSet.has(idx)) continue;
            const topic = themes[idx];
            if (!topic) continue;
            const key = normalizeTopicKey(topic);
            if (seen.has(key)) continue;
            seen.add(key);
            hist[lv].push({ topic, date: '2026-12-29', score: null, seeded: true });
        }
    }
    return hist;
}

function loadGrammarHistory() {
    let hist = { dasar: [], menengah: [], lanjut: [] };
    try {
        const raw = localStorage.getItem(GRAMMAR_HISTORY_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            hist = {
                dasar: Array.isArray(parsed?.dasar) ? parsed.dasar : [],
                menengah: Array.isArray(parsed?.menengah) ? parsed.menengah : [],
                lanjut: Array.isArray(parsed?.lanjut) ? parsed.lanjut : []
            };
        }
    } catch {
        // Ignore
    }
    return applySeedsToHistory(hist);
}

function saveGrammarHistory(hist) {
    try {
        localStorage.setItem(GRAMMAR_HISTORY_KEY, JSON.stringify(hist));
    } catch {
        // Ignore storage errors
    }
}

function mergeServerGrammarHistory(serverHist) {
    if (!serverHist || typeof serverHist !== 'object') return loadGrammarHistory();
    const local = loadGrammarHistory();
    const unmarked = loadUnmarked();
    let changed = false;
    for (const lv of ['dasar', 'menengah', 'lanjut']) {
        const themes = GRAMMAR_THEMES_BY_LEVEL[lv] || [];
        const uSet = new Set(unmarked[lv] || []);
        const incoming = Array.isArray(serverHist[lv]) ? serverHist[lv] : [];
        const seen = new Set(local[lv].map((it) => normalizeTopicKey(it?.topic || it)));
        for (const it of incoming) {
            const topic = typeof it === 'string' ? it.trim() : String(it?.topic || '').trim();
            const key = normalizeTopicKey(topic);
            if (!key || seen.has(key)) continue;
            const idx = themes.findIndex((t) => normalizeTopicKey(t) === key);
            if (idx >= 0 && uSet.has(idx)) continue;
            seen.add(key);
            local[lv].push({
                topic: idx >= 0 ? themes[idx] : topic,
                date: typeof it === 'object' && it?.date ? it.date : getTodayKey(),
                score: typeof it === 'object' && Number.isFinite(Number(it?.score)) ? Number(it.score) : null
            });
            changed = true;
        }
    }
    if (changed) saveGrammarHistory(local);
    return local;
}

function isTopicDoneLocally(levelId, topic) {
    const tk = normalizeTopicKey(topic);
    if (!tk) return false;
    return getLearnedTopicNames(levelId).some((t) => {
        const xk = normalizeTopicKey(t);
        return xk && (xk === tk || (xk.length >= 8 && (tk.includes(xk) || xk.includes(tk))));
    });
}

function toggleLocalGrammarTopic(levelId, index) {
    const lv = normalizeLevel(levelId) || 'dasar';
    const themes = GRAMMAR_THEMES_BY_LEVEL[lv] || [];
    const topic = themes[index];
    if (!topic) return false;
    const hist = loadGrammarHistory();
    const unmarked = loadUnmarked();
    const tk = normalizeTopicKey(topic);
    const done = (hist[lv] || []).some((it) => normalizeTopicKey(it?.topic || it) === tk);
    if (done) {
        hist[lv] = hist[lv].filter((it) => normalizeTopicKey(it?.topic || it) !== tk);
        if (!unmarked[lv].includes(index)) unmarked[lv].push(index);
        saveUnmarked(unmarked);
        saveGrammarHistory(hist);
        return false;
    }
    unmarked[lv] = (unmarked[lv] || []).filter((i) => i !== index);
    saveUnmarked(unmarked);
    hist[lv].push({ topic, date: getTodayKey(), score: null });
    saveGrammarHistory(hist);
    return true;
}

function recordLocalGrammarTopic(levelId, topic, score = null) {
    const lv = normalizeLevel(levelId) || 'menengah';
    const cleanTopic = String(topic || '').trim();
    const key = normalizeTopicKey(cleanTopic);
    if (!key) return loadGrammarHistory();
    const themes = GRAMMAR_THEMES_BY_LEVEL[lv] || [];
    const idx = themes.findIndex((t) => {
        const ck = normalizeTopicKey(t);
        return ck && (ck === key || (key.length >= 8 && (ck.includes(key) || key.includes(ck))));
    });
    if (idx >= 0) {
        const unmarked = loadUnmarked();
        unmarked[lv] = (unmarked[lv] || []).filter((i) => i !== idx);
        saveUnmarked(unmarked);
    }
    const hist = loadGrammarHistory();
    const canonical = idx >= 0 ? themes[idx] : cleanTopic;
    const canonicalKey = normalizeTopicKey(canonical);
    const existing = hist[lv].find((it) => {
        const xk = normalizeTopicKey(it?.topic || it);
        return xk === canonicalKey || xk === key;
    });
    if (existing && typeof existing === 'object') {
        if (Number.isFinite(Number(score))) {
            existing.score = Math.max(Number(existing.score || 0), Number(score));
        }
    } else if (!existing) {
        hist[lv].push({
            topic: canonical,
            date: getTodayKey(),
            score: Number.isFinite(Number(score)) ? Number(score) : null
        });
    }
    saveGrammarHistory(hist);
    return hist;
}

function getLearnedTopicNames(levelId) {
    const lv = normalizeLevel(levelId) || 'menengah';
    const hist = loadGrammarHistory();
    return (hist[lv] || []).map((it) => (typeof it === 'string' ? it : it?.topic)).filter(Boolean);
}

function getInitialGrammarLevel() {
    try {
        const saved = normalizeLevel(localStorage.getItem(GRAMMAR_LEVEL_PREF_KEY));
        if (saved) return saved;
    } catch {
        // Ignore storage errors
    }
    try {
        const profileLevel = getSnapshot()?.profile?.level;
        const mapped = normalizeLevel(profileLevel);
        if (mapped) return mapped;
    } catch {
        // Ignore snapshot errors
    }
    return 'menengah';
}

function persistGrammarLevelPref(levelId) {
    try {
        localStorage.setItem(GRAMMAR_LEVEL_PREF_KEY, levelId);
    } catch {
        // Ignore storage errors
    }
}

function getLevelCacheKey(today, levelId) {
    return `${GRAMMAR_LEVEL_CACHE_PREFIX}${today}_grammar_${levelId}`;
}

function loadLevelCachedLesson(today, levelId) {
    try {
        const raw = localStorage.getItem(getLevelCacheKey(today, levelId));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.topic || !Array.isArray(parsed.quizzes) || parsed.quizzes.length === 0) {
            return null;
        }
        const cachedLvl = normalizeLevel(parsed.level);
        if (cachedLvl && cachedLvl !== levelId) return null;
        return parsed;
    } catch {
        return null;
    }
}

function saveLevelCachedLesson(today, levelId, payload) {
    try {
        localStorage.setItem(getLevelCacheKey(today, levelId), JSON.stringify(payload));
    } catch {
        // Ignore storage quota errors
    }
}

export function renderGrammar(container) {
    let activeLevel = getInitialGrammarLevel();
    const activeLang = getActiveLang();
    const activeDialect = getActiveDialect();
    const langMeta = getLangMeta(activeLang);
    const dialectMeta = getDialectMeta(activeDialect);
    const compareOn = activeLang !== 'en' ? true : getCompareMode('en');

    const subtitle = activeLang === 'zh'
        ? `Tata Bahasa Mandarin (${langMeta.nativeName} + Pinyin) — dibandingkan dengan Arab & Inggris`
        : activeLang === 'ar'
            ? `Pola Arab Suqiyyah (${dialectMeta.flag} ${dialectMeta.label}) — dibandingkan dengan Inggris & Mandarin`
            : 'Materi berjenjang anti-mengulang — dikunci seharian penuh agar bisa diulangi sampai dikuasai';

    container.innerHTML = `
        <div class="welcome-section">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px;">
                <h2 style="margin:0;">⚙️ Intensive Grammar Academy</h2>
                <span class="ml-badge">${langMeta.flag} ${escapeHtml(langMeta.label)}${activeLang === 'ar' ? ` (${escapeHtml(dialectMeta.shortLabel)})` : ''}</span>
            </div>
            <p>${escapeHtml(subtitle)}</p>
        </div>

        <div class="compare-toggle-bar" style="max-width:850px; margin:0 auto 12px auto;">
            <span style="font-size:0.8rem; font-weight:700; color:#1e3a8a;">
                🔁 Perbandingan Pola 3 Bahasa (Arab Yaman·Saudi·Mesir ↔ EN ↔ ZH)
            </span>
            <button id="btn-toggle-grammar-compare" type="button" style="border:1px solid ${compareOn ? '#1a73e8' : '#cbd5e1'}; background:${compareOn ? '#1a73e8' : '#fff'}; color:${compareOn ? '#fff' : '#334155'}; border-radius:999px; padding:5px 12px; font-size:0.76rem; font-weight:700; cursor:pointer;">
                ${activeLang !== 'en' ? '✅ Aktif (Default)' : (compareOn ? '✅ ON' : 'OFF')}
            </button>
        </div>

        <div class="reading-container" style="background:#fff; padding:25px; border-radius:12px; border:1px solid #dadce0; max-width:850px; margin:0 auto; box-shadow:0 2px 6px rgba(0,0,0,0.04);">
            <div id="grammar-level-picker-wrap" style="margin-bottom:18px; display:none;">
                <p style="margin:0 0 10px 0; font-size:0.88rem; font-weight:600; color:#3c4043;">🎚️ Pilih Tingkat Kesulitan Grammar Hari Ini:</p>
                <div id="grammar-level-picker" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:10px;"></div>
                <p style="margin:10px 0 0 0; font-size:0.78rem; color:#5f6368;">🔒 Materi pertama yang dipilih hari ini akan dikunci seharian penuh. Besok otomatis lanjut ke topik berikutnya!</p>
            </div>
            <div id="grammar-content" style="text-align:center; padding:10px;">
                <p>⏳ Memeriksa materi grammar hari ini...</p>
            </div>
        </div>
    `;

    const cmpBtn = container.querySelector('#btn-toggle-grammar-compare');
    if (cmpBtn && activeLang === 'en') {
        cmpBtn.onclick = () => setCompareMode(!getCompareMode('en'));
    }

    const pickerWrap = container.querySelector('#grammar-level-picker-wrap');
    const pickerEl = container.querySelector('#grammar-level-picker');
    const grammarContent = container.querySelector('#grammar-content');
    let activeRequestId = 0;

    function switchAndLoad(nextLevel, opts = {}) {
        const chosen = normalizeLevel(nextLevel) || activeLevel;
        activeLevel = chosen;
        persistGrammarLevelPref(activeLevel);
        if (pickerWrap) pickerWrap.style.display = 'none';
        renderLevelButtons();
        activeRequestId += 1;
        loadGrammarBatch(grammarContent, activeLevel, activeRequestId, () => activeRequestId, {
            ...opts,
            onProgressUpdated: () => renderLevelButtons()
        });
    }

    function renderLevelButtons() {
        pickerEl.innerHTML = GRAMMAR_LEVELS.map((lvl) => {
            const isActive = lvl.id === activeLevel;
            const doneCount = getLearnedTopicNames(lvl.id).length;
            return `
                <button
                    type="button"
                    class="grammar-level-btn"
                    data-level="${lvl.id}"
                    style="text-align:left; padding:12px 14px; border-radius:10px; cursor:pointer; transition:all 0.15s ease; border:2px solid ${isActive ? lvl.border : '#dadce0'}; background:${isActive ? lvl.bg : '#fff'}; color:${isActive ? lvl.color : '#202124'}; box-shadow:${isActive ? '0 1px 4px rgba(0,0,0,0.08)' : 'none'};"
                >
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:4px;">
                        <span style="font-weight:700; font-size:0.96rem;">${lvl.icon} ${lvl.title}</span>
                        <span style="font-size:0.74rem; font-weight:700; padding:2px 7px; border-radius:999px; background:${isActive ? '#fff' : '#f1f3f4'}; color:${isActive ? lvl.color : '#5f6368'};">${lvl.cefr}</span>
                    </div>
                    <div style="font-size:0.78rem; line-height:1.35; color:${isActive ? lvl.color : '#5f6368'};">${lvl.desc}</div>
                    <div style="font-size:0.72rem; font-weight:600; margin-top:6px; color:${isActive ? lvl.color : '#5f6368'};">✅ ${Math.min(doneCount, 15)}/15 materi selesai</div>
                </button>
            `;
        }).join('');

        pickerEl.querySelectorAll('.grammar-level-btn').forEach((btn) => {
            btn.onclick = () => {
                const chosen = normalizeLevel(btn.getAttribute('data-level'));
                if (!chosen) return;
                switchAndLoad(chosen);
            };
        });
    }

    (async () => {
        const langNow = getActiveLang();
        const dialectNow = getActiveDialect();
        const compareNow = langNow !== 'en' ? true : getCompareMode('en');
        const locked = await loadDailyLesson('grammar', { lang: langNow, dialect: dialectNow, compare: compareNow }).catch(() => null);
        if (locked && locked.topic && Array.isArray(locked.quizzes) && locked.quizzes.length > 0) {
            activeLevel = normalizeLevel(locked.level) || activeLevel;
            persistGrammarLevelPref(activeLevel);
            if (pickerWrap) pickerWrap.style.display = 'none';
            activeRequestId += 1;
            loadGrammarBatch(grammarContent, activeLevel, activeRequestId, () => activeRequestId, {
                lockedLesson: locked,
                onProgressUpdated: () => renderLevelButtons()
            });
        } else {
            renderLevelButtons();
            if (pickerWrap) pickerWrap.style.display = 'block';
            grammarContent.innerHTML = `<p style="color:#5f6368; font-size:0.92rem; margin:6px 0;">Pilih salah satu tingkat kesulitan di atas untuk memulai materi grammar hari ini.</p>`;
        }
    })();
}

async function loadGrammarBatch(grammarContent, levelId, requestId, getCurrentRequestId, opts = {}) {
    const today = getTodayKey();
    const lang = getActiveLang();
    const dialect = getActiveDialect();
    const compare = lang !== 'en' ? true : getCompareMode('en');
    const isDefaultEn = lang === 'en' && !compare;
    const langMeta = getLangMeta(lang);
    const meta = getLevelMeta(levelId);
    const requestedTopic = String(opts.requestedTopic || '').trim();
    const onNavigateNext = typeof opts.onNavigateNext === 'function' ? opts.onNavigateNext : () => {};
    const onProgressUpdated = typeof opts.onProgressUpdated === 'function' ? opts.onProgressUpdated : () => {};

    let localData = opts.lockedLesson || await loadDailyLesson('grammar', { lang, dialect, compare });
    if (requestId !== getCurrentRequestId()) return;
    if (!(localData && localData.topic && Array.isArray(localData.quizzes) && localData.quizzes.length > 0)) {
        localData = null;
    }

    if (!localData) {
        const loadingMsg = `🤖 Menyiapkan modul Grammar ${langMeta.flag} ${escapeHtml(langMeta.label)} · ${escapeHtml(meta.title)} (${escapeHtml(meta.cefr)})...`;
        grammarContent.innerHTML = `<p style="color:${langMeta.accent}; font-weight:bold;" id="grammar-status-text">${loadingMsg}</p>`;

        const excludeTopics = isDefaultEn ? getLearnedTopicNames(levelId) : [];
        const excludeEnTopics = collectSeenEnglishGrammarTopics();
        const historyPayload = isDefaultEn ? loadGrammarHistory() : undefined;
        const maxRetries = 2;
        let attempt = 0;
        let success = false;

        while (attempt <= maxRetries && !success) {
            try {
                attempt++;
                const statusEl = grammarContent.querySelector('#grammar-status-text');
                if (statusEl && attempt > 1) {
                    statusEl.innerText = `🤖 Mencoba ulang terhubung ke AI (Percobaan ${attempt}/${maxRetries + 1})...`;
                }

                const res = await fetch('/api/grammar', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        date: today,
                        level: levelId,
                        lang,
                        dialect: lang === 'ar' ? dialect : undefined,
                        compare,
                        topic: requestedTopic || undefined,
                        excludeTopics,
                        excludeEnTopics,
                        history: historyPayload
                    })
                });

                const data = await res.json();
                if (requestId !== getCurrentRequestId()) return;

                if (!res.ok || !data.topic) {
                    throw new Error(data.error || 'Gagal mendapatkan materi dari AI');
                }

                localData = {
                    date: today,
                    lang,
                    dialect: lang === 'ar' ? dialect : undefined,
                    level: normalizeLevel(data.level) || levelId,
                    levelLabel: data.levelLabel || `${meta.title} (${meta.cefr})`,
                    ...data
                };
                if (isDefaultEn) {
                    saveLevelCachedLesson(today, levelId, localData);
                }
                success = true;
            } catch (err) {
                if (requestId !== getCurrentRequestId()) return;
                console.warn(`[Grammar ${levelId} Retry Warning] Percobaan ke-${attempt} gagal:`, err.message);
                if (attempt > maxRetries) {
                    grammarContent.innerHTML = `
                        <div style="padding:15px; background:#fdf5f5; border:1px solid #f5c6cb; border-radius:8px; color:#721c24;">
                            <p style="margin:0 0 10px 0; font-weight:bold;">⚠️ Kendala Koneksi AI</p>
                            <p style="margin:0 0 15px 0; font-size:0.9rem;">${escapeHtml(err.message)}</p>
                            <button id="btn-reload-grammar" style="background:${meta.border}; color:#fff; border:none; padding:8px 16px; border-radius:6px; cursor:pointer; font-weight:bold;">🔄 Coba Lagi</button>
                        </div>
                    `;
                    const btnReload = grammarContent.querySelector('#btn-reload-grammar');
                    if (btnReload) {
                        btnReload.onclick = () => loadGrammarBatch(grammarContent, levelId, requestId, getCurrentRequestId, opts);
                    }
                    return;
                }
                await new Promise((r) => setTimeout(r, 1000));
                if (requestId !== getCurrentRequestId()) return;
            }
        }
    }

    if (requestId !== getCurrentRequestId() || !localData) return;

    saveDailyLesson('grammar', localData, { lang, dialect, compare });

    const activeMeta = getLevelMeta(normalizeLevel(localData.level) || levelId);
    const levelLabel = localData.levelLabel || `${activeMeta.title} (${activeMeta.cefr})`;
    const totalTopics = Number(localData.totalTopics) || 15;
    const completedCount = isDefaultEn
        ? Math.max(Number(localData.completedCount) || 0, getLearnedTopicNames(activeMeta.id).length)
        : 0;
    const topicIndex = Number(localData.topicIndex) || Math.min(completedCount + 1, totalTopics);
    const nextRecTopic = String(localData.nextRecommendedTopic || '').trim();
    const nextRecLevel = normalizeLevel(localData.nextRecommendedLevel) || activeMeta.id;
    const nextRecLevelLabel = String(localData.nextRecommendedLevelLabel || '').trim();
    const isLevelUpgrade = Boolean(localData.levelCompleted && nextRecLevel !== activeMeta.id);
    const rtlClass = isRtlLang(lang) ? 'rtl-text' : '';

    const examplesHtml = (localData.examples || []).map((ex) => {
        const primary = typeof ex === 'string' ? ex : (ex?.target || ex?.en || '');
        const pron = typeof ex === 'object' && ex ? (ex.pron || '') : '';
        const idText = typeof ex === 'object' && ex ? (ex.translation || ex.id || '') : '';
        return `
            <li style="margin-bottom:10px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                    <strong class="${rtlClass}" style="color:${langMeta.accent};">${escapeHtml(primary)}</strong>
                    <button type="button" class="tts-mini-btn" data-g-tts="${escapeHtml(primary)}" data-g-lang="${escapeHtml(lang)}" data-g-dialect="${escapeHtml(dialect)}">🔊</button>
                </div>
                ${pron ? `<div style="color:#475569; font-size:0.84rem; font-style:italic;">${escapeHtml(pron)}</div>` : ''}
                ${idText ? `<span style="color:#5f6368; font-size:0.9rem;">Arti: <em>${escapeHtml(idText)}</em></span>` : ''}
            </li>
        `;
    }).join('');

    const cmpObj = localData.compare && typeof localData.compare === 'object' ? localData.compare : null;
    const compareBlockHtml = cmpObj ? `
        <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:12px; padding:14px; margin-bottom:20px;">
            <h4 style="margin:0 0 8px 0; color:#1e3a8a;">🔁 Perbandingan Pola 3 Bahasa (Arab • Inggris • Mandarin)</h4>
            <div class="compare-grid-3">
                ${cmpObj.en ? `
                    <div class="compare-cell cell-en">
                        <div class="compare-cell-label" style="display:flex; justify-content:space-between; align-items:center;">
                            <span>🇬🇧 English</span>
                            <button type="button" class="tts-mini-btn" data-g-tts="${escapeHtml(cmpObj.en.example || '')}" data-g-lang="en">🔊</button>
                        </div>
                        <div style="font-weight:700; color:#1d4ed8; font-size:0.8rem;">${escapeHtml(cmpObj.en.pattern || '')}</div>
                        <div style="margin-top:4px; font-style:italic;">${escapeHtml(cmpObj.en.example || '')}</div>
                        ${cmpObj.en.note ? `<div style="font-size:0.73rem; color:#475569; margin-top:4px;">💡 ${escapeHtml(cmpObj.en.note)}</div>` : ''}
                    </div>
                ` : ''}
                ${cmpObj.zh ? `
                    <div class="compare-cell cell-zh">
                        <div class="compare-cell-label" style="display:flex; justify-content:space-between; align-items:center;">
                            <span>🇨🇳 Mandarin</span>
                            <button type="button" class="tts-mini-btn" data-g-tts="${escapeHtml(cmpObj.zh.example || '')}" data-g-lang="zh">🔊</button>
                        </div>
                        <div style="font-weight:700; color:#b91c1c; font-size:0.8rem;">${escapeHtml(cmpObj.zh.pattern || '')}</div>
                        <div style="margin-top:4px;">${escapeHtml(cmpObj.zh.example || '')}</div>
                        ${cmpObj.zh.note ? `<div style="font-size:0.73rem; color:#475569; margin-top:4px;">💡 ${escapeHtml(cmpObj.zh.note)}</div>` : ''}
                    </div>
                ` : ''}
                ${cmpObj.ar ? `
                    <div class="compare-cell cell-ar">
                        <div class="compare-cell-label">🇸🇦 Arab Suqiyyah (3 Dialek)</div>
                        <div style="font-weight:700; color:#047857; font-size:0.78rem; margin-bottom:4px;">${escapeHtml(cmpObj.ar.pattern || '')}</div>
                        <div style="font-size:0.78rem; line-height:1.55;">
                            <div>🇾🇪 <strong>Yaman:</strong> ${escapeHtml(cmpObj.ar.yemen || '-')}</div>
                            <div>🇸🇦 <strong>Saudi:</strong> ${escapeHtml(cmpObj.ar.saudi || '-')}</div>
                            <div>🇪🇬 <strong>Mesir:</strong> ${escapeHtml(cmpObj.ar.egypt || '-')}</div>
                        </div>
                        ${cmpObj.ar.note ? `<div style="font-size:0.73rem; color:#475569; margin-top:4px;">💡 ${escapeHtml(cmpObj.ar.note)}</div>` : ''}
                    </div>
                ` : ''}
            </div>
        </div>
    ` : '';

    const noteText = localData.usageNotes || localData.commonMistake || '';

    const html = `
        <div style="text-align:left; margin-bottom:25px;">
            <div style="background:#fef7e0; color:#8c6d00; border:1px solid #ffe082; border-radius:10px; padding:9px 12px; font-size:0.82rem; font-weight:600; margin-bottom:12px;">
                🔒 <strong>Terkunci Hari Ini (${escapeHtml(today)})</strong> — Materi ${langMeta.flag} ${escapeHtml(langMeta.label)} tetap sama seharian penuh agar bisa diulangi sampai dikuasai.
            </div>
            <div style="background:${activeMeta.bg}; color:${activeMeta.color}; font-size:0.8rem; font-weight:600; padding:8px 12px; border-radius:8px; margin-bottom:12px; border:1px solid ${activeMeta.border}; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
                <span>${activeMeta.icon} Level Hari Ini: <strong>${escapeHtml(levelLabel)}</strong>${localData.topicCode ? ` · ${escapeHtml(localData.topicCode)}` : ` · Topik ${topicIndex}/${totalTopics}`}</span>
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                    ${isDefaultEn ? `<span style="font-weight:500;">✅ ${Math.min(completedCount, totalTopics)}/${totalTopics} selesai</span>` : ''}
                    <button type="button" id="btn-toggle-topic-map" style="background:#fff; color:${activeMeta.color}; border:1px solid ${activeMeta.border}; border-radius:6px; padding:4px 9px; font-size:0.75rem; font-weight:700; cursor:pointer;">📋 Peta 15 Topik</button>
                </div>
            </div>
            <div id="grammar-topic-map-panel" style="display:none; background:#f8f9fa; border:1px solid #dadce0; border-radius:10px; padding:12px 14px; margin-bottom:14px;"></div>
            <div style="background:${langMeta.accentSoft}; padding:15px 20px; border-radius:10px; border-left:5px solid ${langMeta.accent}; margin-bottom:20px;">
                <span style="font-weight:bold; color:${langMeta.accentDark}; font-size:0.82rem; text-transform:uppercase; letter-spacing:0.5px;">${langMeta.flag} ${escapeHtml(langMeta.label)} · ${escapeHtml(activeMeta.title)} (${escapeHtml(activeMeta.cefr)})</span>
                <h3 style="margin:5px 0 0 0; color:${langMeta.accentDark}; font-size:1.3rem;">📖 ${escapeHtml(localData.topic)}</h3>
            </div>

            <div style="line-height:1.7; color:#202124; font-size:1rem; margin-bottom:20px;">
                <h4 style="color:${langMeta.accentDark}; margin-bottom:8px;">💡 Penjelasan Konsep:</h4>
                <p style="margin-top:0; background:#f8f9fa; padding:12px; border-radius:8px; border:1px solid #eee;">${escapeHtml(localData.explanation)}</p>
            </div>

            <div style="margin-bottom:20px;">
                <h4 style="color:${langMeta.accentDark}; margin-bottom:8px;">📌 Pola / Rumus Kalimat:</h4>
                <div style="background:#f4faf6; padding:12px 15px; border-radius:8px; border:1px dashed ${langMeta.accent}; font-family:monospace; font-size:0.96rem; color:${langMeta.accentDark}; font-weight:bold;">
                    ${escapeHtml(localData.formula || '-')}
                </div>
            </div>

            ${compareBlockHtml}

            <div style="margin-bottom:20px;">
                <h4 style="color:${langMeta.accentDark}; margin-bottom:8px;">📝 Contoh Kalimat Praktis:</h4>
                <ul style="padding-left:20px; margin:0;">
                    ${examplesHtml}
                </ul>
            </div>

            ${noteText ? `
                <div style="background:#fff8e1; border:1px solid #ffe082; padding:12px 15px; border-radius:8px; color:#8c6d00; font-size:0.9rem; margin-bottom:16px;">
                    <strong>⚠️ Catatan Penting:</strong> ${escapeHtml(noteText)}
                </div>
            ` : ''}

            ${nextRecTopic ? `
                <div style="background:#f8f9fa; border:1px solid #dadce0; padding:12px 15px; border-radius:10px; font-size:0.86rem; color:#3c4043;">
                    <div style="font-weight:700; color:#185abc;">🧭 ${isLevelUpgrade ? `Topik Berikutnya Besok (Naik Level ${escapeHtml(nextRecLevelLabel)})` : 'Topik Berikutnya (Terbuka Besok)'}:</div>
                    <div style="margin-top:2px;">${escapeHtml(nextRecTopic)}</div>
                </div>
            ` : ''}
        </div>
        <hr style="margin:25px 0; border:0; border-top:1px solid #dadce0;">
        <div id="quiz-area"></div>
    `;

    grammarContent.innerHTML = html;
    grammarContent.querySelectorAll('[data-g-tts]').forEach((btn) => {
        btn.onclick = () => {
            speakTextSmart(btn.getAttribute('data-g-tts') || '', {
                lang: btn.getAttribute('data-g-lang') || lang,
                dialect: btn.getAttribute('data-g-dialect') || dialect
            });
        };
    });

    const mapPanel = grammarContent.querySelector('#grammar-topic-map-panel');
    const btnToggleMap = grammarContent.querySelector('#btn-toggle-topic-map');
    function renderTopicMapPanel() {
        if (!mapPanel) return;
        const mlList = Array.isArray(localData.topicList) ? localData.topicList : null;
        if (lang !== 'en' && mlList && mlList.length > 0) {
            mapPanel.innerHTML = `
                <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
                    <strong style="font-size:0.86rem; color:#202124;">📋 Peta ${mlList.length} Topik ${langMeta.flag} ${escapeHtml(langMeta.label)} (${escapeHtml(activeMeta.title)})</strong>
                </div>
                <div style="display:flex; flex-direction:column; gap:6px; max-height:290px; overflow-y:auto;">
                    ${mlList.map((it, i) => `
                        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 9px; border-radius:8px; background:#fff; border:1px solid #e0e0e0;">
                            <span style="flex:1; font-size:0.83rem; color:#202124; text-align:left;"><strong>${escapeHtml(it.code || `${i + 1}.`)}</strong> ${escapeHtml(it.topic)}</span>
                        </div>
                    `).join('')}
                </div>
            `;
            return;
        }
        const themes = GRAMMAR_THEMES_BY_LEVEL[activeMeta.id] || [];
        const doneCountLocal = themes.filter((t) => isTopicDoneLocally(activeMeta.id, t)).length;
        mapPanel.innerHTML = `
            <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
                <strong style="font-size:0.86rem; color:#202124;">📋 Peta 15 Topik ${escapeHtml(activeMeta.title)} (${doneCountLocal}/${themes.length} selesai)</strong>
                <span style="font-size:0.74rem; color:#5f6368;">Klik centang untuk ubah status, atau klik judul untuk buka materi</span>
            </div>
            <div style="display:flex; flex-direction:column; gap:6px; max-height:290px; overflow-y:auto;">
                ${themes.map((t, i) => {
                    const done = isTopicDoneLocally(activeMeta.id, t);
                    return `
                        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 9px; border-radius:8px; background:${done ? '#e6f4ea' : '#fff'}; border:1px solid ${done ? '#a8dab5' : '#e0e0e0'};">
                            <button type="button" class="btn-map-toggle" data-idx="${i}" style="background:none; border:none; padding:2px 4px; cursor:pointer; font-size:0.95rem;" title="Tandai Sudah / Belum">${done ? '✅' : '⬜'}</button>
                            <span style="flex:1; font-size:0.83rem; color:#202124; text-align:left;"><strong>${i + 1}.</strong> ${escapeHtml(t)}</span>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
        mapPanel.querySelectorAll('.btn-map-toggle').forEach((btn) => {
            btn.onclick = () => {
                const idx = Number(btn.getAttribute('data-idx'));
                const nextDone = toggleLocalGrammarTopic(activeMeta.id, idx);
                fetch('/api/grammar', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'toggleTopic',
                        level: activeMeta.id,
                        index: idx,
                        completed: nextDone,
                        history: loadGrammarHistory()
                    })
                }).then((r) => r.json()).then((d) => {
                    if (d?.history) mergeServerGrammarHistory(d.history);
                    onProgressUpdated();
                }).catch(() => {});
                renderTopicMapPanel();
                onProgressUpdated();
            };
        });
        mapPanel.querySelectorAll('.btn-map-open').forEach((btn) => {
            btn.onclick = () => {
                const topic = btn.getAttribute('data-topic') || '';
                if (topic) onNavigateNext(activeMeta.id, topic);
            };
        });
    }

    if (btnToggleMap && mapPanel) {
        btnToggleMap.onclick = () => {
            const isHidden = mapPanel.style.display === 'none';
            mapPanel.style.display = isHidden ? 'block' : 'none';
            if (isHidden) renderTopicMapPanel();
        };
    }

    const btnOther = grammarContent.querySelector('#btn-next-grammar-topic');
    if (btnOther) {
        btnOther.onclick = () => {
            // Mark current skipped topic as done permanently (both local + server cloud)
            const hist = recordLocalGrammarTopic(activeMeta.id, localData.topic, null);
            fetch('/api/grammar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'markCompleted',
                    level: activeMeta.id,
                    topic: localData.topic,
                    date: today,
                    history: hist
                })
            }).catch(() => {});
            onProgressUpdated();
            onNavigateNext(nextRecLevel, nextRecTopic);
        };
    }

    const btnJumpNext = grammarContent.querySelector('#btn-jump-next-rec');
    if (btnJumpNext) {
        btnJumpNext.onclick = () => {
            const hist = recordLocalGrammarTopic(activeMeta.id, localData.topic, null);
            fetch('/api/grammar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'markCompleted',
                    level: activeMeta.id,
                    topic: localData.topic,
                    date: today,
                    history: hist
                })
            }).catch(() => {});
            onProgressUpdated();
            onNavigateNext(nextRecLevel, nextRecTopic);
        };
    }

    renderQuizSystem(
        balanceQuizOptions(localData.quizzes || [], `${today}:grammar:${activeMeta.id}:${localData.topic}`),
        'grammar',
        activeMeta,
        localData,
        grammarContent.querySelector('#quiz-area'),
        {
            onNavigateNext,
            onProgressUpdated
        }
    );
}

function renderQuizSystem(quizzes, scoreKey, levelMeta, lessonData, container, callbacks = {}) {
    if (!quizzes || quizzes.length === 0) {
        container.innerHTML = `<p style="color:gray;">Soal kuis tidak tersedia.</p>`;
        return;
    }

    let currentIndex = 0;
    let correctCount = 0;
    const onNavigateNext = typeof callbacks.onNavigateNext === 'function' ? callbacks.onNavigateNext : () => {};
    const onProgressUpdated = typeof callbacks.onProgressUpdated === 'function' ? callbacks.onProgressUpdated : () => {};

    const QUESTION_TYPE_LABELS = {
        fill_blank: '✏️ Lengkapi Kalimat',
        synonym_antonym: '🔁 Sinonim / Antonim',
        en_to_id: '🇬🇧→🇮🇩 Terjemahan ke Indonesia',
        id_to_en: '🇮🇩→🇬🇧 Terjemahan ke Inggris',
        definition_en: '📘 Definisi (English)',
        error_check: '🔍 Koreksi Kalimat'
    };

    function showQuestion() {
        const q = quizzes[currentIndex];
        const options = Array.isArray(q.options) ? q.options : [];
        const typeLabel = QUESTION_TYPE_LABELS[q.type] || '✏️ Latihan Grammar';

        container.innerHTML = `
            <div style="text-align:left; background:#f8f9fa; padding:18px; border-radius:10px; border:1px solid #e0e0e0;">
                <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
                    <span style="font-size:0.84rem; color:${levelMeta.color}; font-weight:bold;">🎯 Uji Pemahaman ${escapeHtml(levelMeta.title)} (${currentIndex + 1}/${quizzes.length})</span>
                    <span style="font-size:0.75rem; font-weight:700; color:#3c4043; background:#fff; border:1px solid #dadce0; padding:3px 9px; border-radius:999px;">${escapeHtml(typeLabel)}</span>
                </div>
                <p style="margin:0 0 15px 0; font-weight:bold; font-size:1.03rem; line-height:1.45; color:#202124; overflow-wrap:anywhere;">${escapeHtml(q.question)}</p>
                <div style="display:flex; flex-direction:column; gap:10px;">
                    ${options.map((o, oIdx) => `<button class="opt-btn" data-idx="${oIdx}" style="text-align:left; padding:11px 14px; background:#fff; border:1px solid #ccc; border-radius:8px; cursor:pointer; font-size:0.94rem; line-height:1.4; width:100%; box-sizing:border-box; white-space:normal; overflow-wrap:anywhere;"><strong style="color:#137333; margin-right:6px;">${String.fromCharCode(65 + oIdx)}.</strong>${escapeHtml(o)}</button>`).join('')}
                </div>
                <div id="expl-box" style="margin-top:12px;"></div>
                <button id="btn-next-q" style="display:none; margin-top:15px; background:#34a853; color:white; border:none; padding:10px 22px; border-radius:6px; cursor:pointer; float:right; font-weight:bold;">Soal Lanjutan ➡️</button>
                <div style="clear:both;"></div>
            </div>
        `;

        const btns = container.querySelectorAll('.opt-btn');
        btns.forEach((btn) => {
            btn.onclick = (e) => {
                btns.forEach((b, idx) => {
                    b.disabled = true;
                    if (options[idx] === q.answer) {
                        b.style.background = '#e6f4ea';
                        b.style.borderColor = '#34a853';
                        b.style.color = '#137333';
                    }
                });
                const pickedIdx = Number(e.currentTarget.getAttribute('data-idx'));
                const val = options[pickedIdx];

                if (val === q.answer) {
                    correctCount++;
                    container.querySelector('#expl-box').innerHTML = `
                        <div style="color:#137333; font-size:0.92rem; line-height:1.65; background:#e6f4ea; border-left:4px solid #34a853; padding:12px 14px; border-radius:8px; overflow-wrap:anywhere;">
                            <div style="font-weight:700; margin-bottom:6px;">🎉 Tepat Sekali!</div>
                            <div style="color:#1e4620; white-space:pre-line;"><strong>💡 Pembahasan Lengkap:</strong>\n${escapeHtml(q.explanation || '')}</div>
                        </div>`;
                } else {
                    e.currentTarget.style.background = '#fce8e6';
                    e.currentTarget.style.borderColor = '#ea4335';
                    e.currentTarget.style.color = '#c5221f';
                    container.querySelector('#expl-box').innerHTML = `
                        <div style="color:#c5221f; font-size:0.92rem; line-height:1.65; background:#fce8e6; border-left:4px solid #ea4335; padding:12px 14px; border-radius:8px; overflow-wrap:anywhere;">
                            <div style="font-weight:700; margin-bottom:4px;">❌ Kurang Tepat</div>
                            <div style="margin-bottom:6px;"><strong>✅ Kunci Jawaban:</strong> ${escapeHtml(q.answer)}</div>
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
                const score = Math.round((correctCount / quizzes.length) * 100);
                if (window.updateGlobalScore) {
                    window.updateGlobalScore(scoreKey, score);
                }
                const today = getTodayKey();
                const isDefaultEnNow = getActiveLang() === 'en' && !getCompareMode('en');
                if (isDefaultEnNow) {
                    const hist = recordLocalGrammarTopic(levelMeta.id, lessonData.topic, score);
                    onProgressUpdated();

                    // Sync completion to server & cloud archive so Telegram never repeats this topic
                    fetch('/api/grammar', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            action: 'markCompleted',
                            level: levelMeta.id,
                            topic: lessonData.topic,
                            score,
                            date: today,
                            history: hist
                        })
                    })
                        .then((r) => r.json())
                        .then((resData) => {
                            if (resData?.history) mergeServerGrammarHistory(resData.history);
                            if (resData?.roadmap?.nextRecommendedTopic) {
                                const recEl = container.querySelector('#grammar-done-rec-topic');
                                if (recEl) {
                                    const nt = resData.roadmap.nextRecommendedTopic;
                                    const nl = normalizeLevel(resData.roadmap.nextRecommendedLevel) || levelMeta.id;
                                    const nll = resData.roadmap.nextRecommendedLevelLabel || '';
                                    const upg = Boolean(resData.roadmap.levelCompleted && nl !== levelMeta.id);
                                    recEl.textContent = upg && nll ? `Naik level ke ${nll}: ${nt}` : nt;
                                }
                            }
                            onProgressUpdated();
                        })
                        .catch(() => {});
                } else {
                    onProgressUpdated();
                }

                const nextTopic = String(lessonData.nextRecommendedTopic || '').trim();
                const nextLevel = normalizeLevel(lessonData.nextRecommendedLevel) || levelMeta.id;
                const nextLevelLabel = String(lessonData.nextRecommendedLevelLabel || '').trim();
                const isUpgrade = Boolean(lessonData.levelCompleted && nextLevel !== levelMeta.id);

                container.innerHTML = `
                    <div style="text-align:center; padding:25px; background:#e6f4ea; border-radius:12px; color:#137333; border:1px solid #a8dab5;">
                        <h3 style="margin:0 0 10px 0;">🎉 Evaluasi Grammar ${escapeHtml(levelMeta.title)} Selesai!</h3>
                        <p style="font-size:1.3rem; font-weight:bold; margin:5px 0;">Nilai Pemahaman: ${score} / 100</p>
                        <p style="font-size:0.86rem; color:#3c4043; margin:6px 0 14px 0;">🔒 Materi hari ini tetap dikunci seharian penuh agar bisa diulangi sampai dikuasai. Topik <strong>${escapeHtml(lessonData.topic)}</strong> sudah dicatat selesai.</p>
                        ${nextTopic ? `
                            <div style="background:#fff; border:1px solid #dadce0; border-radius:10px; padding:12px 15px; margin:0 auto 16px auto; max-width:520px; text-align:left;">
                                <div style="font-size:0.8rem; font-weight:700; color:#185abc;">🧭 Topik Berikutnya (Terbuka Besok):</div>
                                <div id="grammar-done-rec-topic" style="font-size:0.95rem; font-weight:600; color:#202124; margin-top:3px;">${escapeHtml(isUpgrade && nextLevelLabel ? `Naik level ke ${nextLevelLabel}: ${nextTopic}` : nextTopic)}</div>
                            </div>
                        ` : ''}
                        <button type="button" id="btn-repeat-grammar-today" style="background:${levelMeta.border}; color:#fff; border:none; padding:11px 22px; border-radius:8px; cursor:pointer; font-weight:700; font-size:0.94rem;">🔁 Ulangi Materi Hari Ini</button>
                    </div>
                `;

                const btnRepeat = container.querySelector('#btn-repeat-grammar-today');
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
