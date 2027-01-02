import { renderHome } from './pages/home.js';
import { renderReading } from './pages/reading.js?v=20261231dailylock';
import { renderWriting } from './pages/writing.js';
import { renderListening } from './pages/listening.js?v=20261231dailylock';
import { renderSpeaking } from './pages/speaking.js?v=20261223resilient';
import { renderVocab } from './pages/vocab.js?v=20261231dailylock';
import { renderGrammar } from './pages/grammar.js?v=20261231dailylock';
import { renderProgress } from './pages/progress.js';
import { renderSettings } from './pages/settings.js';
import {
  initProgressStore,
  startActiveStudyTimer,
  stopActiveStudyTimer,
  subscribeStore
} from './services/progressStore.js';
import { initGlobalWakeLock, subscribeWakeLock } from './services/wakeLock.js';
import {
  applyThemeVars,
  getActiveLang,
  getActiveDialect,
  getLangMeta,
  getDialectMeta,
  subscribeLang
} from './config/langConfig.js';
import { getLangSnapshot } from './services/progressStore.js';

let currentCleanup = null;
let currentPage = 'home';

function setActiveNav(page) {
  const navTarget = ['home', 'progress', 'settings'].includes(page) ? page : 'home';
  document.querySelectorAll('.nav-item').forEach((nav) => {
    nav.classList.toggle('active', nav.getAttribute('data-page') === navTarget);
  });
}

function router(page) {
  currentPage = page;
  if (typeof currentCleanup === 'function') {
    try { currentCleanup(); } catch {}
    currentCleanup = null;
  }
  stopActiveStudyTimer();

  const appContent = document.getElementById('app-content');
  if (!appContent) return;
  appContent.innerHTML = '';
  setActiveNav(page);

  // Auto-accumulate study time across Tablet, HP, and Laptop on all skill pages
  // (Speaking manages its own live call timer directly)
  if (['reading', 'writing', 'listening', 'vocab', 'grammar'].includes(page)) {
    startActiveStudyTimer(page);
  }

  switch (page) {
    case 'home':
      currentCleanup = renderHome(appContent, { onNavigate: router });
      break;
    case 'reading':
      renderReading(appContent);
      break;
    case 'writing':
      renderWriting(appContent);
      break;
    case 'listening':
      renderListening(appContent);
      break;
    case 'speaking':
      currentCleanup = renderSpeaking(appContent);
      break;
    case 'vocab':
      renderVocab(appContent);
      break;
    case 'grammar':
      renderGrammar(appContent);
      break;
    case 'progress':
      currentCleanup = renderProgress(appContent);
      break;
    case 'settings':
      currentCleanup = renderSettings(appContent);
      break;
    default:
      currentCleanup = renderHome(appContent, { onNavigate: router });
  }
}

function initNavListeners() {
  document.querySelectorAll('.nav-item').forEach((item) => {
    item.addEventListener('click', (e) => {
      const target = e.currentTarget.getAttribute('data-page');
      if (target) router(target);
    });
  });
}

function initHeaderIndicators() {
  const badgeContainer = document.querySelector('.user-badge');
  if (!badgeContainer) return;

  badgeContainer.style.display = 'flex';
  badgeContainer.style.alignItems = 'center';
  badgeContainer.style.gap = '6px';

  const wakeBadge = document.createElement('button');
  wakeBadge.type = 'button';
  wakeBadge.title = 'Status Layar Tetap Hidup';
  wakeBadge.style.cssText = 'border:1px solid #dadce0; background:#f4faf6; color:#137333; padding:5px 9px; border-radius:20px; font-size:0.74rem; font-weight:600; cursor:pointer;';
  wakeBadge.onclick = () => router('settings');
  badgeContainer.prepend(wakeBadge);

  subscribeWakeLock((st) => {
    if (!st.enabled) {
      wakeBadge.textContent = '🌙 Layar Normal';
      wakeBadge.style.background = '#f1f3f4';
      wakeBadge.style.color = '#5f6368';
    } else if (st.active) {
      wakeBadge.textContent = '🔆 Layar Hidup';
      wakeBadge.style.background = '#e6f4ea';
      wakeBadge.style.color = '#137333';
    } else {
      wakeBadge.textContent = '🔆 Siaga';
      wakeBadge.style.background = '#fff8e1';
      wakeBadge.style.color = '#8c6d00';
    }
  });

  const logoEl = document.querySelector('.logo');
  const paintHeaderBrand = () => {
    const lang = getActiveLang();
    const dialect = getActiveDialect();
    const meta = getLangMeta(lang);
    applyThemeVars(lang);
    if (logoEl) {
      const dialectTag = lang === 'ar'
        ? ` <small style="font-size:0.65rem; font-weight:700; color:#059669; vertical-align:middle;">${getDialectMeta(dialect).shortLabel}</small>`
        : lang === 'zh'
          ? ` <small style="font-size:0.65rem; font-weight:700; color:#dc2626; vertical-align:middle;">中文</small>`
          : '';
      logoEl.innerHTML = `${meta.brandTitle}<span style="color:${meta.accent};">${meta.brandAccent}</span>${dialectTag}`;
      logoEl.style.cursor = 'pointer';
      logoEl.onclick = () => router('home');
    }
  };
  paintHeaderBrand();

  const streakEl = badgeContainer.querySelector('.streak-fire');
  const paintHeaderScore = (enSnap) => {
    if (!streakEl) return;
    const lang = getActiveLang();
    const activeSnap = lang === 'en' ? enSnap : getLangSnapshot(lang, getActiveDialect());
    streakEl.textContent = `⭐ ${activeSnap.summary.totalPoints || 0} Poin • 🎯 ${activeSnap.summary.overallPct}%`;
  };
  subscribeStore(paintHeaderScore);
  subscribeLang(() => {
    paintHeaderBrand();
    paintHeaderScore(getLangSnapshot('en'));
  });
}

document.addEventListener('DOMContentLoaded', () => {
  applyThemeVars(getActiveLang());
  initGlobalWakeLock();
  initProgressStore();
  initHeaderIndicators();
  initNavListeners();
  subscribeLang(() => {
    // Re-render current route cleanly when language/dialect changes
    router(currentPage);
  });
  router('home');
});
