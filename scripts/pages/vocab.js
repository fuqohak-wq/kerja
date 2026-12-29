import {
    getTodayKey,
    loadDailyLesson,
    saveDailyLesson,
    balanceQuizOptions,
    loadAllLearnedVocabFromFirestore
} from '../services/progressStore.js';

const SEEN_WORDS_KEY = 'inggrisku_seen_vocab';
const VOCAB_BANK_KEY = 'inggrisku_vocab_bank_v1';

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
            ? { word: raw.trim(), pronunciation: '', meaning: '', example: '', date: fallbackDate }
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
                example: String(obj.example || '').trim(),
                date: entryDate
            });
        } else {
            if (!prev.meaning && obj.meaning) prev.meaning = String(obj.meaning).trim();
            if (!prev.pronunciation && obj.pronunciation) prev.pronunciation = String(obj.pronunciation).trim();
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

    // Also pull all historical vocab lessons cached in localStorage on this device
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
            ? { word: raw.trim(), pronunciation: '', meaning: '', example: '', date: '' }
            : raw;
        const key = normWord(obj?.word);
        if (!key) continue;
        const prev = map.get(key);
        if (!prev) {
            map.set(key, {
                word: String(obj.word).trim(),
                pronunciation: String(obj.pronunciation || '').trim(),
                meaning: String(obj.meaning || '').trim(),
                example: String(obj.example || '').trim(),
                date: String(obj.date || '')
            });
        } else {
            if (!prev.meaning && obj.meaning) prev.meaning = String(obj.meaning).trim();
            if (!prev.pronunciation && obj.pronunciation) prev.pronunciation = String(obj.pronunciation).trim();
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
    // 1. Merge ALL past vocab batches saved in Firestore across HP, Tablet, Laptop
    try {
        const fsWords = await loadAllLearnedVocabFromFirestore();
        if (fsWords.length > 0) {
            merged = saveLocalVocabBank([...merged, ...fsWords]);
        }
    } catch {}

    // 2. Sync bidirectionally with server/Telegram permanent vocab archive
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
    container.innerHTML = `
        <div class="welcome-section">
            <h2>📚 Daily Vocabulary Challenge</h2>
            <p>5 Kosakata Baru Setiap Hari (Anti-Ulang) &amp; Evaluasi Mingguan</p>
        </div>

        <div style="max-width:800px; margin:0 auto 14px auto; display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
            <button id="tab-vocab-daily" type="button" style="padding:9px 18px; border-radius:999px; border:1px solid #1a73e8; background:#1a73e8; color:#fff; font-weight:700; cursor:pointer; font-size:0.9rem;">📘 Kosakata Harian</button>
            <button id="tab-vocab-weekly" type="button" style="padding:9px 18px; border-radius:999px; border:1px solid #dadce0; background:#fff; color:#3c4043; font-weight:700; cursor:pointer; font-size:0.9rem;">🗓️ Evaluasi Mingguan</button>
        </div>

        <div class="reading-container" style="background:#fff; padding:20px; border-radius:12px; border:1px solid #dadce0; max-width:800px; margin:0 auto;">
            <div id="vocab-content" style="text-align:center; padding:20px;">
                <p>⏳ Memuat materi kosakata...</p>
            </div>
        </div>
    `;

    const vocabContent = container.querySelector('#vocab-content');
    const dailyBtn = container.querySelector('#tab-vocab-daily');
    const weeklyBtn = container.querySelector('#tab-vocab-weekly');

    const setActiveTab = (tab) => {
        const isDaily = tab === 'daily';
        dailyBtn.style.background = isDaily ? '#1a73e8' : '#fff';
        dailyBtn.style.color = isDaily ? '#fff' : '#3c4043';
        dailyBtn.style.borderColor = isDaily ? '#1a73e8' : '#dadce0';
        weeklyBtn.style.background = !isDaily ? '#137333' : '#fff';
        weeklyBtn.style.color = !isDaily ? '#fff' : '#3c4043';
        weeklyBtn.style.borderColor = !isDaily ? '#137333' : '#dadce0';
    };

    dailyBtn.onclick = () => {
        setActiveTab('daily');
        loadVocabBatch(vocabContent);
    };
    weeklyBtn.onclick = () => {
        setActiveTab('weekly');
        loadWeeklyReviewPanel(vocabContent);
    };

    loadVocabBatch(vocabContent);
}

async function loadVocabBatch(vocabContent) {
    const today = getTodayKey();
    vocabContent.innerHTML = `<p style="color:#1a73e8; font-weight:bold;">⏳ Menyinkronkan bank kosakata anti-ulang...</p>`;

    // Sync historical words FIRST so AI & fallback strictly avoid every past word
    let bank = await syncFullVocabBank(today);
    let localBatch = await loadDailyLesson('vocab');
    if (localBatch && (!localBatch.words || localBatch.words.length < 5)) {
        localBatch = null;
    }

    if (!localBatch) {
        vocabContent.innerHTML = `<p style="color:#1a73e8; font-weight:bold;" id="vocab-status-text">🤖 Mengunduh 5 kosakata BARU (belum pernah diajarkan) dari AI...</p>`;

        const excludeNames = bank.map((w) => w.word.toLowerCase());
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
                        exclude: excludeNames,
                        knownWords: bank,
                        date: today
                    })
                });

                const data = await res.json();

                if (!res.ok || !data.words || data.words.length === 0) {
                    throw new Error(data.error || 'Gagal mendapatkan data dari AI');
                }

                localBatch = {
                    date: today,
                    words: data.words.slice(0, 5),
                    quizzes: Array.isArray(data.quizzes) ? data.quizzes : []
                };
                await saveDailyLesson('vocab', localBatch);
                bank = saveLocalVocabBank([
                    ...bank,
                    ...localBatch.words.map((w) => ({ ...w, date: today }))
                ]);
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
                    if (btnReload) btnReload.onclick = () => loadVocabBatch(vocabContent);
                    return;
                }
                await new Promise((r) => setTimeout(r, 1000));
            }
        }
    } else {
        // Ensure today's cached words are also stored in the permanent bank
        bank = saveLocalVocabBank([
            ...bank,
            ...localBatch.words.map((w) => ({ ...w, date: w.date || today }))
        ]);
    }

    const displayWords = localBatch.words;
    const displayQuizzes = balanceQuizOptions(localBatch.quizzes || [], `${today}:vocab`);

    let html = `<div style="text-align:left; margin-bottom:20px;">`;
    html += `<div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:space-between; background:#e8f0fe; color:#185abc; font-size:0.8rem; font-weight:600; padding:8px 12px; border-radius:8px; margin-bottom:12px;">
        <span>🔒 Materi hari ini (${escapeHtml(today)}) terkunci sama di semua perangkat &amp; Telegram.</span>
        <span style="background:#fff; color:#137333; padding:3px 9px; border-radius:999px; border:1px solid #ceead6;">🧠 Anti-Ulang: ${bank.length} kata tersimpan</span>
    </div>`;
    html += `<h3 style="color:#1a73e8; margin-top:0;">🌟 5 Kosakata Baru Hari Ini</h3><ol style="padding-left:20px; line-height:1.8;">`;

    displayWords.forEach((w) => {
        const pronText = w.pronunciation ? ` <span style="color:#5f6368; font-style:italic; font-weight:normal; font-size:0.9rem;">(${escapeHtml(w.pronunciation)})</span>` : '';
        html += `<li style="margin-bottom:12px;">
            <strong style="color:#1a73e8; font-size:1.05rem;">${escapeHtml(w.word)}</strong>${pronText}: ${escapeHtml(w.meaning)}
            <br><small style="color:#5f6368;">Contoh: <em>"${escapeHtml(w.example)}"</em></small>
        </li>`;
    });

    html += `</ol></div><hr style="margin:20px 0; border:0; border-top:1px solid #eee;"><div id="quiz-area"></div>`;

    vocabContent.innerHTML = html;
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
                    Khusus di menu ini, AI akan <strong>menguji kembali kosakata yang pernah diberikan</strong> untuk menyegarkan ingatan Anda tanpa mengganggu materi harian baru.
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
        area.innerHTML = `<p style="text-align:center; color:#137333; font-weight:bold; padding:16px;">🤖 AI sedang menyusun 20 soal evaluasi penyegaran dari kosakata yang pernah dipelajari...</p>`;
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

        let badgeColor = '#1a73e8';
        let badgeLabel = '💡 Latihan Soal';
        if (q.type === 'fill-in-blank') {
            badgeColor = '#e37400';
            badgeLabel = '✍️ Bagian Rumpang';
        } else if (q.type === 'definition') {
            badgeColor = '#137333';
            badgeLabel = '🧩 Cocokkan Definisi';
        }
        if (isWeeklyReview) {
            badgeLabel = `🗓️ ${badgeLabel}`;
        }

        container.innerHTML = `
            <div style="text-align:left; background:#f8f9fa; padding:18px; border-radius:12px; border:1px solid #e0e0e0;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px;">
                    <span style="font-size:0.85rem; color:${isWeeklyReview ? '#137333' : '#1a73e8'}; font-weight:bold;">🎯 Soal ${currentIndex + 1} dari ${quizzes.length}</span>
                    <span style="background:${badgeColor}; color:#fff; font-size:0.75rem; padding:3px 8px; border-radius:12px; font-weight:bold;">${badgeLabel}</span>
                </div>
                <p style="margin:0 0 15px 0; font-weight:bold; font-size:1.05rem; color:#202124; line-height:1.5;">${escapeHtml(q.question)}</p>

                <div style="display:flex; flex-direction:column; gap:8px;">
                    ${q.options.map((o, oIdx) => `<button class="opt-btn" data-val="${escapeHtml(o)}" style="text-align:left; padding:11px 14px; background:#fff; border:1px solid #ccc; border-radius:8px; cursor:pointer; font-size:0.95rem; font-weight:500;"><strong style="color:#1a73e8; margin-right:6px;">${String.fromCharCode(65 + oIdx)}.</strong>${escapeHtml(o)}</button>`).join('')}
                </div>

                <div id="expl-box" style="margin-top:12px;"></div>
                <button id="btn-next-q" style="display:none; margin-top:15px; background:${isWeeklyReview ? '#137333' : '#1a73e8'}; color:white; border:none; padding:10px 22px; border-radius:6px; cursor:pointer; float:right; font-weight:bold;">Soal Berikutnya ➡️</button>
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
                        <p style="font-size:0.85rem; color:#5f6368; margin:0;">
                            ${isWeeklyReview
                                ? 'Sesi penyegaran selesai! Nilai Daily Vocab hari ini tetap aman, dan besok Anda tetap mendapat 5 kosakata BARU.'
                                : 'Nilai ini telah otomatis diperbarui di Dashboard.'}
                        </p>
                    </div>
                `;
            }
        };
    }
    showQuestion();
}
