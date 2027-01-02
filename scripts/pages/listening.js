import { getTodayKey, loadDailyLesson, saveDailyLesson, balanceQuizOptions } from '../services/progressStore.js';
import {
    getActiveLang,
    getActiveDialect,
    getDialectMeta,
    getActiveLangLabel,
    getLangStorageSuffix,
    isRtlLang,
    speakTextSmart
} from '../config/langConfig.js';

const LISTENING_LEVEL_PREF_KEY = 'inggrisku_listening_level_v1';
const LISTENING_HISTORY_KEY = 'inggrisku_listening_history_v1';

const LISTENING_LEVELS = [
    {
        id: 'mudah',
        icon: '🌱',
        title: 'Mudah',
        cefr: 'A1–A2',
        speechRate: 0.85,
        desc: 'Audio santai, kalimat pendek & situasi harian bervariasi',
        color: '#137333',
        bg: '#e6f4ea',
        border: '#34a853'
    },
    {
        id: 'sedang',
        icon: '📘',
        title: 'Sedang',
        cefr: 'B1–B2',
        speechRate: 0.95,
        desc: 'Kecepatan normal, percakapan kampus, perjalanan & kerja',
        color: '#185abc',
        bg: '#e8f0fe',
        border: '#1a73e8'
    },
    {
        id: 'sulit',
        icon: '🔥',
        title: 'Sulit',
        cefr: 'C1',
        speechRate: 1.05,
        desc: 'Kecepatan alami, seminar, nuansa makna & inferensi',
        color: '#b06000',
        bg: '#fef7e0',
        border: '#f29900'
    }
];

const QUESTION_TYPE_LABELS = {
    detail_fact: '🔎 Detail Fakta',
    time_number: '⏰ Waktu / Angka',
    who_where: '📍 Siapa / Lokasi',
    reason_why: '❓ Alasan / Sebab',
    next_action: '➡️ Langkah Berikutnya',
    inference: '💡 Makna Tersirat',
    attitude: '🎭 Nada / Sikap'
};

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
    if (s === 'mudah' || s === 'easy' || s === 'dasar') return 'mudah';
    if (s === 'sulit' || s === 'hard' || s === 'lanjut') return 'sulit';
    return 'sedang';
}

function getLevelMeta(id) {
    return LISTENING_LEVELS.find((l) => l.id === id) || LISTENING_LEVELS[1];
}

function loadSavedLevel() {
    try {
        const v = localStorage.getItem(LISTENING_LEVEL_PREF_KEY);
        if (v) return normalizeLevel(v);
    } catch {}
    return 'sedang';
}

function saveLevelPref(id) {
    try {
        localStorage.setItem(LISTENING_LEVEL_PREF_KEY, id);
    } catch {}
}

function getHistoryKey() {
    return `${LISTENING_HISTORY_KEY}${getLangStorageSuffix()}`;
}

function loadListeningHistory() {
    try {
        const raw = localStorage.getItem(getHistoryKey());
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.slice(-160) : [];
    } catch {
        return [];
    }
}

function recordListeningHistoryLocal(items, themeEn, levelId) {
    if (!Array.isArray(items) || items.length === 0) return loadListeningHistory();
    const list = loadListeningHistory();
    const seen = new Set(list.map((it) => String(it?.sig || it || '').toLowerCase()));
    const today = getTodayKey();
    for (const it of items) {
        const sig = String(it?.sig || '').trim().toLowerCase().slice(0, 8);
        if (!sig || seen.has(sig)) continue;
        seen.add(sig);
        list.push({
            sig,
            snippet: String(it?.transcript || '').replace(/\s+/g, ' ').trim().slice(0, 72),
            theme: String(themeEn || '').slice(0, 64),
            level: levelId,
            date: today
        });
    }
    const trimmed = list.slice(-160);
    try {
        localStorage.setItem(getHistoryKey(), JSON.stringify(trimmed));
    } catch {}
    return trimmed;
}

export function renderListening(container) {
    const themes = [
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

    const activeLang = getActiveLang();
    const activeDialect = getActiveDialect();
    const dialectMeta = getDialectMeta(activeDialect);
    const activeLangLabel = getActiveLangLabel(activeLang, activeDialect);
    const isRtl = isRtlLang(activeLang);
    const lockSuffix = activeLang === 'en' ? '' : `_${activeLang}${activeLang === 'ar' ? `_${activeDialect}` : ''}`;

    const today = getTodayKey();
    let activeLevel = loadSavedLevel();
    let activeThemeObj = themes[0];
    let currentRound = 0;
    let score = 0;
    let quizItems = [];

    container.innerHTML = `
        <div class="welcome-section" style="text-align:center; margin-bottom:16px;">
            <div style="display:flex; justify-content:center; gap:6px; flex-wrap:wrap; margin-bottom:6px;">
                <span class="ml-badge">${escapeHtml(activeLangLabel)}</span>
                ${activeLang === 'ar' ? `<span class="ml-badge" style="background:#f8fafc;color:#334155;border-color:#cbd5e1;">${escapeHtml(dialectMeta.desc)}</span>` : ''}
            </div>
            <h2>🎧 AI Listening Academy</h2>
            <p style="color:var(--text-muted, #5f6368);">${activeLang === 'en'
                ? 'Pilihan pertama hari ini dikunci seharian penuh di Web & Telegram agar bisa diulangi sampai dikuasai. Besok otomatis tersedia audio baru (anti-ulang)!'
                : `Latihan audio ${escapeHtml(activeLangLabel)} terkunci harian. Transkrip${activeLang === 'zh' ? ' + Pinyin' : ' + transliterasi Latin'} tampil setelah Anda menjawab!`}</p>
        </div>

        <div class="listening-container" style="max-width:850px; margin:0 auto; padding:10px;">
            <div id="listening-setup-zone" style="display:none;">
                <div style="margin-bottom:16px; background:#fff; padding:16px; border-radius:12px; border:1px solid #dadce0;">
                    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
                        <p style="margin:0; font-size:0.88rem; font-weight:700; color:#3c4043;">🎚️ 1. Pilih Tingkat Kesulitan Audio:</p>
                        <span id="listening-memory-badge" style="font-size:0.74rem; font-weight:600; color:#5f6368; background:#f1f3f4; padding:3px 9px; border-radius:999px;"></span>
                    </div>
                    <div id="listening-level-picker" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:10px;"></div>
                </div>

                <div style="background:#fff; padding:16px; border-radius:12px; border:1px solid #dadce0;">
                    <p style="margin:0 0 12px 0; font-size:0.88rem; font-weight:700; color:#3c4043;">🎯 2. Pilih Tema Percakapan Hari Ini (Dikunci Seharian Penuh):</p>
                    <div id="theme-selector" style="display:grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap:10px;">
                        ${themes.map(t => `
                            <button type="button" class="option-btn theme-btn" data-id="${t.id}" data-theme="${escapeHtml(t.en)}" data-label="${escapeHtml(t.label)}" style="
                                text-align:left; padding:11px 14px; border-radius:10px; border:1px solid #dadce0; 
                                background:#fff; cursor:pointer; font-weight:500; font-size:0.9rem;
                                box-shadow: 0 1px 2px rgba(0,0,0,0.04);
                            ">${escapeHtml(t.label)}</button>
                        `).join('')}
                    </div>
                </div>
            </div>

            <div id="listening-loading" style="display:block; text-align:center; margin:40px 0; color:var(--primary-color, #1a73e8);">
                <div class="spinner" style="border:4px solid #f3f3f3; border-top:4px solid #1a73e8; border-radius:50%; width:35px; height:35px; animation:spin 1s linear infinite; margin:0 auto 15px auto;"></div>
                <p id="loading-status-text" style="font-weight:bold; margin:0;">⏳ Memeriksa audio Listening hari ini...</p>
                <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
            </div>

            <div id="listening-zone" style="display:none;">
                <div style="background:#fef7e0; color:#8c6d00; border:1px solid #ffe082; border-radius:10px; padding:9px 12px; font-size:0.82rem; font-weight:600; margin-bottom:12px;">
                    🔒 <strong>Terkunci Hari Ini (${escapeHtml(today)})</strong> — Audio &amp; soal ini tetap sama seharian penuh di Web &amp; Telegram agar bisa diulangi sampai dikuasai. Besok terbuka pilihan &amp; audio baru (anti-ulang)!
                </div>
                <div id="quiz-progress" style="font-weight:bold; color:var(--primary-color, #1a73e8); margin-bottom:12px; text-align:center; font-size:0.98rem;"></div>
                
                <div style="background:#fff; border:1px solid #dadce0; border-radius:12px; padding:22px; text-align:center; margin-bottom:18px; box-shadow:0 2px 5px rgba(0,0,0,0.03);">
                    <button type="button" id="btn-play-audio" style="background:#1a73e8; color:white; border:none; padding:13px 26px; border-radius:30px; font-weight:bold; cursor:pointer; font-size:1.02rem; box-shadow: 0 2px 6px rgba(26,115,232,0.3);">
                        🔊 Putar Audio Percakapan
                    </button>
                    <p id="audio-status" style="font-size:0.86rem; color:#5f6368; margin-top:10px; margin-bottom:0;">Klik tombol di atas untuk mendengarkan audio (kecepatan menyesuaikan level).</p>
                </div>

                <div id="quiz-box" style="background:#f8f9fa; border:1px solid #dadce0; padding:18px; border-radius:12px; text-align:left;"></div>

                <button type="button" id="btn-next-listening" class="action-btn" style="background:var(--primary-color, #1a73e8); color:white; border:none; padding:12px; border-radius:8px; font-weight:bold; display:none; margin:18px auto 0 auto; width:100%; max-width:400px; cursor:pointer;">Soal Selanjutnya ➡️</button>
            </div>

            <div id="result-zone" style="display:none; text-align:center; padding:30px 10px;"></div>
        </div>
    `;

    const setupZone = container.querySelector('#listening-setup-zone');
    const levelPicker = container.querySelector('#listening-level-picker');
    const memoryBadge = container.querySelector('#listening-memory-badge');
    const themeButtons = container.querySelectorAll('.theme-btn');
    const loadingDiv = container.querySelector('#listening-loading');
    const loadingStatusText = container.querySelector('#loading-status-text');
    const listeningZone = container.querySelector('#listening-zone');
    const progressDiv = container.querySelector('#quiz-progress');
    const playAudioBtn = container.querySelector('#btn-play-audio');
    const audioStatus = container.querySelector('#audio-status');
    const quizBox = container.querySelector('#quiz-box');
    const nextBtn = container.querySelector('#btn-next-listening');
    const resultZone = container.querySelector('#result-zone');

    function updateMemoryBadge() {
        if (!memoryBadge) return;
        const count = loadListeningHistory().length;
        memoryBadge.textContent = count > 0 ? `🧠 ${count} skenario tersimpan (anti-ulang)` : '🧠 Anti-ulang aktif';
    }

    function renderLevelButtons() {
        levelPicker.innerHTML = LISTENING_LEVELS.map((lvl) => {
            const isActive = lvl.id === activeLevel;
            return `
                <button
                    type="button"
                    class="listening-level-btn"
                    data-level="${lvl.id}"
                    style="text-align:left; padding:12px 14px; border-radius:10px; cursor:pointer; transition:all 0.15s ease; border:2px solid ${isActive ? lvl.border : '#dadce0'}; background:${isActive ? lvl.bg : '#fff'}; color:${isActive ? lvl.color : '#202124'};"
                >
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:4px;">
                        <span style="font-weight:700; font-size:0.96rem;">${lvl.icon} ${lvl.title}</span>
                        <span style="font-size:0.72rem; font-weight:700; padding:2px 7px; border-radius:999px; background:${isActive ? '#fff' : '#f1f3f4'}; color:${isActive ? lvl.color : '#5f6368'};">${lvl.cefr}</span>
                    </div>
                    <div style="font-size:0.78rem; line-height:1.35; color:${isActive ? lvl.color : '#5f6368'};">${lvl.desc}</div>
                </button>
            `;
        }).join('');

        levelPicker.querySelectorAll('.listening-level-btn').forEach((btn) => {
            btn.onclick = () => {
                activeLevel = normalizeLevel(btn.getAttribute('data-level'));
                saveLevelPref(activeLevel);
                renderLevelButtons();
            };
        });
    }

    renderLevelButtons();
    updateMemoryBadge();

    function showSetup() {
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
        loadingDiv.style.display = 'none';
        listeningZone.style.display = 'none';
        resultZone.style.display = 'none';
        setupZone.style.display = 'block';
        updateMemoryBadge();
    }

    let lastPackPayload = null;

    function startPack(data, themeObj) {
        lastPackPayload = data;
        const meta = getLevelMeta(normalizeLevel(data.level || activeLevel));
        activeLevel = meta.id;
        saveLevelPref(activeLevel);
        quizItems = balanceQuizOptions(data.items || [], `${today}:listening${lockSuffix}:${meta.id}:${themeObj.id}`);
        activeThemeObj = themeObj;
        currentRound = 0;
        score = 0;
        setupZone.style.display = 'none';
        loadingDiv.style.display = 'none';
        resultZone.style.display = 'none';
        listeningZone.style.display = 'block';
        loadQuestion(currentRound);
    }

    (async () => {
        const locked = await loadDailyLesson('listening', { lang: activeLang, dialect: activeDialect, compare: false }).catch(() => null);
        if (locked && Array.isArray(locked.items) && locked.items.length > 0) {
            const matchedTheme = themes.find((t) => t.id === locked.themeId) || {
                id: locked.themeId || 'daily',
                en: locked.theme || 'Everyday Conversation',
                label: locked.themeLabel || locked.theme || 'Listening Harian'
            };
            startPack(locked, matchedTheme);
        } else {
            showSetup();
        }
    })();

    async function fetchListeningPack(themeObj) {
        activeThemeObj = themeObj;
        const meta = getLevelMeta(activeLevel);
        setupZone.style.display = 'none';
        listeningZone.style.display = 'none';
        resultZone.style.display = 'none';
        loadingDiv.style.display = 'block';
        loadingStatusText.innerText = `⏳ Menyusun audio BARU (${meta.icon} ${meta.title} • ${themeObj.label})...`;

        const history = loadListeningHistory();
        const excludeSigs = history.map((h) => h?.sig).filter(Boolean);

        const maxRetries = 1;
        let attempt = 0;
        let success = false;
        while (attempt <= maxRetries && !success) {
            try {
                attempt++;
                const res = await fetch('/api/listening', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        themeId: themeObj.id,
                        theme: themeObj.en,
                        level: activeLevel,
                        date: today,
                        lang: activeLang,
                        dialect: activeDialect,
                        excludeSigs,
                        history
                    })
                });
                const data = await res.json();
                if (!res.ok || !Array.isArray(data.items) || data.items.length === 0) {
                    throw new Error(data.error || 'Materi listening tidak lengkap.');
                }

                const resolvedTheme = themes.find((t) => t.id === (data.themeId || themeObj.id)) || {
                    id: data.themeId || themeObj.id,
                    en: data.theme || themeObj.en,
                    label: data.themeLabel || themeObj.label
                };
                const payload = {
                    date: today,
                    lang: activeLang,
                    dialect: activeLang === 'ar' ? activeDialect : undefined,
                    level: normalizeLevel(data.level || activeLevel),
                    levelLabel: data.levelLabel || `${meta.title} (${meta.cefr})`,
                    themeId: resolvedTheme.id,
                    theme: resolvedTheme.en,
                    themeLabel: resolvedTheme.label,
                    items: data.items
                };
                recordListeningHistoryLocal(data.items, payload.theme, payload.level);
                await saveDailyLesson('listening', payload, { lang: activeLang, dialect: activeDialect, compare: false });
                updateMemoryBadge();
                startPack(payload, resolvedTheme);
                success = true;
            } catch (err) {
                if (attempt > maxRetries) {
                    loadingDiv.style.display = 'none';
                    setupZone.style.display = 'block';
                    const errEl = document.createElement('p');
                    errEl.style.cssText = 'color:#c5221f; text-align:center; font-weight:600; margin-top:10px;';
                    errEl.textContent = `⚠️ Gagal memuat audio: ${err.message}. Silakan coba klik tema lagi.`;
                    setupZone.prepend(errEl);
                    setTimeout(() => errEl.remove(), 5000);
                } else {
                    loadingStatusText.innerText = '⏳ Menghubungkan ulang ke AI...';
                    await new Promise((r) => setTimeout(r, 900));
                }
            }
        }
    }

    themeButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-id') || 'daily';
            const en = btn.getAttribute('data-theme') || 'Everyday English Conversation';
            const label = btn.getAttribute('data-label') || en;
            fetchListeningPack({ id, en, label });
        });
    });

    function loadQuestion(idx) {
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
        nextBtn.style.display = 'none';
        const item = quizItems[idx];
        const meta = getLevelMeta(activeLevel);
        const typeLabel = QUESTION_TYPE_LABELS[item.type] || '🎧 Listening';

        progressDiv.innerText = `${meta.icon} ${meta.title} • ${activeThemeObj.label} • Soal ${idx + 1}/${quizItems.length} [Skor: ${score}]`;
        audioStatus.innerText = `Klik tombol di atas untuk mendengarkan (kecepatan ${meta.speechRate}x).`;

        playAudioBtn.onclick = async () => {
            audioStatus.innerText = '🗣️ AI sedang memutar percakapan...';
            if (activeLang === 'en' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
                const utterance = new SpeechSynthesisUtterance(item.transcript);
                utterance.lang = 'en-US';
                utterance.rate = meta.speechRate;
                utterance.onstart = () => { audioStatus.innerText = '🗣️ AI sedang memutar percakapan...'; };
                utterance.onend = () => { audioStatus.innerText = '✅ Selesai diputar. Silakan pilih jawaban.'; };
                window.speechSynthesis.speak(utterance);
            } else {
                const ok = await speakTextSmart(item.transcript, {
                    lang: activeLang,
                    dialect: activeDialect,
                    rate: meta.speechRate
                });
                audioStatus.innerText = ok
                    ? '✅ Selesai diputar. Silakan pilih jawaban.'
                    : '⚠️ Suara belum tersedia di perangkat ini.';
            }
        };

        quizBox.innerHTML = `
            <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
                <span style="font-size:0.76rem; font-weight:700; color:${meta.color}; background:${meta.bg}; border:1px solid ${meta.border}; padding:2px 9px; border-radius:999px;">${escapeHtml(meta.icon)} ${escapeHtml(meta.title)} (${escapeHtml(meta.cefr)})</span>
                <span style="font-size:0.74rem; font-weight:700; color:#3c4043; background:#fff; border:1px solid #dadce0; padding:2px 9px; border-radius:999px;">${escapeHtml(typeLabel)}</span>
            </div>
            <p style="font-size:1.05rem; margin:0 0 14px 0; font-weight:bold; color:#202124;">${escapeHtml(item.question)}</p>
            <div style="display:flex; flex-direction:column; gap:10px;">
                ${(item.options || []).map((opt, oIdx) => `
                    <button type="button" class="option-btn listen-opt" data-idx="${oIdx}" style="
                        text-align:left; padding:11px 14px; width:100%; border:1px solid #ccc; 
                        border-radius:8px; background:#fff; cursor:pointer; font-size:0.94rem; box-sizing:border-box;
                    "><strong style="color:#1a73e8; margin-right:6px;">${String.fromCharCode(65 + oIdx)}.</strong>${escapeHtml(opt)}</button>
                `).join('')}
            </div>
            <div id="quiz-explanation" style="margin-top:16px;"></div>
        `;

        const optBtns = quizBox.querySelectorAll('.listen-opt');
        optBtns.forEach((btn) => {
            btn.onclick = (e) => {
                optBtns.forEach((b, oIdx) => {
                    b.disabled = true;
                    if (item.options[oIdx] === item.answer) {
                        b.style.background = '#e6f4ea';
                        b.style.borderColor = '#34a853';
                    }
                });
                const pickedIdx = Number(e.currentTarget.getAttribute('data-idx'));
                const selected = item.options[pickedIdx];
                const explBox = quizBox.querySelector('#quiz-explanation');
                const translitLine = item.transliteration
                    ? `<div style="margin-top:4px;font-size:0.82rem;color:#475569;font-style:italic;" dir="ltr">${escapeHtml(item.transliteration)}</div>`
                    : '';
                const transcriptHtml = `<div style="margin-top:8px; font-size:0.86rem; color:#3c4043; background:#fff; border:1px dashed #dadce0; padding:8px 10px; border-radius:6px;"><strong>📝 Transkrip:</strong> <span class="${isRtl ? 'rtl-text' : ''}">"${escapeHtml(item.transcript)}"</span>${translitLine}</div>`;

                if (selected === item.answer) {
                    score += Math.round(100 / quizItems.length);
                    explBox.innerHTML = `
                        <div style="border-left:4px solid #34a853; background:#f4faf6; padding:12px 14px; border-radius:8px; color:#137333;">
                            <strong>🎉 Jawaban Benar!</strong><br>${escapeHtml(item.explanation)}${transcriptHtml}
                        </div>
                    `;
                } else {
                    e.currentTarget.style.background = '#fce8e6';
                    e.currentTarget.style.borderColor = '#ea4335';
                    explBox.innerHTML = `
                        <div style="border-left:4px solid #ea4335; background:#fdf5f5; padding:12px 14px; border-radius:8px; color:#c5221f;">
                            <strong>📌 Kurang Tepat.</strong><br>Jawaban benar: <strong>${escapeHtml(item.answer)}</strong><br><span style="color:#5f2120; display:block; margin-top:4px;">${escapeHtml(item.explanation)}</span>${transcriptHtml}
                        </div>
                    `;
                }

                nextBtn.style.display = 'block';
                nextBtn.innerText = currentRound >= quizItems.length - 1
                    ? '📊 Selesai & Rangkum Skor Akhir'
                    : 'Soal Selanjutnya ➡️';
            };
        });
    }

    nextBtn.onclick = () => {
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
        currentRound++;
        if (currentRound < quizItems.length) {
            loadQuestion(currentRound);
        } else {
            const finalScore = Math.min(100, score);
            listeningZone.style.display = 'none';
            resultZone.style.display = 'block';
            if (window.updateGlobalScore) {
                window.updateGlobalScore('listening', finalScore);
            }
            const meta = getLevelMeta(activeLevel);
            const hist = recordListeningHistoryLocal(quizItems, activeThemeObj.en, activeLevel);
            if (activeLang === 'en') {
                fetch('/api/listening', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'recordHistory',
                        level: activeLevel,
                        theme: activeThemeObj.en,
                        items: quizItems,
                        history: hist
                    })
                }).catch(() => {});
            }

            resultZone.innerHTML = `
                <div style="font-size:3.5rem; margin-bottom:10px;">🎓</div>
                <h3 style="margin:8px 0; color:var(--primary-color, #1a73e8);">Sesi Listening ${escapeHtml(meta.title)} Selesai!</h3>
                <p style="font-size:1rem; margin-bottom:14px; color:#5f6368;">Tema: <strong>${escapeHtml(activeThemeObj.label)}</strong></p>
                <div class="score-badge" style="display:inline-block; font-size:1.5rem; padding:11px 32px; margin-bottom:14px; background:#1a73e8; color:#fff; border-radius:30px; font-weight:bold;">
                    Nilai Anda: ${finalScore} / 100
                </div>
                <p style="font-size:0.84rem; color:#8c6d00; background:#fef7e0; border:1px solid #ffe082; border-radius:8px; padding:8px 12px; max-width:460px; margin:0 auto 18px auto;">
                    🔒 Audio hari ini dikunci seharian penuh agar bisa diulangi sampai dikuasai. Besok otomatis tersedia pilihan &amp; audio baru (anti-ulang)!
                </p>
                <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
                    <button type="button" id="btn-repeat-listening-today" style="padding:11px 20px; border-radius:8px; background:${meta.border}; color:white; border:none; cursor:pointer; font-weight:bold;">🔁 Ulangi Audio Hari Ini</button>
                </div>
            `;
            container.querySelector('#btn-repeat-listening-today').onclick = () => {
                if (lastPackPayload) startPack(lastPackPayload, activeThemeObj);
            };
        }
    };
}
