import { getTodayKey, loadDailyLesson, saveDailyLesson, balanceQuizOptions } from '../services/progressStore.js';

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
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

    const today = getTodayKey();
    let quizzes = [];
    let currentIndex = 0;
    let score = 0;
    let currentTheme = '';
    let sessionData = null;

    container.innerHTML = `
        <div class="welcome-section">
            <h2>📖 AI Reading &amp; Vocabulary Academy</h2>
            <p>Pilih tema artikel. Ketuk kata manapun di dalam teks untuk melihat artinya dalam Bahasa Indonesia!</p>
        </div>
        <div class="reading-container" style="max-width:800px; margin:0 auto;">
            <div id="theme-selector" class="reading-theme-grid">
                ${themes.map((t) => `<button type="button" class="option-btn theme-btn" data-theme="${escapeHtml(t.label)}">${escapeHtml(t.label)}</button>`).join('')}
            </div>

            <div id="reading-topbar" class="reading-topbar" style="display:none;">
                <div id="quiz-progress" class="reading-status-badge"></div>
                <button id="btn-change-topic" type="button" class="reading-switch-btn">⬅️ Ganti Topik</button>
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

    const themeSelector = container.querySelector('#theme-selector');
    const themeButtons = container.querySelectorAll('.theme-btn');
    const readingTopbar = container.querySelector('#reading-topbar');
    const readingZone = container.querySelector('#reading-zone');
    const loadingDiv = container.querySelector('#reading-loading');
    const loadingStatusText = container.querySelector('#loading-status-text');
    const textArticleBox = container.querySelector('#text-article-box');
    const quizArticleBox = container.querySelector('#quiz-article-box');
    const nextBtn = container.querySelector('#btn-next-reading');
    const progressDiv = container.querySelector('#quiz-progress');
    const changeTopicBtn = container.querySelector('#btn-change-topic');
    const dictPopup = container.querySelector('#dict-popup');
    const resultZone = container.querySelector('#result-zone');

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
        return balanceQuizOptions(rawList.slice(0, 5), `${today}:reading:${rawData.theme || ''}`);
    }

    function openReadingLesson(data) {
        sessionData = data;
        currentTheme = data.theme || currentTheme || 'Materi Harian';
        quizzes = extractQuizzes(data);
        currentIndex = 0;
        score = 0;

        themeSelector.style.display = 'none';
        resultZone.style.display = 'none';
        loadingDiv.style.display = 'none';
        readingTopbar.style.display = 'flex';
        readingZone.style.display = 'block';
        progressDiv.textContent = `📖 ${currentTheme} • ${today}`;
        renderInteractiveText(data);
        renderCurrentQuestion();
    }

    function showThemePicker() {
        dictPopup.style.display = 'none';
        readingZone.style.display = 'none';
        readingTopbar.style.display = 'none';
        resultZone.style.display = 'none';
        loadingDiv.style.display = 'none';
        themeSelector.style.display = 'grid';
    }

    changeTopicBtn.onclick = showThemePicker;

    themeButtons.forEach((btn) => {
        btn.addEventListener('click', (e) => {
            const chosenTheme = e.currentTarget.getAttribute('data-theme');
            currentTheme = chosenTheme;
            currentIndex = 0;
            score = 0;
            themeSelector.style.display = 'none';
            resultZone.style.display = 'none';
            loadReadingSession({ requestedTheme: chosenTheme });
        });
    });

    async function initDailyReading() {
        const locked = await loadDailyLesson('reading');
        if (locked && locked.paragraph1) {
            openReadingLesson(locked);
        }
    }
    initDailyReading();

    async function loadReadingSession({ requestedTheme = '' } = {}) {
        readingZone.style.display = 'none';
        nextBtn.style.display = 'none';
        dictPopup.style.display = 'none';
        readingTopbar.style.display = 'flex';
        loadingDiv.style.display = 'block';
        quizArticleBox.innerHTML = '';
        progressDiv.textContent = `📖 ${requestedTheme || currentTheme || 'Reading'} • ${today}`;

        const locked = await loadDailyLesson('reading');
        const sameTheme = locked && locked.paragraph1 && (
            !requestedTheme ||
            String(locked.theme || '').trim().toLowerCase() === String(requestedTheme).trim().toLowerCase()
        );
        if (sameTheme) {
            openReadingLesson(locked);
            return;
        }

        const forceRefresh = Boolean(
            requestedTheme &&
            locked?.theme &&
            String(locked.theme).trim().toLowerCase() !== String(requestedTheme).trim().toLowerCase()
        );

        const maxRetries = 2;
        let attempt = 0;
        let success = false;

        while (attempt <= maxRetries && !success) {
            try {
                attempt++;
                loadingStatusText.textContent = attempt > 1
                    ? `Menghubungkan ulang ke AI (Percobaan ${attempt}/${maxRetries + 1})...`
                    : 'Menganalisis dan meracik materi artikel hari ini dari AI...';

                const res = await fetch('/api/reading', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        theme: requestedTheme || currentTheme || '',
                        date: today,
                        forceRefresh
                    })
                });

                if (!res.ok) throw new Error('Gagal mengambil data reading.');

                const data = await res.json();
                const lockedPayload = { ...data, date: today, theme: data.theme || requestedTheme || currentTheme };
                await saveDailyLesson('reading', lockedPayload);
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
                    if (retryBtn) retryBtn.onclick = () => loadReadingSession({ requestedTheme });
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
        const paragraphs = [data.paragraph1, data.paragraph2, data.paragraph3];

        const htmlContent = paragraphs.map((para) => {
            if (!para) return '';
            const words = String(para).split(/\s+/);
            const wrappedWords = words.map((word) => {
                const cleanWord = word.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"']/g, '').toLowerCase();
                return `<span class="reading-clickable-word" data-clean="${escapeHtml(cleanWord)}" style="cursor:pointer;">${escapeHtml(word)}</span>`;
            }).join(' ');
            return `<p style="margin-bottom:14px; text-align:left;">${wrappedWords}</p>`;
        }).join('');

        textArticleBox.innerHTML = htmlContent;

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
                        return targetWord === lk || (targetWord.length >= 4 && (targetWord.includes(lk) || lk.includes(targetWord)));
                    });
                    if (matchedKey) {
                        translation = data.vocabularyMap[matchedKey];
                    }
                }

                e.currentTarget.classList.add('active-vocab-highlight');
                const rect = e.currentTarget.getBoundingClientRect();

                if (!translation) {
                    showTooltipAt(rect, '⏳ Menerjemahkan...');
                    try {
                        const translateRes = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(targetWord)}&langpair=en|id`);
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

            if (selectedText.length > 0 && selectedText.includes(' ') && selection.anchorNode && textArticleBox.contains(selection.anchorNode)) {
                let translation = '';
                const rects = selection.getRangeAt(0).getClientRects();
                if (rects.length === 0) return;
                const rect = rects[0];

                if (sessionData?.vocabularyMap) {
                    const keys = Object.keys(sessionData.vocabularyMap);
                    const matchedKey = keys.find((k) => {
                        const cleanKey = k.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"']/g, '').toLowerCase();
                        return cleanKey === selectedText.toLowerCase() || selectedText.toLowerCase().includes(cleanKey);
                    });
                    if (matchedKey) translation = sessionData.vocabularyMap[matchedKey];
                }

                if (!translation) {
                    showTooltipAt(rect, '⏳ Menerjemahkan...');
                    try {
                        const translateRes = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(selectedText)}&langpair=en|id`);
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
            if (window.updateGlobalScore) {
                window.updateGlobalScore('reading', finalScore);
            }

            resultZone.innerHTML = `
                <div style="font-size:3.5rem;">🎓</div>
                <h3 style="margin:12px 0; color:var(--primary-color);">Sesi Evaluasi Reading Selesai!</h3>
                <p style="font-size:1.05rem; margin-bottom:10px; overflow-wrap:anywhere;">Tema Fokus: <strong>${escapeHtml(currentTheme)}</strong></p>
                <div class="score-badge" style="display:inline-block; font-size:1.4rem; padding:10px 26px; margin-bottom:20px; background:var(--primary-color, #1a73e8); color:#fff; border-radius:30px; font-weight:bold;">
                    Nilai Anda: ${finalScore} / 100
                </div>
                <p style="color:var(--text-muted); margin-bottom:20px;">Benar ${score} dari ${quizzes.length} pertanyaan pemahaman.</p>
                <div style="display:flex; flex-direction:column; gap:10px; max-width:400px; margin:0 auto;">
                    <button id="btn-restart-reading" class="action-btn" style="background:#3c4043;">🔁 Ulangi Bacaan Ini</button>
                    <button id="btn-other-topic" class="action-btn" style="background:var(--primary-color);">📚 Pilih Topik Lain</button>
                </div>
            `;

            container.querySelector('#btn-restart-reading').onclick = () => {
                if (sessionData) openReadingLesson(sessionData);
            };
            container.querySelector('#btn-other-topic').onclick = showThemePicker;
        }
    };
}
