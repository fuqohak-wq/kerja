import { getTodayKey, loadDailyLesson, saveDailyLesson, balanceQuizOptions, getSnapshot } from '../services/progressStore.js';

const GRAMMAR_LEVEL_PREF_KEY = 'inggrisku_grammar_level_v1';
const GRAMMAR_LEVEL_CACHE_PREFIX = 'inggrisku_daily_lesson_v1_';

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

function getLevelMeta(levelId) {
    return GRAMMAR_LEVELS.find((l) => l.id === levelId) || GRAMMAR_LEVELS[1];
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

    container.innerHTML = `
        <div class="welcome-section">
            <h2>⚙️ Intensive Grammar Academy</h2>
            <p>Pilih level sesuai kebutuhan: Dasar (A1–A2), Menengah (B1–B2), atau Lanjut (C1)</p>
        </div>

        <div class="reading-container" style="background:#fff; padding:25px; border-radius:12px; border:1px solid #dadce0; max-width:850px; margin:0 auto; box-shadow:0 2px 6px rgba(0,0,0,0.04);">
            <div style="margin-bottom:18px;">
                <p style="margin:0 0 10px 0; font-size:0.88rem; font-weight:600; color:#3c4043;">🎚️ Pilih Tingkat Kesulitan Grammar:</p>
                <div id="grammar-level-picker" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:10px;"></div>
            </div>
            <div id="grammar-content" style="text-align:center; padding:10px;">
                <p>⏳ Memuat materi grammar harian...</p>
            </div>
        </div>
    `;

    const pickerEl = container.querySelector('#grammar-level-picker');
    const grammarContent = container.querySelector('#grammar-content');
    let activeRequestId = 0;

    function renderLevelButtons() {
        pickerEl.innerHTML = GRAMMAR_LEVELS.map((lvl) => {
            const isActive = lvl.id === activeLevel;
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
                </button>
            `;
        }).join('');

        pickerEl.querySelectorAll('.grammar-level-btn').forEach((btn) => {
            btn.onclick = () => {
                const chosen = normalizeLevel(btn.getAttribute('data-level'));
                if (!chosen || chosen === activeLevel) return;
                activeLevel = chosen;
                persistGrammarLevelPref(activeLevel);
                renderLevelButtons();
                activeRequestId += 1;
                loadGrammarBatch(grammarContent, activeLevel, activeRequestId, () => activeRequestId);
            };
        });
    }

    renderLevelButtons();
    activeRequestId += 1;
    loadGrammarBatch(grammarContent, activeLevel, activeRequestId, () => activeRequestId);
}

async function loadGrammarBatch(grammarContent, levelId, requestId, getCurrentRequestId) {
    const today = getTodayKey();
    const meta = getLevelMeta(levelId);

    // 1. Try level-specific local cache first
    let localData = loadLevelCachedLesson(today, levelId);

    // 2. Fall back to shared daily slot ONLY if its stored level matches
    if (!localData) {
        const sharedData = await loadDailyLesson('grammar');
        if (requestId !== getCurrentRequestId()) return;
        const sharedLevel = sharedData ? normalizeLevel(sharedData.level) : '';
        if (sharedData && sharedData.topic && sharedLevel === levelId) {
            localData = sharedData;
            saveLevelCachedLesson(today, levelId, localData);
        }
    }

    if (!localData) {
        grammarContent.innerHTML = `<p style="color:${meta.color}; font-weight:bold;" id="grammar-status-text">🤖 Menyiapkan modul Grammar ${escapeHtml(meta.icon)} ${escapeHtml(meta.title)} (${escapeHtml(meta.cefr)})...</p>`;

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
                    body: JSON.stringify({ date: today, level: levelId })
                });

                const data = await res.json();
                if (requestId !== getCurrentRequestId()) return;

                if (!res.ok || !data.topic) {
                    throw new Error(data.error || 'Gagal mendapatkan materi dari AI');
                }

                localData = {
                    date: today,
                    level: normalizeLevel(data.level) || levelId,
                    levelLabel: data.levelLabel || `${meta.title} (${meta.cefr})`,
                    ...data
                };
                saveLevelCachedLesson(today, levelId, localData);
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
                        btnReload.onclick = () => loadGrammarBatch(grammarContent, levelId, requestId, getCurrentRequestId);
                    }
                    return;
                }
                await new Promise((r) => setTimeout(r, 1000));
                if (requestId !== getCurrentRequestId()) return;
            }
        }
    }

    if (requestId !== getCurrentRequestId() || !localData) return;

    // Sync active chosen level so Telegram stays aligned with Web
    saveDailyLesson('grammar', localData);

    const activeMeta = getLevelMeta(normalizeLevel(localData.level) || levelId);
    const levelLabel = localData.levelLabel || `${activeMeta.title} (${activeMeta.cefr})`;

    const examplesHtml = (localData.examples || []).map((ex) => {
        const en = typeof ex === 'string' ? ex : (ex?.en || '');
        const idText = typeof ex === 'object' && ex ? (ex.id || '') : '';
        return `
            <li style="margin-bottom:10px;">
                <strong style="color:#1a73e8;">"${escapeHtml(en)}"</strong>
                ${idText ? `<br><span style="color:#5f6368; font-size:0.9rem;">Arti: <em>${escapeHtml(idText)}</em></span>` : ''}
            </li>
        `;
    }).join('');

    const html = `
        <div style="text-align:left; margin-bottom:25px;">
            <div style="background:${activeMeta.bg}; color:${activeMeta.color}; font-size:0.8rem; font-weight:600; padding:7px 12px; border-radius:8px; margin-bottom:12px; border:1px solid ${activeMeta.border}; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;">
                <span>${activeMeta.icon} Level Aktif: <strong>${escapeHtml(levelLabel)}</strong></span>
                <span style="font-weight:500;">📅 ${escapeHtml(today)} · Tersinkron ke Telegram</span>
            </div>
            <div style="background:#e6f4ea; padding:15px 20px; border-radius:10px; border-left:5px solid ${activeMeta.border}; margin-bottom:20px;">
                <span style="font-weight:bold; color:${activeMeta.color}; font-size:0.82rem; text-transform:uppercase; letter-spacing:0.5px;">Fokus Utama Hari Ini · ${escapeHtml(activeMeta.title)} (${escapeHtml(activeMeta.cefr)})</span>
                <h3 style="margin:5px 0 0 0; color:#137333; font-size:1.3rem;">📖 ${escapeHtml(localData.topic)}</h3>
            </div>

            <div style="line-height:1.7; color:#202124; font-size:1rem; margin-bottom:20px;">
                <h4 style="color:#137333; margin-bottom:8px;">💡 Penjelasan Konsep:</h4>
                <p style="margin-top:0; background:#f8f9fa; padding:12px; border-radius:8px; border:1px solid #eee;">${escapeHtml(localData.explanation)}</p>
            </div>

            <div style="margin-bottom:20px;">
                <h4 style="color:#137333; margin-bottom:8px;">📌 Pola / Rumus Kalimat:</h4>
                <div style="background:#f4faf6; padding:12px 15px; border-radius:8px; border:1px dashed #34a853; font-family:monospace; font-size:1rem; color:#137333; font-weight:bold;">
                    ${escapeHtml(localData.formula || '-')}
                </div>
            </div>

            <div style="margin-bottom:20px;">
                <h4 style="color:#137333; margin-bottom:8px;">📝 Contoh Kalimat Praktis:</h4>
                <ul style="padding-left:20px; margin:0;">
                    ${examplesHtml}
                </ul>
            </div>

            ${localData.usageNotes ? `
                <div style="background:#fff8e1; border:1px solid #ffe082; padding:12px 15px; border-radius:8px; color:#8c6d00; font-size:0.9rem;">
                    <strong>⚠️ Catatan Penting:</strong> ${escapeHtml(localData.usageNotes)}
                </div>
            ` : ''}
        </div>
        <hr style="margin:25px 0; border:0; border-top:1px solid #dadce0;">
        <div id="quiz-area"></div>
    `;

    grammarContent.innerHTML = html;
    renderQuizSystem(
        balanceQuizOptions(localData.quizzes || [], `${today}:grammar:${activeMeta.id}`),
        'grammar',
        activeMeta,
        grammarContent.querySelector('#quiz-area')
    );
}

function renderQuizSystem(quizzes, scoreKey, levelMeta, container) {
    if (!quizzes || quizzes.length === 0) {
        container.innerHTML = `<p style="color:gray;">Soal kuis tidak tersedia.</p>`;
        return;
    }

    let currentIndex = 0;
    let correctCount = 0;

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
                container.innerHTML = `
                    <div style="text-align:center; padding:25px; background:#e6f4ea; border-radius:12px; color:#137333;">
                        <h3 style="margin:0 0 10px 0;">🎉 Evaluasi Grammar ${escapeHtml(levelMeta.title)} Selesai!</h3>
                        <p style="font-size:1.3rem; font-weight:bold; margin:5px 0;">Nilai Pemahaman: ${score} / 100</p>
                        <p style="font-size:0.85rem; color:#5f6368; margin:0;">Nilai ini telah otomatis diperbarui di Dashboard.</p>
                    </div>
                `;
            }
        };
    }
    showQuestion();
}
