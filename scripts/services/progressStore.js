import {
  initFirebase,
  signInWithGoogle,
  signOutUser,
  onAuthStateChanged,
  handleFirestoreError,
  OperationType,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  increment,
  arrayUnion,
  serverTimestamp
} from './firebaseClient.js';
import {
  getActiveLang,
  getActiveDialect,
  getCompareMode,
  getLangStorageSuffix,
  getDailyLockKey
} from '../config/langConfig.js';

export const SKILLS = ['speaking', 'listening', 'reading', 'writing', 'vocab', 'grammar'];

export const SKILL_META = {
  speaking: { label: 'Speaking', icon: '🎤', color: '#1a73e8', defaultTargetMin: 20 },
  listening: { label: 'Listening', icon: '🎧', color: '#e91e63', defaultTargetMin: 20 },
  reading: { label: 'Reading', icon: '📖', color: '#ff9800', defaultTargetMin: 15 },
  writing: { label: 'Writing', icon: '✍️', color: '#9c27b0', defaultTargetMin: 15 },
  vocab: { label: 'Daily Vocab', icon: '📚', color: '#185abc', defaultTargetMin: 10 },
  grammar: { label: 'Grammar', icon: '⚙️', color: '#137333', defaultTargetMin: 10 }
};

const STORAGE_PROFILE_KEY = 'inggrisku_profile_v2';
const STORAGE_PROGRESS_KEY = 'inggrisku_daily_progress_v2';
const STORAGE_SESSIONS_KEY = 'inggrisku_sessions_v2';
const STORAGE_LEGACY_SCORES_KEY = 'inggrisku_global_scores';
const STORAGE_DEVICE_LABEL_KEY = 'inggrisku_device_label';

const STORAGE_LESSON_PREFIX = 'inggrisku_daily_lesson_v1_';
const STORAGE_NOTIFIED_POINTS_KEY = 'inggrisku_tg_notified_pts_v1';

export function getTodayKey() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

export function detectDeviceLabel() {
  const saved = localStorage.getItem(STORAGE_DEVICE_LABEL_KEY);
  if (saved && saved.trim()) return saved.trim().slice(0, 40);

  const ua = navigator.userAgent || '';
  const width = window.innerWidth || 0;
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) || (width >= 600 && width <= 1024 && navigator.maxTouchPoints > 1)) {
    return 'Tablet';
  }
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) {
    return 'HP';
  }
  return 'Laptop';
}

export function setCustomDeviceLabel(label) {
  const cleaned = String(label || '').trim().slice(0, 40);
  if (cleaned) {
    localStorage.setItem(STORAGE_DEVICE_LABEL_KEY, cleaned);
  } else {
    localStorage.removeItem(STORAGE_DEVICE_LABEL_KEY);
  }
}

function generateLinkCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'IG-';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function defaultTargets() {
  return {
    speaking: 20,
    listening: 20,
    reading: 15,
    writing: 15,
    vocab: 10,
    grammar: 10
  };
}

function createEmptyProgress(dateKey = getTodayKey(), ownerId = '') {
  return {
    ownerId,
    date: dateKey,
    speakingSeconds: 0,
    listeningSeconds: 0,
    readingSeconds: 0,
    writingSeconds: 0,
    vocabSeconds: 0,
    grammarSeconds: 0,
    speakingScore: 0,
    listeningScore: 0,
    readingScore: 0,
    writingScore: 0,
    vocabScore: 0,
    grammarScore: 0,
    speakingCompleted: false,
    listeningCompleted: false,
    readingCompleted: false,
    writingCompleted: false,
    vocabCompleted: false,
    grammarCompleted: false,
    devicesUsed: [],
    mergedTelegramEvents: [],
    dailyQuote: ''
  };
}

function createDefaultProfile(uid = '', displayName = 'Pelajar') {
  return {
    uid,
    displayName: String(displayName || 'Pelajar').slice(0, 100),
    level: 'B1',
    streak: 1,
    lastActiveDate: getTodayKey(),
    dailyTargets: defaultTargets(),
    telegramLinkCode: generateLinkCode(),
    telegramChatId: '',
    telegramLinked: false,
    telegramDailyTime: '07:00',
    telegramAutoSend: true,
    wakeLockEnabled: true
  };
}

function loadLocalProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...createDefaultProfile(parsed.uid || '', parsed.displayName || 'Pelajar'),
        ...parsed,
        dailyTargets: { ...defaultTargets(), ...(parsed.dailyTargets || {}) }
      };
    }
  } catch {}
  const fresh = createDefaultProfile();
  saveLocalProfile(fresh);
  return fresh;
}

function saveLocalProfile(profile) {
  localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(profile));
}

function loadLocalProgress() {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(STORAGE_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.date === today) {
        return { ...createEmptyProgress(today, parsed.ownerId || ''), ...parsed };
      }
    }
  } catch {}

  // Start every new Jakarta day strictly at 0 (NEVER carry over yesterday's scores!)
  const fresh = createEmptyProgress(today);
  saveLocalProgress(fresh);
  return fresh;
}

function saveLocalProgress(progress) {
  localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(progress));
  const legacyScores = {};
  SKILLS.forEach((s) => {
    legacyScores[s] = Number(progress[`${s}Score`] || 0);
  });
  localStorage.setItem(STORAGE_LEGACY_SCORES_KEY, JSON.stringify(legacyScores));
  window.globalScores = legacyScores;
}

function loadLocalSessions() {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(STORAGE_SESSIONS_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.filter((s) => s.date === today).slice(0, 50);
    }
  } catch {}
  return [];
}

function saveLocalSessions(sessions) {
  localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(sessions.slice(0, 50)));
}

// =========================================================
// STORE STATE
// =========================================================
const state = {
  authReady: false,
  user: null,
  db: null,
  profile: loadLocalProfile(),
  progress: loadLocalProgress(),
  sessions: loadLocalSessions(),
  unsubscribeProgress: null,
  syncingTelegram: false,
  lastTelegramSyncAt: null,
  telegramServerConfigured: false
};

const listeners = new Set();

function notify() {
  const snapshot = getSnapshot();
  listeners.forEach((cb) => {
    try { cb(snapshot); } catch {}
  });
}

export function subscribeStore(cb) {
  listeners.add(cb);
  cb(getSnapshot());
  return () => listeners.delete(cb);
}

function ensureTodayFresh() {
  const today = getTodayKey();
  if (state.progress.date !== today) {
    state.progress = createEmptyProgress(today, state.user?.uid || '');
    state.sessions = [];
    saveLocalProgress(state.progress);
    saveLocalSessions([]);
    try {
      localStorage.removeItem(STORAGE_NOTIFIED_POINTS_KEY);
      // Clean old daily lesson local cache keys
      Object.keys(localStorage).forEach((k) => {
        if (k.startsWith(STORAGE_LESSON_PREFIX) && !k.startsWith(`${STORAGE_LESSON_PREFIX}${today}_`)) {
          localStorage.removeItem(k);
        }
      });
    } catch {}
    return true;
  }
  return false;
}

export function getSnapshot() {
  ensureTodayFresh();
  return {
    authReady: state.authReady,
    user: state.user,
    profile: state.profile,
    progress: state.progress,
    sessions: state.sessions,
    device: detectDeviceLabel(),
    summary: computeDailySummary(state.progress, state.profile.dailyTargets),
    telegramServerConfigured: state.telegramServerConfigured,
    syncingTelegram: state.syncingTelegram,
    lastTelegramSyncAt: state.lastTelegramSyncAt
  };
}

export function computeDailySummary(progress = state.progress, targets = state.profile.dailyTargets) {
  const skills = {};
  let totalPct = 0;
  let totalSeconds = 0;
  let completedCount = 0;
  let durationPoints = 0;
  let challengePoints = 0;
  let bonusPoints = 0;

  SKILLS.forEach((skill) => {
    const isDurationSkill = skill === 'speaking';
    const seconds = Math.max(0, Number(progress[`${skill}Seconds`] || 0));
    const targetMinutes = Math.max(1, Number(targets?.[skill] || SKILL_META[skill].defaultTargetMin));
    const targetSeconds = targetMinutes * 60;
    const score = Math.min(100, Math.max(0, Number(progress[`${skill}Score`] || 0)));

    let completed = false;
    let timePct = 0;
    let effectivePct = 0;
    let skillDurationPts = 0;
    let skillChallengePts = 0;
    let skillBonusPts = 0;

    if (isDurationSkill) {
      timePct = Math.min(100, Math.round((seconds / targetSeconds) * 100));
      completed = Boolean(progress.speakingCompleted) || seconds >= targetSeconds;
      effectivePct = completed ? 100 : timePct;
      skillDurationPts = Math.floor(seconds / 30); // +2 poin per menit latihan bicara
      skillBonusPts = completed ? 20 : 0; // +20 bonus jika target durasi bicara tercapai
      durationPoints += skillDurationPts;
      bonusPoints += skillBonusPts;
    } else {
      // Listening, Reading, Writing, Vocab, Grammar: murni berbasis ketepatan menjawab soal (bukan durasi!)
      completed = Boolean(progress[`${skill}Completed`]) && score > 0;
      effectivePct = score;
      skillChallengePts = score; // 0–100 poin sesuai ketepatan jawaban
      challengePoints += skillChallengePts;
    }

    skills[skill] = {
      isDurationSkill,
      seconds,
      minutes: +(seconds / 60).toFixed(1),
      targetMinutes,
      targetSeconds,
      score,
      completed,
      timePct,
      effectivePct,
      points: skillDurationPts + skillChallengePts + skillBonusPts
    };

    totalPct += effectivePct;
    totalSeconds += seconds;
    if (completed) completedCount++;
  });

  const allCompleteBonus = completedCount === SKILLS.length ? 50 : 0;
  const totalPoints = durationPoints + challengePoints + bonusPoints + allCompleteBonus;
  const overallPct = Math.round(totalPct / SKILLS.length);

  if (typeof window !== 'undefined') {
    window.globalPoints = totalPoints;
  }

  return {
    date: progress.date || getTodayKey(),
    skills,
    overallPct,
    totalSeconds,
    totalMinutes: +(totalSeconds / 60).toFixed(1),
    completedCount,
    totalSkills: SKILLS.length,
    durationPoints,
    challengePoints,
    bonusPoints: bonusPoints + allCompleteBonus,
    totalPoints
  };
}

export function formatMinutesSeconds(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// =========================================================
// FIREBASE SYNC HELPERS
// =========================================================
function sanitizeProfileForFirestore(profile, uid) {
  const targets = { ...defaultTargets(), ...(profile.dailyTargets || {}) };
  SKILLS.forEach((s) => {
    targets[s] = Math.min(180, Math.max(1, Math.round(Number(targets[s]) || SKILL_META[s].defaultTargetMin)));
  });

  return {
    uid,
    displayName: String(profile.displayName || 'Pelajar').slice(0, 100),
    level: ['A1', 'A2', 'B1', 'B2', 'C1'].includes(profile.level) ? profile.level : 'B1',
    streak: Math.min(10000, Math.max(0, Math.round(Number(profile.streak) || 1))),
    lastActiveDate: /^\d{4}-\d{2}-\d{2}$/.test(profile.lastActiveDate || '') ? profile.lastActiveDate : getTodayKey(),
    dailyTargets: targets,
    telegramLinkCode: /^[A-Z0-9\-]{4,20}$/.test(profile.telegramLinkCode || '') ? profile.telegramLinkCode : generateLinkCode(),
    telegramChatId: String(profile.telegramChatId || '').slice(0, 40),
    telegramLinked: Boolean(profile.telegramLinked),
    telegramDailyTime: /^[0-2][0-9]:[0-5][0-9]$/.test(profile.telegramDailyTime || '') ? profile.telegramDailyTime : '07:00',
    telegramAutoSend: Boolean(profile.telegramAutoSend),
    wakeLockEnabled: profile.wakeLockEnabled !== false
  };
}

async function ensureUserDocAndProgress(db, user) {
  const userRef = doc(db, 'users', user.uid);
  const today = getTodayKey();

  try {
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      const merged = sanitizeProfileForFirestore(
        { ...state.profile, displayName: user.displayName || state.profile.displayName },
        user.uid
      );
      await setDoc(userRef, {
        ...merged,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      state.profile = merged;
    } else {
      const remote = userSnap.data();
      state.profile = {
        ...createDefaultProfile(user.uid, user.displayName || 'Pelajar'),
        ...remote,
        dailyTargets: { ...defaultTargets(), ...(remote.dailyTargets || {}) }
      };
    }
    saveLocalProfile(state.profile);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
  }

  // Ensure today's dailyProgress doc exists (merge any local seconds earned before sign-in)
  const progPath = `users/${user.uid}/dailyProgress/${today}`;
  const progRef = doc(db, 'users', user.uid, 'dailyProgress', today);
  try {
    const progSnap = await getDoc(progRef);
    if (!progSnap.exists()) {
      const initData = {
        ...createEmptyProgress(today, user.uid),
        ...state.progress,
        ownerId: user.uid,
        date: today,
        devicesUsed: Array.from(new Set([...(state.progress.devicesUsed || []), detectDeviceLabel()])).slice(0, 10),
        mergedTelegramEvents: (state.progress.mergedTelegramEvents || []).slice(0, 50),
        dailyQuote: String(state.progress.dailyQuote || '').slice(0, 500)
      };
      await setDoc(progRef, {
        ...initData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      state.progress = initData;
      saveLocalProgress(state.progress);
    } else {
      const remote = progSnap.data();
      state.progress = { ...createEmptyProgress(today, user.uid), ...remote };
      saveLocalProgress(state.progress);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, progPath);
  }

  // Load recent study sessions for today
  try {
    const sessQuery = query(
      collection(db, 'users', user.uid, 'sessions'),
      where('ownerId', '==', user.uid),
      where('date', '==', today),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(sessQuery);
    state.sessions = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    saveLocalSessions(state.sessions);
  } catch (err) {
    // Fallback without orderBy if composite index isn't built yet
    try {
      const fallbackQ = query(
        collection(db, 'users', user.uid, 'sessions'),
        where('ownerId', '==', user.uid),
        limit(30)
      );
      const snap = await getDocs(fallbackQ);
      state.sessions = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((s) => s.date === today);
      saveLocalSessions(state.sessions);
    } catch (innerErr) {
      console.warn('Sessions list fallback warning:', innerErr?.message || innerErr);
    }
  }

  // Attach live listener for cross-device accumulation (Tablet + HP + Laptop!)
  if (state.unsubscribeProgress) {
    state.unsubscribeProgress();
    state.unsubscribeProgress = null;
  }

  state.unsubscribeProgress = onSnapshot(
    progRef,
    (snap) => {
      if (snap.exists()) {
        state.progress = { ...createEmptyProgress(today, user.uid), ...snap.data() };
        saveLocalProgress(state.progress);
        notify();
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, progPath);
    }
  );

  // Sync with Telegram bridge right after connecting
  await syncFromTelegram();
  await pushProgressToTelegram({ silent: true });
  notify();
}

export async function initProgressStore() {
  // Check server Telegram config status right away
  fetchTelegramStatus();

  try {
    const { auth, db } = await initFirebase();
    state.db = db;

    onAuthStateChanged(auth, async (user) => {
      state.authReady = true;
      state.user = user || null;

      if (user) {
        try {
          await ensureUserDocAndProgress(db, user);
        } catch (err) {
          console.warn('Firebase sync init warning:', err?.message || err);
        }
      } else {
        if (state.unsubscribeProgress) {
          state.unsubscribeProgress();
          state.unsubscribeProgress = null;
        }
      }

      // Sync Telegram even when not signed in via Google yet (using local linkCode)
      await syncFromTelegram();
      await pushProgressToTelegram({ silent: true });
      maybeTriggerDailyTelegramChecks();
      notify();
    });
  } catch (err) {
    console.warn('Firebase init fallback to local:', err?.message || err);
    state.authReady = true;
    maybeTriggerDailyTelegramChecks();
    notify();
  }

  // Periodically check for midnight WIB reset, 07:00/09:00 WIB reminders, & Telegram completions while the app stays open
  setInterval(() => {
    if (ensureTodayFresh()) {
      notify();
      if (state.user && state.db) {
        ensureUserDocAndProgress(state.db, state.user).catch(() => {});
      }
    }
    if (document.visibilityState === 'visible') {
      syncFromTelegram();
      maybeTriggerDailyTelegramChecks();
    }
  }, 30000);

  window.addEventListener('focus', () => {
    if (ensureTodayFresh()) {
      notify();
      if (state.user && state.db) {
        ensureUserDocAndProgress(state.db, state.user).catch(() => {});
      }
    }
    syncFromTelegram();
  });

  // Expose legacy global score hook backed by Firestore + Telegram
  window.updateGlobalScore = (skillName, scoreValue, options = {}) => {
    if (SKILLS.includes(skillName)) {
      recordSkillScore(skillName, scoreValue, options);
    }
  };
}

export async function loginWithGoogle() {
  return signInWithGoogle();
}

export async function logoutGoogle() {
  if (state.unsubscribeProgress) {
    state.unsubscribeProgress();
    state.unsubscribeProgress = null;
  }
  await signOutUser();
  state.user = null;
  notify();
}

// =========================================================
// CORE MUTATIONS (CUMULATIVE ACROSS DEVICES!)
// =========================================================
function buildActivityReportLines() {
  const lines = [];
  state.sessions.slice(0, 6).forEach((s) => {
    const meta = SKILL_META[s.skill] || { label: s.skill };
    const parts = [meta.label];
    if (s.seconds > 0) parts.push(`${formatMinutesSeconds(s.seconds)}`);
    if (s.score > 0) parts.push(`Skor ${s.score}`);
    if (s.device) parts.push(s.device);
    lines.push(parts.join(' • '));
  });
  return lines;
}

const STORAGE_TG_POINTS_MODE_KEY = 'inggrisku_tg_points_mode_v1';

export function getTelegramPointsMode() {
  try {
    const val = localStorage.getItem(STORAGE_TG_POINTS_MODE_KEY);
    if (val === 'milestone' || val === 'hourly' || val === 'off') return val;
  } catch {}
  // Default to 'off' (anti-spam: only send points report when user explicitly clicks)
  return 'off';
}

export function setTelegramPointsMode(mode) {
  const clean = mode === 'milestone' || mode === 'hourly' ? mode : 'off';
  try {
    localStorage.setItem(STORAGE_TG_POINTS_MODE_KEY, clean);
  } catch {}
  return clean;
}

function getNotifiedPointsState() {
  const today = getTodayKey();
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_NOTIFIED_POINTS_KEY) || '{}');
    if (raw.date === today) return raw;
  } catch {}
  return { date: today, lastDurationPts: 0, lastTotalPts: 0, lastSentAt: 0 };
}

function saveNotifiedPointsState(next) {
  try {
    localStorage.setItem(STORAGE_NOTIFIED_POINTS_KEY, JSON.stringify(next));
  } catch {}
}

function maybeTriggerDailyTelegramChecks() {
  // Intentionally disabled on client tabs!
  // Vercel Cron (/api/telegram/cron) & server scheduler are the single source of truth
  // for 07:00 WIB & 09:00 WIB reminders so opening HP/Laptop/Tablet never causes duplicate spam.
}

export function getDailyReportPayload() {
  const summary = computeDailySummary(state.progress, state.profile.dailyTargets);
  return {
    totalPoints: summary.totalPoints,
    overallPct: summary.overallPct,
    reportLines: buildActivityReportLines()
  };
}

function maybeNotifyPointsGain({ reason, force = false, previousTotalPoints = 0 }) {
  const mode = getTelegramPointsMode();
  if (mode === 'off') return;

  const summary = computeDailySummary(state.progress, state.profile.dailyTargets);
  const tracker = getNotifiedPointsState();
  const nowMs = Date.now();
  const baselineTotal = Math.max(tracker.lastTotalPts || 0, previousTotalPoints);
  const deltaTotal = Math.max(0, summary.totalPoints - baselineTotal);
  const elapsedMs = nowMs - (Number(tracker.lastSentAt) || 0);

  // Strict anti-spam cooldowns:
  // - 'milestone': max once per 3 hours (or when reaching a real daily goal milestone)
  // - 'hourly': max once per 60 minutes when total points actually increased
  const cooldownMs = mode === 'milestone' ? 3 * 60 * 60 * 1000 : 60 * 60 * 1000;
  const crossed50 = Math.floor(summary.totalPoints / 50) > Math.floor((tracker.lastTotalPts || 0) / 50);
  const shouldSend =
    deltaTotal > 0 &&
    elapsedMs >= cooldownMs &&
    (mode === 'hourly' || force || crossed50);

  if (!shouldSend) return;

  saveNotifiedPointsState({
    date: getTodayKey(),
    lastDurationPts: summary.durationPoints,
    lastTotalPts: summary.totalPoints,
    lastSentAt: nowMs
  });
  sendTelegramAction('points_notify', {
    manual: false,
    deltaPoints: deltaTotal,
    totalPoints: summary.totalPoints,
    overallPct: summary.overallPct,
    reason,
    reportLines: buildActivityReportLines()
  }).catch((err) => {
    console.warn('[Telegram Points Notify error]:', err?.message || err);
  });
}

function getLangProgressKey(lang, dialect) {
  const suffix = getLangStorageSuffix(lang, dialect);
  return `inggrisku_daily_progress_v2${suffix}`;
}

function getLangSessionsKey(lang, dialect) {
  const suffix = getLangStorageSuffix(lang, dialect);
  return `inggrisku_sessions_v2${suffix}`;
}

function loadNamespacedProgress(lang = getActiveLang(), dialect = getActiveDialect()) {
  const today = getTodayKey();
  if (lang === 'en') return state.progress;
  try {
    const raw = localStorage.getItem(getLangProgressKey(lang, dialect));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.date === today) {
        return { ...createEmptyProgress(today, ''), ...parsed };
      }
    }
  } catch {}
  return createEmptyProgress(today, '');
}

function saveNamespacedProgress(prog, lang, dialect) {
  if (lang === 'en') {
    state.progress = prog;
    saveLocalProgress(prog);
    return;
  }
  try {
    localStorage.setItem(getLangProgressKey(lang, dialect), JSON.stringify(prog));
  } catch {}
}

function loadNamespacedSessions(lang = getActiveLang(), dialect = getActiveDialect()) {
  const today = getTodayKey();
  if (lang === 'en') return state.sessions;
  try {
    const raw = localStorage.getItem(getLangSessionsKey(lang, dialect));
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.filter((s) => s.date === today).slice(0, 50);
    }
  } catch {}
  return [];
}

function saveNamespacedSessions(sessions, lang, dialect) {
  if (lang === 'en') {
    state.sessions = sessions;
    saveLocalSessions(sessions);
    return;
  }
  try {
    localStorage.setItem(getLangSessionsKey(lang, dialect), JSON.stringify(sessions.slice(0, 50)));
  } catch {}
}

export function getLangSnapshot(lang = getActiveLang(), dialect = getActiveDialect()) {
  if (lang === 'en') return getSnapshot();
  const progress = loadNamespacedProgress(lang, dialect);
  const sessions = loadNamespacedSessions(lang, dialect);
  return {
    lang,
    dialect,
    profile: state.profile,
    progress,
    sessions,
    device: detectDeviceLabel(),
    summary: computeDailySummary(progress, state.profile.dailyTargets)
  };
}

export function resetLangTodayProgress(lang = getActiveLang(), dialect = getActiveDialect()) {
  if (lang === 'en') return resetTodayProgress();
  const today = getTodayKey();
  saveNamespacedProgress(createEmptyProgress(today, ''), lang, dialect);
  saveNamespacedSessions([], lang, dialect);
  notify();
}

export async function addStudySeconds(skill, deltaSeconds, options = {}) {
  if (!SKILLS.includes(skill)) return;
  const delta = Math.max(0, Math.min(3600, Math.round(Number(deltaSeconds) || 0)));
  if (delta <= 0) return;

  const targetLang = options.forceEnglish ? 'en' : (options.lang || getActiveLang());
  const targetDialect = options.dialect || getActiveDialect();
  if (targetLang !== 'en') {
    const prog = loadNamespacedProgress(targetLang, targetDialect);
    const secKey = `${skill}Seconds`;
    const targetSeconds = Math.max(1, Number(state.profile.dailyTargets?.[skill] || SKILL_META[skill].defaultTargetMin)) * 60;
    prog[secKey] = Math.min(86400, (Number(prog[secKey]) || 0) + delta);
    if (skill === 'speaking' && prog[secKey] >= targetSeconds) {
      prog.speakingCompleted = true;
    }
    const device = String(options.device || detectDeviceLabel()).slice(0, 40);
    prog.devicesUsed = Array.from(new Set([...(prog.devicesUsed || []), device])).slice(0, 10);
    saveNamespacedProgress(prog, targetLang, targetDialect);
    if (options.logSession !== false) {
      const sessions = loadNamespacedSessions(targetLang, targetDialect);
      sessions.unshift({
        date: getTodayKey(),
        skill,
        device,
        source: 'web',
        seconds: delta,
        score: Math.min(100, Math.max(0, Number(options.score || 0))),
        note: String(options.note || `Belajar ${SKILL_META[skill].label} (${targetLang.toUpperCase()})`).slice(0, 200)
      });
      saveNamespacedSessions(sessions, targetLang, targetDialect);
    }
    notify();
    return;
  }

  const today = getTodayKey();
  if (state.progress.date !== today) {
    state.progress = createEmptyProgress(today, state.user?.uid || '');
  }

  const isDurationSkill = skill === 'speaking';
  const prevSummary = computeDailySummary(state.progress, state.profile.dailyTargets);
  const device = String(options.device || detectDeviceLabel()).slice(0, 40);
  const source = options.source === 'telegram' ? 'telegram' : 'web';
  const note = String(options.note || `Belajar ${SKILL_META[skill].label}`).slice(0, 200);
  const secKey = `${skill}Seconds`;
  const targetSeconds = Math.max(1, Number(state.profile.dailyTargets?.[skill] || SKILL_META[skill].defaultTargetMin)) * 60;

  const nextSeconds = Math.min(86400, (Number(state.progress[secKey]) || 0) + delta);
  const devices = Array.from(new Set([...(state.progress.devicesUsed || []), device])).slice(0, 10);
  // Only Speaking can be marked completed by duration!
  const becameCompleted = isDurationSkill && nextSeconds >= targetSeconds && !state.progress.speakingCompleted;

  state.progress[secKey] = nextSeconds;
  state.progress.devicesUsed = devices;
  if (becameCompleted) {
    state.progress[`${skill}Completed`] = true;
  }
  saveLocalProgress(state.progress);

  if (options.logSession !== false) {
    const entry = {
      date: today,
      skill,
      device,
      source,
      seconds: delta,
      score: Math.min(100, Math.max(0, Number(options.score || 0))),
      note
    };
    state.sessions = [entry, ...state.sessions].slice(0, 30);
    saveLocalSessions(state.sessions);

    if (state.user && state.db) {
      const sessPath = `users/${state.user.uid}/sessions`;
      addDoc(collection(state.db, 'users', state.user.uid, 'sessions'), {
        ...entry,
        ownerId: state.user.uid,
        createdAt: serverTimestamp()
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, sessPath));
    }
  }

  notify();

  // Persist atomically to Firestore with increment() so simultaneous tablet+HP+laptop sessions NEVER overwrite each other!
  if (state.user && state.db) {
    const progRef = doc(state.db, 'users', state.user.uid, 'dailyProgress', today);
    const progPath = `users/${state.user.uid}/dailyProgress/${today}`;
    try {
      const patch = {
        [secKey]: increment(delta),
        devicesUsed: devices,
        updatedAt: serverTimestamp()
      };
      if (becameCompleted) {
        patch[`${skill}Completed`] = true;
      }
      await updateDoc(progRef, patch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, progPath);
    }
  }

  pushProgressToTelegram({
    silent: true,
    notifyMessage: ''
  });
  // Only notify Speaking milestone when the daily goal is completed (and only if user enabled auto points alerts)
  if (isDurationSkill && becameCompleted) {
    maybeNotifyPointsGain({
      reason: `Target durasi Speaking tercapai di ${device}`,
      force: true,
      previousTotalPoints: prevSummary.totalPoints
    });
  }
}

export async function recordSkillScore(skill, scoreValue, options = {}) {
  if (!SKILLS.includes(skill)) return;
  const targetLang = options.forceEnglish ? 'en' : (options.lang || getActiveLang());
  const targetDialect = options.dialect || getActiveDialect();
  if (targetLang !== 'en') {
    const prog = loadNamespacedProgress(targetLang, targetDialect);
    const score = Math.min(100, Math.max(0, Math.round(Number(scoreValue) || 0)));
    const scoreKey = `${skill}Score`;
    const completedKey = `${skill}Completed`;
    prog[scoreKey] = Math.max(Number(prog[scoreKey] || 0), score);
    if (options.completed !== false) prog[completedKey] = true;
    const device = String(options.device || detectDeviceLabel()).slice(0, 40);
    prog.devicesUsed = Array.from(new Set([...(prog.devicesUsed || []), device])).slice(0, 10);
    saveNamespacedProgress(prog, targetLang, targetDialect);
    const sessions = loadNamespacedSessions(targetLang, targetDialect);
    sessions.unshift({
      date: getTodayKey(),
      skill,
      device,
      source: 'web',
      seconds: Math.max(0, Math.round(Number(options.seconds) || 0)),
      score,
      note: String(options.note || `Selesai ${SKILL_META[skill].label} (${targetLang.toUpperCase()})`).slice(0, 200)
    });
    saveNamespacedSessions(sessions, targetLang, targetDialect);
    notify();
    return;
  }

  const today = getTodayKey();
  if (state.progress.date !== today) {
    state.progress = createEmptyProgress(today, state.user?.uid || '');
  }

  const prevSummary = computeDailySummary(state.progress, state.profile.dailyTargets);
  const score = Math.min(100, Math.max(0, Math.round(Number(scoreValue) || 0)));
  const device = String(options.device || detectDeviceLabel()).slice(0, 40);
  const source = options.source === 'telegram' ? 'telegram' : 'web';
  const note = String(options.note || `Menyelesaikan latihan ${SKILL_META[skill].label}`).slice(0, 200);
  const scoreKey = `${skill}Score`;
  const completedKey = `${skill}Completed`;
  const markCompleted = options.completed !== false;

  const bestScore = Math.max(Number(state.progress[scoreKey] || 0), score);
  const devices = Array.from(new Set([...(state.progress.devicesUsed || []), device])).slice(0, 10);

  state.progress[scoreKey] = bestScore;
  if (markCompleted) state.progress[completedKey] = true;
  state.progress.devicesUsed = devices;
  saveLocalProgress(state.progress);

  const entry = {
    date: today,
    skill,
    device,
    source,
    seconds: Math.max(0, Math.round(Number(options.seconds) || 0)),
    score,
    note
  };
  state.sessions = [entry, ...state.sessions].slice(0, 30);
  saveLocalSessions(state.sessions);
  notify();

  if (state.user && state.db) {
    const progRef = doc(state.db, 'users', state.user.uid, 'dailyProgress', today);
    const progPath = `users/${state.user.uid}/dailyProgress/${today}`;
    try {
      const patch = {
        [scoreKey]: bestScore,
        [completedKey]: Boolean(state.progress[completedKey]),
        devicesUsed: devices,
        updatedAt: serverTimestamp()
      };
      await updateDoc(progRef, patch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, progPath);
    }

    try {
      await addDoc(collection(state.db, 'users', state.user.uid, 'sessions'), {
        ...entry,
        ownerId: state.user.uid,
        createdAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${state.user.uid}/sessions`);
    }
  }

  pushProgressToTelegram({
    silent: true,
    notifyMessage: ''
  });
  maybeNotifyPointsGain({
    reason: `Tantangan ${SKILL_META[skill].label} (Skor ${score}) di ${device}`,
    force: score > 0 || markCompleted,
    previousTotalPoints: prevSummary.totalPoints
  });
}

export async function updateProfileSettings(partial) {
  const next = {
    ...state.profile,
    ...partial,
    dailyTargets: { ...defaultTargets(), ...(state.profile.dailyTargets || {}), ...(partial.dailyTargets || {}) }
  };
  state.profile = next;
  saveLocalProfile(next);
  notify();

  if (state.user && state.db) {
    const userRef = doc(state.db, 'users', state.user.uid);
    try {
      await updateDoc(userRef, {
        displayName: String(next.displayName || 'Pelajar').slice(0, 100),
        level: next.level,
        dailyTargets: next.dailyTargets,
        telegramDailyTime: next.telegramDailyTime,
        telegramAutoSend: Boolean(next.telegramAutoSend),
        wakeLockEnabled: next.wakeLockEnabled !== false,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${state.user.uid}`);
    }
  }

  pushProgressToTelegram({ silent: true });
}

export async function saveDailyQuote(quoteText) {
  const cleaned = String(quoteText || '').trim().slice(0, 500);
  if (!cleaned) return;
  state.progress.dailyQuote = cleaned;
  saveLocalProgress(state.progress);
  notify();

  if (state.user && state.db) {
    const today = getTodayKey();
    const progRef = doc(state.db, 'users', state.user.uid, 'dailyProgress', today);
    try {
      await updateDoc(progRef, {
        dailyQuote: cleaned,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${state.user.uid}/dailyProgress/${today}`);
    }
  }
}

export async function resetTodayProgress() {
  const today = getTodayKey();
  state.progress = createEmptyProgress(today, state.user?.uid || '');
  state.sessions = [];
  saveLocalProgress(state.progress);
  saveLocalSessions([]);
  notify();

  if (state.user && state.db) {
    const progRef = doc(state.db, 'users', state.user.uid, 'dailyProgress', today);
    try {
      await updateDoc(progRef, {
        speakingSeconds: 0, listeningSeconds: 0, readingSeconds: 0,
        writingSeconds: 0, vocabSeconds: 0, grammarSeconds: 0,
        speakingScore: 0, listeningScore: 0, readingScore: 0,
        writingScore: 0, vocabScore: 0, grammarScore: 0,
        speakingCompleted: false, listeningCompleted: false, readingCompleted: false,
        writingCompleted: false, vocabCompleted: false, grammarCompleted: false,
        devicesUsed: [],
        mergedTelegramEvents: [],
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${state.user.uid}/dailyProgress/${today}`);
    }
  }
  pushProgressToTelegram({ silent: true });
}

// =========================================================
// CROSS-DEVICE DAILY LESSON LOCK (SAME CONTENT ALL DAY)
// =========================================================
const mirroredLessons = new Set();

function mirrorDailyLessonToTelegram(skill, date, payload) {
  if (!SKILLS.includes(skill) || !payload || typeof payload !== 'object') return;
  const mirrorKey = `${date}:${skill}`;
  if (mirroredLessons.has(mirrorKey)) return;
  if (!state.profile.telegramLinkCode) return;
  mirroredLessons.add(mirrorKey);
  fetch('/api/telegram/push-progress', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      linkCode: state.profile.telegramLinkCode,
      date,
      dailyLesson: { skill, date, payload }
    })
  }).catch(() => {
    mirroredLessons.delete(mirrorKey);
  });
}

function isValidClientDailyLesson(skill, payload) {
  if (!payload || typeof payload !== 'object') return false;
  const isDefaultEn = !payload.lang || payload.lang === 'en';
  if (skill === 'vocab') {
    const minQ = isDefaultEn ? 15 : 5;
    return Array.isArray(payload.words) && payload.words.length >= 3 && Array.isArray(payload.quizzes) && payload.quizzes.length >= minQ;
  }
  if (skill === 'grammar') {
    const minQ = isDefaultEn ? 15 : 5;
    return Boolean(payload.topic) && Array.isArray(payload.quizzes) && payload.quizzes.length >= minQ;
  }
  if (skill === 'reading') {
    const minQ = isDefaultEn ? 5 : 3;
    return Boolean(payload.paragraph1 || payload.passage) && Array.isArray(payload.quizzes) && payload.quizzes.length >= minQ;
  }
  if (skill === 'listening') return (Array.isArray(payload.items) && payload.items.length > 0) || (Array.isArray(payload.quizzes) && payload.quizzes.length > 0);
  return true;
}

function resolveDailyLessonContext(skill, opts = {}) {
  const lang = opts.lang || getActiveLang();
  const dialect = opts.dialect || getActiveDialect();
  const compare = opts.compare !== undefined ? Boolean(opts.compare) : (lang === 'en' ? false : getCompareMode(lang));
  const isDefaultEn = lang === 'en' && !compare;
  const today = getTodayKey();
  const lsKey = isDefaultEn
    ? `${STORAGE_LESSON_PREFIX}${today}_${skill}`
    : `${getDailyLockKey(skill, lang, dialect, compare)}_${today}`;
  return { lang, dialect, compare, isDefaultEn, today, lsKey };
}

export async function loadDailyLesson(skill, opts = {}) {
  if (!SKILLS.includes(skill)) return null;
  const { lang, dialect, compare, isDefaultEn, today, lsKey } = resolveDailyLessonContext(skill, opts);

  try {
    const raw = localStorage.getItem(lsKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidClientDailyLesson(skill, parsed)) {
        if (isDefaultEn) mirrorDailyLessonToTelegram(skill, today, parsed);
        return parsed;
      }
    }
  } catch {}

  if (isDefaultEn && state.user && state.db) {
    try {
      const lessonId = `${today}_${skill}`;
      const ref = doc(state.db, 'users', state.user.uid, 'dailyLessons', lessonId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data();
        if (data?.payloadJson) {
          const parsed = JSON.parse(data.payloadJson);
          if (isValidClientDailyLesson(skill, parsed)) {
            try { localStorage.setItem(lsKey, data.payloadJson); } catch {}
            mirrorDailyLessonToTelegram(skill, today, parsed);
            return parsed;
          }
        }
      }
    } catch (err) {
      console.info(`Daily lesson read (${skill}) fallback:`, err?.message || err);
    }
  }

  // Check shared server daily lock (Telegram sync applies for default English only)
  try {
    const qs = new URLSearchParams({ skill, date: today });
    if (lang !== 'en') qs.set('lang', lang);
    if (lang === 'ar') qs.set('dialect', dialect);
    if (compare) qs.set('compare', '1');
    const res = await fetch(`/api/daily-lesson?${qs.toString()}`);
    if (res.ok) {
      const data = await res.json();
      if (data?.locked && isValidClientDailyLesson(skill, data.lesson)) {
        try { localStorage.setItem(lsKey, JSON.stringify(data.lesson)); } catch {}
        if (isDefaultEn) mirroredLessons.add(`${today}:${skill}`);
        return data.lesson;
      }
    }
  } catch {}

  return null;
}

export async function saveDailyLesson(skill, payload, opts = {}) {
  if (!SKILLS.includes(skill) || !payload || typeof payload !== 'object') return;
  const { isDefaultEn, today, lsKey } = resolveDailyLessonContext(skill, opts);
  let jsonStr = '';
  try {
    jsonStr = JSON.stringify(payload);
    if (jsonStr.length > 118000) return;
    localStorage.setItem(lsKey, jsonStr);
  } catch {
    return;
  }

  if (!isDefaultEn) return;

  // Always mirror Web's locked daily English lesson to Telegram so both share 100% identical content
  mirroredLessons.delete(`${today}:${skill}`);
  mirrorDailyLessonToTelegram(skill, today, payload);

  if (state.user && state.db) {
    try {
      const lessonId = `${today}_${skill}`;
      const ref = doc(state.db, 'users', state.user.uid, 'dailyLessons', lessonId);
      const existingSnap = await getDoc(ref);
      if (!existingSnap.exists()) {
        await setDoc(ref, {
          ownerId: state.user.uid,
          date: today,
          skill,
          payloadJson: jsonStr,
          createdAt: serverTimestamp()
        });
      }
    } catch (err) {
      console.info(`Daily lesson save (${skill}) warning:`, err?.message || err);
    }
  }
}

export async function loadAllLearnedVocabFromFirestore() {
  const collected = [];
  if (!state.user || !state.db) return collected;
  try {
    const colRef = collection(state.db, 'users', state.user.uid, 'dailyLessons');
    const q = query(colRef, where('ownerId', '==', state.user.uid));
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (!data || data.skill !== 'vocab' || !data.payloadJson) return;
      try {
        const parsed = JSON.parse(data.payloadJson);
        const words = Array.isArray(parsed?.words) ? parsed.words : [];
        const docDate = String(data.date || parsed?.date || '');
        for (const w of words) {
          if (w && w.word) {
            collected.push({
              word: String(w.word).trim(),
              pronunciation: String(w.pronunciation || '').trim(),
              meaning: String(w.meaning || '').trim(),
              example: String(w.example || '').trim(),
              date: docDate
            });
          }
        }
      } catch {}
    });
  } catch (err) {
    console.info('Historical vocab load skipped:', err?.message || err);
  }
  return collected;
}

export function balanceQuizOptions(items, seedKey = getTodayKey()) {
  if (!Array.isArray(items) || items.length === 0) return items;

  let h = 2166136261 >>> 0;
  const seedStr = `quiz:${seedKey}`;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = (h >>> 0) || 1;
  const rng = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const shuffle = (arr) => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  const firstLen = Math.max(2, Array.isArray(items[0]?.options) ? items[0].options.length : 4);
  const slots = [];
  let offset = Math.floor(rng() * firstLen);
  while (slots.length < items.length) {
    const batch = shuffle(Array.from({ length: firstLen }, (_, i) => (i + offset) % firstLen));
    if (slots.length > 0 && batch.length > 1 && batch[0] === slots[slots.length - 1]) {
      [batch[0], batch[1]] = [batch[1], batch[0]];
    }
    slots.push(...batch);
    offset = (offset + 1) % firstLen;
  }

  return items.map((item, idx) => {
    if (!item || !Array.isArray(item.options) || item.options.length < 2) return item;
    const opts = item.options.map((o) => String(o ?? ''));
    const rawAns = String(item.answer ?? '');
    let correctIdx = opts.findIndex((o) => o === rawAns);
    if (correctIdx === -1) {
      const norm = rawAns.trim().toLowerCase();
      correctIdx = opts.findIndex((o) => o.trim().toLowerCase() === norm);
    }
    if (correctIdx === -1) return item;

    const correctText = opts[correctIdx];
    const distractors = shuffle(opts.filter((_, i) => i !== correctIdx));
    const reordered = [...distractors];
    reordered.splice(slots[idx] % opts.length, 0, correctText);
    return { ...item, options: reordered, answer: correctText };
  });
}

// =========================================================
// ACTIVE STUDY TIMER (AUTO-FLUSHES ACROSS DEVICES)
// =========================================================
let activeTimer = null;

export function startActiveStudyTimer(skill, note = '') {
  stopActiveStudyTimer();
  if (!SKILLS.includes(skill)) return;

  let lastFlush = Date.now();
  const flush = (logSession = false) => {
    const now = Date.now();
    const deltaSec = Math.floor((now - lastFlush) / 1000);
    if (deltaSec >= 1) {
      lastFlush = now;
      addStudySeconds(skill, deltaSec, {
        note: note || `Sesi ${SKILL_META[skill].label} (${detectDeviceLabel()})`,
        logSession
      });
    }
  };

  const intervalId = setInterval(() => {
    if (document.visibilityState === 'visible') {
      flush(false);
    }
  }, 15000);

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      flush(false);
    } else {
      lastFlush = Date.now();
    }
  };

  const onPageHide = () => flush(true);

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPageHide);

  activeTimer = {
    skill,
    stop: () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      flush(true);
    }
  };
}

export function stopActiveStudyTimer() {
  if (activeTimer) {
    activeTimer.stop();
    activeTimer = null;
  }
}

// =========================================================
// TWO-WAY TELEGRAM BRIDGE SYNC
// =========================================================
export async function fetchTelegramStatus() {
  try {
    const res = await fetch(`/api/telegram/status?linkCode=${encodeURIComponent(state.profile.telegramLinkCode)}`);
    if (!res.ok) return null;
    const data = await res.json();
    state.telegramServerConfigured = Boolean(data.configured);
    if (data.linked && !state.profile.telegramLinked) {
      state.profile.telegramLinked = true;
      state.profile.telegramChatId = String(data.chatIdMasked || '');
      saveLocalProfile(state.profile);
      if (state.user && state.db) {
        updateDoc(doc(state.db, 'users', state.user.uid), {
          telegramLinked: true,
          telegramChatId: state.profile.telegramChatId,
          updatedAt: serverTimestamp()
        }).catch(() => {});
      }
    }
    notify();
    return data;
  } catch {
    return null;
  }
}

export async function syncFromTelegram() {
  if (state.syncingTelegram || !state.profile.telegramLinkCode) return { merged: 0 };
  state.syncingTelegram = true;
  try {
    const today = getTodayKey();
    const res = await fetch(
      `/api/telegram/sync?linkCode=${encodeURIComponent(state.profile.telegramLinkCode)}&date=${encodeURIComponent(today)}`
    );
    if (!res.ok) return { merged: 0 };
    const data = await res.json();
    state.telegramServerConfigured = Boolean(data.configured);
    state.lastTelegramSyncAt = new Date().toISOString();

    if (data.linked && !state.profile.telegramLinked) {
      state.profile.telegramLinked = true;
      state.profile.telegramChatId = String(data.chatIdMasked || '');
      saveLocalProfile(state.profile);
      if (state.user && state.db) {
        updateDoc(doc(state.db, 'users', state.user.uid), {
          telegramLinked: true,
          telegramChatId: state.profile.telegramChatId,
          updatedAt: serverTimestamp()
        }).catch(() => {});
      }
    }

    const events = Array.isArray(data.events) ? data.events : [];
    const seen = new Set(state.progress.mergedTelegramEvents || []);
    const newEvents = events.filter((ev) => ev && ev.id && !seen.has(ev.id) && SKILLS.includes(ev.skill));

    if (newEvents.length === 0) {
      notify();
      return { merged: 0 };
    }

    const patch = {};
    const devices = new Set(state.progress.devicesUsed || []);
    devices.add('Telegram');

    newEvents.forEach((ev) => {
      seen.add(ev.id);
      const sec = Math.max(0, Math.min(14400, Math.round(Number(ev.seconds) || 0)));
      const sc = Math.max(0, Math.min(100, Math.round(Number(ev.score) || 0)));
      if (sec > 0) {
        state.progress[`${ev.skill}Seconds`] = Math.min(86400, Number(state.progress[`${ev.skill}Seconds`] || 0) + sec);
        patch[`${ev.skill}Seconds`] = state.progress[`${ev.skill}Seconds`];
      }
      if (sc > 0) {
        state.progress[`${ev.skill}Score`] = Math.max(Number(state.progress[`${ev.skill}Score`] || 0), sc);
        patch[`${ev.skill}Score`] = state.progress[`${ev.skill}Score`];
      }
      if (ev.completed) {
        state.progress[`${ev.skill}Completed`] = true;
        patch[`${ev.skill}Completed`] = true;
      }

      const sessEntry = {
        date: today,
        skill: ev.skill,
        device: 'Telegram',
        source: 'telegram',
        seconds: sec,
        score: sc,
        note: String(ev.note || `Selesai via Telegram (${SKILL_META[ev.skill].label})`).slice(0, 200)
      };
      state.sessions = [sessEntry, ...state.sessions].slice(0, 30);

      if (state.user && state.db) {
        addDoc(collection(state.db, 'users', state.user.uid, 'sessions'), {
          ...sessEntry,
          ownerId: state.user.uid,
          createdAt: serverTimestamp()
        }).catch(() => {});
      }
    });

    state.progress.devicesUsed = Array.from(devices).slice(0, 10);
    state.progress.mergedTelegramEvents = Array.from(seen).slice(-50);
    saveLocalProgress(state.progress);
    saveLocalSessions(state.sessions);

    if (state.user && state.db) {
      const progRef = doc(state.db, 'users', state.user.uid, 'dailyProgress', today);
      await updateDoc(progRef, {
        ...patch,
        devicesUsed: state.progress.devicesUsed,
        mergedTelegramEvents: state.progress.mergedTelegramEvents,
        updatedAt: serverTimestamp()
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${state.user.uid}/dailyProgress/${today}`));
    }

    notify();
    return { merged: newEvents.length };
  } catch (err) {
    console.warn('Telegram sync warning:', err?.message || err);
    return { merged: 0 };
  } finally {
    state.syncingTelegram = false;
  }
}

export async function pushProgressToTelegram(options = {}) {
  if (!state.profile.telegramLinkCode) return;
  try {
    const summary = computeDailySummary(state.progress, state.profile.dailyTargets);
    await fetch('/api/telegram/push-progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        linkCode: state.profile.telegramLinkCode,
        date: getTodayKey(),
        displayName: state.profile.displayName,
        dailyTargets: state.profile.dailyTargets,
        telegramDailyTime: state.profile.telegramDailyTime,
        telegramAutoSend: state.profile.telegramAutoSend,
        progress: state.progress,
        summary,
        notifyMessage: options.silent ? '' : (options.notifyMessage || '')
      })
    });
  } catch {}
}

export async function sendTelegramAction(action, payload = {}) {
  const res = await fetch('/api/telegram/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      linkCode: state.profile.telegramLinkCode,
      action,
      ...payload
    })
  });
  return res.json();
}
