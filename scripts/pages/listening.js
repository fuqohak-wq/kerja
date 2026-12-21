import { getTodayKey, loadDailyLesson, saveDailyLesson, balanceQuizOptions } from '../services/progressStore.js';

export function renderListening(container) {
    const themes = [
        { id: 'daily', label: '💬 Percakapan Sehari-hari', en: 'Everyday English Conversation' },
        { id: 'travel', label: '✈️ Bandara & Perjalanan', en: 'Airport and Travel Conversations' },
        { id: 'kitab', label: '📜 Nahwu & Shorof', en: 'Arabic Grammar Concepts Explained in English' },
        { id: 'fikih', label: '⚖️ Ilmu Fikih & Hukum Islam', en: 'Islamic Jurisprudence Discussions in English' },
        { id: 'quran', label: '📖 Al-Quran & Hadis', en: 'Quran and Hadith Studies Explained in English' },
        { id: 'office', label: '💼 Dunia Kerja & Kantor', en: 'Workplace and Office Communication' },
        { id: 'shopping', label: '🛍️ Belanja & Restoran', en: 'Shopping and Restaurant Dialogues' },
        { id: 'academic', label: '🎓 Perkuliahan & Pendidikan', en: 'University Lectures and Academic Life' },
        { id: 'akhlak', label: '🕌 Akhlak, Tasawuf & Adab Santri', en: 'Character Building, Ethics, and Student Manners' },
        { id: 'tarikh', label: '🏛️ Tarikh & Sejarah Peradaban Islam', en: 'History of Islamic Civilization' },
        { id: 'dakwah', label: '🎙️ Retorika Dakwah & Public Speaking', en: 'Public Speaking and Effective Communication' },
        { id: 'pesantren', label: '🏰 Kehidupan & Manajemen Pesantren', en: 'Boarding School Life and Management' },
        { id: 'muamalah', label: '🤝 Ekonomi Syariah & Muamalah', en: 'Ethical Finance and Islamic Economics' },
        { id: 'tajwid', label: '🎙️ Seni Qira\'ah & Ilmu Tajwid', en: 'Recitation Arts and Vocal Discipline' },
        { id: 'research', label: '📚 Penulisan Jurnal & Metodologi', en: 'Research Methodology and Academic Writing' },
        { id: 'seminar', label: '🎤 Konferensi & Seminar Internasional', en: 'International Conferences and Seminars' },
        { id: 'health', label: '🩺 Kesehatan & Thibbun Nabawi', en: 'Health, Wellness, and Traditional Medicine' },
        { id: 'technology', label: '💻 Sains & Teknologi Digital', en: 'Science and Digital Technology' }
    ];

    function hasIndonesianText(value) {
        const s = String(value || '').trim();
        if (!s) return false;
        if (/^\s*(siapakah|siapa|apakah|bagaimana|mengapa|kenapa|dimana|di mana|kapan|berapa|manakah|sebutkan|jelaskan|pilihlah|tuliskan)\b/i.test(s)) {
            return true;
        }
        const matches = s.match(/\b(siapakah|siapa|apakah|bagaimana|mengapa|kenapa|dimana|kapan|berapa|manakah|yang|dari|dalam|adalah|merupakan|tidak|bukan|dengan|untuk|pada|mendirikan|sebutkan|jelaskan|pilihlah|tersebut|karena|berikut|jawaban|percakapan|kalimat|antara|di atas|kota|berarti|menjelaskan|menjawab|meminta|lebih sedikit)\b/gi);
        return Array.isArray(matches) && matches.length >= 2;
    }

    function hasIndonesianLeak(data) {
        const list = Array.isArray(data?.items) ? data.items : [];
        return list.some((item) => {
            if (!item || typeof item !== 'object') return false;
            if (hasIndonesianText(item.transcript) || hasIndonesianText(item.question) || hasIndonesianText(item.answer) || hasIndonesianText(item.explanation)) {
                return true;
            }
            return Array.isArray(item.options) && item.options.some((opt) => hasIndonesianText(opt));
        });
    }

    const today = getTodayKey();
    let currentRound = 0;
    let score = 0;
    let quizItems = [];
    let currentThemeLabel = "";

    container.innerHTML = `
        <div class="welcome-section" style="text-align:center; margin-bottom:20px;">
            <h2>🎧 AI Listening Academy</h2>
            <p style="color:var(--text-muted, #5f6368);">Pilih tema percakapan atau kajian di bawah ini untuk melatih pendengaran bahasa Inggris Anda.</p>
        </div>

        <div class="listening-container" style="max-width:850px; margin:0 auto; padding:10px;">
            <div id="theme-selector" style="display:grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap:12px; margin-bottom:25px;">
                ${themes.map(t => `
                    <button class="option-btn theme-btn" data-theme="${t.en}" data-label="${t.label}" style="
                        text-align:left; padding:12px 16px; border-radius:10px; border:1px solid #dadce0; 
                        background:#fff; cursor:pointer; font-weight:500; font-size:0.95rem;
                        box-shadow: 0 1px 3px rgba(0,0,0,0.05);
                    ">${t.label}</button>
                `).join('')}
            </div>

            <div id="listening-loading" style="display:none; text-align:center; margin:40px 0; color:var(--primary-color, #1a73e8);">
                <div class="spinner" style="border:4px solid #f3f3f3; border-top:4px solid #1a73e8; border-radius:50%; width:35px; height:35px; animation:spin 1s linear infinite; margin:0 auto 15px auto;"></div>
                <p id="loading-status-text" style="font-weight:bold; margin:0;">⏳ AI sedang menyusun 10 paket soal percakapan...</p>
                <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
            </div>

            <div id="listening-zone" style="display:none;">
                <div id="quiz-progress" style="font-weight:bold; color:var(--primary-color, #1a73e8); margin-bottom:15px; text-align:center; font-size:1.1rem;"></div>
                
                <div style="background:#fff; border:1px solid #dadce0; border-radius:12px; padding:25px; text-align:center; margin-bottom:20px; box-shadow:0 2px 5px rgba(0,0,0,0.03);">
                    <button id="btn-play-audio" style="background:#1a73e8; color:white; border:none; padding:14px 28px; border-radius:30px; font-weight:bold; cursor:pointer; font-size:1.05rem; box-shadow: 0 2px 6px rgba(26,115,232,0.3);">
                        🔊 Putar Audio Percakapan
                    </button>
                    <p id="audio-status" style="font-size:0.9rem; color:#5f6368; margin-top:10px; margin-bottom:0;">Klik tombol di atas untuk mendengarkan audio.</p>
                </div>

                <div id="quiz-box" style="background:#f8f9fa; border:1px solid #dadce0; padding:20px; border-radius:12px; text-align:left;"></div>

                <button id="btn-next-listening" class="action-btn" style="background:var(--primary-color, #1a73e8); color:white; border:none; padding:12px; border-radius:8px; font-weight:bold; display:none; margin:20px auto 0 auto; width:100%; max-width:400px; cursor:pointer;">Soal Selanjutnya ➡️</button>
            </div>

            <div id="result-zone" style="display:none; text-align:center; padding:30px 10px;"></div>
        </div>
    `;

    const themeSelector = container.querySelector('#theme-selector');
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

    function startPack(data, fallbackTheme) {
        quizItems = balanceQuizOptions(data.items || [], `${today}:listening`);
        currentThemeLabel = data.theme || fallbackTheme || 'Materi Harian';
        currentRound = 0;
        score = 0;
        themeSelector.style.display = 'none';
        loadingDiv.style.display = 'none';
        listeningZone.style.display = 'block';
        loadQuestion(currentRound);
    }

    async function fetchAndLockEnglishListening(themeEn, displayLabel, forceRefresh = false) {
        themeSelector.style.display = 'none';
        loadingDiv.style.display = 'block';
        const maxRetries = 2;
        let attempt = 0;
        let success = false;

        while (attempt <= maxRetries && !success) {
            try {
                attempt++;
                if (attempt > 1) {
                    loadingStatusText.innerText = `⏳ Mencoba menghubungkan ulang ke AI (Percobaan ${attempt}/${maxRetries + 1})...`;
                } else {
                    loadingStatusText.innerText = forceRefresh
                        ? "⏳ Memperbarui paket Listening hari ini ke Bahasa Inggris penuh..."
                        : "⏳ AI sedang menyusun 10 soal Listening full Bahasa Inggris...";
                }

                const res = await fetch('/api/listening', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ theme: themeEn, date: today, forceRefresh })
                });

                const data = await res.json();
                if (!res.ok) throw new Error(data.error || "Gagal menghubungi AI.");

                if (!Array.isArray(data.items) || data.items.length === 0) {
                    throw new Error("Materi dari AI tidak lengkap.");
                }

                const lockedPayload = {
                    date: today,
                    theme: data.theme || themeEn || displayLabel,
                    items: data.items
                };
                await saveDailyLesson('listening', lockedPayload);
                startPack(lockedPayload, data.theme || themeEn || displayLabel);
                success = true;

            } catch (err) {
                console.warn(`[Client Retry Warning] Percobaan ke-${attempt} gagal:`, err.message);

                if (attempt > maxRetries) {
                    loadingDiv.style.display = 'none';
                    alert(`⚠️ Kendala AI:\n${err.message}\n\nSilakan klik tombol tema sekali lagi.`);
                    themeSelector.style.display = 'grid';
                } else {
                    await new Promise(resolve => setTimeout(resolve, 1200));
                }
            }
        }
    }

    async function initDailyListening() {
        const locked = await loadDailyLesson('listening');
        if (locked && Array.isArray(locked.items) && locked.items.length > 0) {
            if (hasIndonesianLeak(locked)) {
                console.warn('[Listening] Detected Indonesian text in cached lesson; regenerating full English set...');
                await fetchAndLockEnglishListening(locked.theme || 'Everyday English Conversation', locked.theme || 'Everyday English Conversation', true);
                return;
            }
            startPack(locked, locked.theme);
        }
    }
    initDailyListening();

    themeButtons.forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const themeEn = e.currentTarget.getAttribute('data-theme');
            const displayLabel = e.currentTarget.getAttribute('data-label') || themeEn;
            currentThemeLabel = themeEn;

            const locked = await loadDailyLesson('listening');
            if (locked && Array.isArray(locked.items) && locked.items.length > 0 && !hasIndonesianLeak(locked)) {
                startPack(locked, locked.theme || themeEn);
                return;
            }

            const needRefresh = Boolean(locked && hasIndonesianLeak(locked));
            await fetchAndLockEnglishListening(themeEn, displayLabel, needRefresh);
        });
    });

    function loadQuestion(idx) {
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
        nextBtn.style.display = 'none';
        const item = quizItems[idx];

        progressDiv.innerText = `🔒 Listening Hari Ini (${today}) • Soal ${idx + 1}/${quizItems.length} [Skor: ${score}]`;
        audioStatus.innerText = "Klik tombol di atas untuk mendengarkan audio.";

        playAudioBtn.onclick = () => {
            if ('speechSynthesis' in window) {
                window.speechSynthesis.cancel();
                const utterance = new SpeechSynthesisUtterance(item.transcript);
                utterance.lang = 'en-US';
                utterance.rate = 0.88;
                
                utterance.onstart = () => { audioStatus.innerText = "🗣️ AI sedang memutar percakapan..."; };
                utterance.onend = () => { audioStatus.innerText = "✅ Selesai diputar. Silakan pilih jawaban."; };
                
                window.speechSynthesis.speak(utterance);
            } else {
                alert("Browser tidak mendukung pemutaran suara.");
            }
        };

        quizBox.innerHTML = `
            <p style="font-size:1.1rem; margin-bottom:15px; font-weight:bold; color:#202124;">${item.question}</p>
            <div style="display:flex; flex-direction:column; gap:10px;">
                ${item.options.map((opt, oIdx) => `
                    <button class="option-btn listen-opt" data-val="${opt.replace(/"/g, '&quot;')}" style="
                        text-align:left; padding:12px 15px; width:100%; border:1px solid #ccc; 
                        border-radius:8px; background:#fff; cursor:pointer; font-size:0.95rem;
                    "><strong style="color:#1a73e8; margin-right:6px;">${String.fromCharCode(65 + oIdx)}.</strong>${opt}</button>
                `).join('')}
            </div>
            <div id="quiz-explanation" style="margin-top:20px;"></div>
        `;

        const optBtns = quizBox.querySelectorAll('.listen-opt');
        optBtns.forEach(btn => {
            btn.onclick = (e) => {
                optBtns.forEach(b => b.disabled = true);
                const selected = e.currentTarget.getAttribute('data-val');
                const explBox = quizBox.querySelector('#quiz-explanation');

                if (selected === item.answer) {
                    score += 10;
                    e.currentTarget.style.background = '#e6f4ea';
                    e.currentTarget.style.borderColor = '#34a853';
                    explBox.innerHTML = `
                        <div style="border-left:4px solid #34a853; background:#f4faf6; padding:14px; border-radius:8px; color:#137333;">
                            <strong>🎉 Correct Answer!</strong><br>${item.explanation}
                        </div>
                    `;
                } else {
                    e.currentTarget.style.background = '#fce8e6';
                    e.currentTarget.style.borderColor = '#ea4335';
                    explBox.innerHTML = `
                        <div style="border-left:4px solid #ea4335; background:#fdf5f5; padding:14px; border-radius:8px; color:#c5221f;">
                            <strong>📌 Not quite right.</strong><br>Correct answer: <strong>${item.answer}</strong><br><small style="margin-top:4px; display:block;">${item.explanation}</small>
                        </div>
                    `;
                }

                nextBtn.style.display = 'block';
                if (currentRound >= quizItems.length - 1) {
                    nextBtn.innerText = "📊 Selesai & Rangkum Skor Akhir";
                } else {
                    nextBtn.innerText = "Soal Selanjutnya ➡️";
                }
            };
        });
    }

    nextBtn.onclick = () => {
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
        
        currentRound++;
        if (currentRound < quizItems.length) {
            loadQuestion(currentRound);
        } else {
            listeningZone.style.display = 'none';
            resultZone.style.display = 'block';

            if (window.updateGlobalScore) {
                window.updateGlobalScore('listening', score);
            }

            resultZone.innerHTML = `
                <div style="font-size:4rem; margin-bottom:10px;">🎓</div>
                <h3 style="margin:10px 0; color:var(--primary-color, #1a73e8);">Sesi Evaluasi Listening Selesai!</h3>
                <p style="font-size:1.1rem; margin-bottom:15px; color:#5f6368;">Materi Fokus: <strong>${currentThemeLabel}</strong></p>
                <div class="score-badge" style="display:inline-block; font-size:1.6rem; padding:12px 35px; margin-bottom:25px; background:#1a73e8; color:#fff; border-radius:30px; font-weight:bold;">
                    Nilai Anda: ${score} / 100
                </div>
                <br>
                <button id="btn-restart-listening" class="action-btn" style="width:100%; max-width:350px; padding:12px; border-radius:8px; background:#3c4043; color:white; border:none; cursor:pointer; font-weight:bold;">🔁 Ulangi Listening Hari Ini</button>
            `;

            container.querySelector('#btn-restart-listening').onclick = () => {
                resultZone.style.display = 'none';
                currentRound = 0;
                score = 0;
                listeningZone.style.display = 'block';
                loadQuestion(0);
            };
        }
    };
}
