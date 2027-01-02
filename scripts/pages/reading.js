import { getTodayKey, loadDailyLesson, saveDailyLesson, balanceQuizOptions } from '../services/progressStore.js';
import {
    getActiveLang,
    getActiveDialect,
    getLangMeta,
    getDialectMeta,
    getActiveLangLabel,
    isRtlLang,
    speakTextSmart
} from '../config/langConfig.js';

const READING_LEVEL_STORAGE_KEY = 'inggrisku_reading_level';
const READING_LEVELS = [
    { id: 'mudah', icon: '🌱', label: 'Mudah', cefr: 'A1–A2', full: 'Mudah (A1–A2)', desc: 'Artikel pendek & kosakata harian' },
    { id: 'sedang', icon: '📘', label: 'Sedang', cefr: 'B1–B2', full: 'Sedang (B1–B2)', desc: 'Bacaan berita & kampus alami' },
    { id: 'sulit', icon: '🔥', label: 'Sulit', cefr: 'C1', full: 'Sulit (C1)', desc: 'Artikel analitis & akademik' }
];

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getLevelMeta(levelId) {
    return READING_LEVELS.find((l) => l.id === levelId) || READING_LEVELS[1];
}

function getSavedReadingLevel() {
    try {
        const val = localStorage.getItem(READING_LEVEL_STORAGE_KEY);
        if (val && READING_LEVELS.some((l) => l.id === val)) return val;
    } catch {}
    return 'sedang';
}

function saveReadingLevel(levelId) {
    try {
        localStorage.setItem(READING_LEVEL_STORAGE_KEY, levelId);
    } catch {}
}

export function renderReading(container) {
    const themes = [
        { id: 'sosial', label: '👥 Sosial & Masyarakat' },
        { id: 'bahasa', label: '🗣️ Bahasa & Linguistik' },
        { id: 'fiqih', label: '📜 Fiqih & Ushul Fiqih' },
        { id: 'tauhid', label: '🕌 Tauhid & Tasawuf' },
        { id: 'politik', label: '🏛️ Politik & Tata Negara' },
        { id: 'agama', label: '📖 Kajian Keagamaan' },
        { id: 'kesehatan', label: '💪 Kesehatan & Kebugaran' },
        { id: 'berita_indo', label: '📰 Berita Indonesia' },
        { id: 'berita_dunia', label: '🌍 Berita Dunia' },
        { id: 'ekonomi', label: '📈 Ekonomi & Bisnis' },
        { id: 'budaya', label: '🎭 Budaya & Seni' },
        { id: 'asmara', label: '❤️ Cinta & Asmara' },
        { id: 'sains', label: '🚀 Sains & Teknologi' }
    ];

    const activeLang = getActiveLang();
    const activeDialect = getActiveDialect();
    const langMeta = getLangMeta(activeLang);
    const dialectMeta = getDialectMeta(activeDialect);
    const activeLangLabel = getActiveLangLabel(activeLang, activeDialect);
    const isRtl = isRtlLang(activeLang);
    const today = getTodayKey();
    let quizzes = [];
    let currentIndex = 0;
    let score = 0;
    let currentTheme = '';
    let selectedLevel = getSavedReadingLevel();
    let sessionData = null;
    let showPronunciation = activeLang !== 'en';

    const lockSuffix = activeLang === 'en' ? '' : `_${activeLang}${activeLang === 'ar' ? `_${activeDialect}` : ''}`;

    container.innerHTML = `
        <div class="welcome-section">
            <div style="display:flex; justify-content:center; gap:6px; flex-wrap:wrap; margin-bottom:6px;">
                <span class="ml-badge">${escapeHtml(activeLangLabel)}</span>
                ${activeLang === 'ar' ? `<span class="ml-badge" style="background:#f8fafc;color:#334155;border-color:#cbd5e1;">${escapeHtml(dialectMeta.desc)}</span>` : ''}
            </div>
            <h2>📖 AI Reading &amp; Vocabulary Academy</h2>
            <p>${activeLang === 'en'
                ? 'Pilih tingkat kesulitan dulu (Mudah / Sedang / Sulit), lalu pilih tema. Ketuk kata di teks untuk melihat artinya!'
                : `Bacaan ${escapeHtml(activeLangLabel)}${activeLang === 'zh' ? ' lengkap dengan Hanzi + Pinyin' : ' gaya Suqiyyah + transliterasi Latin'}. Ketuk kata untuk melihat artinya!`}</p>
        </div>
        <div class="reading-container" style="max-width:800px; margin:0 auto;">
            <div id="reading-picker">
                <div class="reading-section-label">1. Pilih Tingkat Kesulitan:</div>
                <div id="reading-level-selector" class="reading-level-grid">
                    ${READING_LEVELS.map((lv) => `
                        <button type="button" class="reading-level-btn ${lv.id === selectedLevel ? 'active' : ''}" data-level="${lv.id}">
                            <span class="rlv-title">${lv.icon} ${escapeHtml(lv.label)}</span>
                            <span class="rlv-cefr">${escapeHtml(lv.cefr)}</span>
                            <span class="rlv-desc">${escapeHtml(lv.desc)}</span>
                        </button>
                    `).join('')}
                </div>

                <div class="reading-section-label">2. Pilih Topik Artikel:</div>
                <div id="theme-selector" class="reading-theme-grid">
                    ${themes.map((t) => `<button type="button" class="option-btn theme-btn" data-theme="${escapeHtml(t.label)}">${escapeHtml(t.label)}</button>`).join('')}
                </div>
            </div>

            <div id="reading-topbar" class="reading-topbar" style="display:none;">
                <div id="quiz-progress" class="reading-status-badge"></div>
                <span style="background:#fef7e0; color:#8c6d00; border:1px solid #ffe082; border-radius:999px; padding:4px 10px; font-size:0.74rem; font-weight:700;">🔒 Terkunci Hari Ini</span>
            </div>

            <div id="reading-loading" style="display:none; text-align:center; margin:30px 0; color:var(--primary-color);">
                <span class="loading-spinner">⏳</span> <span id="loading-status-text">Menganalisis dan meracik materi artikel baru dari AI...</span>
            </div>

            <div id="reading-zone" style="display:none;">
                <div id="dict-popup"></div>

                <div id="text-article-box"></div>

                <div id="quiz-article-box"></div>

                <button id="btn-next-reading" class="action-btn" style="background:var(--primary-color); display:none; margin:18px auto 0 auto; width:100%; max-width:420px;">Pertanyaan Selanjutnya ➡️</button>
            </div>

            <div id="result-zone" style="display:none; text-align:center; padding:26px 10px;"></div>
        </div>
    `;

    const readingPicker = container.querySelector('#reading-picker');
    const levelButtons = container.querySelectorAll('.reading-level-btn');
    const themeButtons = container.querySelectorAll('.theme-btn');
    const readingTopbar = container.querySelector('#reading-topbar');
    const readingZone = container.querySelector('#reading-zone');
    const loadingDiv = container.querySelector('#reading-loading');
    const loadingStatusText = container.querySelector('#loading-status-text');
    const textArticleBox = container.querySelector('#text-article-box');
    const quizArticleBox = container.querySelector('#quiz-article-box');
    const nextBtn = container.querySelector('#btn-next-reading');
    const progressDiv = container.querySelector('#quiz-progress');
    const dictPopup = container.querySelector('#dict-popup');
    const resultZone = container.querySelector('#result-zone');

    function syncLevelButtonsUI() {
        levelButtons.forEach((btn) => {
            btn.classList.toggle('active', btn.getAttribute('data-level') === selectedLevel);
        });
    }

    levelButtons.forEach((btn) => {
        btn.addEventListener('click', (e) => {
            const picked = e.currentTarget.getAttribute('data-level');
            if (!picked) return;
            selectedLevel = picked;
            saveReadingLevel(selectedLevel);
            syncLevelButtonsUI();
        });
    });

    function extractQuizzes(rawData) {
        if (!rawData) return [];
        const rawList = Array.isArray(rawData.quizzes) && rawData.quizzes.length > 0
            ? rawData.quizzes
            : rawData.question
                ? [{
                    question: rawData.question,
                    options: rawData.options,
                    answer: rawData.answer,
                    explanation: rawData.explanation
                }]
                : [];
        const lv = rawData.level || selectedLevel;
        return balanceQuizOptions(rawList.slice(0, 5), `${today}:reading${lockSuffix}:${lv}:${rawData.theme || ''}`);
    }

    function openReadingLesson(data) {
        sessionData = data;
        if (data.level && READING_LEVELS.some((l) => l.id === data.level)) {
            selectedLevel = data.level;
            saveReadingLevel(selectedLevel);
            syncLevelButtonsUI();
        }
        const meta = getLevelMeta(selectedLevel);
        currentTheme = data.theme || currentTheme || 'Materi Harian';
        quizzes = extractQuizzes(data);
        currentIndex = 0;
        score = 0;

        readingPicker.style.display = 'none';
        resultZone.style.display = 'none';
        loadingDiv.style.display = 'none';
        readingTopbar.style.display = 'flex';
        readingZone.style.display = 'block';
        progressDiv.textContent = `${meta.icon} ${meta.label} • ${currentTheme}`;
        renderInteractiveText(data);
        renderCurrentQuestion();
    }

    function showThemePicker() {
        dictPopup.style.display = 'none';
        readingZone.style.display = 'none';
        readingTopbar.style.display = 'none';
        resultZone.style.display = 'none';
        loadingDiv.style.display = 'none';
        syncLevelButtonsUI();
        readingPicker.style.display = 'block';
    }

    themeButtons.forEach((btn) => {
        btn.addEventListener('click', (e) => {
            const chosenTheme = e.currentTarget.getAttribute('data-theme');
            currentTheme = chosenTheme;
            currentIndex = 0;
            score = 0;
            readingPicker.style.display = 'none';
            resultZone.style.display = 'none';
            loadReadingSession({ requestedTheme: chosenTheme, requestedLevel: selectedLevel });
        });
    });

    async function initDailyReading() {
        readingPicker.style.display = 'none';
        loadingDiv.style.display = 'block';
        loadingStatusText.textContent = `⏳ Memeriksa bacaan Reading ${activeLangLabel} hari ini...`;
        const locked = await loadDailyLesson('reading', { lang: activeLang, dialect: activeDialect, compare: false });
        if (locked && locked.paragraph1) {
            openReadingLesson(locked);
        } else {
            showThemePicker();
        }
    }
    initDailyReading();

    async function loadReadingSession({ requestedTheme = '', requestedLevel = selectedLevel } = {}) {
        const meta = getLevelMeta(requestedLevel);
        readingZone.style.display = 'none';
        nextBtn.style.display = 'none';
        dictPopup.style.display = 'none';
        readingTopbar.style.display = 'flex';
        loadingDiv.style.display = 'block';
        quizArticleBox.innerHTML = '';
        progressDiv.textContent = `${meta.icon} ${meta.label} • ${requestedTheme || currentTheme || 'Reading'}`;

        const locked = await loadDailyLesson('reading', { lang: activeLang, dialect: activeDialect, compare: false });
        if (locked && locked.paragraph1) {
            openReadingLesson(locked);
            return;
        }

        const maxRetries = 2;
        let attempt = 0;
        let success = false;

        while (attempt <= maxRetries && !success) {
            try {
                attempt++;
                loadingStatusText.textContent = attempt > 1
                    ? `Menghubungkan ulang ke AI (Percobaan ${attempt}/${maxRetries + 1})...`
                    : `Menyiapkan artikel ${meta.label} (${activeLangLabel}) dari AI...`;

                const res = await fetch('/api/reading', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        theme: requestedTheme || currentTheme || '',
                        level: requestedLevel,
                        date: today,
                        lang: activeLang,
                        dialect: activeDialect
                    })
                });

                if (!res.ok) throw new Error('Gagal mengambil data reading.');

                const data = await res.json();
                const lockedPayload = {
                    ...data,
                    date: today,
                    lang: activeLang,
                    dialect: activeLang === 'ar' ? activeDialect : undefined,
                    level: data.level || requestedLevel,
                    levelLabel: data.levelLabel || meta.full,
                    theme: data.theme || requestedTheme || currentTheme
                };
                await saveDailyLesson('reading', lockedPayload, { lang: activeLang, dialect: activeDialect, compare: false });
                openReadingLesson(lockedPayload);
                success = true;
            } catch (err) {
                console.warn(`Percobaan ke-${attempt} gagal:`, err.message);
                if (attempt > maxRetries) {
                    loadingDiv.style.display = 'none';
                    readingZone.style.display = 'block';
                    quizArticleBox.innerHTML = `
                        <p style="color:#c5221f; text-align:center; margin-bottom:10px;">Gagal menyusun modul reading. Silakan coba lagi.</p>
                        <button id="btn-retry-reading" class="action-btn" style="margin:10px auto; display:block;">🔄 Muat Ulang</button>
                    `;
                    const retryBtn = container.querySelector('#btn-retry-reading');
                    if (retryBtn) retryBtn.onclick = () => loadReadingSession({ requestedTheme, requestedLevel });
                } else {
                    await new Promise((resolve) => setTimeout(resolve, 1000));
                }
            }
        }
    }

    function showTooltipAt(rect, translationText) {
        const containerEl = container.querySelector('.reading-container');
        if (!containerEl) return;

        dictPopup.textContent = String(translationText || 'Arti tidak ditemukan.');
        dictPopup.classList.remove('below');
        dictPopup.style.display = 'block';
        dictPopup.style.left = '50%';
        dictPopup.style.top = '0px';

        const containerRect = containerEl.getBoundingClientRect();
        const popupWidth = dictPopup.offsetWidth || 160;
        const popupHeight = dictPopup.offsetHeight || 36;
        const pad = 8;

        const wordCenterX = (rect.left - containerRect.left) + (rect.width / 2);
        const halfW = popupWidth / 2;
        const minCenter = halfW + pad;
        const maxCenter = Math.max(minCenter, containerRect.width - halfW - pad);
        const clampedCenterX = Math.min(maxCenter, Math.max(minCenter, wordCenterX));

        const arrowOffset = Math.min(
            popupWidth - 14,
            Math.max(14, halfW + (wordCenterX - clampedCenterX))
        );
        dictPopup.style.setProperty('--arrow-left', `${arrowOffset}px`);

        const wordTopY = rect.top - containerRect.top;
        const wordBottomY = rect.bottom - containerRect.top;

        dictPopup.style.left = `${clampedCenterX}px`;
        if (wordTopY < popupHeight + 18) {
            dictPopup.classList.add('below');
            dictPopup.style.top = `${wordBottomY}px`;
        } else {
            dictPopup.style.top = `${wordTopY}px`;
        }
    }

    function renderInteractiveText(data) {
        const paragraphs = [data.paragraph1, data.paragraph2, data.paragraph3].filter(Boolean);
        const pronParagraphs = Array.isArray(data.pronunciationParagraphs) ? data.pronunciationParagraphs : [];
        const hasPron = pronParagraphs.some((p) => String(p || '').trim().length > 0);
        const pairLang = langMeta.pairLang || 'en|id';

        const controlsHtml = `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button type="button" id="btn-read-aloud" class="tts-mini-btn">🔊 Bacakan Artikel</button>
                    ${hasPron ? `<button type="button" id="btn-toggle-pron" class="tts-mini-btn">${showPronunciation ? '🙈 Sembunyikan' : '👀 Tampilkan'} ${activeLang === 'zh' ? 'Pinyin' : 'Transliterasi'}</button>` : ''}
                </div>
                ${data.title ? `<span class="${isRtl ? 'rtl-text' : ''}" style="font-size:0.9rem;font-weight:700;color:#1e293b;">${escapeHtml(data.title)}</span>` : ''}
            </div>
        `;

        const htmlContent = paragraphs.map((para, idx) => {
            const rawPara = String(para);
            const tokens = activeLang === 'zh'
                ? rawPara.split(/([，。！？；：、\s]+)/).filter(Boolean)
                : rawPara.split(/\s+/);
            const wrappedWords = tokens.map((word) => {
                if (/^[，。！？；：、\s]+$/.test(word)) return escapeHtml(word);
                const cleanWord = word.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"'،؟؛«»。，！？]/g, '').toLowerCase();
                return `<span class="reading-clickable-word" data-clean="${escapeHtml(cleanWord)}" style="cursor:pointer;">${escapeHtml(word)}</span>`;
            }).join(activeLang === 'zh' ? '' : ' ');
            const pronLine = hasPron && showPronunciation && pronParagraphs[idx]
                ? `<div style="margin-top:4px;font-size:0.86rem;color:#475569;font-style:italic;background:#f8fafc;border-left:3px solid var(--lang-accent, #2563eb);padding:6px 10px;border-radius:6px;text-align:left;" dir="ltr">${escapeHtml(pronParagraphs[idx])}</div>`
                : '';
            return `<div style="margin-bottom:14px;"><p class="${isRtl ? 'rtl-text' : ''}" style="margin:0; text-align:${isRtl ? 'right' : 'left'}; line-height:${isRtl ? '2' : activeLang === 'zh' ? '1.9' : '1.75'};">${wrappedWords}</p>${pronLine}</div>`;
        }).join('');

        textArticleBox.innerHTML = controlsHtml + htmlContent;

        const btnReadAloud = textArticleBox.querySelector('#btn-read-aloud');
        if (btnReadAloud) {
            btnReadAloud.onclick = async () => {
                const origText = btnReadAloud.textContent;
                btnReadAloud.disabled = true;
                btnReadAloud.textContent = '🔊 Memutar...';
                await speakTextSmart(paragraphs.join(' '), { lang: activeLang, dialect: activeDialect });
                btnReadAloud.disabled = false;
                btnReadAloud.textContent = origText;
            };
        }

        const btnTogglePron = textArticleBox.querySelector('#btn-toggle-pron');
        if (btnTogglePron) {
            btnTogglePron.onclick = () => {
                showPronunciation = !showPronunciation;
                renderInteractiveText(data);
            };
        }

        const wordSpans = textArticleBox.querySelectorAll('.reading-clickable-word');
        wordSpans.forEach((span) => {
            span.addEventListener('click', async (e) => {
                e.stopPropagation();

                wordSpans.forEach((w) => {
                    w.classList.remove('active-vocab-highlight');
                    w.style.background = 'transparent';
                });

                const targetWord = e.currentTarget.getAttribute('data-clean') || '';
                let translation = '';

                if (data.vocabularyMap) {
                    const keys = Object.keys(data.vocabularyMap);
                    const matchedKey = keys.find((k) => {
                        const lk = k.toLowerCase();
                        return targetWord === lk || (targetWord.length >= (activeLang === 'zh' ? 1 : 4) && (targetWord.includes(lk) || lk.includes(targetWord)));
                    });
                    if (matchedKey) {
                        translation = data.vocabularyMap[matchedKey];
                    }
                }

                e.currentTarget.classList.add('active-vocab-highlight');
                const rect = e.currentTarget.getBoundingClientRect();

                if (!translation && targetWord) {
                    showTooltipAt(rect, '⏳ Menerjemahkan...');
                    try {
                        const translateRes = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(targetWord)}&langpair=${encodeURIComponent(pairLang)}`);
                        if (translateRes.ok) {
                            const translateData = await translateRes.json();
                            const translatedText = translateData.responseData?.translatedText;
                            if (translatedText && translatedText.toLowerCase() !== targetWord.toLowerCase()) {
                                translation = translatedText;
                            }
                        }
                    } catch (err) {
                        console.warn('Gagal terjemahan otomatis:', err);
                    }
                }

                showTooltipAt(rect, translation || 'Arti tidak ditemukan.');
            });
        });

        textArticleBox.addEventListener('mouseup', async () => {
            const selection = window.getSelection();
            const selectedText = selection ? selection.toString().trim() : '';

            if (selectedText.length > 0 && (selectedText.includes(' ') || activeLang === 'zh') && selection.anchorNode && textArticleBox.contains(selection.anchorNode)) {
                let translation = '';
                const rects = selection.getRangeAt(0).getClientRects();
                if (rects.length === 0) return;
                const rect = rects[0];

                if (sessionData?.vocabularyMap) {
                    const keys = Object.keys(sessionData.vocabularyMap);
                    const matchedKey = keys.find((k) => {
                        const cleanKey = k.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"'،؟؛«»。，！？]/g, '').toLowerCase();
                        return cleanKey && (cleanKey === selectedText.toLowerCase() || selectedText.toLowerCase().includes(cleanKey));
                    });
                    if (matchedKey) translation = sessionData.vocabularyMap[matchedKey];
                }

                if (!translation) {
                    showTooltipAt(rect, '⏳ Menerjemahkan...');
                    try {
                        const translateRes = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(selectedText)}&langpair=${encodeURIComponent(pairLang)}`);
                        if (translateRes.ok) {
                            const translateData = await translateRes.json();
                            const translatedText = translateData.responseData?.translatedText;
                            if (translatedText && translatedText.toLowerCase() !== selectedText.toLowerCase()) {
                                translation = translatedText;
                            }
                        }
                    } catch (err) {
                        console.warn('Gagal terjemahan otomatis:', err);
                    }
                }

                showTooltipAt(rect, translation || 'Arti tidak ditemukan.');
            }
        });
    }

    container.addEventListener('click', (e) => {
        if (textArticleBox && !textArticleBox.contains(e.target) && e.target !== dictPopup) {
            dictPopup.style.display = 'none';
            const wordSpans = textArticleBox.querySelectorAll('.reading-clickable-word');
            wordSpans.forEach((w) => {
                w.classList.remove('active-vocab-highlight');
                w.style.background = 'transparent';
            });
        }
    });

    function renderCurrentQuestion() {
        nextBtn.style.display = 'none';
        if (!quizzes.length) {
            quizArticleBox.innerHTML = `<p style="color:#5f6368;">Soal pemahaman belum tersedia.</p>`;
            return;
        }
        const q = quizzes[currentIndex];
        const options = Array.isArray(q.options) ? q.options : [];

        quizArticleBox.innerHTML = `
            <p style="font-size:0.84rem; color:var(--primary-color); font-weight:700; margin:0 0 8px 0;">🎯 Soal Pemahaman (${currentIndex + 1}/${quizzes.length})</p>
            <p class="question-title" style="margin:0 0 14px 0;">${escapeHtml(q.question)}</p>
            <div class="options-list" style="margin-bottom:0;">
                ${options.map((opt, oIdx) => `<button type="button" class="option-btn read-opt" data-idx="${oIdx}"><strong style="color:#1a73e8; margin-right:6px;">${String.fromCharCode(65 + oIdx)}.</strong>${escapeHtml(opt)}</button>`).join('')}
            </div>
            <div id="read-quiz-explanation" style="margin-top:14px;"></div>
        `;

        const optButtons = quizArticleBox.querySelectorAll('.read-opt');
        optButtons.forEach((optBtn) => {
            optBtn.addEventListener('click', (e) => {
                const pickedIdx = Number(e.currentTarget.getAttribute('data-idx'));
                const selected = options[pickedIdx];
                const expl = quizArticleBox.querySelector('#read-quiz-explanation');

                optButtons.forEach((b, idx) => {
                    b.disabled = true;
                    if (options[idx] === q.answer) {
                        b.classList.add('correct');
                    }
                });

                if (selected === q.answer) {
                    score++;
                    expl.innerHTML = `
                        <div style="border-left:4px solid #34a853; background:#e6f4ea; padding:14px; border-radius:8px; color:#137333; line-height:1.65; overflow-wrap:anywhere;">
                            <div style="font-weight:700; margin-bottom:6px;">🎉 Jawaban Tepat!</div>
                            <div style="font-size:0.92rem; color:#1e4620; white-space:pre-line;"><strong>💡 Pembahasan Lengkap:</strong>\n${escapeHtml(q.explanation || '')}</div>
                        </div>
                    `;
                } else {
                    e.currentTarget.classList.add('wrong');
                    expl.innerHTML = `
                        <div style="border-left:4px solid #ea4335; background:#fce8e6; padding:14px; border-radius:8px; color:#c5221f; line-height:1.65; overflow-wrap:anywhere;">
                            <div style="font-weight:700; margin-bottom:6px;">❌ Kurang Tepat</div>
                            <div style="margin-bottom:8px; font-size:0.92rem;"><strong>✅ Kunci Jawaban:</strong> ${escapeHtml(q.answer)}</div>
                            <div style="font-size:0.92rem; color:#5f2120; white-space:pre-line;"><strong>💡 Pembahasan Lengkap:</strong>\n${escapeHtml(q.explanation || '')}</div>
                        </div>
                    `;
                }

                nextBtn.style.display = 'block';
                nextBtn.textContent = currentIndex + 1 >= quizzes.length
                    ? '📊 Rangkum Skor Akhir Reading'
                    : 'Pertanyaan Selanjutnya ➡️';
            });
        });
    }

    nextBtn.onclick = () => {
        if (currentIndex + 1 < quizzes.length) {
            currentIndex++;
            renderCurrentQuestion();
        } else {
            readingZone.style.display = 'none';
            readingTopbar.style.display = 'none';
            resultZone.style.display = 'block';

            const finalScore = quizzes.length > 0 ? Math.round((score / quizzes.length) * 100) : 0;
            const meta = getLevelMeta(selectedLevel);
            if (window.updateGlobalScore) {
                window.updateGlobalScore('reading', finalScore);
            }

            resultZone.innerHTML = `
                <div style="font-size:3.5rem;">🎓</div>
                <h3 style="margin:12px 0; color:var(--primary-color);">Sesi Evaluasi Reading Selesai!</h3>
                <p style="font-size:1rem; margin-bottom:6px; overflow-wrap:anywhere;">Level: <strong>${meta.icon} ${escapeHtml(meta.full)}</strong></p>
                <p style="font-size:1.05rem; margin-bottom:10px; overflow-wrap:anywhere;">Tema Fokus: <strong>${escapeHtml(currentTheme)}</strong></p>
                <div class="score-badge" style="display:inline-block; font-size:1.4rem; padding:10px 26px; margin-bottom:20px; background:var(--primary-color, #1a73e8); color:#fff; border-radius:30px; font-weight:bold;">
                    Nilai Anda: ${finalScore} / 100
                </div>
                <p style="color:var(--text-muted); margin-bottom:10px;">Benar ${score} dari ${quizzes.length} pertanyaan pemahaman.</p>
                <p style="color:#8c6d00; background:#fef7e0; border:1px solid #ffe082; border-radius:8px; padding:8px 12px; font-size:0.84rem; max-width:440px; margin:0 auto 18px auto;">
                    🔒 Bacaan hari ini dikunci seharian penuh agar bisa diulangi sampai dikuasai. Pilihan baru terbuka otomatis besok!
                </p>
                <div style="display:flex; flex-direction:column; gap:10px; max-width:400px; margin:0 auto;">
                    <button id="btn-restart-reading" class="action-btn" style="background:var(--primary-color);">🔁 Ulangi Bacaan Hari Ini</button>
                </div>
            `;

            container.querySelector('#btn-restart-reading').onclick = () => {
                if (sessionData) openReadingLesson(sessionData);
            };
        }
    };
}
