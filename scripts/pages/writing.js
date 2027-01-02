import { getTodayKey } from '../services/progressStore.js';
import {
  getActiveLang,
  getActiveDialect,
  getDialectMeta,
  getActiveLangLabel,
  getLangStorageSuffix,
  isRtlLang,
  speakTextSmart
} from '../config/langConfig.js';

const STORAGE_KEY = 'inggrisku_writing_mastery_v1';
const UNLOCK_THRESHOLD = 90;

const WRITING_STAGES = [
  {
    level: 1,
    title: 'Morning Warm-up',
    category: 'Harian',
    prompt: 'Describe your typical morning routine before starting your main activities of the day.',
    hint: 'Ceritakan rutinitas pagi Anda secara runtut dalam 3–5 kalimat sederhana yang mengalir.',
    minWords: 25,
    keywords: ['usually', 'morning'],
    starter: 'Every morning, I usually start my day by...'
  },
  {
    level: 2,
    title: 'Memorable Teaching Moment',
    category: 'Kampus',
    prompt: 'Tell a short story about a memorable moment with your students that made you feel proud or inspired.',
    hint: 'Gunakan past tense (was, felt, asked) untuk menceritakan kejadian yang berkesan.',
    minWords: 35,
    keywords: ['students', 'inspired'],
    starter: 'One of my most memorable moments in class happened when...'
  },
  {
    level: 3,
    title: 'Inviting a Guest Speaker',
    category: 'Email Formal',
    prompt: 'Write a polite short email inviting a colleague to join your class or seminar as a guest speaker next month.',
    hint: 'Sertakan sapaan sopan, tujuan undangan, dan ajakan menyesuaikan jadwal.',
    minWords: 40,
    keywords: ['pleased', 'schedule'],
    starter: 'Dear Dr. [Name], I hope this email finds you well. We would be pleased to...'
  },
  {
    level: 4,
    title: 'Technology in Class',
    category: 'Opini',
    prompt: 'Do digital tools and AI make university students better learners, or do they reduce deep thinking? Share your view.',
    hint: 'Sampaikan sisi positif sekaligus satu tantangan menggunakan kata penghubung yang rapi.',
    minWords: 45,
    keywords: ['however', 'learning'],
    starter: 'Digital tools have changed modern classrooms rapidly. However, ...'
  },
  {
    level: 5,
    title: 'A Place of Peace',
    category: 'Refleksi',
    prompt: 'Describe a favorite place—at home, in nature, or in your hometown—that helps you think clearly and feel calm.',
    hint: 'Bangun suasana dengan kata sifat yang hidup agar pembaca bisa membayangkannya.',
    minWords: 40,
    keywords: ['peaceful', 'remind'],
    starter: 'Whenever I need to clear my mind, I love spending time in...'
  },
  {
    level: 6,
    title: 'Tough Student Question',
    category: 'Akademik',
    prompt: 'Explain how you respond when a student respectfully challenges your opinion during a classroom discussion.',
    hint: 'Jelaskan sikap terbuka Anda dan bagaimana Anda mengajak mahasiswa berpikir berbasis bukti.',
    minWords: 45,
    keywords: ['perspective', 'evidence'],
    starter: 'When a student offers a different perspective in class, I try to...'
  },
  {
    level: 7,
    title: 'Legacy of Scholars',
    category: 'Peradaban',
    prompt: 'Reflect on one lesson modern educators can learn from classical Islamic or world scholars.',
    hint: 'Hubungkan semangat mencari ilmu masa lalu dengan tantangan pendidikan saat ini.',
    minWords: 50,
    keywords: ['knowledge', 'legacy'],
    starter: 'Classical scholars left a remarkable legacy for modern education...'
  },
  {
    level: 8,
    title: 'Work & Family Balance',
    category: 'Kehidupan',
    prompt: 'How do you balance teaching, research deadlines, and quality time with family?',
    hint: 'Ceritakan strategi praktis Anda dalam menentukan prioritas harian.',
    minWords: 50,
    keywords: ['priority', 'balance'],
    starter: 'Finding a healthy balance between academic duties and family life requires...'
  },
  {
    level: 9,
    title: 'Why Reading Still Matters',
    category: 'Persuasif',
    prompt: 'Write a persuasive paragraph encouraging young people to read full books instead of relying only on short videos.',
    hint: 'Gunakan argumen kuat dan akhiri dengan kesimpulan yang mengajak.',
    minWords: 55,
    keywords: ['therefore', 'critical'],
    starter: 'Short videos are convenient, yet they rarely replace deep reading. Therefore, ...'
  },
  {
    level: 10,
    title: 'Seminar Key Insight',
    category: 'Seminar',
    prompt: 'Summarize an important idea from a seminar, workshop, or article you recently read and explain why it matters.',
    hint: 'Tulis seperti catatan profesional singkat yang mudah dipahami rekan dosen.',
    minWords: 55,
    keywords: ['emphasize', 'approach'],
    starter: 'During a recent academic discussion, the speaker chose to emphasize...'
  },
  {
    level: 11,
    title: 'Global Collaboration Proposal',
    category: 'Internasional',
    prompt: 'Draft a concise message proposing a joint research project or article with an international university partner.',
    hint: 'Gunakan nada profesional, kolaboratif, dan optimis.',
    minWords: 60,
    keywords: ['opportunity', 'contribute'],
    starter: 'I am writing to explore an exciting opportunity for our departments to...'
  },
  {
    level: 12,
    title: 'Vision for Higher Education',
    category: 'Mastery',
    prompt: 'Describe your personal vision for meaningful higher education ten years from now.',
    hint: 'Gabungkan kejelasan argumen, variasi kalimat, dan kosakata akademik yang matang.',
    minWords: 70,
    keywords: ['transform', 'sustainable'],
    starter: 'Over the next decade, universities have a vital chance to transform...'
  }
];

const FREE_TOPICS = [
  { title: 'Favorite Weekend Habit', prompt: 'Describe your ideal weekend morning and why it energizes you.', hint: 'Tulis santai dan alami tentang kebiasaan akhir pekan terbaik Anda.', minWords: 30, keywords: ['relax', 'energy'] },
  { title: 'Advice for First-Year Students', prompt: 'What is the most valuable advice you would give to new university students?', hint: 'Sampaikan 1–2 nasihat hangat dan praktis.', minWords: 35, keywords: ['advice', 'consistent'] },
  { title: 'A Meal With Great Memories', prompt: 'Write about a traditional Indonesian dish that brings back warm family memories.', hint: 'Jelaskan rasa, suasana, dan kenangan di baliknya.', minWords: 30, keywords: ['flavor', 'family'] },
  { title: 'Small Habits, Big Change', prompt: 'Explain one small daily habit that has improved your productivity or English skills.', hint: 'Berikan contoh nyata bagaimana kebiasaan kecil berdampak besar.', minWords: 35, keywords: ['habit', 'improve'] },
  { title: 'If I Could Visit One Library', prompt: 'If you could visit any famous library or university in the world, which would you choose and why?', hint: 'Gunakan struktur "I would love to visit..." untuk berandai-andai.', minWords: 35, keywords: ['visit', 'curious'] },
  { title: 'Kindness in Everyday Life', prompt: 'Share a simple act of kindness you witnessed or received recently.', hint: 'Cerita pendek yang tulus sangat cocok melatih alur narasi.', minWords: 30, keywords: ['kindness', 'moment'] }
];

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function countWords(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

function keywordMatched(text, keyword) {
  const escaped = String(keyword || '').toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!escaped) return false;
  return new RegExp(`\\b${escaped}\\w*`, 'i').test(String(text || '').toLowerCase());
}

function getMasteryStorageKey() {
  return `${STORAGE_KEY}${getLangStorageSuffix()}`;
}

function countChars(text) {
  return String(text || '').replace(/\s+/g, '').length;
}

function countUnits(text, lang) {
  if (lang === 'zh') return countChars(text);
  return countWords(text);
}

function loadMastery() {
  try {
    const raw = localStorage.getItem(getMasteryStorageKey());
    if (!raw) {
      return { bestScores: {}, translationCount: 0, challengeCount: 0, recentTranslations: [], recentChallenges: [] };
    }
    const parsed = JSON.parse(raw);
    return {
      bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
      translationCount: Number(parsed.translationCount || 0) || 0,
      challengeCount: Number(parsed.challengeCount || 0) || 0,
      recentTranslations: Array.isArray(parsed.recentTranslations) ? parsed.recentTranslations.slice(-10) : [],
      recentChallenges: Array.isArray(parsed.recentChallenges) ? parsed.recentChallenges.slice(-10) : []
    };
  } catch {
    return { bestScores: {}, translationCount: 0, challengeCount: 0, recentTranslations: [], recentChallenges: [] };
  }
}

function saveMastery(state) {
  try {
    localStorage.setItem(getMasteryStorageKey(), JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function isStageUnlocked(level, bestScores) {
  if (level <= 1) return true;
  const prevBest = Number(bestScores?.[level - 1] || 0);
  return prevBest >= UNLOCK_THRESHOLD;
}

function getUnlockedCount(bestScores) {
  let count = 0;
  for (const stage of WRITING_STAGES) {
    if (isStageUnlocked(stage.level, bestScores)) count++;
  }
  return count;
}

function speakTargetLang(text) {
  if (!text) return;
  speakTextSmart(String(text), {
    lang: getActiveLang(),
    dialect: getActiveDialect()
  }).catch(() => {});
}

function scoreColor(score) {
  if (score >= 90) return { bg: '#137333', soft: '#e6f4ea', text: '#137333', label: 'Mastery! 🏆' };
  if (score >= 80) return { bg: '#1a73e8', soft: '#e8f0fe', text: '#185abc', label: 'Bagus Sekali! 👏' };
  if (score >= 65) return { bg: '#b06000', soft: '#fef7e0', text: '#b06000', label: 'Cukup Baik 💪' };
  return { bg: '#c5221f', soft: '#fce8e6', text: '#c5221f', label: 'Ayo Perbaiki 🌱' };
}

function notifyScore(score) {
  if (typeof window.updateGlobalScore === 'function') {
    window.updateGlobalScore('writing', score);
  }
}

export function renderWriting(container) {
  const activeLang = getActiveLang();
  const activeDialect = getActiveDialect();
  const dialectMeta = getDialectMeta(activeDialect);
  const activeLangLabel = getActiveLangLabel(activeLang, activeDialect);
  const isRtl = isRtlLang(activeLang);
  const targetName = activeLang === 'zh' ? 'Mandarin (中文)' : activeLang === 'ar' ? `Arab Suqiyyah (${dialectMeta.label})` : 'Inggris';
  const targetShort = activeLang === 'zh' ? '中文' : activeLang === 'ar' ? 'عربي' : 'EN';
  const targetFlag = activeLang === 'zh' ? '🇨🇳' : activeLang === 'ar' ? dialectMeta.flag : '🇬🇧';
  const unitLabel = activeLang === 'zh' ? 'karakter' : 'kata';

  const mastery = loadMastery();
  let activeTab = 'levels'; // 'levels' | 'translate' | 'challenge'
  let noticeMsg = '';
  let noticeTone = 'info';

  // Mode 1 state
  let selectedLevel = (() => {
    // Open the highest unlocked stage that isn't mastered yet, or level 1
    for (const s of WRITING_STAGES) {
      if (isStageUnlocked(s.level, mastery.bestScores) && Number(mastery.bestScores[s.level] || 0) < UNLOCK_THRESHOLD) {
        return s.level;
      }
    }
    return 1;
  })();
  let freeTopicActive = null; // when using "Tema Acak Bebas"
  let essayDraft = '';
  let essayLoading = false;
  let essayResult = null;
  let essayUnlockedNext = null;

  // Mode 2 state
  let transDirection = 'id_to_en';
  let transDifficulty = 'medium';
  let transCurrent = null;
  let transLoadingItem = false;
  let transDraft = '';
  let transGrading = false;
  let transResult = null;

  // Mode 3 state
  let chalDifficulty = 'medium';
  let chalCurrent = null;
  let chalLoadingItem = false;
  let chalDraft = '';
  let chalGrading = false;
  let chalResult = null;

  function setNotice(msg, tone = 'info') {
    noticeMsg = msg;
    noticeTone = tone;
    renderNoticeOnly();
  }

  function renderNoticeOnly() {
    const el = container.querySelector('#writing-notice');
    if (!el) return;
    if (!noticeMsg) {
      el.style.display = 'none';
      el.innerHTML = '';
      return;
    }
    const colors = {
      warn: { bg: '#fef7e0', border: '#f9ab00', color: '#8a4f00' },
      ok: { bg: '#e6f4ea', border: '#34a853', color: '#137333' },
      error: { bg: '#fce8e6', border: '#d93025', color: '#b31412' },
      info: { bg: '#e8f0fe', border: '#1a73e8', color: '#185abc' }
    }[noticeTone] || { bg: '#e8f0fe', border: '#1a73e8', color: '#185abc' };
    el.style.display = 'block';
    el.style.background = colors.bg;
    el.style.borderLeft = `4px solid ${colors.border}`;
    el.style.color = colors.color;
    el.innerHTML = escapeHtml(noticeMsg);
  }

  function renderLiveWordAndKeywordBar(prefix, text, minWords, keywords) {
    const wcEl = container.querySelector(`#${prefix}-word-count`);
    const kwWrap = container.querySelector(`#${prefix}-keyword-chips`);
    const units = countUnits(text, activeLang);
    if (wcEl) {
      const done = minWords > 0 && units >= minWords;
      wcEl.textContent = minWords > 0 ? `${units} / ${minWords} ${unitLabel} ${done ? '✓' : ''}` : `${units} ${unitLabel}`;
      wcEl.style.color = done ? '#137333' : '#5f6368';
      wcEl.style.fontWeight = done ? '700' : '600';
    }
    if (kwWrap && Array.isArray(keywords)) {
      kwWrap.innerHTML = keywords
        .map((kw) => {
          const hit = activeLang === 'en'
            ? keywordMatched(text, kw)
            : String(text || '').toLowerCase().includes(String(kw || '').toLowerCase());
          return `<span style="display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:999px;font-size:0.78rem;font-weight:600;border:1px solid ${hit ? '#34a853' : '#dadce0'};background:${hit ? '#e6f4ea' : '#f8f9fa'};color:${hit ? '#137333' : '#3c4043'};">${hit ? '✅' : '○'} ${escapeHtml(kw)}</span>`;
        })
        .join('');
    }
  }

  async function fetchTranslationItem() {
    transLoadingItem = true;
    transResult = null;
    transDraft = '';
    noticeMsg = '';
    renderView();
    try {
      const res = await fetch('/api/writing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'generate_translation',
          direction: transDirection,
          difficulty: transDifficulty,
          exclude: mastery.recentTranslations,
          lang: activeLang,
          dialect: activeDialect
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuat kalimat terjemahan.');
      transCurrent = data;
      if (data.sourceText) {
        mastery.recentTranslations = [...mastery.recentTranslations.slice(-9), data.sourceText];
        saveMastery(mastery);
      }
    } catch (err) {
      setNotice('Gagal memuat kalimat baru: ' + err.message, 'error');
    } finally {
      transLoadingItem = false;
      renderView();
    }
  }

  async function fetchChallengeItem() {
    chalLoadingItem = true;
    chalResult = null;
    chalDraft = '';
    noticeMsg = '';
    renderView();
    try {
      const res = await fetch('/api/writing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'generate_challenge',
          difficulty: chalDifficulty,
          exclude: mastery.recentChallenges,
          lang: activeLang,
          dialect: activeDialect
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuat tantangan menulis.');
      chalCurrent = data;
      if (data.title) {
        mastery.recentChallenges = [...mastery.recentChallenges.slice(-9), data.title];
        saveMastery(mastery);
      }
    } catch (err) {
      setNotice('Gagal memuat tantangan baru: ' + err.message, 'error');
    } finally {
      chalLoadingItem = false;
      renderView();
    }
  }

  async function submitEssayEvaluation(targetMode) {
    // targetMode: 'levels' or 'challenge'
    const isChallenge = targetMode === 'challenge';
    const text = (isChallenge ? chalDraft : essayDraft).trim();
    const minRequired = activeLang === 'zh' ? 4 : 4;
    if (countUnits(text, activeLang) < minRequired) {
      setNotice(`Tulisan masih terlalu pendek. Tulis minimal ${minRequired} ${unitLabel} bahasa ${targetName} dulu ya.`, 'warn');
      return;
    }
    noticeMsg = '';

    const stage = !isChallenge && !freeTopicActive
      ? WRITING_STAGES.find((s) => s.level === selectedLevel) || WRITING_STAGES[0]
      : null;

    const payload = isChallenge
      ? {
          mode: 'evaluate_essay',
          text,
          prompt: chalCurrent?.scenario ? `${chalCurrent.title}: ${chalCurrent.scenario} — ${chalCurrent.instruction}` : 'Creative Challenge',
          stageTitle: chalCurrent?.title || 'Tantangan Menulis',
          challengeGoal: chalCurrent?.instruction || '',
          requiredKeywords: chalCurrent?.requiredKeywords || [],
          minWords: Number(chalCurrent?.targetWords || 35),
          tone: chalCurrent?.tone || ''
        }
      : freeTopicActive
      ? {
          mode: 'evaluate_essay',
          text,
          prompt: freeTopicActive.prompt,
          stageTitle: `Tema Acak: ${freeTopicActive.title}`,
          requiredKeywords: freeTopicActive.keywords || [],
          minWords: freeTopicActive.minWords || 30
        }
      : {
          mode: 'evaluate_essay',
          text,
          prompt: stage.prompt,
          stageTitle: `Level ${stage.level}: ${stage.title}`,
          requiredKeywords: stage.keywords,
          minWords: stage.minWords
        };

    if (isChallenge) {
      chalGrading = true;
      chalResult = null;
    } else {
      essayLoading = true;
      essayResult = null;
      essayUnlockedNext = null;
    }
    renderView();

    try {
      const res = await fetch('/api/writing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, lang: activeLang, dialect: activeDialect })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memeriksa tulisan.');

      const score = Math.min(100, Math.max(0, Math.round(Number(data.score) || 0)));
      notifyScore(score);

      if (isChallenge) {
        chalResult = { ...data, score };
        mastery.challengeCount += 1;
        saveMastery(mastery);
      } else {
        essayResult = { ...data, score };
        if (stage) {
          const prevBest = Number(mastery.bestScores[stage.level] || 0);
          const wasNextLocked = stage.level < WRITING_STAGES.length && !isStageUnlocked(stage.level + 1, mastery.bestScores);
          if (score > prevBest) {
            mastery.bestScores[stage.level] = score;
            saveMastery(mastery);
          }
          if (wasNextLocked && score >= UNLOCK_THRESHOLD) {
            essayUnlockedNext = stage.level + 1;
          }
        }
      }
    } catch (err) {
      setNotice('Gagal terhubung ke penilai AI: ' + err.message, 'error');
    } finally {
      if (isChallenge) chalGrading = false;
      else essayLoading = false;
      renderView();
    }
  }

  async function submitTranslationEvaluation() {
    const userTranslation = transDraft.trim();
    if (!transCurrent || countUnits(userTranslation, (transCurrent.direction || transDirection) === 'en_to_id' ? 'en' : activeLang) < 2) {
      setNotice(`Tulis hasil terjemahan Anda terlebih dahulu (minimal 2 ${activeLang === 'zh' && (transCurrent?.direction || transDirection) === 'id_to_en' ? 'karakter' : 'kata'}).`, 'warn');
      return;
    }
    noticeMsg = '';
    transGrading = true;
    transResult = null;
    renderView();

    try {
      const res = await fetch('/api/writing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'evaluate_translation',
          direction: transCurrent.direction || transDirection,
          sourceText: transCurrent.sourceText,
          userTranslation,
          sampleAnswer: transCurrent.sampleAnswer || '',
          lang: activeLang,
          dialect: activeDialect
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menilai terjemahan.');
      const score = Math.min(100, Math.max(0, Math.round(Number(data.score) || 0)));
      transResult = { ...data, score };
      mastery.translationCount += 1;
      saveMastery(mastery);
      notifyScore(score);
    } catch (err) {
      setNotice('Gagal menilai terjemahan: ' + err.message, 'error');
    } finally {
      transGrading = false;
      renderView();
    }
  }

  function renderEssayResultCard(resData, { isStage = false, unlockedNext = null, retryId = 'btn-essay-retry' } = {}) {
    const palette = scoreColor(resData.score);
    const hits = Array.isArray(resData.keywordHits) ? resData.keywordHits : [];
    const speakText = resData.improvedVersion || '';

    return `
      <div style="margin-top:18px;background:#fff;border:1px solid #dadce0;border-radius:14px;padding:18px;text-align:left;">
        <div style="text-align:center;margin-bottom:14px;">
          <div style="display:inline-flex;align-items:center;gap:8px;padding:9px 22px;border-radius:999px;background:${palette.bg};color:#fff;font-size:1.15rem;font-weight:700;">
            ${resData.score} / 100 • ${palette.label}
          </div>
          ${resData.usedFallback ? `<div style="margin-top:6px;font-size:0.78rem;color:#8a4f00;">Evaluasi cepat otomatis (AI sedang padat). Coba kirim ulang nanti untuk analisis mendalam.</div>` : ''}
        </div>

        ${unlockedNext ? `
          <div style="margin-bottom:14px;padding:14px;border-radius:12px;background:#e6f4ea;border:2px solid #34a853;text-align:center;">
            <div style="font-size:1rem;font-weight:700;color:#137333;">🎉 Luar Biasa! Level ${unlockedNext} Resmi Terbuka!</div>
            <div style="font-size:0.86rem;color:#1e8e3e;margin:4px 0 10px;">Skor Anda menembus target ≥ ${UNLOCK_THRESHOLD}.</div>
            <button id="btn-go-next-level" data-next="${unlockedNext}" style="background:#137333;color:#fff;border:none;padding:9px 18px;border-radius:8px;font-weight:700;cursor:pointer;">
              ➡️ Lanjut ke Level ${unlockedNext}
            </button>
          </div>
        ` : isStage && resData.score < UNLOCK_THRESHOLD ? `
          <div style="margin-bottom:14px;padding:11px 14px;border-radius:10px;background:#fef7e0;border:1px solid #f9ab00;color:#8a4f00;font-size:0.88rem;text-align:center;">
            🎯 Kurang <strong>${UNLOCK_THRESHOLD - resData.score} poin</strong> lagi untuk membuka level berikutnya! Ikuti koreksi di bawah lalu coba revisi.
          </div>
        ` : ''}

        ${hits.length > 0 ? `
          <div style="margin-bottom:12px;padding:12px;border-radius:10px;background:#f8f9fa;border:1px solid #e0e0e0;">
            <div style="font-size:0.82rem;font-weight:700;color:#3c4043;margin-bottom:6px;">
              🎯 Status Misi & Kata Kunci ${resData.challengePassed ? '<span style="color:#137333;">(Tercapai!)</span>' : '<span style="color:#b06000;">(Perlu Dilengkapi)</span>'}
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
              ${hits.map((h) => `<span style="padding:3px 10px;border-radius:999px;font-size:0.78rem;font-weight:600;background:${h.hit ? '#e6f4ea' : '#fce8e6'};color:${h.hit ? '#137333' : '#b31412'};">${h.hit ? '✅' : '❌'} ${escapeHtml(h.keyword)}</span>`).join('')}
            </div>
            ${resData.challengeFeedback ? `<div style="font-size:0.86rem;color:#3c4043;line-height:1.5;">${escapeHtml(resData.challengeFeedback)}</div>` : ''}
          </div>
        ` : resData.challengeFeedback ? `
          <div style="margin-bottom:12px;padding:12px;border-radius:10px;background:#f8f9fa;border:1px solid #e0e0e0;font-size:0.88rem;color:#3c4043;">
            <strong>🎯 Evaluasi Misi:</strong> ${escapeHtml(resData.challengeFeedback)}
          </div>
        ` : ''}

        <div style="display:grid;gap:10px;">
          <div style="background:#f8f9fa;padding:12px 14px;border-radius:10px;border:1px solid #e8eaed;">
            <div style="font-weight:700;font-size:0.88rem;color:#1a73e8;margin-bottom:4px;">🔍 Koreksi Tata Bahasa (Grammar)</div>
            <div style="font-size:0.9rem;color:#202124;line-height:1.55;">${escapeHtml(resData.grammarCorrection || '')}</div>
          </div>
          <div style="background:#f8f9fa;padding:12px 14px;border-radius:10px;border:1px solid #e8eaed;">
            <div style="font-weight:700;font-size:0.88rem;color:#1a73e8;margin-bottom:4px;">📚 Kosakata (Vocabulary)</div>
            <div style="font-size:0.9rem;color:#202124;line-height:1.55;">${escapeHtml(resData.vocabCorrection || '')}</div>
          </div>
          <div style="background:#f8f9fa;padding:12px 14px;border-radius:10px;border:1px solid #e8eaed;">
            <div style="font-weight:700;font-size:0.88rem;color:#1a73e8;margin-bottom:4px;">💡 Gaya Alami (Natural Expression)</div>
            <div style="font-size:0.9rem;color:#202124;line-height:1.55;">${escapeHtml(resData.naturalExpression || '')}</div>
          </div>
          <div style="background:#f4faf6;padding:13px 14px;border-radius:10px;border-left:4px solid #34a853;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;">
              <div style="font-weight:700;font-size:0.88rem;color:#137333;">✨ Versi Lebih Alami (Native)</div>
              <button type="button" class="btn-speak-text" data-speak="${escapeHtml(speakText)}" style="background:#fff;border:1px solid #34a853;color:#137333;border-radius:8px;padding:4px 10px;font-size:0.78rem;font-weight:600;cursor:pointer;">🔊 Dengarkan</button>
            </div>
            <div class="${isRtl ? 'rtl-text' : ''}" style="font-style:italic;color:#137333;font-size:0.95rem;line-height:1.6;">"${escapeHtml(speakText)}"</div>
            ${resData.pronunciation ? `<div style="font-size:0.82rem;color:#475569;margin-top:4px;" dir="ltr">Pelafalan: <em>${escapeHtml(resData.pronunciation)}</em></div>` : ''}
          </div>
          ${resData.indonesianTranslation ? `
            <div style="background:#e8f0fe;padding:12px 14px;border-radius:10px;border-left:4px solid #1a73e8;">
              <div style="font-weight:700;font-size:0.88rem;color:#185abc;margin-bottom:4px;">🇮🇩 Arti dalam Bahasa Indonesia</div>
              <div style="color:#174ea6;font-size:0.9rem;line-height:1.55;">"${escapeHtml(resData.indonesianTranslation)}"</div>
            </div>
          ` : ''}
        </div>

        <button type="button" id="${retryId}" style="margin-top:14px;width:100%;padding:11px;background:#3c4043;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer;">
          🔁 Revisi &amp; Kirim Ulang
        </button>
      </div>
    `;
  }

  function renderLevelsTab() {
    const unlockedCount = getUnlockedCount(mastery.bestScores);
    const pct = Math.round((unlockedCount / WRITING_STAGES.length) * 100);
    const stage = WRITING_STAGES.find((s) => s.level === selectedLevel) || WRITING_STAGES[0];
    const activeData = freeTopicActive || stage;
    const activeBest = !freeTopicActive ? Number(mastery.bestScores[stage.level] || 0) : 0;

    return `
      <div style="background:#fff;border:1px solid #e0e0e0;border-radius:14px;padding:14px 16px;margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <div>
            <div style="font-weight:700;font-size:0.95rem;color:#202124;">🏆 Peta Tema Bertingkat (Syarat Buka ≥ ${UNLOCK_THRESHOLD})</div>
            <div style="font-size:0.8rem;color:#5f6368;">Raih skor minimal ${UNLOCK_THRESHOLD} di setiap level untuk membuka tema berikutnya.</div>
          </div>
          <button type="button" id="btn-free-topic" style="background:${freeTopicActive ? '#1a73e8' : '#f1f3f4'};color:${freeTopicActive ? '#fff' : '#202124'};border:none;padding:7px 12px;border-radius:999px;font-size:0.8rem;font-weight:600;cursor:pointer;">
            🎲 Tema Acak Bebas
          </button>
        </div>

        <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
          <div style="flex:1;height:8px;background:#e8eaed;border-radius:999px;overflow:hidden;">
            <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#1a73e8,#34a853);border-radius:999px;transition:width .3s;"></div>
          </div>
          <span style="font-size:0.8rem;font-weight:700;color:#137333;white-space:nowrap;">${unlockedCount}/${WRITING_STAGES.length} Terbuka</span>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;">
          ${WRITING_STAGES.map((s) => {
            const unlocked = isStageUnlocked(s.level, mastery.bestScores);
            const best = Number(mastery.bestScores[s.level] || 0);
            const mastered = best >= UNLOCK_THRESHOLD;
            const isSelected = !freeTopicActive && selectedLevel === s.level;
            const border = isSelected ? '2px solid #1a73e8' : mastered ? '1px solid #34a853' : '1px solid #dadce0';
            const bg = !unlocked ? '#f1f3f4' : mastered ? '#f4faf6' : isSelected ? '#e8f0fe' : '#fff';
            return `
              <button type="button" class="stage-card-btn" data-level="${s.level}" data-unlocked="${unlocked ? '1' : '0'}"
                style="text-align:left;padding:9px 10px;border-radius:10px;border:${border};background:${bg};cursor:pointer;opacity:${unlocked ? '1' : '0.72'};transition:transform .12s;">
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.75rem;font-weight:700;color:${!unlocked ? '#5f6368' : mastered ? '#137333' : '#1a73e8'};">
                  <span>Lvl ${s.level}</span>
                  <span>${mastered ? '✅' : unlocked ? '🔓' : '🔒'}</span>
                </div>
                <div style="font-size:0.8rem;font-weight:600;color:#202124;margin-top:2px;line-height:1.25;">${escapeHtml(s.title)}</div>
                <div style="font-size:0.71rem;color:#5f6368;margin-top:3px;">
                  ${!unlocked ? `Butuh Lvl ${s.level - 1} ≥ ${UNLOCK_THRESHOLD}` : best > 0 ? `Terbaik: ${best}/100` : s.category}
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div style="background:#f4faf6;border-left:5px solid ${freeTopicActive ? '#1a73e8' : '#34a853'};border-radius:12px;padding:15px;margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:5px;">
          <small style="color:${freeTopicActive ? '#185abc' : '#137333'};font-weight:700;">
            ${freeTopicActive ? `🎲 TEMA ACAK BEBAS • ${escapeHtml(freeTopicActive.title)}` : `LEVEL ${stage.level} • ${escapeHtml(stage.category.toUpperCase())} ${activeBest > 0 ? `(Terbaik: ${activeBest}/100)` : ''}`}
          </small>
          ${freeTopicActive ? `<button type="button" id="btn-roll-free-topic" style="background:#fff;border:1px solid #1a73e8;color:#1a73e8;border-radius:999px;padding:3px 10px;font-size:0.75rem;font-weight:600;cursor:pointer;">Ganti Acak</button>` : ''}
        </div>
        <div style="font-size:1.03rem;font-weight:700;color:#202124;line-height:1.45;">"${escapeHtml(activeData.prompt)}"</div>
        <div style="font-size:0.85rem;color:#3c4043;margin-top:6px;">${escapeHtml(activeData.hint || '')}</div>
        ${activeData.starter ? `
          <details style="margin-top:8px;">
            <summary style="font-size:0.82rem;color:#185abc;font-weight:600;cursor:pointer;">💡 Lihat ide kalimat pembuka</summary>
            <div style="margin-top:5px;font-style:italic;font-size:0.86rem;color:#174ea6;background:#e8f0fe;padding:8px 10px;border-radius:8px;">"${escapeHtml(activeData.starter)}"</div>
          </details>
        ` : ''}
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
        <div id="essay-keyword-chips" style="display:flex;flex-wrap:wrap;gap:6px;"></div>
        <span id="essay-word-count" style="font-size:0.82rem;color:#5f6368;font-weight:600;">0 / ${activeData.minWords || 25} ${unitLabel}</span>
      </div>

      <textarea id="essay-input" ${isRtl ? 'dir="rtl"' : ''} ${essayLoading ? 'disabled' : ''} placeholder="Tulis paragraf bahasa ${escapeHtml(targetName)} Anda di sini..." style="width:100%;min-height:155px;padding:13px;border-radius:12px;border:1.5px solid #dadce0;font-size:0.98rem;font-family:inherit;line-height:1.55;box-sizing:border-box;margin-bottom:12px;resize:vertical;${isRtl ? 'text-align:right;' : ''}">${escapeHtml(essayDraft)}</textarea>

      <button type="button" id="btn-submit-essay" ${essayLoading ? 'disabled' : ''} style="width:100%;padding:13px;background:#1a73e8;color:#fff;border:none;border-radius:10px;font-size:0.98rem;font-weight:700;cursor:pointer;opacity:${essayLoading ? '0.7' : '1'};">
        ${essayLoading ? '⏳ AI sedang mengoreksi tulisan Anda...' : 'Kirim & Nilai dengan AI 🚀'}
      </button>

      ${essayLoading ? `
        <div style="text-align:center;padding:20px;color:#1a73e8;font-size:0.9rem;font-weight:600;">
          Memeriksa grammar, kosakata, alur kalimat, dan syarat level...
        </div>
      ` : ''}

      ${essayResult ? renderEssayResultCard(essayResult, { isStage: !freeTopicActive, unlockedNext: essayUnlockedNext, retryId: 'btn-essay-retry' }) : ''}
    `;
  }

  function renderTranslateTab() {
    const dirBtns = [
      { id: 'id_to_en', label: `🇮🇩 → ${targetFlag} Indonesia ke ${targetName}` },
      { id: 'en_to_id', label: `${targetFlag} → 🇮🇩 ${targetName} ke Indonesia` }
    ];
    const diffs = [
      { id: 'easy', label: 'Dasar' },
      { id: 'medium', label: 'Menengah' },
      { id: 'hard', label: 'Akademik' }
    ];
    const isSourceEn = (transCurrent?.direction || transDirection) === 'en_to_id';
    const pal = transResult ? scoreColor(transResult.score) : null;

    return `
      <div style="background:#fff;border:1px solid #e0e0e0;border-radius:14px;padding:14px;margin-bottom:14px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
          ${dirBtns.map((b) => `
            <button type="button" class="trans-dir-btn" data-dir="${b.id}"
              style="padding:9px 10px;border-radius:10px;border:${transDirection === b.id ? '2px solid #1a73e8' : '1px solid #dadce0'};background:${transDirection === b.id ? '#e8f0fe' : '#fff'};color:${transDirection === b.id ? '#185abc' : '#3c4043'};font-weight:700;font-size:0.83rem;cursor:pointer;">
              ${b.label}
            </button>
          `).join('')}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div style="display:flex;gap:6px;">
            ${diffs.map((d) => `
              <button type="button" class="trans-diff-btn" data-diff="${d.id}"
                style="padding:5px 12px;border-radius:999px;border:1px solid ${transDifficulty === d.id ? '#1a73e8' : '#dadce0'};background:${transDifficulty === d.id ? '#1a73e8' : '#f8f9fa'};color:${transDifficulty === d.id ? '#fff' : '#3c4043'};font-size:0.78rem;font-weight:600;cursor:pointer;">
                ${d.label}
              </button>
            `).join('')}
          </div>
          <button type="button" id="btn-new-translation" ${transLoadingItem ? 'disabled' : ''}
            style="background:#f1f3f4;border:none;color:#202124;padding:6px 12px;border-radius:999px;font-size:0.8rem;font-weight:700;cursor:pointer;">
            🔄 Kalimat Baru
          </button>
        </div>
      </div>

      ${transLoadingItem || !transCurrent ? `
        <div style="background:#f8f9fa;border:1px dashed #dadce0;border-radius:14px;padding:30px;text-align:center;color:#1a73e8;font-weight:600;">
          ⏳ Menyiapkan kalimat latihan terjemahan segar untuk Anda...
        </div>
      ` : `
        <div style="background:#e8f0fe;border-left:5px solid #1a73e8;border-radius:12px;padding:15px;margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
            <small style="color:#185abc;font-weight:700;">
              ${isSourceEn ? `${targetFlag} TERJEMAHKAN KE BAHASA INDONESIA` : `🇮🇩 TERJEMAHKAN KE BAHASA ${escapeHtml(targetName.toUpperCase())}`} • ${escapeHtml(transCurrent.topic || 'Umum')}
            </small>
            ${isSourceEn ? `<button type="button" class="btn-speak-text" data-speak="${escapeHtml(transCurrent.sourceText)}" style="background:#fff;border:1px solid #1a73e8;color:#1a73e8;border-radius:8px;padding:3px 9px;font-size:0.76rem;font-weight:600;cursor:pointer;">🔊 Dengar</button>` : ''}
          </div>
          <div class="${isSourceEn && isRtl ? 'rtl-text' : ''}" style="font-size:1.08rem;font-weight:700;color:#174ea6;line-height:1.5;">"${escapeHtml(transCurrent.sourceText)}"</div>
          ${transCurrent.sourcePronunciation ? `<div style="font-size:0.82rem;color:#475569;margin-top:4px;font-style:italic;" dir="ltr">${escapeHtml(transCurrent.sourcePronunciation)}</div>` : ''}
          ${transCurrent.contextHint ? `<div style="font-size:0.83rem;color:#3c4043;margin-top:6px;">💡 ${escapeHtml(transCurrent.contextHint)}</div>` : ''}
          ${Array.isArray(transCurrent.keyVocab) && transCurrent.keyVocab.length > 0 ? `
            <details style="margin-top:8px;">
              <summary style="font-size:0.8rem;color:#185abc;font-weight:600;cursor:pointer;">🔑 Buka kosakata bantu (${transCurrent.keyVocab.length})</summary>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">
                ${transCurrent.keyVocab.map((v) => `<span style="background:#fff;border:1px solid #c6dafc;border-radius:8px;padding:4px 9px;font-size:0.78rem;color:#174ea6;"><strong>${escapeHtml(v.word)}</strong> = ${escapeHtml(v.meaning)}</span>`).join('')}
              </div>
            </details>
          ` : ''}
        </div>

        <textarea id="trans-input" ${!isSourceEn && isRtl ? 'dir="rtl"' : ''} ${transGrading ? 'disabled' : ''} placeholder="${isSourceEn ? 'Tulis terjemahan bahasa Indonesia yang luwes di sini...' : `Tulis terjemahan bahasa ${escapeHtml(targetName)} yang alami di sini...`}" style="width:100%;min-height:110px;padding:13px;border-radius:12px;border:1.5px solid #dadce0;font-size:0.98rem;font-family:inherit;line-height:1.5;box-sizing:border-box;margin-bottom:12px;resize:vertical;${!isSourceEn && isRtl ? 'text-align:right;' : ''}">${escapeHtml(transDraft)}</textarea>

        <button type="button" id="btn-submit-translation" ${transGrading ? 'disabled' : ''} style="width:100%;padding:13px;background:#1a73e8;color:#fff;border:none;border-radius:10px;font-size:0.98rem;font-weight:700;cursor:pointer;opacity:${transGrading ? '0.7' : '1'};">
          ${transGrading ? '⏳ AI sedang menilai terjemahan Anda...' : 'Periksa Terjemahan 🚀'}
        </button>

        ${transResult ? `
          <div style="margin-top:16px;background:#fff;border:1px solid #dadce0;border-radius:14px;padding:18px;text-align:left;">
            <div style="text-align:center;margin-bottom:14px;">
              <div style="display:inline-block;padding:8px 22px;border-radius:999px;background:${pal.bg};color:#fff;font-size:1.1rem;font-weight:700;">
                ${transResult.score} / 100 • ${pal.label}
              </div>
              ${transResult.usedFallback ? `<div style="margin-top:5px;font-size:0.77rem;color:#8a4f00;">Evaluasi cepat otomatis (AI sedang sibuk). Bandingkan dengan terjemahan ideal di bawah.</div>` : ''}
            </div>

            <div style="display:grid;gap:10px;">
              <div style="background:#f4faf6;padding:12px 14px;border-radius:10px;border-left:4px solid #34a853;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
                  <div style="font-weight:700;font-size:0.86rem;color:#137333;">✨ Terjemahan Ideal Paling Alami</div>
                  ${!isSourceEn ? `<button type="button" class="btn-speak-text" data-speak="${escapeHtml(transResult.improvedVersion)}" style="background:#fff;border:1px solid #34a853;color:#137333;border-radius:8px;padding:3px 9px;font-size:0.76rem;font-weight:600;cursor:pointer;">🔊 Dengar</button>` : ''}
                </div>
                <div class="${!isSourceEn && isRtl ? 'rtl-text' : ''}" style="font-weight:600;color:#137333;font-size:0.97rem;line-height:1.5;">"${escapeHtml(transResult.improvedVersion)}"</div>
                ${transResult.pronunciation ? `<div style="font-size:0.82rem;color:#475569;margin-top:4px;" dir="ltr">Pelafalan: <em>${escapeHtml(transResult.pronunciation)}</em></div>` : ''}
                ${transResult.alternativePhrasing ? `<div style="font-size:0.83rem;color:#1e8e3e;margin-top:5px;">Alternatif lain: <em>"${escapeHtml(transResult.alternativePhrasing)}"</em></div>` : ''}
              </div>
              <div style="background:#f8f9fa;padding:11px 14px;border-radius:10px;border:1px solid #e8eaed;font-size:0.89rem;color:#202124;line-height:1.55;">
                <strong style="color:#1a73e8;">🎯 Ketepatan Makna:</strong> ${escapeHtml(transResult.accuracyFeedback || '')}
              </div>
              <div style="background:#f8f9fa;padding:11px 14px;border-radius:10px;border:1px solid #e8eaed;font-size:0.89rem;color:#202124;line-height:1.55;">
                <strong style="color:#1a73e8;">🔍 Tata Bahasa &amp; Kata:</strong> ${escapeHtml(transResult.grammarCorrection || '')}
              </div>
              <div style="background:#f8f9fa;padding:11px 14px;border-radius:10px;border:1px solid #e8eaed;font-size:0.89rem;color:#202124;line-height:1.55;">
                <strong style="color:#1a73e8;">💡 Gaya Bahasa Alami:</strong> ${escapeHtml(transResult.naturalnessFeedback || '')}
              </div>
              ${transResult.keyTip ? `
                <div style="background:#fef7e0;padding:10px 14px;border-radius:10px;border-left:4px solid #f9ab00;font-size:0.86rem;color:#8a4f00;">
                  <strong>📌 Tips Kunci:</strong> ${escapeHtml(transResult.keyTip)}
                </div>
              ` : ''}
            </div>

            <button type="button" id="btn-next-translation-after" style="margin-top:14px;width:100%;padding:11px;background:#137333;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer;">
              ➡️ Kalimat Berikutnya
            </button>
          </div>
        ` : ''}
      `}
    `;
  }

  function renderChallengeTab() {
    const diffs = [
      { id: 'easy', label: 'Santai' },
      { id: 'medium', label: 'Menengah' },
      { id: 'hard', label: 'Menantang' }
    ];

    return `
      <div style="background:#fff;border:1px solid #e0e0e0;border-radius:14px;padding:12px 14px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <div style="display:flex;gap:6px;">
          ${diffs.map((d) => `
            <button type="button" class="chal-diff-btn" data-diff="${d.id}"
              style="padding:6px 12px;border-radius:999px;border:1px solid ${chalDifficulty === d.id ? '#7b1fa2' : '#dadce0'};background:${chalDifficulty === d.id ? '#7b1fa2' : '#f8f9fa'};color:${chalDifficulty === d.id ? '#fff' : '#3c4043'};font-size:0.79rem;font-weight:600;cursor:pointer;">
              ${d.label}
            </button>
          `).join('')}
        </div>
        <button type="button" id="btn-new-challenge" ${chalLoadingItem ? 'disabled' : ''}
          style="background:#f3e5f5;border:1px solid #ce93d8;color:#6a1b9a;padding:6px 13px;border-radius:999px;font-size:0.8rem;font-weight:700;cursor:pointer;">
          🎲 Tantangan Baru
        </button>
      </div>

      ${chalLoadingItem || !chalCurrent ? `
        <div style="background:#f8f9fa;border:1px dashed #dadce0;border-radius:14px;padding:30px;text-align:center;color:#6a1b9a;font-weight:600;">
          ⏳ Menyiapkan misi menulis seru untuk Anda...
        </div>
      ` : `
        <div style="background:linear-gradient(135deg,#faf5ff,#f3e5f5);border-left:5px solid #7b1fa2;border-radius:14px;padding:16px;margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
            <span style="font-size:0.76rem;font-weight:700;color:#6a1b9a;text-transform:uppercase;">🎯 ${escapeHtml(chalCurrent.category || 'Misi Menulis')}</span>
            <span style="font-size:0.75rem;font-weight:600;color:#6a1b9a;background:#fff;padding:2px 9px;border-radius:999px;border:1px solid #e1bee7;">Nada: ${escapeHtml(chalCurrent.tone || 'Natural')}</span>
          </div>
          <div style="font-size:1.08rem;font-weight:800;color:#202124;margin-bottom:6px;">${escapeHtml(chalCurrent.title)}</div>
          <div style="font-size:0.9rem;color:#3c4043;line-height:1.5;margin-bottom:6px;"><strong>Situasi:</strong> ${escapeHtml(chalCurrent.scenario)}</div>
          <div style="font-size:0.9rem;color:#4a148c;line-height:1.5;font-weight:600;"><strong>Tugas Anda:</strong> ${escapeHtml(chalCurrent.instruction)}</div>
          ${(chalCurrent.tip || chalCurrent.exampleStarter) ? `
            <details style="margin-top:8px;">
              <summary style="font-size:0.8rem;color:#6a1b9a;font-weight:600;cursor:pointer;">💡 Lihat tips &amp; contoh pembuka</summary>
              <div style="margin-top:6px;background:#fff;padding:9px 11px;border-radius:8px;font-size:0.83rem;color:#3c4043;">
                ${chalCurrent.tip ? `<div>${escapeHtml(chalCurrent.tip)}</div>` : ''}
                ${chalCurrent.exampleStarter ? `<div style="margin-top:4px;font-style:italic;color:#6a1b9a;">Contoh awal: "${escapeHtml(chalCurrent.exampleStarter)}"</div>` : ''}
              </div>
            </details>
          ` : ''}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <div id="chal-keyword-chips" style="display:flex;flex-wrap:wrap;gap:6px;"></div>
          <span id="chal-word-count" style="font-size:0.82rem;color:#5f6368;font-weight:600;">0 / ${chalCurrent.targetWords || 35} ${unitLabel}</span>
        </div>

        <textarea id="chal-input" ${isRtl ? 'dir="rtl"' : ''} ${chalGrading ? 'disabled' : ''} placeholder="Tulis jawaban misi Anda dalam bahasa ${escapeHtml(targetName)} di sini..." style="width:100%;min-height:150px;padding:13px;border-radius:12px;border:1.5px solid #dadce0;font-size:0.98rem;font-family:inherit;line-height:1.55;box-sizing:border-box;margin-bottom:12px;resize:vertical;${isRtl ? 'text-align:right;' : ''}">${escapeHtml(chalDraft)}</textarea>

        <button type="button" id="btn-submit-challenge" ${chalGrading ? 'disabled' : ''} style="width:100%;padding:13px;background:#7b1fa2;color:#fff;border:none;border-radius:10px;font-size:0.98rem;font-weight:700;cursor:pointer;opacity:${chalGrading ? '0.7' : '1'};">
          ${chalGrading ? '⏳ AI sedang mengecek misi Anda...' : 'Kirim Misi & Nilai AI 🚀'}
        </button>

        ${chalResult ? renderEssayResultCard(chalResult, { isStage: false, retryId: 'btn-chal-retry' }) : ''}
      `}
    `;
  }

  function bindEvents() {
    container.querySelectorAll('.writing-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-tab');
        if (!next || next === activeTab) return;
        activeTab = next;
        noticeMsg = '';
        renderView();
        if (activeTab === 'translate' && !transCurrent && !transLoadingItem) {
          fetchTranslationItem();
        } else if (activeTab === 'challenge' && !chalCurrent && !chalLoadingItem) {
          fetchChallengeItem();
        }
      });
    });

    container.querySelectorAll('.btn-speak-text').forEach((btn) => {
      btn.addEventListener('click', () => speakTargetLang(btn.getAttribute('data-speak') || ''));
    });

    // Mode 1 bindings
    container.querySelectorAll('.stage-card-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lvl = Number(btn.getAttribute('data-level'));
        const unlocked = btn.getAttribute('data-unlocked') === '1';
        if (!unlocked) {
          setNotice(`🔒 Level ${lvl} masih terkunci. Raih skor minimal ${UNLOCK_THRESHOLD} di Level ${lvl - 1} untuk membukanya!`, 'warn');
          return;
        }
        freeTopicActive = null;
        selectedLevel = lvl;
        essayDraft = '';
        essayResult = null;
        essayUnlockedNext = null;
        noticeMsg = '';
        renderView();
      });
    });

    const freeBtn = container.querySelector('#btn-free-topic');
    if (freeBtn) {
      freeBtn.addEventListener('click', () => {
        if (freeTopicActive) {
          freeTopicActive = null;
        } else {
          freeTopicActive = FREE_TOPICS[Math.floor(Math.random() * FREE_TOPICS.length)];
        }
        essayDraft = '';
        essayResult = null;
        essayUnlockedNext = null;
        noticeMsg = '';
        renderView();
      });
    }

    const rollFreeBtn = container.querySelector('#btn-roll-free-topic');
    if (rollFreeBtn) {
      rollFreeBtn.addEventListener('click', () => {
        const others = FREE_TOPICS.filter((t) => t.title !== freeTopicActive?.title);
        freeTopicActive = others[Math.floor(Math.random() * others.length)] || FREE_TOPICS[0];
        essayDraft = '';
        essayResult = null;
        renderView();
      });
    }

    const essayInput = container.querySelector('#essay-input');
    if (essayInput) {
      const stage = freeTopicActive || WRITING_STAGES.find((s) => s.level === selectedLevel) || WRITING_STAGES[0];
      renderLiveWordAndKeywordBar('essay', essayInput.value, stage.minWords, stage.keywords);
      essayInput.addEventListener('input', () => {
        essayDraft = essayInput.value;
        renderLiveWordAndKeywordBar('essay', essayDraft, stage.minWords, stage.keywords);
      });
    }

    const submitEssayBtn = container.querySelector('#btn-submit-essay');
    if (submitEssayBtn) {
      submitEssayBtn.addEventListener('click', () => submitEssayEvaluation('levels'));
    }

    const retryEssayBtn = container.querySelector('#btn-essay-retry');
    if (retryEssayBtn) {
      retryEssayBtn.addEventListener('click', () => {
        essayResult = null;
        essayUnlockedNext = null;
        renderView();
        container.querySelector('#essay-input')?.focus();
      });
    }

    const goNextBtn = container.querySelector('#btn-go-next-level');
    if (goNextBtn) {
      goNextBtn.addEventListener('click', () => {
        const nxt = Number(goNextBtn.getAttribute('data-next'));
        if (nxt && isStageUnlocked(nxt, mastery.bestScores)) {
          selectedLevel = nxt;
          freeTopicActive = null;
          essayDraft = '';
          essayResult = null;
          essayUnlockedNext = null;
          noticeMsg = '';
          renderView();
        }
      });
    }

    // Mode 2 bindings
    container.querySelectorAll('.trans-dir-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dir = btn.getAttribute('data-dir');
        if (!dir || dir === transDirection) return;
        transDirection = dir;
        fetchTranslationItem();
      });
    });

    container.querySelectorAll('.trans-diff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const diff = btn.getAttribute('data-diff');
        if (!diff || diff === transDifficulty) return;
        transDifficulty = diff;
        fetchTranslationItem();
      });
    });

    const newTransBtn = container.querySelector('#btn-new-translation');
    if (newTransBtn) newTransBtn.addEventListener('click', fetchTranslationItem);

    const nextTransAfter = container.querySelector('#btn-next-translation-after');
    if (nextTransAfter) nextTransAfter.addEventListener('click', fetchTranslationItem);

    const transInput = container.querySelector('#trans-input');
    if (transInput) {
      transInput.addEventListener('input', () => {
        transDraft = transInput.value;
      });
    }

    const submitTransBtn = container.querySelector('#btn-submit-translation');
    if (submitTransBtn) submitTransBtn.addEventListener('click', submitTranslationEvaluation);

    // Mode 3 bindings
    container.querySelectorAll('.chal-diff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const diff = btn.getAttribute('data-diff');
        if (!diff || diff === chalDifficulty) return;
        chalDifficulty = diff;
        fetchChallengeItem();
      });
    });

    const newChalBtn = container.querySelector('#btn-new-challenge');
    if (newChalBtn) newChalBtn.addEventListener('click', fetchChallengeItem);

    const chalInput = container.querySelector('#chal-input');
    if (chalInput && chalCurrent) {
      renderLiveWordAndKeywordBar('chal', chalInput.value, Number(chalCurrent.targetWords || 35), chalCurrent.requiredKeywords || []);
      chalInput.addEventListener('input', () => {
        chalDraft = chalInput.value;
        renderLiveWordAndKeywordBar('chal', chalDraft, Number(chalCurrent.targetWords || 35), chalCurrent.requiredKeywords || []);
      });
    }

    const submitChalBtn = container.querySelector('#btn-submit-challenge');
    if (submitChalBtn) submitChalBtn.addEventListener('click', () => submitEssayEvaluation('challenge'));

    const retryChalBtn = container.querySelector('#btn-chal-retry');
    if (retryChalBtn) {
      retryChalBtn.addEventListener('click', () => {
        chalResult = null;
        renderView();
        container.querySelector('#chal-input')?.focus();
      });
    }
  }

  function renderView() {
    const unlockedCount = getUnlockedCount(mastery.bestScores);
    const tabs = [
      { id: 'levels', label: '🏆 Level Tema', sub: `${unlockedCount}/${WRITING_STAGES.length} terbuka` },
      { id: 'translate', label: '🔄 Terjemahan', sub: `ID ⇄ ${targetShort}` },
      { id: 'challenge', label: '🎯 Tantangan', sub: 'Misi seru' }
    ];

    container.innerHTML = `
      <div class="welcome-section" style="margin-bottom:12px;">
        <div style="display:flex; justify-content:center; gap:6px; flex-wrap:wrap; margin-bottom:6px;">
          <span class="ml-badge">${escapeHtml(activeLangLabel)}</span>
          ${activeLang === 'ar' ? `<span class="ml-badge" style="background:#f8fafc;color:#334155;border-color:#cbd5e1;">${escapeHtml(dialectMeta.desc)}</span>` : ''}
        </div>
        <h2>✍️ Writing Studio</h2>
        <p style="margin:4px 0 0;">Latihan menulis ${escapeHtml(targetName)}: level bertingkat (≥ ${UNLOCK_THRESHOLD}), terjemahan 2 arah (ID ⇄ ${escapeHtml(targetShort)}), atau misi menulis seru.</p>
      </div>

      <div style="max-width:780px;margin:0 auto;padding:0 6px 24px;">
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px;">
          ${tabs.map((t) => {
            const active = activeTab === t.id;
            return `
              <button type="button" class="writing-tab-btn" data-tab="${t.id}"
                style="padding:10px 8px;border-radius:12px;border:${active ? '2px solid #1a73e8' : '1px solid #dadce0'};background:${active ? '#e8f0fe' : '#fff'};color:${active ? '#185abc' : '#3c4043'};cursor:pointer;text-align:center;">
                <div style="font-size:0.86rem;font-weight:700;line-height:1.2;">${t.label}</div>
                <div style="font-size:0.72rem;color:${active ? '#1a73e8' : '#5f6368'};margin-top:2px;">${t.sub}</div>
              </button>
            `;
          }).join('')}
        </div>

        <div id="writing-notice" style="display:none;padding:10px 14px;border-radius:10px;font-size:0.88rem;font-weight:600;margin-bottom:12px;"></div>

        ${activeTab === 'levels' ? renderLevelsTab() : activeTab === 'translate' ? renderTranslateTab() : renderChallengeTab()}

        <div style="margin-top:16px;text-align:center;font-size:0.76rem;color:#5f6368;">
          📅 ${escapeHtml(getTodayKey())} • Terjemahan selesai: ${mastery.translationCount} • Misi selesai: ${mastery.challengeCount}
        </div>
      </div>
    `;

    renderNoticeOnly();
    bindEvents();
  }

  renderView();
}
