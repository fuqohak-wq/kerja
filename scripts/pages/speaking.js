import {
  getSnapshot,
  subscribeStore,
  addStudySeconds,
  recordSkillScore,
  formatMinutesSeconds,
  detectDeviceLabel,
  sendTelegramAction
} from '../services/progressStore.js';
import { acquireWakeLock } from '../services/wakeLock.js';
import {
  getActiveLang,
  getActiveDialect,
  getDialectMeta,
  getActiveLangLabel,
  getBcp47Lang,
  getSpeechRecognitionLang
} from '../config/langConfig.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderSpeaking(container) {
  const activeLang = getActiveLang();
  const activeDialect = getActiveDialect();
  const dialectMeta = getDialectMeta(activeDialect);
  const activeLangLabel = getActiveLangLabel(activeLang, activeDialect);
  const activeBcp47 = getBcp47Lang(activeLang, activeDialect);
  const activeSpeechLang = getSpeechRecognitionLang(activeLang, activeDialect);
  const activeLangPromptName = activeLang === 'zh'
    ? 'Mandarin Chinese (普通话)'
    : activeLang === 'ar'
      ? `colloquial ${dialectMeta.label} Arabic (Arab Suqiyyah - ${dialectMeta.desc})`
      : 'English';
  const activeLangDisplayName = activeLang === 'zh'
    ? 'Bahasa Mandarin'
    : activeLang === 'ar'
      ? `Arab Suqiyyah (${dialectMeta.label})`
      : 'Bahasa Inggris';

  const roles = activeLang === 'en'
    ? [
      'Guru Bahasa Inggris',
      'Teman',
      'Barista',
      'Kasir',
      'Guru Agama',
      'Kitab Salaf'
    ]
    : [
      activeLang === 'zh' ? 'Guru Mandarin' : `Guru Arab (${dialectMeta.label})`,
      'Teman',
      'Barista',
      'Kasir',
      'Guru Agama',
      'Kitab Salaf'
    ];

  const initSnap = getSnapshot();
  const initSpk = initSnap.summary.skills.speaking;

  container.innerHTML = `
    <div class="welcome-section" style="text-align:center; margin-bottom:12px;">
      <div style="display:flex; justify-content:center; gap:6px; flex-wrap:wrap; margin-bottom:6px;">
        <span class="ml-badge">${escapeHtml(activeLangLabel)}</span>
        ${activeLang === 'ar' ? `<span class="ml-badge" style="background:#f8fafc;color:#334155;border-color:#cbd5e1;">${escapeHtml(dialectMeta.desc)}</span>` : ''}
      </div>
      <h2 style="margin-bottom:4px;">🎤 AI Speaking</h2>
      <p style="color:var(--text-muted, #5f6368); font-size:0.88rem; margin:0;">Latihan bicara ${escapeHtml(activeLangDisplayName)} langsung seperti telepon.</p>
    </div>

    <div class="reading-container" style="max-width:520px; margin:0 auto; text-align:center;">
      <!-- RINGKASAN HARIAN RINGKAS -->
      <div id="speaking-daily-summary" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px 14px; margin-bottom:14px; text-align:left;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:0.82rem;">
          <span style="font-weight:600; color:#334155;">Target Hari Ini</span>
          <strong id="spk-acc-badge" style="color:#1a73e8;">${formatMinutesSeconds(initSpk.seconds)} / ${initSpk.targetMinutes}:00 (${initSpk.timePct}%)</strong>
        </div>
        <div style="height:6px; background:#e2e8f0; border-radius:999px; overflow:hidden; margin-top:6px;">
          <div id="spk-acc-bar" style="height:100%; width:${initSpk.timePct}%; background:linear-gradient(90deg, #1a73e8, #34a853); transition:width 0.3s ease;"></div>
        </div>
        <div id="spk-devices-note" style="font-size:0.72rem; color:#64748b; margin-top:5px;">
          Perangkat aktif: ${escapeHtml(detectDeviceLabel())}${initSnap.progress.devicesUsed?.length ? ` • Tersinkron: ${escapeHtml(initSnap.progress.devicesUsed.join(', '))}` : ''}
        </div>
      </div>

      <!-- SETUP PANEL (RINGKAS) -->
      <div id="setup-speaking" style="background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:20px; text-align:left; box-shadow:0 2px 10px rgba(0,0,0,0.04);">
        <label style="display:block; margin-bottom:6px; font-weight:600; font-size:0.88rem; color:#202124;">Partner Roleplay</label>
        <select id="select-role" style="width:100%; height:44px; margin-bottom:14px; border-radius:10px; border:1px solid #cbd5e1; padding:0 12px; font-size:0.95rem; background:#fff;">
          ${roles.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('')}
        </select>

        <label style="display:block; margin-bottom:6px; font-weight:600; font-size:0.88rem; color:#202124;">Suara Karakter AI (Natural)</label>
        <select id="select-gender" style="width:100%; height:44px; margin-bottom:10px; border-radius:10px; border:1px solid #cbd5e1; padding:0 12px; font-size:0.9rem; background:#fff;">
          <option value="Zephyr" data-gender="female">👩 Zephyr — Hangat &amp; Paling Natural</option>
          <option value="Kore" data-gender="female">👩 Kore — Lembut &amp; Kalem (Suara Sebelumnya)</option>
          <option value="Aoede" data-gender="female">👩 Aoede — Ekspresif &amp; Ramah</option>
          <option value="Puck" data-gender="male">👨 Puck — Ramah &amp; Hidup</option>
          <option value="Charon" data-gender="male">👨 Charon — Dalam &amp; Mantap (Suara Sebelumnya)</option>
          <option value="Orus" data-gender="male">👨 Orus — Tenang &amp; Profesional</option>
        </select>

        <div id="voice-mode-wrap" style="margin-bottom:16px;">
          <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:6px;">
            <button type="button" class="voice-mode-btn" data-voice-mode="live" style="padding:8px 4px; border-radius:9px; border:1px solid #16a34a; background:#dcfce7; color:#166534; font-size:0.74rem; font-weight:700; cursor:pointer;">🔥 Live Asli</button>
            <button type="button" class="voice-mode-btn" data-voice-mode="instant" style="padding:8px 4px; border-radius:9px; border:1px solid #cbd5e1; background:#f8fafc; color:#334155; font-size:0.74rem; font-weight:600; cursor:pointer;">⚡ Instan HP</button>
            <button type="button" class="voice-mode-btn" data-voice-mode="natural" style="padding:8px 4px; border-radius:9px; border:1px solid #cbd5e1; background:#f8fafc; color:#334155; font-size:0.74rem; font-weight:600; cursor:pointer;">🎙️ Biasa</button>
          </div>
          <div id="voice-mode-note" style="font-size:0.72rem; color:#166534; margin-top:5px; text-align:center;">Panggilan suara real-time (~0,5 dtk) seperti telepon manusia asli. Jalan di HP, Tablet Huawei, &amp; Laptop!</div>
        </div>

        <button id="btn-start-call" class="action-btn" style="width:100%; background:#34a853; color:white; border:none; padding:14px; border-radius:12px; font-weight:700; font-size:1rem; cursor:pointer;">📞 Mulai Panggilan</button>
        <div id="setup-mic-mode-note" style="font-size:0.75rem; color:#047857; background:#ecfdf5; border:1px solid #a7f3d0; border-radius:10px; padding:7px 10px; margin-top:10px; text-align:center;"></div>
        <button id="btn-tg-voice-setup" type="button" style="width:100%; margin-top:10px; background:#f0f9ff; color:#0369a1; border:1px solid #bae6fd; padding:11px; border-radius:12px; font-weight:600; font-size:0.88rem; cursor:pointer;">✈️ Speaking via Telegram (Layar Mati)</button>
        <div id="tg-voice-setup-msg" style="font-size:0.78rem; color:#137333; margin-top:6px; text-align:center;"></div>
        <p style="font-size:0.74rem; color:#64748b; margin:8px 0 0 0; text-align:center; line-height:1.4;">Saat panggilan aktif, pakai <strong>Mode Saku</strong> agar layar hitam hemat baterai tapi mic tetap lancar. Jika HP dikunci penuh, gunakan <strong>Telegram</strong>.</p>
      </div>

      <!-- CALL ACTIVE PANEL (SIMPLE PHONE CALL STYLE) -->
      <div id="call-active" style="display:none; background:#fff; border:1px solid #e2e8f0; border-radius:20px; padding:24px 16px 18px; text-align:center; box-shadow:0 6px 20px rgba(15,23,42,0.06);">
        <div style="width:68px; height:68px; margin:0 auto 10px; border-radius:50%; background:linear-gradient(135deg, #dbeafe, #dcfce7); display:flex; align-items:center; justify-content:center; font-size:2rem; animation: pulse 1.8s infinite;">📞</div>
        <div id="call-role-label" style="font-size:1rem; color:#0f172a; font-weight:700;"></div>
        <div id="voice-source-badge" style="display:inline-block; margin-top:4px; padding:3px 10px; border-radius:999px; font-size:0.72rem; font-weight:600; background:#dcfce7; color:#166534;"></div>
        <div id="call-timer" style="font-weight:700; font-size:1.75rem; color:#1a73e8; margin:4px 0 2px; letter-spacing:0.5px;">00:00</div>
        <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap; font-size:0.78rem; color:#64748b; margin-bottom:14px;">
          <span id="call-total-timer">Total: ${formatMinutesSeconds(initSpk.seconds)} / ${initSpk.targetMinutes}:00</span>
          <span>•</span>
          <span id="call-turns">0 interaksi</span>
        </div>

        <div id="call-status" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:14px; padding:14px; margin-bottom:10px; color:#1e293b; font-size:0.95rem; line-height:1.45; min-height:58px;">Menghubungkan...</div>

        <!-- INDIKATOR MIC TIPIS & RAPI -->
        <div id="mic-level-wrap" style="margin-bottom:10px; text-align:left;">
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.72rem; color:#64748b; margin-bottom:4px;">
            <span id="mic-level-state">🎙️ Siap mendengar</span>
            <strong id="mic-level-pct" style="color:#64748b;">0%</strong>
          </div>
          <div style="height:5px; background:#e2e8f0; border-radius:999px; overflow:hidden;">
            <div id="mic-level-bar" style="height:100%; width:0%; background:#94a3b8; transition:width 0.08s linear, background-color 0.12s ease;"></div>
          </div>
          <div id="pause-progress-track" style="height:3px; background:#fef3c7; border-radius:999px; overflow:hidden; margin-top:4px; opacity:0; transition:opacity 0.2s ease;">
            <div id="pause-progress-bar" style="height:100%; width:0%; background:#f59e0b; transition:width 0.08s linear;"></div>
          </div>
        </div>

        <!-- PILIHAN JEDA AKHIR BICARA (OTOMATIS TANPA BATAS DURASI) -->
        <div id="pause-selector-wrap" style="margin-bottom:14px; text-align:left;">
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.72rem; color:#475569; margin-bottom:5px;">
            <span style="font-weight:600;">⏸️ Jeda Akhir Bicara (bebas panjang)</span>
            <span id="pause-active-label" style="color:#1a73e8; font-weight:600;">4.0 dtk</span>
          </div>
          <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:6px;">
            <button type="button" class="pause-opt-btn" data-pause-ms="2500" style="padding:7px 4px; border-radius:8px; border:1px solid #cbd5e1; background:#f8fafc; color:#334155; font-size:0.74rem; font-weight:600; cursor:pointer;">Cepat 2.5s</button>
            <button type="button" class="pause-opt-btn" data-pause-ms="4000" style="padding:7px 4px; border-radius:8px; border:1px solid #1a73e8; background:#e8f0fe; color:#185abc; font-size:0.74rem; font-weight:700; cursor:pointer;">Nyaman 4.0s</button>
            <button type="button" class="pause-opt-btn" data-pause-ms="6000" style="padding:7px 4px; border-radius:8px; border:1px solid #cbd5e1; background:#f8fafc; color:#334155; font-size:0.74rem; font-weight:600; cursor:pointer;">Santai 6.0s</button>
          </div>
        </div>

        <!-- KONTROL UTAMA 2x2 (SEPERTI TELEPON SUNGGUHAN) -->
        <div style="display:grid; grid-template-columns: repeat(2, 1fr); gap:8px; margin-bottom:12px;">
          <button id="btn-toggle-mic" type="button" style="background:#e6f4ea; color:#137333; border:1px solid #86efac; padding:11px 10px; border-radius:12px; font-weight:600; cursor:pointer; font-size:0.84rem;">🟢 Mic Aktif</button>
          <button id="btn-pocket-mode" type="button" style="background:#0f172a; color:#fff; border:1px solid #0f172a; padding:11px 10px; border-radius:12px; font-weight:600; cursor:pointer; font-size:0.84rem;">🕶️ Mode Saku</button>
          <button id="btn-repeat-ai" type="button" style="background:#f8fafc; color:#334155; border:1px solid #cbd5e1; padding:10px 10px; border-radius:12px; font-weight:600; cursor:pointer; font-size:0.84rem;">🔁 Ulangi AI</button>
          <button id="btn-tg-voice-active" type="button" style="background:#f0f9ff; color:#0369a1; border:1px solid #bae6fd; padding:10px 10px; border-radius:12px; font-weight:600; cursor:pointer; font-size:0.84rem;">✈️ ke Telegram</button>
        </div>

        <!-- TOMBOL AKHIRI -->
        <button id="btn-end-call" type="button" style="background:#ea4335; color:white; border:none; padding:13px 20px; border-radius:12px; font-weight:700; cursor:pointer; font-size:0.95rem; width:100%; margin-bottom:10px;">🛑 Akhiri &amp; Simpan Rapor</button>

        <!-- TRANSKRIP & KETIK MANUAL (TERSEMBUNYI AGAR TAMPILAN BERSIH) -->
        <details style="text-align:left; background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:8px 12px; margin-top:4px;">
          <summary style="cursor:pointer; font-size:0.8rem; font-weight:600; color:#475569; outline:none;">💬 Transkrip &amp; Ketik Manual</summary>
          <div style="margin-top:10px;">
            <div id="call-transcript" style="max-height:150px; overflow-y:auto; text-align:left; background:#fff; border:1px solid #e2e8f0; border-radius:8px; padding:10px; margin-bottom:8px; font-size:0.82rem;"></div>
            <form id="manual-speak-form" style="display:flex; gap:6px; margin-bottom:8px;">
              <input id="manual-speak-input" ${activeLang === 'ar' ? 'dir="rtl"' : ''} type="text" placeholder="Ketik balasan ${escapeHtml(activeLangDisplayName)}..." style="flex:1; padding:9px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.86rem;">
              <button type="submit" style="background:#1a73e8; color:#fff; border:none; padding:9px 12px; border-radius:8px; font-weight:600; cursor:pointer; font-size:0.85rem;">Kirim</button>
            </form>
            <label style="display:block; font-size:0.75rem; font-weight:600; color:#475569; margin-bottom:4px;">Mesin Mikrofon</label>
            <select id="select-mic-engine" style="width:100%; padding:7px 9px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.8rem; background:#fff; margin-bottom:8px;">
              <option value="auto">✨ Otomatis (HP → Google Speech, Huawei/Tablet → Live)</option>
              <option value="google">🎙️ Google Speech (Paksa)</option>
              <option value="vad">📡 Live Otomatis — WAV Universal (Paksa)</option>
            </select>
            <button id="btn-record-clip" type="button" style="width:100%; background:#ecfdf5; color:#047857; border:1px solid #6ee7b7; padding:8px 12px; border-radius:8px; font-weight:600; cursor:pointer; font-size:0.8rem;">📡 Sambungkan Ulang Mic Live</button>
            <p id="mic-compat-hint" style="font-size:0.72rem; color:#64748b; margin:6px 0 0; line-height:1.35;">Mode <strong>Otomatis</strong> memilih <strong>Google Speech</strong> di HP dan <strong>Live Otomatis</strong> di tablet/Huawei. Anda tetap bisa mengubahnya manual di atas.</p>
          </div>
        </details>
      </div>

      <!-- RAPOR HASIL EVALUASI -->
      <div id="speaking-report" style="display:none; text-align:left; background:#fff; border:1px solid #dadce0; border-radius:16px; padding:22px; box-shadow:0 4px 12px rgba(0,0,0,0.05);"></div>
    </div>

    <!-- OVERLAY MODE SAKU (OLED Pure Black Hemat Baterai & Layar Tetap Hidup Halus) -->
    <div id="pocket-overlay" style="display:none; position:fixed; top:0; left:0; width:100vw; height:100vh; background:#000000; z-index:99999; justify-content:center; align-items:center; flex-direction:column; color:#2b2b2b; user-select:none; -webkit-user-select:none;">
      <div id="pocket-status-dot" style="width:16px; height:16px; border-radius:50%; background:#1a3a2a; margin-bottom:18px; animation: pulse 2.2s infinite;"></div>
      <p id="pocket-status-text" style="color:#404040; font-size:0.9rem; font-weight:500; margin:0 24px; text-align:center;">Mode Saku Aktif — Bicara Langsung</p>
      <p style="color:#262626; font-size:0.75rem; margin-top:10px; text-align:center;">Ketuk 2x buka layar • Ketuk 3x ulangi AI • Tombol headset aktif</p>
    </div>

    <style>
      @keyframes pulse { 0% { transform: scale(1); } 50% { transform: scale(1.06); } 100% { transform: scale(1); } }
    </style>
  `;

  const startBtn = container.querySelector('#btn-start-call');
  const endBtn = container.querySelector('#btn-end-call');
  const toggleMicBtn = container.querySelector('#btn-toggle-mic');
  const micEngineSelect = container.querySelector('#select-mic-engine');
  const recordClipBtn = container.querySelector('#btn-record-clip');
  const micCompatHint = container.querySelector('#mic-compat-hint');
  const micLevelBar = container.querySelector('#mic-level-bar');
  const micLevelPct = container.querySelector('#mic-level-pct');
  const micLevelState = container.querySelector('#mic-level-state');
  const pauseProgressTrack = container.querySelector('#pause-progress-track');
  const pauseProgressBar = container.querySelector('#pause-progress-bar');
  const pauseActiveLabel = container.querySelector('#pause-active-label');
  const pauseOptBtns = Array.from(container.querySelectorAll('.pause-opt-btn'));
  const repeatBtn = container.querySelector('#btn-repeat-ai');
  const pocketBtn = container.querySelector('#btn-pocket-mode');
  const pocketOverlay = container.querySelector('#pocket-overlay');
  const pocketDot = container.querySelector('#pocket-status-dot');
  const pocketText = container.querySelector('#pocket-status-text');
  const tgVoiceSetupBtn = container.querySelector('#btn-tg-voice-setup');
  const tgVoiceSetupMsg = container.querySelector('#tg-voice-setup-msg');
  const tgVoiceActiveBtn = container.querySelector('#btn-tg-voice-active');
  const setupDiv = container.querySelector('#setup-speaking');
  const activeDiv = container.querySelector('#call-active');
  const roleLabel = container.querySelector('#call-role-label');
  const statusTxt = container.querySelector('#call-status');
  const transcriptBox = container.querySelector('#call-transcript');
  const manualForm = container.querySelector('#manual-speak-form');
  const manualInput = container.querySelector('#manual-speak-input');
  const reportDiv = container.querySelector('#speaking-report');
  const timerTxt = container.querySelector('#call-timer');
  const totalTimerTxt = container.querySelector('#call-total-timer');
  const turnsTxt = container.querySelector('#call-turns');
  const accBadge = container.querySelector('#spk-acc-badge');
  const accBar = container.querySelector('#spk-acc-bar');
  const devicesNote = container.querySelector('#spk-devices-note');

  const voiceSourceBadge = container.querySelector('#voice-source-badge');
  const voiceSelectEl = container.querySelector('#select-gender');
  const VOICE_NAME_KEY = 'inggrisku_voice_name_v1';
  const MALE_VOICE_SET = new Set(['Puck', 'Charon', 'Orus']);
  try {
    const savedVoice = localStorage.getItem(VOICE_NAME_KEY);
    if (savedVoice && voiceSelectEl && Array.from(voiceSelectEl.options).some((o) => o.value === savedVoice)) {
      voiceSelectEl.value = savedVoice;
    }
  } catch {}
  if (voiceSelectEl) {
    voiceSelectEl.addEventListener('change', () => {
      try { localStorage.setItem(VOICE_NAME_KEY, voiceSelectEl.value); } catch {}
    });
  }
  const setVoiceBadge = (text, bg = '#dcfce7', color = '#166534') => {
    if (!voiceSourceBadge) return;
    voiceSourceBadge.textContent = text;
    voiceSourceBadge.style.background = bg;
    voiceSourceBadge.style.color = color;
  };
  let chatHistory = [];
  let recognition = null;
  let currentRole = roles[0];
  let chosenVoice = voiceSelectEl?.value || 'Zephyr';
  let chosenGender = MALE_VOICE_SET.has(chosenVoice) ? 'male' : 'female';
  let lastAiReply = '';
  let isListening = false;
  let isCallActive = false;
  let isAISpeaking = false;
  let isRequestInFlight = false;
  let silenceTimer = null;
  let ttsWatchdog = null;
  let ttsResumeTimer = null;
  let ttsStartCheckTimer = null;
  let currentAudioSource = null;
  let currentHtmlAudio = null;
  let unlockedHtmlAudio = null;
  let currentAudioBlobUrl = '';
  let ttsPlaybackGen = 0;
  let echoGuardTimer = null;
  const ttsAudioCache = new Map();
  let audioCtx = null;
  let cachedVoices = [];
  const SILENT_WAV_DATA_URL = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

  const VOICE_MODE_KEY = 'inggrisku_voice_mode_v2';
  const voiceModeBtns = Array.from(container.querySelectorAll('.voice-mode-btn'));
  const voiceModeNote = container.querySelector('#voice-mode-note');
  let voiceMode = 'live';
  try {
    const savedMode = localStorage.getItem(VOICE_MODE_KEY);
    if (savedMode === 'live' || savedMode === 'instant' || savedMode === 'natural') {
      voiceMode = savedMode;
    }
  } catch {}
  const syncVoiceModeUI = () => {
    voiceModeBtns.forEach((btn) => {
      const active = btn.dataset.voiceMode === voiceMode;
      const isLive = btn.dataset.voiceMode === 'live';
      btn.style.borderColor = active ? (isLive ? '#16a34a' : '#1a73e8') : '#cbd5e1';
      btn.style.background = active ? (isLive ? '#dcfce7' : '#e8f0fe') : '#f8fafc';
      btn.style.color = active ? (isLive ? '#166534' : '#185abc') : '#334155';
      btn.style.fontWeight = active ? '700' : '600';
    });
    if (voiceModeNote) {
      if (voiceMode === 'live') {
        voiceModeNote.style.color = '#166534';
        voiceModeNote.textContent = 'Panggilan suara real-time (~0,5 dtk) seperti telepon manusia asli. Jalan di HP, Tablet Huawei, & Laptop!';
      } else if (voiceMode === 'instant') {
        voiceModeNote.style.color = '#64748b';
        voiceModeNote.textContent = 'Suara langsung keluar bareng tulisan (~0,9 dtk) memakai suara bawaan HP/browser.';
      } else {
        voiceModeNote.style.color = '#64748b';
        voiceModeNote.textContent = 'Mode bergantian klasik dengan suara Gemini TTS (~3 dtk).';
      }
    }
  };
  syncVoiceModeUI();
  voiceModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.voiceMode;
      if (next !== 'live' && next !== 'instant' && next !== 'natural') return;
      voiceMode = next;
      try { localStorage.setItem(VOICE_MODE_KEY, voiceMode); } catch {}
      syncVoiceModeUI();
    });
  });

  // ==========================================
  // GEMINI 4 LIVE REAL-TIME STREAMING ENGINE (smooth AudioWorklet jitter buffer!)
  // ==========================================
  let liveSessionActive = false;
  let liveWs = null;
  let liveInputCtx = null;
  let liveOutputCtx = null;
  let liveOutputWorklet = null;
  let liveOutputFallbackNode = null;
  let liveOutputGain = null;
  let liveOutputReady = false;
  let liveOutputUseFallback = false;
  let liveWorkletBlobUrl = null;
  let liveWorkletLoadedCtx = null;
  let liveMicStream = null;
  let liveMicSource = null;
  let liveMicProcessor = null;
  let liveMuteGain = null;
  let liveMuted = false;
  let liveUserTranscriptBuf = '';
  let liveModelTranscriptBuf = '';
  let liveConnectTimer = null;
  let liveReconnectTimer = null;
  let liveHealthTimer = null;
  let liveResumeHandle = '';
  let livePendingGoAway = false;
  let liveReconnectAttempts = 0;
  let liveEverConnected = false;
  let liveReconnecting = false;
  let liveUserStopped = false;
  let liveBufferedHighSince = 0;
  let liveActiveVoiceName = 'Zephyr';
  let liveCurrentPrebufferMs = 450;
  let liveMsgSeqChain = Promise.resolve();
  const liveTextDecoder = new TextDecoder('utf-8');

  // Shared continuous FIFO state ONLY used when AudioWorklet isn't available
  let fbQueue = [];
  let fbIntIdx = 0;
  let fbFrac = 0;
  let fbTotalSamples = 0;
  let fbPlaying = false;
  let fbTurnEnded = false;
  let fbTurnHadUnderrun = false;
  let fbCleanTurns = 0;
  let fbTargetPrebufferMs = 450;
  let fbFadeGain = 0;
  let fbLastSample = 0;

  const LIVE_WORKLET_CODE = `
class InggriskuJitterPlayer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.srcRate = 24000;
    this.step = this.srcRate / sampleRate;
    this.queue = [];
    this.intIdx = 0;
    this.frac = 0;
    this.totalSamples = 0;
    this.playing = false;
    this.turnEnded = false;
    this.turnHadUnderrun = false;
    this.cleanTurns = 0;
    this.minPrebufferMs = 450;
    this.maxPrebufferMs = 950;
    this.targetPrebufferMs = 450;
    this.fadeGain = 0;
    this.fadeStep = 1 / Math.max(48, Math.round(sampleRate * 0.006));
    this.lastSample = 0;

    this.port.onmessage = (e) => {
      const d = e.data;
      if (!d) return;
      if (d.type === 'chunk' && d.samples && d.samples.length > 0) {
        this.turnEnded = false;
        this.queue.push(d.samples);
        this.totalSamples += d.samples.length;
      } else if (d.type === 'turnComplete') {
        this.turnEnded = true;
      } else if (d.type === 'flush') {
        this.queue = [];
        this.intIdx = 0;
        this.frac = 0;
        this.totalSamples = 0;
        this.playing = false;
        this.turnEnded = false;
        this.turnHadUnderrun = false;
        this.fadeGain = 0;
      } else if (d.type === 'resetTarget') {
        this.targetPrebufferMs = this.minPrebufferMs;
        this.cleanTurns = 0;
      }
    };
  }

  peek(offset) {
    let idx = this.intIdx + offset;
    for (let q = 0; q < this.queue.length; q++) {
      const arr = this.queue[q];
      if (idx < arr.length) return arr[idx];
      idx -= arr.length;
    }
    return 0;
  }

  advanceOne() {
    this.intIdx++;
    this.totalSamples--;
    while (this.queue.length > 0 && this.intIdx >= this.queue[0].length) {
      this.intIdx -= this.queue[0].length;
      this.queue.shift();
    }
  }

  emitState(playing, underrun) {
    this.port.postMessage({
      type: 'state',
      playing,
      underrun,
      prebufferMs: this.targetPrebufferMs
    });
  }

  process(inputs, outputs) {
    const out = outputs[0][0];
    if (!out) return true;
    const minSamples = Math.round((this.targetPrebufferMs / 1000) * this.srcRate);

    for (let i = 0; i < out.length; i++) {
      if (!this.playing) {
        if (this.totalSamples >= minSamples || (this.turnEnded && this.totalSamples > 0)) {
          this.playing = true;
          this.emitState(true, false);
        } else {
          // Decay any interrupted/underrun tail smoothly to zero (zero clicks!)
          this.lastSample *= 0.88;
          if (Math.abs(this.lastSample) < 0.0004) this.lastSample = 0;
          out[i] = this.lastSample;
          continue;
        }
      }

      if (this.totalSamples <= 0) {
        if (this.turnEnded) {
          this.playing = false;
          this.turnEnded = false;
          this.fadeGain = 0;
          if (!this.turnHadUnderrun) {
            this.cleanTurns++;
            if (this.cleanTurns >= 3 && this.targetPrebufferMs > this.minPrebufferMs) {
              this.targetPrebufferMs = Math.max(this.minPrebufferMs, this.targetPrebufferMs - 100);
              this.cleanTurns = 0;
            }
          }
          this.turnHadUnderrun = false;
          this.emitState(false, false);
        } else {
          // Mid-sentence jitter underrun: adaptively widen cushion for smooth rest of call
          this.playing = false;
          this.fadeGain = 0;
          this.turnHadUnderrun = true;
          this.cleanTurns = 0;
          this.targetPrebufferMs = Math.min(this.maxPrebufferMs, this.targetPrebufferMs + 180);
          this.emitState(false, true);
        }
        this.lastSample *= 0.88;
        if (Math.abs(this.lastSample) < 0.0004) this.lastSample = 0;
        out[i] = this.lastSample;
        continue;
      }

      const s0 = this.peek(0);
      const s1 = this.totalSamples > 1 ? this.peek(1) : s0;
      const sample = s0 + (s1 - s0) * this.frac;
      if (this.fadeGain < 1) {
        this.fadeGain = Math.min(1, this.fadeGain + this.fadeStep);
      }
      const val = sample * this.fadeGain;
      this.lastSample = val;
      out[i] = val;

      this.frac += this.step;
      while (this.frac >= 1 && this.totalSamples > 0) {
        this.frac -= 1;
        this.advanceOne();
      }
    }
    return true;
  }
}
registerProcessor('inggrisku-jitter-player', InggriskuJitterPlayer);
`;

  function handleLivePlaybackState(state) {
    if (!state || !liveSessionActive || !isCallActive) return;
    const prevMs = liveCurrentPrebufferMs;
    if (typeof state.prebufferMs === 'number') {
      liveCurrentPrebufferMs = state.prebufferMs;
    }
    if (state.playing) {
      isAISpeaking = true;
    } else if (!state.underrun) {
      isAISpeaking = false;
      updatePocketVisual('Giliranmu bicara...', '#1a5c38');
    }
    if (state.underrun || liveCurrentPrebufferMs !== prevMs) {
      if (liveCurrentPrebufferMs > 450) {
        setVoiceBadge(`🟡 Live Adaptif (${liveCurrentPrebufferMs}ms): ${liveActiveVoiceName}`, '#fef3c7', '#92400e');
      } else {
        setVoiceBadge(`🟢 Live Halus (${liveCurrentPrebufferMs}ms): ${liveActiveVoiceName}`, '#dcfce7', '#166534');
      }
    }
  }

  function resetFallbackPlayerState(resetTarget = false) {
    fbQueue = [];
    fbIntIdx = 0;
    fbFrac = 0;
    fbTotalSamples = 0;
    fbPlaying = false;
    fbTurnEnded = false;
    fbTurnHadUnderrun = false;
    fbFadeGain = 0;
    if (resetTarget) {
      fbTargetPrebufferMs = 450;
      fbCleanTurns = 0;
    }
  }

  function fbPeek(offset) {
    let idx = fbIntIdx + offset;
    for (let q = 0; q < fbQueue.length; q++) {
      const arr = fbQueue[q];
      if (idx < arr.length) return arr[idx];
      idx -= arr.length;
    }
    return 0;
  }

  function fbAdvanceOne() {
    fbIntIdx++;
    fbTotalSamples--;
    while (fbQueue.length > 0 && fbIntIdx >= fbQueue[0].length) {
      fbIntIdx -= fbQueue[0].length;
      fbQueue.shift();
    }
  }

  function arrayBufferToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function float32ResampleToPcm16Base64(inputFloat32, inputRate, targetRate = 16000) {
    if (!inputFloat32 || inputFloat32.length === 0) return '';
    const srcRate = Math.max(8000, Number(inputRate) || 48000);
    let outLen = inputFloat32.length;
    const ratio = srcRate / targetRate;
    if (srcRate !== targetRate) {
      outLen = Math.max(1, Math.floor(inputFloat32.length / ratio));
    }
    const pcm16 = new Int16Array(outLen);
    if (srcRate === targetRate) {
      for (let i = 0; i < outLen; i++) {
        const s = Math.max(-1, Math.min(1, inputFloat32[i]));
        pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
    } else {
      for (let i = 0; i < outLen; i++) {
        const start = Math.floor(i * ratio);
        const end = Math.min(inputFloat32.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
        let sum = 0;
        let count = 0;
        for (let j = start; j < end; j++) {
          sum += inputFloat32[j];
          count++;
        }
        const s = Math.max(-1, Math.min(1, count > 0 ? sum / count : 0));
        pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
    }
    return arrayBufferToBase64(new Uint8Array(pcm16.buffer));
  }

  function ensureLiveOutputCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!liveOutputCtx || liveOutputCtx.state === 'closed') {
      // Device-native sample rate lets our continuous resampler feed hardware cleanly without SCO telephony artifacts
      liveOutputCtx = new AC();
      liveWorkletLoadedCtx = null;
      liveOutputReady = false;
    }
    if (liveOutputCtx.state === 'suspended') {
      liveOutputCtx.resume().catch(() => {});
    }
    return liveOutputCtx;
  }

  function detachLiveOutputNodes() {
    if (liveOutputWorklet) {
      try { liveOutputWorklet.port.onmessage = null; liveOutputWorklet.disconnect(); } catch {}
      liveOutputWorklet = null;
    }
    if (liveOutputFallbackNode) {
      try { liveOutputFallbackNode.onaudioprocess = null; liveOutputFallbackNode.disconnect(); } catch {}
      liveOutputFallbackNode = null;
    }
    if (liveOutputGain) {
      try { liveOutputGain.disconnect(); } catch {}
      liveOutputGain = null;
    }
    liveOutputReady = false;
    liveOutputUseFallback = false;
  }

  async function initLiveOutputPipeline() {
    const ctx = ensureLiveOutputCtx();
    if (!ctx) return false;
    detachLiveOutputNodes();
    resetFallbackPlayerState(true);
    liveCurrentPrebufferMs = 450;

    const gain = ctx.createGain();
    gain.gain.value = 1.0;
    gain.connect(ctx.destination);
    liveOutputGain = gain;

    // Preferred: dedicated real-time audio-thread AudioWorklet (immune to mobile UI/GC stuttering!)
    if (ctx.audioWorklet && typeof window.AudioWorkletNode === 'function') {
      try {
        if (liveWorkletLoadedCtx !== ctx) {
          if (liveWorkletBlobUrl) {
            try { URL.revokeObjectURL(liveWorkletBlobUrl); } catch {}
            liveWorkletBlobUrl = null;
          }
          const blob = new Blob([LIVE_WORKLET_CODE], { type: 'application/javascript' });
          liveWorkletBlobUrl = URL.createObjectURL(blob);
          await ctx.audioWorklet.addModule(liveWorkletBlobUrl);
          liveWorkletLoadedCtx = ctx;
          try { URL.revokeObjectURL(liveWorkletBlobUrl); } catch {}
          liveWorkletBlobUrl = null;
        }
        const node = new window.AudioWorkletNode(ctx, 'inggrisku-jitter-player', {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [1]
        });
        node.port.onmessage = (e) => {
          if (e.data?.type === 'state') handleLivePlaybackState(e.data);
        };
        node.connect(gain);
        liveOutputWorklet = node;
        liveOutputUseFallback = false;
        liveOutputReady = true;
        return true;
      } catch (err) {
        console.warn('AudioWorklet unavailable, using continuous ScriptProcessor fallback:', err?.message || err);
      }
    }

    // Fallback for older Huawei/Android WebViews: continuous ring player inside ScriptProcessorNode(4096)
    try {
      const step = 24000 / Math.max(8000, ctx.sampleRate || 48000);
      const fadeStep = 1 / Math.max(48, Math.round((ctx.sampleRate || 48000) * 0.006));
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = (ev) => {
        const out = ev.outputBuffer.getChannelData(0);
        const minSamples = Math.round((fbTargetPrebufferMs / 1000) * 24000);
        for (let i = 0; i < out.length; i++) {
          if (!fbPlaying) {
            if (fbTotalSamples >= minSamples || (fbTurnEnded && fbTotalSamples > 0)) {
              fbPlaying = true;
              handleLivePlaybackState({ playing: true, underrun: false, prebufferMs: fbTargetPrebufferMs });
            } else {
              fbLastSample *= 0.88;
              if (Math.abs(fbLastSample) < 0.0004) fbLastSample = 0;
              out[i] = fbLastSample;
              continue;
            }
          }
          if (fbTotalSamples <= 0) {
            if (fbTurnEnded) {
              fbPlaying = false;
              fbTurnEnded = false;
              fbFadeGain = 0;
              if (!fbTurnHadUnderrun) {
                fbCleanTurns++;
                if (fbCleanTurns >= 3 && fbTargetPrebufferMs > 450) {
                  fbTargetPrebufferMs = Math.max(450, fbTargetPrebufferMs - 100);
                  fbCleanTurns = 0;
                }
              }
              fbTurnHadUnderrun = false;
              handleLivePlaybackState({ playing: false, underrun: false, prebufferMs: fbTargetPrebufferMs });
            } else {
              fbPlaying = false;
              fbFadeGain = 0;
              fbTurnHadUnderrun = true;
              fbCleanTurns = 0;
              fbTargetPrebufferMs = Math.min(950, fbTargetPrebufferMs + 180);
              handleLivePlaybackState({ playing: false, underrun: true, prebufferMs: fbTargetPrebufferMs });
            }
            fbLastSample *= 0.88;
            if (Math.abs(fbLastSample) < 0.0004) fbLastSample = 0;
            out[i] = fbLastSample;
            continue;
          }
          const s0 = fbPeek(0);
          const s1 = fbTotalSamples > 1 ? fbPeek(1) : s0;
          const sample = s0 + (s1 - s0) * fbFrac;
          if (fbFadeGain < 1) fbFadeGain = Math.min(1, fbFadeGain + fadeStep);
          const val = sample * fbFadeGain;
          fbLastSample = val;
          out[i] = val;
          fbFrac += step;
          while (fbFrac >= 1 && fbTotalSamples > 0) {
            fbFrac -= 1;
            fbAdvanceOne();
          }
        }
      };
      proc.connect(gain);
      liveOutputFallbackNode = proc;
      liveOutputUseFallback = true;
      liveOutputReady = true;
      return true;
    } catch (err) {
      console.warn('Fallback Live player init failed:', err?.message || err);
      return false;
    }
  }

  function clearLivePlaybackQueue() {
    if (liveOutputWorklet) {
      try { liveOutputWorklet.port.postMessage({ type: 'flush' }); } catch {}
    }
    resetFallbackPlayerState(false);
    isAISpeaking = false;
  }

  function markLiveTurnCompleteAudio() {
    if (liveOutputWorklet) {
      try { liveOutputWorklet.port.postMessage({ type: 'turnComplete' }); } catch {}
    } else if (liveOutputUseFallback) {
      fbTurnEnded = true;
    }
  }

  function decodeBase64Pcm24kToFloat32(base64Pcm) {
    const binary = atob(base64Pcm);
    const byteLen = binary.length - (binary.length % 2);
    if (byteLen < 2) return null;
    const bytes = new Uint8Array(byteLen);
    for (let i = 0; i < byteLen; i++) bytes[i] = binary.charCodeAt(i);
    const samples = byteLen / 2;
    const float32 = new Float32Array(samples);
    const dv = new DataView(bytes.buffer);
    for (let i = 0; i < samples; i++) {
      float32[i] = dv.getInt16(i * 2, true) / 32768;
    }
    return float32;
  }

  function playLivePcm24kChunk(base64Pcm) {
    if (!liveSessionActive || !isCallActive || !base64Pcm || !liveOutputReady) return;
    if (liveOutputCtx && liveOutputCtx.state === 'suspended') {
      liveOutputCtx.resume().catch(() => {});
    }
    try {
      const float32 = decodeBase64Pcm24kToFloat32(base64Pcm);
      if (!float32 || float32.length === 0) return;
      if (liveOutputWorklet) {
        // Zero-copy transfer directly into the real-time audio thread!
        liveOutputWorklet.port.postMessage({ type: 'chunk', samples: float32 }, [float32.buffer]);
      } else if (liveOutputUseFallback) {
        fbTurnEnded = false;
        fbQueue.push(float32);
        fbTotalSamples += float32.length;
      }
    } catch (err) {
      console.warn('Live PCM chunk playback warning:', err?.message || err);
    }
  }

  function flushLiveTranscripts(forceUser = false) {
    const uText = liveUserTranscriptBuf.trim();
    if (uText && (forceUser || liveModelTranscriptBuf.trim().length > 0)) {
      liveUserTranscriptBuf = '';
      ensureTimerStarted();
      userTurnCount++;
      turnsTxt.textContent = `${userTurnCount} interaksi`;
      chatHistory.push({ role: 'user', text: uText });
      appendTranscript('user', uText);
    }
    const mText = liveModelTranscriptBuf.trim();
    if (mText && !forceUser) {
      liveModelTranscriptBuf = '';
      lastAiReply = mText;
      chatHistory.push({ role: 'model', text: mText });
      appendTranscript('model', mText);
    }
  }

  function updateLiveMicBtnUI() {
    if (!toggleMicBtn) return;
    if (liveMuted) {
      toggleMicBtn.textContent = '🔇 Mic Dijeda';
      toggleMicBtn.style.background = '#f1f5f9';
      toggleMicBtn.style.color = '#475569';
      toggleMicBtn.style.borderColor = '#cbd5e1';
    } else {
      toggleMicBtn.textContent = '🟢 Live Aktif';
      toggleMicBtn.style.background = '#dcfce7';
      toggleMicBtn.style.color = '#166534';
      toggleMicBtn.style.borderColor = '#86efac';
    }
  }

  function clearLiveTimers() {
    if (liveConnectTimer) {
      clearTimeout(liveConnectTimer);
      liveConnectTimer = null;
    }
    if (liveReconnectTimer) {
      clearTimeout(liveReconnectTimer);
      liveReconnectTimer = null;
    }
    if (liveHealthTimer) {
      clearInterval(liveHealthTimer);
      liveHealthTimer = null;
    }
  }

  function disconnectLiveMicPump() {
    if (liveMicProcessor) {
      try { liveMicProcessor.onaudioprocess = null; liveMicProcessor.disconnect(); } catch {}
      liveMicProcessor = null;
    }
    if (liveMuteGain) {
      try { liveMuteGain.disconnect(); } catch {}
      liveMuteGain = null;
    }
    if (liveMicSource) {
      try { liveMicSource.disconnect(); } catch {}
      liveMicSource = null;
    }
  }

  function disconnectLiveSocketOnly() {
    if (liveConnectTimer) {
      clearTimeout(liveConnectTimer);
      liveConnectTimer = null;
    }
    liveMsgSeqChain = Promise.resolve();
    liveBufferedHighSince = 0;
    disconnectLiveMicPump();
    if (liveWs) {
      try {
        liveWs.onopen = null;
        liveWs.onmessage = null;
        liveWs.onerror = null;
        liveWs.onclose = null;
        liveWs.close();
      } catch {}
      liveWs = null;
    }
  }

  function stopLiveCallMode() {
    liveUserStopped = true;
    liveSessionActive = false;
    liveReconnecting = false;
    liveEverConnected = false;
    livePendingGoAway = false;
    liveReconnectAttempts = 0;
    liveResumeHandle = '';
    liveMuted = false;
    clearLiveTimers();
    clearLivePlaybackQueue();
    detachLiveOutputNodes();
    if (liveWorkletBlobUrl) {
      try { URL.revokeObjectURL(liveWorkletBlobUrl); } catch {}
      liveWorkletBlobUrl = null;
    }
    disconnectLiveSocketOnly();
    if (liveMicStream) {
      try { liveMicStream.getTracks().forEach((t) => t.stop()); } catch {}
      liveMicStream = null;
    }
    if (liveInputCtx) {
      try { liveInputCtx.close(); } catch {}
      liveInputCtx = null;
    }
    liveUserTranscriptBuf = '';
    liveModelTranscriptBuf = '';
  }

  function buildResumeContextPrompt() {
    const recent = chatHistory.slice(-6).filter((m) => m && m.text);
    if (recent.length === 0) {
      return `The phone call briefly reconnected. Say one very short warm line as ${currentRole} and ask how they'd like to continue.`;
    }
    const recap = recent
      .map((m) => `${m.role === 'user' ? 'Student' : currentRole}: "${String(m.text).replace(/\s+/g, ' ').slice(0, 140)}"`)
      .join(' | ');
    return `Our live ${activeLangPromptName} phone call briefly reconnected. Do NOT restart the greeting. Recent conversation context: ${recap}. Briefly say you're back on the line in a few natural words in ${activeLangPromptName} as ${currentRole} and smoothly continue the conversation with one short question.`;
  }

  function startLiveHealthWatchdog() {
    if (liveHealthTimer) clearInterval(liveHealthTimer);
    liveHealthTimer = setInterval(() => {
      if (!liveSessionActive || !isCallActive || liveUserStopped) return;
      if (!document.hidden) {
        if (liveOutputCtx && liveOutputCtx.state === 'suspended') {
          liveOutputCtx.resume().catch(() => {});
        }
        if (liveInputCtx && liveInputCtx.state === 'suspended') {
          liveInputCtx.resume().catch(() => {});
        }
      }
      if (!navigator.onLine) {
        setVoiceBadge(`🟠 Offline — menunggu sinyal: ${liveActiveVoiceName}`, '#fef3c7', '#92400e');
        setMicMeterUI(0, '🟠 Sinyal terputus — otomatis sambung lagi', '#f59e0b');
        return;
      }
      if (liveWs && liveWs.readyState === 1) {
        if (liveWs.bufferedAmount > 163840) {
          if (!liveBufferedHighSince) liveBufferedHighSince = Date.now();
          else if (Date.now() - liveBufferedHighSince > 12000) {
            liveBufferedHighSince = 0;
            scheduleLiveReconnect('sinyal macet, menyegarkan jalur');
          }
        } else {
          liveBufferedHighSince = 0;
        }
      } else if (!liveReconnecting && (!liveWs || liveWs.readyState === 2 || liveWs.readyState === 3)) {
        scheduleLiveReconnect('koneksi terputus');
      }
    }, 8000);
  }

  function fallbackFromLiveToInstant(reason) {
    if (!isCallActive) return;
    console.warn('Gemini 4 Live fallback:', reason);
    stopLiveCallMode();
    voiceMode = 'instant';
    setVoiceBadge(`⚠️ Cadangan HP (${reason})`, '#fef3c7', '#92400e');
    if (micCompatHint) {
      micCompatHint.style.color = '#0369a1';
      micCompatHint.innerHTML = `ℹ️ Mode Live beralih otomatis ke <strong>Mode Instan</strong> (${escapeHtml(reason)}).`;
    }
    startClassicCallFallback();
  }

  function scheduleLiveReconnect(reason = 'sinyal berubah', customDelayMs = null) {
    if (!liveSessionActive || !isCallActive || liveUserStopped || liveReconnecting) return;
    if (!navigator.onLine) {
      setVoiceBadge(`🟠 Offline — menunggu sinyal: ${liveActiveVoiceName}`, '#fef3c7', '#92400e');
      statusTxt.textContent = '🟠 Sinyal internet sedang terputus. Panggilan dijaga — akan otomatis tersambung begitu sinyal kembali.';
      setMicMeterUI(0, '🟠 Menunggu sinyal kembali...', '#f59e0b');
      return;
    }
    const delays = [800, 1800, 3000, 5000, 7000];
    if (liveReconnectAttempts >= 6) {
      fallbackFromLiveToInstant('sinyal terlalu sering putus');
      return;
    }
    const delayMs = customDelayMs !== null
      ? customDelayMs
      : delays[Math.min(delays.length - 1, liveReconnectAttempts)];
    liveReconnectAttempts++;
    liveReconnecting = true;
    livePendingGoAway = false;
    disconnectLiveSocketOnly();

    setVoiceBadge(`🟡 Menyambung ulang (${liveReconnectAttempts}): ${liveActiveVoiceName}`, '#fef3c7', '#92400e');
    statusTxt.textContent = `🟡 Koneksi Live goyang (${reason}). Menyambung ulang otomatis tanpa memutus sesi...`;
    setMicMeterUI(0, '🟡 Menyambung ulang Live...', '#f59e0b');
    updatePocketVisual('Menyambung ulang...', '#8c6d00');

    if (liveReconnectTimer) clearTimeout(liveReconnectTimer);
    liveReconnectTimer = setTimeout(() => {
      liveReconnectTimer = null;
      if (!liveSessionActive || !isCallActive || liveUserStopped) {
        liveReconnecting = false;
        return;
      }
      connectLiveSocket({ isReconnect: true }).catch(() => {
        liveReconnecting = false;
        scheduleLiveReconnect('coba ulang');
      });
    }, delayMs);
  }

  function attachLiveMicPump(ws) {
    if (!liveInputCtx || !liveMicStream) return;
    disconnectLiveMicPump();
    const inCtx = liveInputCtx;
    const src = inCtx.createMediaStreamSource(liveMicStream);
    const micBufSize = (inCtx.sampleRate || 16000) >= 32000 ? 4096 : 2048;
    const proc = inCtx.createScriptProcessor(micBufSize, 1, 1);
    const muteGain = inCtx.createGain();
    muteGain.gain.value = 0;
    let lastMeterAt = 0;
    proc.onaudioprocess = (ae) => {
      if (!liveSessionActive || liveUserStopped || !liveWs || liveWs !== ws || ws.readyState !== 1 || liveMuted) return;
      const input = ae.inputBuffer.getChannelData(0);
      const nowMs = performance.now();
      if (nowMs - lastMeterAt >= 180) {
        lastMeterAt = nowMs;
        let sumSq = 0;
        for (let i = 0; i < input.length; i += 8) sumSq += input[i] * input[i];
        const rms = Math.sqrt(sumSq / Math.max(1, Math.ceil(input.length / 8)));
        const pct = Math.min(100, Math.round(rms * 420));
        setMicMeterUI(
          pct,
          isAISpeaking ? '🔊 AI berbicara (bisa disela)' : pct > 8 ? '🟢 Anda sedang bicara' : '🔥 Live mendengarkan',
          isAISpeaking ? '#3b82f6' : pct > 8 ? '#16a34a' : '#64748b'
        );
      }
      // Backpressure guard: drop excess mic frames during brief 4G dips instead of choking the WebSocket
      if (ws.bufferedAmount > 65536) return;
      const b64 = float32ResampleToPcm16Base64(input, inCtx.sampleRate, 16000);
      if (b64) {
        try {
          ws.send(JSON.stringify({
            realtimeInput: { audio: { data: b64, mimeType: 'audio/pcm;rate=16000' } }
          }));
        } catch {}
      }
    };
    src.connect(proc);
    proc.connect(muteGain);
    muteGain.connect(inCtx.destination);
    liveMicSource = src;
    liveMicProcessor = proc;
    liveMuteGain = muteGain;
  }

  async function connectLiveSocket({ isReconnect = false, preFetchedToken = null } = {}) {
    if (!liveSessionActive || !isCallActive || liveUserStopped) return;
    disconnectLiveSocketOnly();

    if (liveConnectTimer) clearTimeout(liveConnectTimer);
    liveConnectTimer = setTimeout(() => {
      if (liveSessionActive && !liveUserStopped && (!liveWs || liveWs.readyState !== 1)) {
        if (liveEverConnected || isReconnect) {
          liveReconnecting = false;
          scheduleLiveReconnect('waktu sambung habis');
        } else {
          fallbackFromLiveToInstant('koneksi Live lambat');
        }
      }
    }, 11000);

    let tokenRes = preFetchedToken;
    if (!tokenRes) {
      try {
        tokenRes = await fetch('/api/speaking', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'liveToken',
            roleplay: currentRole,
            lang: activeLang,
            dialect: activeDialect,
            level: getSnapshot().profile.level || 'B1',
            gender: chosenGender,
            voice: chosenVoice,
            resumeHandle: isReconnect ? liveResumeHandle : ''
          })
        }).then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }));
      } catch {
        tokenRes = { ok: false, data: { error: 'jaringan sibuk' } };
      }
    }

    if (!liveSessionActive || !isCallActive || liveUserStopped) return;

    if (!tokenRes.ok || !tokenRes.data?.wsUrl) {
      if (liveEverConnected || isReconnect) {
        liveReconnecting = false;
        scheduleLiveReconnect(tokenRes.data?.error || 'server sibuk');
      } else {
        fallbackFromLiveToInstant(tokenRes.data?.error || 'server Live sibuk');
      }
      return;
    }

    liveActiveVoiceName = tokenRes.data.voice || chosenVoice;
    // Keep existing mic stream healthy across reconnects; re-open only if a track ended
    if (!liveMicStream || liveMicStream.getAudioTracks().every((t) => t.readyState === 'ended')) {
      try {
        liveMicStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        }).catch((err) => {
          if (err?.name === 'OverconstrainedError' || err?.name === 'TypeError') {
            return navigator.mediaDevices.getUserMedia({ audio: true });
          }
          throw err;
        });
      } catch (err) {
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          handleMicOpenError(err);
          stopLiveCallMode();
          return;
        }
        liveReconnecting = false;
        fallbackFromLiveToInstant('mikrofon tidak bisa dibuka');
        return;
      }
    }

    if (!liveInputCtx || liveInputCtx.state === 'closed') {
      const AC = window.AudioContext || window.webkitAudioContext;
      try {
        liveInputCtx = new AC({ sampleRate: 16000 });
      } catch {
        liveInputCtx = new AC();
      }
    }
    if (liveInputCtx.state === 'suspended') {
      await liveInputCtx.resume().catch(() => {});
    }

    const ws = new WebSocket(tokenRes.data.wsUrl);
    // CRITICAL: synchronous ArrayBuffer delivery guarantees strict FIFO ordering of all 24kHz audio chunks!
    ws.binaryType = 'arraybuffer';
    liveWs = ws;
    let setupDone = false;

    const handleParsedLiveMessage = (msg) => {
      if (!liveSessionActive || !isCallActive || liveUserStopped || ws !== liveWs || !msg) return;

      // Capture latest resumable session handle so future drops continue transparently
      if (msg.sessionResumptionUpdate?.resumable && msg.sessionResumptionUpdate?.newHandle) {
        liveResumeHandle = String(msg.sessionResumptionUpdate.newHandle);
      }

      // Proactive Google server rotation before disconnect
      if (msg.goAway) {
        livePendingGoAway = true;
        if (!isAISpeaking) {
          scheduleLiveReconnect('rotasi jalur server', 250);
          return;
        }
      }

      if (msg.setupComplete && !setupDone) {
        setupDone = true;
        liveEverConnected = true;
        liveReconnecting = false;
        liveReconnectAttempts = 0;
        livePendingGoAway = false;
        if (liveConnectTimer) {
          clearTimeout(liveConnectTimer);
          liveConnectTimer = null;
        }
        ensureTimerStarted();
        setVoiceBadge(
          liveCurrentPrebufferMs > 450
            ? `🟡 Live Adaptif (${liveCurrentPrebufferMs}ms): ${liveActiveVoiceName}`
            : `🟢 Live Halus (${liveCurrentPrebufferMs}ms): ${liveActiveVoiceName}`,
          liveCurrentPrebufferMs > 450 ? '#fef3c7' : '#dcfce7',
          liveCurrentPrebufferMs > 450 ? '#92400e' : '#166534'
        );
        setMicMeterUI(10, '🔥 Live terhubung — bicara langsung!', '#16a34a');
        statusTxt.textContent = isReconnect
          ? `🟢 Tersambung kembali Live (${liveActiveVoiceName})! Lanjutkan obrolan Anda dengan ${currentRole}.`
          : `🔥 Terhubung Live (${liveActiveVoiceName}) dengan ${currentRole}! Bicara santai seperti telepon sungguhan.`;
        updatePocketVisual('Live aktif — bicara langsung', '#16a34a');
        if (micCompatHint) {
          micCompatHint.style.color = '#166534';
          micCompatHint.innerHTML = '✅ <strong>Mode Live Halus aktif!</strong> Audio adaptif + otomatis sambung ulang jika sinyal goyang atau ganti jaringan.';
        }

        attachLiveMicPump(ws);
        startLiveHealthWatchdog();

        // Only send greeting on initial call connect; on reconnect continue naturally without restarting!
        if (!isReconnect) {
          try {
            ws.send(JSON.stringify({
              clientContent: {
                turns: [{
                  role: 'user',
                  parts: [{ text: `Start the live phone call warmly in character as ${currentRole}. Speak strictly in ${activeLangPromptName}. Greet me in 1 short sentence and ask a simple opening question.` }]
                }],
                turnComplete: true
              }
            }));
          } catch {}
        } else if (!tokenRes.data.resumed) {
          try {
            ws.send(JSON.stringify({
              clientContent: {
                turns: [{
                  role: 'user',
                  parts: [{ text: buildResumeContextPrompt() }]
                }],
                turnComplete: true
              }
            }));
          } catch {}
        }
        return;
      }

      const sc = msg.serverContent;
      if (!sc) return;

      if (sc.interrupted) {
        clearLivePlaybackQueue();
        flushLiveTranscripts(false);
        updatePocketVisual('Giliranmu bicara...', '#16a34a');
        return;
      }

      if (sc.inputTranscription?.text) {
        liveUserTranscriptBuf += sc.inputTranscription.text;
        statusTxt.textContent = `🗣️ "${liveUserTranscriptBuf.trim()}"`;
      }

      if (sc.outputTranscription?.text) {
        if (liveUserTranscriptBuf.trim()) {
          flushLiveTranscripts(true);
        }
        liveModelTranscriptBuf += sc.outputTranscription.text;
        statusTxt.textContent = `"${liveModelTranscriptBuf.trim()}"`;
        updatePocketVisual(`${currentRole} sedang bicara...`, '#4a3d1a');
      }

      const parts = sc.modelTurn?.parts;
      if (Array.isArray(parts)) {
        for (const p of parts) {
          if (p.inlineData?.data) {
            playLivePcm24kChunk(p.inlineData.data);
          }
        }
      }

      if (sc.turnComplete) {
        markLiveTurnCompleteAudio();
        flushLiveTranscripts(false);
        if (livePendingGoAway) {
          setTimeout(() => {
            if (liveSessionActive && !liveUserStopped && livePendingGoAway) {
              scheduleLiveReconnect('rotasi jalur server', 250);
            }
          }, 600);
        }
      }
    };

    ws.onopen = () => {
      if (!liveSessionActive || liveUserStopped || ws !== liveWs) return;
      const cfg = tokenRes.data;
      const setupMsg = cfg.constrained
        ? { setup: { model: `models/${cfg.model}` } }
        : {
            setup: {
              model: `models/${cfg.model}`,
              generationConfig: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: cfg.voice || 'Zephyr' } }
                }
              },
              systemInstruction: cfg.systemInstruction
                ? { parts: [{ text: cfg.systemInstruction }] }
                : undefined,
              inputAudioTranscription: {},
              outputAudioTranscription: {}
            }
          };
      ws.send(JSON.stringify(setupMsg));
    };

    ws.onmessage = (ev) => {
      if (!liveSessionActive || !isCallActive || liveUserStopped || ws !== liveWs) return;
      if (typeof ev.data === 'string') {
        try {
          handleParsedLiveMessage(JSON.parse(ev.data));
        } catch {}
        return;
      }
      if (ev.data instanceof ArrayBuffer) {
        try {
          const raw = liveTextDecoder.decode(new Uint8Array(ev.data));
          handleParsedLiveMessage(JSON.parse(raw));
        } catch {}
        return;
      }
      if (ev.data && typeof ev.data.text === 'function') {
        const blob = ev.data;
        liveMsgSeqChain = liveMsgSeqChain
          .then(() => blob.text())
          .then((raw) => {
            try { handleParsedLiveMessage(JSON.parse(raw)); } catch {}
          })
          .catch(() => {});
      }
    };

    ws.onerror = () => {
      if (!liveSessionActive || liveUserStopped || ws !== liveWs) return;
      if (!setupDone && !liveEverConnected && !isReconnect) {
        fallbackFromLiveToInstant('gagal terhubung ke server Live');
      }
    };

    ws.onclose = (ev) => {
      if (!liveSessionActive || !isCallActive || liveUserStopped || ws !== liveWs) return;
      if (!setupDone && !liveEverConnected && !isReconnect) {
        fallbackFromLiveToInstant(`koneksi ditutup (${ev.code})`);
        return;
      }
      // Resume handle may have expired if close code is 1007/1008; clear handle so next reconnect uses chatHistory recap
      if (ev.code === 1007 || ev.code === 1008) {
        liveResumeHandle = '';
      }
      liveReconnecting = false;
      scheduleLiveReconnect(ev.code === 1000 ? 'menyegarkan koneksi' : `sinyal terputus (${ev.code})`);
    };
  }

  async function startLiveCallMode() {
    stopLiveCallMode();
    stopHandsFreeVadMode();
    stopListeningSafely();
    stopAllAiAudio();
    clearWatchdog();
    setPauseBar(0);

    liveUserStopped = false;
    liveSessionActive = true;
    liveEverConnected = false;
    liveReconnecting = false;
    livePendingGoAway = false;
    liveReconnectAttempts = 0;
    liveResumeHandle = '';
    liveMuted = false;
    updateLiveMicBtnUI();
    statusTxt.textContent = '🔥 Menghubungkan panggilan Live Halus...';
    setMicMeterUI(0, '⏳ Menyiapkan audio real-time...', '#f59e0b');
    updatePocketVisual('Menghubungkan Live...', '#1e3a5f');

    try {
      const outCtx = ensureLiveOutputCtx();
      if (outCtx && outCtx.state === 'suspended') {
        outCtx.resume().catch(() => {});
      }

      const [playerReady, tokenRes, stream] = await Promise.all([
        initLiveOutputPipeline(),
        fetch('/api/speaking', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'liveToken',
            roleplay: currentRole,
            lang: activeLang,
            dialect: activeDialect,
            level: getSnapshot().profile.level || 'B1',
            gender: chosenGender,
            voice: chosenVoice
          })
        }).then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) })),
        navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        }).catch((err) => {
          if (err?.name === 'OverconstrainedError' || err?.name === 'TypeError') {
            return navigator.mediaDevices.getUserMedia({ audio: true });
          }
          throw err;
        })
      ]);

      if (!liveSessionActive || !isCallActive || liveUserStopped) {
        try { stream.getTracks().forEach((t) => t.stop()); } catch {}
        return;
      }

      if (!playerReady) {
        try { stream.getTracks().forEach((t) => t.stop()); } catch {}
        fallbackFromLiveToInstant('audio browser tidak mendukung Live');
        return;
      }

      if (!tokenRes.ok || !tokenRes.data?.wsUrl) {
        try { stream.getTracks().forEach((t) => t.stop()); } catch {}
        fallbackFromLiveToInstant(tokenRes.data?.error || 'server Live sibuk');
        return;
      }

      liveMicStream = stream;
      await connectLiveSocket({ isReconnect: false, preFetchedToken: tokenRes });
    } catch (err) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        handleMicOpenError(err);
        stopLiveCallMode();
        return;
      }
      fallbackFromLiveToInstant(err?.message || 'gagal memulai Live');
    }
  }

  const refreshCachedVoices = () => {
    if (!('speechSynthesis' in window)) return;
    try {
      const list = window.speechSynthesis.getVoices() || [];
      if (list.length > 0) cachedVoices = list;
    } catch {}
  };
  refreshCachedVoices();
  if ('speechSynthesis' in window && typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', refreshCachedVoices);
  }

  function unlockMobileAudio() {
    try {
      ensureAudioCtx();
      if (!unlockedHtmlAudio) {
        unlockedHtmlAudio = new Audio();
        unlockedHtmlAudio.setAttribute('playsinline', '');
        unlockedHtmlAudio.playsInline = true;
      }
      if (!isAISpeaking) {
        unlockedHtmlAudio.muted = true;
        unlockedHtmlAudio.src = SILENT_WAV_DATA_URL;
        const p = unlockedHtmlAudio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            try {
              unlockedHtmlAudio.pause();
              unlockedHtmlAudio.currentTime = 0;
              unlockedHtmlAudio.muted = false;
            } catch {}
          }).catch(() => {
            try { unlockedHtmlAudio.muted = false; } catch {}
          });
        } else {
          unlockedHtmlAudio.muted = false;
        }
      }
      refreshCachedVoices();
    } catch {}
  }
  let keepAliveOsc = null;
  let flushInterval = null;
  let timerInterval = null;
  let pendingBuffer = '';
  let sessionSeconds = 0;
  let lastFlushedSecond = 0;
  let userTurnCount = 0;
  let timerStarted = false;
  let speechServiceBlocked = false;
  const setupMicModeNote = container.querySelector('#setup-mic-mode-note');
  const MIC_ENGINE_KEY = 'inggrisku_mic_engine_v2';

  const detectDeviceMicMode = () => {
    const ua = String(navigator.userAgent || '').toLowerCase();
    const hasSpeechApi = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    const isHuawei = /huawei|honor|harmonyos|hmscore|emui|dbw-|btk-|bah\d|mrr-|scm-|agm-|ags|kobe|mediapad|matepad/i.test(ua);
    const isTablet =
      /ipad|tablet|matepad|mediapad|sm-t|sm-x|sm-p|tab\s|silk|kindle/i.test(ua) ||
      (/macintosh/i.test(ua) && Number(navigator.maxTouchPoints || 0) > 1) ||
      (/android/i.test(ua) && !/mobile/i.test(ua));
    const isPhone = /iphone|ipod|windows phone/i.test(ua) || (/android/i.test(ua) && /mobile/i.test(ua));

    // Rule: Huawei / Tablet -> Live Otomatis (WAV Universal), HP -> Google Speech
    if (isHuawei || isTablet) {
      return { engine: 'vad', reason: isHuawei ? 'Huawei' : 'Tablet' };
    }
    if (isPhone && hasSpeechApi) {
      return { engine: 'google', reason: 'HP' };
    }
    return { engine: hasSpeechApi ? 'google' : 'vad', reason: hasSpeechApi ? 'Browser' : 'Universal' };
  };

  const getSavedMicChoice = () => {
    try {
      const saved = localStorage.getItem(MIC_ENGINE_KEY);
      if (saved === 'google' || saved === 'vad' || saved === 'auto') return saved;
    } catch {}
    return 'auto';
  };

  const getPreferredMicEngine = () => {
    const hasSpeechApi = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    const choice = getSavedMicChoice();
    if (choice === 'vad') return 'vad';
    if (choice === 'google' && hasSpeechApi) return 'google';
    return detectDeviceMicMode().engine;
  };

  const refreshSetupMicNote = () => {
    if (!setupMicModeNote) return;
    const choice = getSavedMicChoice();
    const detected = detectDeviceMicMode();
    const activeEngine = getPreferredMicEngine();
    if (activeEngine === 'google') {
      setupMicModeNote.style.background = '#eff6ff';
      setupMicModeNote.style.borderColor = '#bfdbfe';
      setupMicModeNote.style.color = '#1d4ed8';
      setupMicModeNote.textContent =
        choice === 'auto'
          ? `🎙️ Mode Otomatis (${detected.reason}): Google Speech aktif langsung`
          : '🎙️ Mode Manual: Google Speech aktif';
    } else {
      setupMicModeNote.style.background = '#ecfdf5';
      setupMicModeNote.style.borderColor = '#a7f3d0';
      setupMicModeNote.style.color = '#047857';
      setupMicModeNote.textContent =
        choice === 'auto'
          ? `📡 Mode Otomatis (${detected.reason}): Live Otomatis aktif langsung`
          : '📡 Mode Manual: Live Otomatis aktif';
    }
  };

  let preferredMicEngine = getPreferredMicEngine();
  refreshSetupMicNote();
  if (micEngineSelect) {
    micEngineSelect.value = getSavedMicChoice();
    micEngineSelect.addEventListener('change', () => {
      const nextChoice = ['auto', 'google', 'vad'].includes(micEngineSelect.value)
        ? micEngineSelect.value
        : 'auto';
      try { localStorage.setItem(MIC_ENGINE_KEY, nextChoice); } catch {}
      preferredMicEngine = getPreferredMicEngine();
      refreshSetupMicNote();
      if (!isCallActive) return;
      if (preferredMicEngine === 'vad') {
        stopListeningSafely();
        speechServiceBlocked = true;
        startHandsFreeVadMode();
      } else {
        stopHandsFreeVadMode();
        speechServiceBlocked = false;
        startListeningSafely();
      }
    });
  }
  let mediaRecorder = null;
  let mediaStream = null;
  let recordedChunks = [];
  let isRecordingClip = false;
  let vadActive = false;
  let vadPaused = false;
  let vadStarting = false;
  let vadLoopId = null;
  let vadSource = null;
  let vadAnalyser = null;
  let vadProcessor = null;
  let vadMuteGain = null;
  let vadSampleRate = 48000;
  let vadPreRollChunks = [];
  let vadPreRollSamples = 0;
  let vadCapturedChunks = [];
  let vadCapturedSamples = 0;
  let vadDataArray = null;
  let vadSpeaking = false;
  let vadSpeechStart = 0;
  let vadSegmentStart = 0;
  let vadLastVoice = 0;
  let vadDiscardNextStop = false;
  let vadPeakRms = 0;
  let vadWasPausing = false;
  let turnGenerationId = 0;
  let turnSegmentIndex = 0;
  let turnSegmentResults = [];
  let pendingSegmentPromises = [];
  let baseAccumulatedSeconds = initSpk.seconds;
  let targetMinutes = initSpk.targetMinutes;
  const PAUSE_MS_KEY = 'inggrisku_pause_ms_v1';
  const ALLOWED_PAUSE_MS = [2500, 4000, 6000];
  let pauseMs = 4000;
  try {
    const savedPause = Number(localStorage.getItem(PAUSE_MS_KEY));
    if (ALLOWED_PAUSE_MS.includes(savedPause)) {
      pauseMs = savedPause;
    } else if (savedPause === 1500 || savedPause === 2000) {
      pauseMs = 2500;
    } else if (savedPause === 2800 || savedPause === 3000) {
      pauseMs = 4000;
    } else if (savedPause === 4500 || savedPause === 5000) {
      pauseMs = 6000;
    }
  } catch {}
  const syncPauseButtonsUI = () => {
    if (pauseActiveLabel) {
      pauseActiveLabel.textContent = `${(pauseMs / 1000).toFixed(1)} dtk`;
    }
    pauseOptBtns.forEach((btn) => {
      const val = Number(btn.dataset.pauseMs);
      const active = val === pauseMs;
      btn.style.borderColor = active ? '#1a73e8' : '#cbd5e1';
      btn.style.background = active ? '#e8f0fe' : '#f8fafc';
      btn.style.color = active ? '#185abc' : '#334155';
      btn.style.fontWeight = active ? '700' : '600';
    });
  };
  syncPauseButtonsUI();
  pauseOptBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = Number(btn.dataset.pauseMs);
      if (!ALLOWED_PAUSE_MS.includes(next)) return;
      pauseMs = next;
      try { localStorage.setItem(PAUSE_MS_KEY, String(pauseMs)); } catch {}
      syncPauseButtonsUI();
      if (isCallActive && !isAISpeaking && !isRequestInFlight && !vadSpeaking) {
        statusTxt.textContent = `🟢 Mendengarkan — AI akan menunggu ${(pauseMs / 1000).toFixed(1)} dtk setelah Anda selesai bicara.`;
      }
    });
  });
  // Softer thresholds so quiet syllables & mid-sentence thinking breaths never cut you off early
  const VAD_START_THRESHOLD = 0.016;
  const VAD_KEEP_THRESHOLD = 0.008;
  const VAD_MIN_SPEECH_MS = 380;
  // Automatic streaming chunking: lets user talk 1, 2, 5+ minutes continuously WITHOUT cutting off!
  const SEGMENT_SOFT_MS = 14000;       // flush silently at first breath pause (>= 420ms) after 14s
  const SEGMENT_SOFT_BREATH_MS = 420;
  const SEGMENT_DIP_MS = 21000;        // flush silently at softer syllable dip after 21s
  const SEGMENT_HARD_MS = 26000;       // hard safety flush per audio chunk (keeps WAV tiny & fast)
  const VAD_TARGET_SAMPLE_RATE = 12000;

  const INSTANT_OPENERS = activeLang === 'zh'
    ? {
      'Guru Mandarin': '你好！欢迎今天的中文口语练习。今天你想聊什么？(Nǐ hǎo! Huānyíng jīntiān de Zhōngwén kǒuyǔ liànxí. Jīntiān nǐ xiǎng liáo shénme?)',
      'Teman': '嗨！今天过得怎么样？(Hāi! Jīntiān guò de zěnmeyàng?)',
      'Barista': '欢迎光临！请问您想喝点什么？(Huānyíng guānglín! Qǐngwèn nín xiǎng hē diǎn shénme?)',
      'Kasir': '您好！一共需要买些什么呢？(Nín hǎo! Yígòng xūyào mǎi xiē shénme ne?)',
      'Guru Agama': '你好！很高兴和你交流。今天你想讨论什么话题？(Nǐ hǎo! Hěn gāoxìng hé nǐ jiāoliú.)',
      'Kitab Salaf': '你好！今天想一起学习哪个经典概念？(Nǐ hǎo! Jīntiān xiǎng yìqǐ xuéxí nǎge jīngdiǎn gàiniàn?)'
    }
    : activeLang === 'ar'
      ? activeDialect === 'egypt'
        ? {
          [`Guru Arab (${dialectMeta.label})`]: 'أهلاً بيك! إزيك النهاردة؟ تحب نتكلم في إيه؟ (Ahlan bīk! Izzayyak en-naharda? Teḥibb netkallem fi ēh?)',
          'Teman': 'إزيك يا صاحبي؟ عامل إيه النهاردة؟ (Izzayyak ya ṣāḥbi? ʿĀmel ēh en-naharda?)',
          'Barista': 'أهلاً بيك في الكافيه! تحب تشرب إيه النهاردة؟ (Ahlan bīk fil-kāfēh! Teḥibb teshrab ēh?)',
          'Kasir': 'أهلاً يا فندم! لقيت كل حاجة محتاجها؟ (Ahlan ya fandem! Laʾēt kull ḥāga meḥtagha?)',
          'Guru Agama': 'السلام عليكم! أهلاً بيك. حابب نتناقش في موضوع إيه النهاردة؟',
          'Kitab Salaf': 'السلام عليكم! إيه الكتاب أو المفهوم اللي تحب نشرحه النهاردة؟'
        }
        : activeDialect === 'saudi'
          ? {
            [`Guru Arab (${dialectMeta.label})`]: 'يا هلا! كيف حالك اليوم؟ عن إيش تحب نتكلم؟ (Yā halā! Kēf ḥālak al-yōm? ʿAn ēsh teḥibb netkallam?)',
            'Teman': 'هلا والله! وش أخبارك اليوم؟ (Halā wallah! Wish akhbārak al-yōm?)',
            'Barista': 'أهلاً وسهلاً! وش حاب تطلب اليوم؟ (Ahlan wa sahlan! Wish ḥābb teṭlub al-yōm?)',
            'Kasir': 'يا هلا فيك! لقيت كل اللي تحتاجه؟ (Yā halā fīk! Laqēt kull illi teḥtājuh?)',
            'Guru Agama': 'السلام عليكم! حياك الله. وش الموضوع اللي تحب نناقشه؟',
            'Kitab Salaf': 'السلام عليكم! أي كتاب أو مسألة تحب نراجعها اليوم؟'
          }
          : {
            [`Guru Arab (${dialectMeta.label})`]: 'أهلاً وسهلاً! كيف حالك اليوم؟ في إيش تشتي نتكلم؟ (Ahlan wa sahlan! Kēf ḥālak al-yōm? Fi ēsh tishti natakallam?)',
            'Teman': 'يا هلا! كيفك اليوم؟ إيش الأخبار؟ (Yā halā! Kēfak al-yōm? Ēsh al-akhbār?)',
            'Barista': 'أهلاً بك! إيش تشتي تشرب اليوم؟ (Ahlan bik! Ēsh tishti tishrab al-yōm?)',
            'Kasir': 'حياك الله! لقيت كل حاجة تدور عليها؟ (Ḥayyāk Allāh! Laqēt kull ḥāga tidawwir ʿalēhā?)',
            'Guru Agama': 'السلام عليكم! حياك الله. أي موضوع تشتي نتكلم فيه؟',
            'Kitab Salaf': 'السلام عليكم! أي كتاب أو مفهوم تشتي ندرسه اليوم؟'
          }
      : {
        'Guru Bahasa Inggris': 'Hello! Welcome to our English call today. What would you like to talk about or practice right now?',
        'Teman': 'Hey! So good to hear from you! What have you been up to today?',
        'Barista': 'Welcome to Morning Brew Cafe! What can I get started for you today?',
        'Kasir': 'Hello! Did you find everything you were looking for today?',
        'Guru Agama': 'Assalamu alaikum! It is great to talk with you today. Which value or topic would you like to discuss?',
        'Kitab Salaf': 'Assalamu alaikum! Which classical book or concept would you like to explore in English today?'
      };

  function buildClientFallback(userText, turnIdx) {
    if (activeLang === 'zh') {
      const pool = [
        '很好！你可以再多说一点吗？(Hěn hǎo! Nǐ kěyǐ zài duō shuō yìdiǎn ma?)',
        '明白了！你为什么这么想呢？(Míngbai le! Nǐ wèishénme zhème xiǎng ne?)',
        '太棒了，你的中文很清楚！接下来呢？(Tài bàng le, nǐ de Zhōngwén hěn qīngchu! Jiēxiàlái ne?)'
      ];
      return pool[Math.abs(turnIdx) % pool.length];
    }
    if (activeLang === 'ar') {
      const pool = activeDialect === 'egypt'
        ? [
          'تمام أوي! ممكن تحكيلي أكتر؟ (Tamām awi! Mumkin teḥkīli aktar?)',
          'فهمتك! وإيه رأيك في الموضوع ده؟ (Fehimtak! We ēh raʾyak fil-mawḍūʿ da?)'
        ]
        : activeDialect === 'saudi'
          ? [
            'تمام والله! تقدر تقول لي أكثر؟ (Tamām wallah! Teqdar teqūl li aktar?)',
            'فهمتك! وش رأيك في الموضوع؟ (Fehimtak! Wish raʾyak fil-mawḍūʿ?)'
          ]
          : [
            'تمام قوي! ممكن تحكي لي أكثر؟ (Tamām qawi! Mumkin tiḥki li aktar?)',
            'فهمتك! إيش رأيك في هذا الموضوع؟ (Fihimtak! Ēsh raʾyak fi hādhā al-mawḍūʿ?)'
          ];
      return pool[Math.abs(turnIdx) % pool.length];
    }
    const t = String(userText || '').toLowerCase();
    const pick = (arr) => {
      const filtered = arr.filter((x) => x !== lastAiReply);
      const pool = filtered.length > 0 ? filtered : arr;
      return pool[Math.abs(turnIdx) % pool.length];
    };
    if (/kitab|nahwu|shorof|fiqih|fikih|salaf|adab|hadith|quran|patience|sabr/.test(t) || /guru agama|kitab salaf/i.test(currentRole)) {
      if (/nahwu/.test(t)) {
        return pick([
          'Nahwu teaches Arabic sentence structure so we understand classical texts accurately. Which topic in Nahwu are you learning?',
          'In simple English, Nahwu shows how words connect in a sentence. Want to try explaining one rule like mubtada and khabar?'
        ]);
      }
      return pick([
        'MashaAllah, great reflection! How can we apply that lesson in our daily routine?',
        'Very thoughtful point! Can you share a simple example from your own experience?'
      ]);
    }
    if (/barista/i.test(currentRole) || /coffee|tea|latte|drink|order|iced|hot/.test(t)) {
      return pick([
        'Got it! Would you like that hot or iced, and what size works best for you?',
        'Sounds delicious! Would you like to add a snack with your drink today?'
      ]);
    }
    if (/kasir/i.test(currentRole) || /price|cost|pay|cash|card|bread|receipt/.test(t)) {
      return pick([
        'That comes to five dollars total. Will you be paying with cash, card, or e-wallet?',
        'Alright! Would you like a bag and a receipt for your items today?'
      ]);
    }
    if (/vocab|word|idiom|phrase/.test(t)) {
      return pick([
        'Great question about vocabulary! Try using the word "confident" in your own sentence today. What does it mean to you?',
        'One handy English expression is "step by step," meaning little by little. Which new word do you want to learn next?'
      ]);
    }
    if (/grammar|tense|correct|sentence/.test(t)) {
      return pick([
        'Nice grammar question! Remember to match the verb with the time, like "yesterday I studied." Want to try one sentence?',
        'Keeping sentences short and clear helps your grammar sound natural. Can you tell me one thing you did this morning?'
      ]);
    }
    if (/\?|why|how|what|can you|opinion|think|tell me/.test(t)) {
      return pick([
        `Good question! As your ${currentRole}, I think practicing real-life topics works best. What is your own opinion about it?`,
        'I hear your question! Start with one simple idea and add one example. How would you explain it in your own words?'
      ]);
    }
    return pick([
      'That sounds really interesting! Can you tell me a little more about it?',
      'Nice job speaking English! What happened next, or how did you feel about it?',
      'I like that idea! What do you enjoy most about that topic?'
    ]);
  }

  function ensureAudioCtx() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playChime(type) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const tone = (freq, start, dur, vol = 0.08) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(vol, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      };
      if (type === 'your_turn') {
        tone(523.25, now, 0.12, 0.07);
        tone(659.25, now + 0.13, 0.16, 0.08);
      } else if (type === 'sent') {
        tone(440, now, 0.09, 0.05);
      }
    } catch {}
  }

  function startAudioKeepAlive() {
    const ctx = ensureAudioCtx();
    if (!ctx || keepAliveOsc) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.0001; // virtually silent keep-alive
      osc.frequency.value = 180;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      keepAliveOsc = osc;
    } catch {}
  }

  function stopAudioKeepAlive() {
    if (keepAliveOsc) {
      try { keepAliveOsc.stop(); } catch {}
      keepAliveOsc = null;
    }
  }

  function updatePocketVisual(stateLabel, dotColor) {
    if (pocketText) pocketText.textContent = stateLabel;
    if (pocketDot) pocketDot.style.background = dotColor;
  }

  function setupMediaSession() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `Speaking: ${currentRole}`,
        artist: 'Inggrisku AI Call',
        album: 'Mode Bebas Layar'
      });
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('play', () => {
        if (isCallActive && lastAiReply) speakTextWithWatchdog(lastAiReply);
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
        isAISpeaking = false;
        startListeningSafely();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        if (isCallActive && lastAiReply) speakTextWithWatchdog(lastAiReply);
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
        isAISpeaking = false;
        startListeningSafely();
      });
      navigator.mediaSession.setActionHandler('stop', () => {
        if (isCallActive && endBtn) endBtn.click();
      });
    } catch {}
  }

  function clearMediaSession() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = 'none';
      ['play', 'pause', 'previoustrack', 'nexttrack', 'stop'].forEach((a) => {
        try { navigator.mediaSession.setActionHandler(a, null); } catch {}
      });
    } catch {}
  }

  const unsubscribeStore = subscribeStore((snap) => {
    const spk = snap.summary.skills.speaking;
    targetMinutes = spk.targetMinutes;
    baseAccumulatedSeconds = spk.seconds;
    const unFlushed = isCallActive ? Math.max(0, sessionSeconds - lastFlushedSecond) : 0;
    const displayTotal = spk.seconds + unFlushed;
    const displayPct = Math.min(100, Math.round((displayTotal / spk.targetSeconds) * 100));

    if (accBadge) accBadge.textContent = `${formatMinutesSeconds(displayTotal)} / ${spk.targetMinutes}:00 (${displayPct}%)`;
    if (accBar) accBar.style.width = `${displayPct}%`;
    if (devicesNote) {
      const list = snap.progress.devicesUsed?.length ? ` • Tersinkron: ${snap.progress.devicesUsed.join(', ')}` : '';
      devicesNote.textContent = `Perangkat aktif: ${detectDeviceLabel()}${list}`;
    }
    if (totalTimerTxt && !isCallActive) {
      totalTimerTxt.textContent = `Total Hari Ini: ${formatMinutesSeconds(spk.seconds)} / ${spk.targetMinutes}:00 (${displayPct}%)`;
    }
  });

  function appendTranscript(role, text) {
    const div = document.createElement('div');
    div.style.cssText = 'margin-bottom:8px; line-height:1.4;';
    const badge = document.createElement('strong');
    badge.style.color = role === 'user' ? '#137333' : '#1a73e8';
    badge.textContent = role === 'user' ? 'Kamu: ' : `${currentRole}: `;
    const span = document.createElement('span');
    span.textContent = text;
    div.appendChild(badge);
    div.appendChild(span);
    transcriptBox.appendChild(div);
    transcriptBox.scrollTop = transcriptBox.scrollHeight;
  }

  function stopAllAiAudio() {
    ttsPlaybackGen++;
    if (echoGuardTimer) {
      clearTimeout(echoGuardTimer);
      echoGuardTimer = null;
    }
    if (currentAudioSource) {
      try {
        currentAudioSource.onended = null;
        currentAudioSource.stop();
        currentAudioSource.disconnect();
      } catch {}
      currentAudioSource = null;
    }
    if (currentHtmlAudio) {
      try {
        currentHtmlAudio.onended = null;
        currentHtmlAudio.onerror = null;
        currentHtmlAudio.pause();
        currentHtmlAudio.src = '';
      } catch {}
      currentHtmlAudio = null;
    }
    if (currentAudioBlobUrl) {
      try { URL.revokeObjectURL(currentAudioBlobUrl); } catch {}
      currentAudioBlobUrl = '';
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  }

  function clearWatchdog() {
    if (ttsWatchdog) {
      clearTimeout(ttsWatchdog);
      ttsWatchdog = null;
    }
    if (ttsResumeTimer) {
      clearInterval(ttsResumeTimer);
      ttsResumeTimer = null;
    }
    if (ttsStartCheckTimer) {
      clearTimeout(ttsStartCheckTimer);
      ttsStartCheckTimer = null;
    }
  }

  function flushStudyDelta(logSession = false) {
    const delta = sessionSeconds - lastFlushedSecond;
    if (delta >= 1) {
      lastFlushedSecond = sessionSeconds;
      addStudySeconds('speaking', delta, {
        note: `Speaking (${currentRole}) di ${detectDeviceLabel()}`,
        logSession
      });
    }
  }

  function startTimer() {
    sessionSeconds = 0;
    lastFlushedSecond = 0;
    const startTs = Date.now();
    timerInterval = setInterval(() => {
      sessionSeconds = Math.floor((Date.now() - startTs) / 1000);
      const unFlushed = Math.max(0, sessionSeconds - lastFlushedSecond);
      const totalNow = baseAccumulatedSeconds + unFlushed;
      const pctNow = Math.min(100, Math.round((totalNow / (targetMinutes * 60)) * 100));
      timerTxt.textContent = formatMinutesSeconds(sessionSeconds);
      totalTimerTxt.textContent = `Total: ${formatMinutesSeconds(totalNow)} / ${targetMinutes}:00 (${pctNow}%)`;
      if (accBadge) accBadge.textContent = `${formatMinutesSeconds(totalNow)} / ${targetMinutes}:00 (${pctNow}%)`;
      if (accBar) accBar.style.width = `${pctNow}%`;
    }, 1000);

    // Commit incremental progress every 15 seconds so switching tablet -> HP -> laptop never loses progress!
    flushInterval = setInterval(() => flushStudyDelta(false), 15000);
  }

  function stopTimer() {
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
    if (flushInterval) { clearInterval(flushInterval); flushInterval = null; }
  }

  const onPageHide = () => {
    if (isCallActive) flushStudyDelta(true);
  };
  const onVisibilityChange = () => {
    if (!isCallActive) return;
    if (document.hidden) {
      flushStudyDelta(false);
    } else {
      acquireWakeLock().catch(() => {});
      ensureAudioCtx();
      if (liveSessionActive) {
        // NEVER invoke legacy SpeechRecognition during Live mode (it hijacks the mic on Android/Huawei!)
        if (liveOutputCtx && liveOutputCtx.state === 'suspended') {
          liveOutputCtx.resume().catch(() => {});
        }
        if (liveInputCtx && liveInputCtx.state === 'suspended') {
          liveInputCtx.resume().catch(() => {});
        }
        if (!liveUserStopped && (!liveWs || liveWs.readyState === 2 || liveWs.readyState === 3)) {
          scheduleLiveReconnect('layar kembali aktif', 200);
        }
      } else if (!isAISpeaking && !isRequestInFlight) {
        startListeningSafely();
      }
    }
  };
  const onLiveNetworkOnline = () => {
    if (!isCallActive || !liveSessionActive || liveUserStopped) return;
    if (!liveWs || liveWs.readyState !== 1) {
      liveReconnectAttempts = 0;
      scheduleLiveReconnect('sinyal kembali online', 150);
    }
  };
  const onLiveNetworkOffline = () => {
    if (!isCallActive || !liveSessionActive || liveUserStopped) return;
    setVoiceBadge(`🟠 Offline — menunggu sinyal: ${liveActiveVoiceName}`, '#fef3c7', '#92400e');
    statusTxt.textContent = '🟠 Sinyal internet sedang terputus. Panggilan dijaga — otomatis tersambung begitu sinyal kembali.';
    setMicMeterUI(0, '🟠 Menunggu sinyal kembali...', '#f59e0b');
  };
  window.addEventListener('pagehide', onPageHide);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('online', onLiveNetworkOnline);
  window.addEventListener('offline', onLiveNetworkOffline);

  function calculateSpeakingScore(totalSecToday, turns) {
    if (totalSecToday <= 0) return 0;
    const targetSec = Math.max(60, targetMinutes * 60);
    const timeRatio = Math.min(1, totalSecToday / targetSec);
    const turnBonus = turns > 0 ? Math.min(15, turns * 3) : 0;
    return Math.min(100, Math.max(15, Math.round(timeRatio * 85 + turnBonus)));
  }

  // Setup Web Speech Recognition safely (graceful fallback if unavailable or denied)
  const SpeechObj = window.SpeechRecognition || window.webkitSpeechRecognition;
  function initRecognition() {
    if (!SpeechObj) return null;
    const rec = new SpeechObj();
    rec.continuous = true;
    rec.lang = activeSpeechLang;
    rec.interimResults = false;

    rec.onstart = () => {
      isListening = true;
      toggleMicBtn.textContent = '🟢 Mic Aktif (Mendengarkan)';
      if (!isAISpeaking && !isRequestInFlight) {
        statusTxt.textContent = `🎙️ Mendengarkan... Silakan bicara dalam ${activeLangDisplayName}.`;
      }
    };

    rec.onend = () => {
      isListening = false;
      toggleMicBtn.textContent = '🎙️ Aktifkan Mic';
      if (isCallActive && !isAISpeaking && !isRequestInFlight && !speechServiceBlocked && !isRecordingClip) {
        setTimeout(startListeningSafely, 300);
      }
    };

    rec.onresult = (event) => {
      if (isAISpeaking || isRequestInFlight) return;
      clearTimeout(silenceTimer);
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          const text = event.results[i][0]?.transcript?.trim();
          if (text) pendingBuffer = `${pendingBuffer} ${text}`.trim();
        }
      }
      if (pendingBuffer) {
        statusTxt.textContent = `✍️ "${pendingBuffer}" — menunggu jeda ${(pauseMs / 1000).toFixed(1)}s...`;
        silenceTimer = setTimeout(() => {
          const toSend = pendingBuffer.trim();
          pendingBuffer = '';
          if (toSend) {
            submitUserSpeech(toSend);
          }
        }, pauseMs);
      }
    };

    rec.onerror = (e) => {
      console.warn('Speech Recognition warning:', e.error);
      isListening = false;
      toggleMicBtn.textContent = '🎙️ Aktifkan Mic';
      if (e.error === 'network' || e.error === 'service-not-allowed') {
        speechServiceBlocked = true;
        preferredMicEngine = 'vad';
        if (micCompatHint) {
          micCompatHint.style.color = '#047857';
          micCompatHint.innerHTML = '📡 Google Speech tidak tersedia di browser ini — otomatis beralih ke <strong>Mode Live Otomatis</strong> untuk sesi ini.';
        }
        if (isCallActive && !vadActive && !vadStarting) {
          startHandsFreeVadMode();
        }
      } else if (e.error === 'not-allowed') {
        speechServiceBlocked = true;
        const msg = 'ℹ️ Izin mic ditolak browser. Aktifkan izin Mikrofon di pengaturan situs & tablet, atau ketik / Pindah ke TG.';
        statusTxt.textContent = msg;
        setMicMeterUI(0, '🔴 Izin mikrofon ditolak browser', '#ef4444');
        if (micCompatHint) {
          micCompatHint.style.color = '#b91c1c';
          micCompatHint.innerHTML = msg;
        }
      } else if (isCallActive && !isAISpeaking && !isRequestInFlight && !speechServiceBlocked && !isRecordingClip && !vadActive && e.error !== 'no-speech' && e.error !== 'aborted') {
        setTimeout(startListeningSafely, 500);
      }
    };

    return rec;
  }

  recognition = initRecognition();

  function setMicMeterUI(pct, label, color) {
    const safePct = Math.max(0, Math.min(100, Math.round(pct || 0)));
    if (micLevelBar) {
      micLevelBar.style.width = `${safePct}%`;
      micLevelBar.style.background = color || (safePct > 12 ? '#10b981' : '#9ca3af');
    }
    if (micLevelPct) {
      micLevelPct.textContent = `${safePct}%`;
      micLevelPct.style.color = safePct > 12 ? '#047857' : '#5f6368';
    }
    if (micLevelState && label) {
      micLevelState.textContent = label;
    }
  }

  function setPauseBar(ratio = 0) {
    if (!pauseProgressTrack || !pauseProgressBar) return;
    const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
    if (clamped <= 0) {
      pauseProgressTrack.style.opacity = '0';
      pauseProgressBar.style.width = '0%';
    } else {
      pauseProgressTrack.style.opacity = '1';
      pauseProgressBar.style.width = `${Math.round(clamped * 100)}%`;
    }
  }

  function startListeningSafely() {
    if (!isCallActive || isAISpeaking || isRequestInFlight || isRecordingClip) return;
    if (vadActive) {
      updateVadButtonUI();
      if (vadPaused) return;
      statusTxt.textContent = '🟢 Mendengarkan — silakan bicara selama yang Anda butuhkan.';
      return;
    }
    if (!recognition || isListening || speechServiceBlocked) return;
    try {
      recognition.start();
    } catch {}
  }

  function stopListeningSafely() {
    if (!recognition) return;
    try { recognition.stop(); } catch {}
    isListening = false;
  }

  function updateVadButtonUI() {
    if (toggleMicBtn && vadActive) {
      if (vadPaused) {
        toggleMicBtn.textContent = '🔇 Mic Dijeda';
        toggleMicBtn.style.background = '#f1f5f9';
        toggleMicBtn.style.color = '#475569';
        toggleMicBtn.style.borderColor = '#cbd5e1';
      } else {
        toggleMicBtn.textContent = '🟢 Mic Aktif';
        toggleMicBtn.style.background = '#e6f4ea';
        toggleMicBtn.style.color = '#137333';
        toggleMicBtn.style.borderColor = '#86efac';
      }
    }
    if (!recordClipBtn) return;
    if (vadActive && !vadPaused) {
      recordClipBtn.textContent = '🟢 Mic Live Otomatis Aktif';
      recordClipBtn.style.background = '#d1fae5';
      recordClipBtn.style.color = '#065f46';
      recordClipBtn.style.borderColor = '#34d399';
    } else {
      recordClipBtn.textContent = '📡 Sambungkan Ulang Mic Live';
      recordClipBtn.style.background = '#ecfdf5';
      recordClipBtn.style.color = '#047857';
      recordClipBtn.style.borderColor = '#6ee7b7';
    }
  }

  function ensureTimerStarted() {
    if (!timerStarted && isCallActive) {
      timerStarted = true;
      startTimer();
    }
  }

  function submitUserSpeech(text) {
    const cleaned = String(text || '').trim();
    if (!cleaned || !isCallActive || isRequestInFlight) return;
    clearTimeout(silenceTimer);
    pendingBuffer = '';

    // Hands-free voice commands so user never needs to look at or touch the screen!
    if (/^(repeat( that| please)?|say that again|ulangi)\.?$/i.test(cleaned)) {
      if (lastAiReply) {
        statusTxt.textContent = `🔁 Mengulangi: "${lastAiReply}"`;
        speakTextWithWatchdog(lastAiReply);
      }
      return;
    }
    if (/^(end call|stop call|finish call|goodbye end|akhiri panggilan)\.?$/i.test(cleaned)) {
      if (endBtn) endBtn.click();
      return;
    }

    stopListeningSafely();
    playChime('sent');
    updatePocketVisual('AI sedang berpikir...', '#1e3a5f');
    ensureTimerStarted();
    userTurnCount++;
    turnsTxt.textContent = `${userTurnCount} interaksi`;
    appendTranscript('user', cleaned);
    getAIResponse(cleaned, false);
  }

  function encodePcmChunksToWavBlob(chunks, inputSampleRate) {
    let totalLen = 0;
    for (const c of chunks) totalLen += c.length;
    if (totalLen === 0) return null;

    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    const srcRate = Math.max(8000, Number(inputSampleRate) || 48000);
    // Trim leading & trailing silence (keeping ~150ms safety padding) to upload fewer bytes & speed up AI reply
    const trimThreshold = 0.01;
    let firstVoice = -1;
    let lastVoice = -1;
    for (let i = 0; i < merged.length; i++) {
      if (Math.abs(merged[i]) >= trimThreshold) {
        firstVoice = i;
        break;
      }
    }
    if (firstVoice >= 0) {
      for (let i = merged.length - 1; i >= firstVoice; i--) {
        if (Math.abs(merged[i]) >= trimThreshold) {
          lastVoice = i;
          break;
        }
      }
    }
    const padSamples = Math.floor(srcRate * 0.15);
    const trimmed = firstVoice >= 0 && lastVoice >= firstVoice
      ? merged.subarray(
          Math.max(0, firstVoice - padSamples),
          Math.min(merged.length, lastVoice + padSamples + 1)
        )
      : merged;

    const dstRate = VAD_TARGET_SAMPLE_RATE;
    let resampled = trimmed;
    if (srcRate > dstRate) {
      const ratio = srcRate / dstRate;
      const outLen = Math.max(1, Math.floor(trimmed.length / ratio));
      resampled = new Float32Array(outLen);
      for (let i = 0; i < outLen; i++) {
        const start = Math.floor(i * ratio);
        const end = Math.min(trimmed.length, Math.floor((i + 1) * ratio));
        let sum = 0;
        let count = 0;
        for (let j = start; j < end; j++) {
          sum += trimmed[j];
          count++;
        }
        resampled[i] = count > 0 ? sum / count : trimmed[start] || 0;
      }
    }

    const outSampleRate = srcRate > dstRate ? dstRate : Math.round(srcRate);
    // Mild auto-gain normalization if Huawei mic is quiet so Gemini transcribes cleanly
    let peak = 0;
    for (let i = 0; i < resampled.length; i++) {
      const a = Math.abs(resampled[i]);
      if (a > peak) peak = a;
    }
    const gain = peak > 0.005 && peak < 0.45 ? Math.min(4.0, 0.65 / peak) : 1.0;

    const buffer = new ArrayBuffer(44 + resampled.length * 2);
    const view = new DataView(buffer);
    const writeStr = (pos, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(pos + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + resampled.length * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, outSampleRate, true);
    view.setUint32(28, outSampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, resampled.length * 2, true);

    let bytePos = 44;
    for (let i = 0; i < resampled.length; i++) {
      const sample = Math.max(-1, Math.min(1, resampled[i] * gain));
      view.setInt16(bytePos, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      bytePos += 2;
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  async function sendRecordedAudioClip(blob, opts = {}) {
    const fromVad = Boolean(opts.fromVad);
    const durationSec = Number(opts.durationSec || 0);
    if (!isCallActive || isRequestInFlight || !blob || blob.size < 800) {
      if (!fromVad) {
        statusTxt.textContent = 'ℹ️ Suara terlalu singkat. Coba bicara minimal 1 detik.';
      }
      return;
    }

    isRequestInFlight = true;
    isAISpeaking = true;
    clearWatchdog();
    const durNote = durationSec > 0 ? ` (${durationSec.toFixed(1)} dtk)` : '';
    statusTxt.textContent = voiceMode === 'natural'
      ? `🎙️ Menyiapkan suara & jawaban${durNote}...`
      : `⚡ AI langsung menjawab${durNote}...`;
    updatePocketVisual('AI langsung menjawab...', '#1e3a5f');
    playChime('sent');

    let transcript = '';
    let aiReply = '';
    let inlineAudio = null;
    let transcribeError = '';
    let httpError = '';
    try {
      const base64Audio = await blobToDataUrl(blob);

      const syncNatural = voiceMode === 'natural';
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), syncNatural ? 11500 : 8500);
      try {
        const res = await fetch('/api/speaking', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: base64Audio,
            audioMimeType: blob.type || 'audio/wav',
            history: chatHistory.slice(-8),
            roleplay: currentRole,
            lang: activeLang,
            dialect: activeDialect,
            level: getSnapshot().profile.level || 'B1',
            isFinalReport: false,
            turnIndex: userTurnCount + 1,
            wantAudio: syncNatural,
            gender: chosenGender,
            voice: chosenVoice
          }),
          signal: controller.signal
        });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          transcript = String(data.transcript || '').trim();
          aiReply = String(data.reply || '').trim();
          transcribeError = String(data.transcribeError || '').trim();
          if (data.audioBase64) {
            inlineAudio = { base64: data.audioBase64, mimeType: data.audioMimeType || 'audio/wav' };
          }
        } else {
          httpError = `HTTP ${res.status}`;
        }
      } finally {
        clearTimeout(timeoutId);
      }
    } catch (err) {
      httpError = err?.name === 'AbortError' ? 'Koneksi timeout' : String(err?.message || 'Gagal kirim audio');
      console.warn('Audio clip send warning:', httpError);
    }

    isRequestInFlight = false;
    if (!isCallActive) return;

    if (!transcript) {
      isAISpeaking = false;
      if (httpError) {
        statusTxt.textContent = `⚠️ Gagal mengirim suara (${httpError}). Coba bicara lagi atau ketik manual.`;
      } else if (transcribeError) {
        statusTxt.textContent = `⚠️ Suara belum terbaca (${transcribeError}). Coba bicara lebih jelas dekat mikrofon.`;
      } else {
        statusTxt.textContent = '🟢 Mendengarkan — silakan ulangi sedikit lebih jelas dekat mikrofon.';
      }
      updateVadButtonUI();
      return;
    }

    ensureTimerStarted();
    userTurnCount++;
    turnsTxt.textContent = `${userTurnCount} interaksi`;
    chatHistory.push({ role: 'user', text: transcript });
    appendTranscript('user', transcript);

    if (!aiReply) {
      aiReply = buildClientFallback(transcript, userTurnCount);
    }
    chatHistory.push({ role: 'model', text: aiReply });
    lastAiReply = aiReply;
    appendTranscript('model', aiReply);
    statusTxt.textContent = `"${aiReply}"`;
    speakTextWithWatchdog(aiReply, inlineAudio);
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca audio'));
      reader.readAsDataURL(blob);
    });
  }

  function queueBackgroundSegmentTranscribe(chunks, genId) {
    const segIdx = turnSegmentIndex++;
    const wavBlob = encodePcmChunksToWavBlob(chunks, vadSampleRate);
    if (!wavBlob || wavBlob.size < 800) return;

    const promise = (async () => {
      try {
        const base64Audio = await blobToDataUrl(wavBlob);
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 7500);
        const res = await fetch('/api/speaking', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: base64Audio,
            audioMimeType: wavBlob.type || 'audio/wav',
            transcribeOnly: true,
            lang: activeLang,
            dialect: activeDialect
          }),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (genId !== turnGenerationId) return;
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          const text = String(data.transcript || '').trim();
          if (text) turnSegmentResults[segIdx] = text;
        }
      } catch (err) {
        console.warn('Background segment transcribe warning:', err?.message || err);
      }
    })();
    pendingSegmentPromises.push(promise);
  }

  function resetTurnBufferState() {
    turnGenerationId++;
    turnSegmentIndex = 0;
    turnSegmentResults = [];
    pendingSegmentPromises = [];
    vadCapturedChunks = [];
    vadCapturedSamples = 0;
    isRecordingClip = false;
    vadSpeaking = false;
    vadWasPausing = false;
    setPauseBar(0);
  }

  async function finalizeMultiSegmentTurn(tailChunks, genId, durationSec) {
    isRequestInFlight = true;
    isAISpeaking = true;
    clearWatchdog();
    setPauseBar(0);
    statusTxt.textContent = `⚡ AI langsung menjawab (${formatMinutesSeconds(Math.round(durationSec))})...`;
    updatePocketVisual('AI sedang menyimak...', '#1e3a5f');
    playChime('sent');

    if (tailChunks.length > 0) {
      queueBackgroundSegmentTranscribe(tailChunks, genId);
    }

    try {
      await Promise.race([
        Promise.allSettled(pendingSegmentPromises),
        new Promise((resolve) => setTimeout(resolve, 4500))
      ]);
    } catch {}

    if (!isCallActive || genId !== turnGenerationId) {
      isRequestInFlight = false;
      isAISpeaking = false;
      return;
    }

    const fullTranscript = turnSegmentResults
      .map((s) => String(s || '').trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    turnSegmentIndex = 0;
    turnSegmentResults = [];
    pendingSegmentPromises = [];

    if (!fullTranscript) {
      isRequestInFlight = false;
      isAISpeaking = false;
      statusTxt.textContent = '🟢 Mendengarkan — belum terdengar kata Inggris yang jelas. Silakan bicara lagi.';
      updateVadButtonUI();
      return;
    }

    ensureTimerStarted();
    userTurnCount++;
    turnsTxt.textContent = `${userTurnCount} interaksi`;
    appendTranscript('user', fullTranscript);
    // Keep isRequestInFlight handoff smooth into getAIResponse
    await getAIResponse(fullTranscript, false);
  }

  function startVadUtteranceCapture(initialRms = 0) {
    if (!vadActive || !isCallActive || isRecordingClip || isAISpeaking || isRequestInFlight) return;
    turnGenerationId++;
    turnSegmentIndex = 0;
    turnSegmentResults = [];
    pendingSegmentPromises = [];
    vadCapturedChunks = vadPreRollChunks.slice();
    vadCapturedSamples = vadPreRollSamples;
    vadDiscardNextStop = false;
    vadPeakRms = Math.max(initialRms, VAD_START_THRESHOLD);
    isRecordingClip = true;
    vadSpeaking = true;
    vadWasPausing = false;
    const now = Date.now();
    vadSpeechStart = now;
    vadSegmentStart = now;
    vadLastVoice = now;
    setPauseBar(0);
    statusTxt.textContent = '🗣️ Mendengarkan ucapan Anda... silakan bicara santai tanpa terburu-buru.';
    updatePocketVisual('Mendengarkan ucapan Anda...', '#10b981');
    updateVadButtonUI();
  }

  function finishVadUtteranceCapture(forceDiscard = false) {
    if (!isRecordingClip && !vadSpeaking) return;
    const genId = turnGenerationId;
    const totalDurationMs = Date.now() - vadSpeechStart;
    const tailChunks = vadCapturedChunks.slice();
    const hasPriorSegments = turnSegmentIndex > 0 || pendingSegmentPromises.length > 0;

    vadCapturedChunks = [];
    vadCapturedSamples = 0;
    isRecordingClip = false;
    vadSpeaking = false;
    vadWasPausing = false;
    setPauseBar(0);

    const shouldDiscard =
      forceDiscard ||
      vadDiscardNextStop ||
      (!hasPriorSegments && (totalDurationMs < VAD_MIN_SPEECH_MS || tailChunks.length === 0));
    vadDiscardNextStop = false;
    updateVadButtonUI();

    if (shouldDiscard || !isCallActive || isRequestInFlight) {
      if (forceDiscard || vadDiscardNextStop) {
        resetTurnBufferState();
      } else if (isCallActive && !isAISpeaking && !isRequestInFlight) {
        statusTxt.textContent = '🟢 Mendengarkan — silakan lanjutkan bicara dalam Bahasa Inggris.';
      }
      return;
    }

    if (hasPriorSegments) {
      finalizeMultiSegmentTurn(tailChunks, genId, totalDurationMs / 1000);
      return;
    }

    const wavBlob = encodePcmChunksToWavBlob(tailChunks, vadSampleRate);
    if (wavBlob && wavBlob.size >= 800) {
      sendRecordedAudioClip(wavBlob, { fromVad: true, durationSec: totalDurationMs / 1000 });
    } else if (isCallActive && !isAISpeaking && !isRequestInFlight) {
      statusTxt.textContent = '🟢 Mendengarkan — silakan bicara lebih dekat ke mikrofon.';
    }
  }

  function stopHandsFreeVadMode() {
    if (vadLoopId) {
      clearInterval(vadLoopId);
      vadLoopId = null;
    }
    vadActive = false;
    vadPaused = false;
    vadDiscardNextStop = true;
    vadPreRollChunks = [];
    vadPreRollSamples = 0;
    resetTurnBufferState();
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try { mediaRecorder.stop(); } catch {}
    }
    mediaRecorder = null;
    if (vadProcessor) {
      try { vadProcessor.onaudioprocess = null; vadProcessor.disconnect(); } catch {}
      vadProcessor = null;
    }
    if (vadMuteGain) {
      try { vadMuteGain.disconnect(); } catch {}
      vadMuteGain = null;
    }
    if (vadSource) {
      try { vadSource.disconnect(); } catch {}
      vadSource = null;
    }
    vadAnalyser = null;
    vadDataArray = null;
    if (mediaStream) {
      try { mediaStream.getTracks().forEach((t) => t.stop()); } catch {}
      mediaStream = null;
    }
    setMicMeterUI(0, '🎙️ Sensor mic nonaktif', '#9ca3af');
    updateVadButtonUI();
  }

  function handleMicOpenError(err) {
    const errName = err?.name || 'Error';
    console.warn('getUserMedia error:', errName, err?.message || err);
    const hint = (errName === 'NotAllowedError' || errName === 'PermissionDeniedError')
      ? 'Izin mikrofon ditolak browser. Buka ikon gembok di alamat web & Pengaturan tablet → Izin Mikrofon.'
      : errName === 'NotReadableError'
        ? 'Mikrofon sedang dipakai aplikasi lain (rekam layar/telepon/tab lain). Tutup aplikasi lain lalu coba lagi.'
        : errName === 'NotFoundError'
          ? 'Perangkat mikrofon tidak terdeteksi oleh browser.'
          : errName === 'SecurityError'
            ? 'Browser memblokir mic di mode WebApp/iframe. Buka langsung https://kerja-nine.vercel.app di Chrome/Edge.'
            : `Mikrofon gagal dibuka (${errName}). Buka URL langsung di Chrome/Edge atau pakai tombol "✈️ ke Telegram".`;
    setMicMeterUI(0, `🔴 Mic tidak aktif (${errName})`, '#ef4444');
    statusTxt.textContent = `ℹ️ ${hint}`;
    if (micCompatHint) {
      micCompatHint.style.color = '#b91c1c';
      micCompatHint.innerHTML = `${escapeHtml(hint)} Jika tetap buntu, klik <strong>✈️ ke Telegram</strong> (100% jalan di Huawei).`;
    }
  }

  async function startHandsFreeVadMode() {
    if (vadActive || vadStarting || !isCallActive) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicMeterUI(0, '🔴 Browser tidak mendukung akses mic live', '#ef4444');
      statusTxt.textContent = 'ℹ️ Browser ini tidak mendukung akses mic live. Buka di Chrome/Edge atau gunakan tombol "✈️ ke Telegram".';
      return;
    }

    vadStarting = true;
    stopListeningSafely();
    setMicMeterUI(0, '⏳ Meminta akses mikrofon...', '#f59e0b');

    try {
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        });
      } catch (constraintErr) {
        if (constraintErr?.name === 'OverconstrainedError' || constraintErr?.name === 'TypeError') {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else {
          throw constraintErr;
        }
      }

      if (!isCallActive) {
        try { stream.getTracks().forEach((t) => t.stop()); } catch {}
        vadStarting = false;
        return;
      }

      mediaStream = stream;
      const track = stream.getAudioTracks()[0];
      if (track) {
        track.onended = () => {
          if (vadActive) {
            stopHandsFreeVadMode();
            statusTxt.textContent = '⚠️ Koneksi mikrofon terputus oleh sistem. Ketuk "🎙️ Mic Live" untuk menyambungkan lagi.';
          }
        };
      }

      const ctx = ensureAudioCtx();
      if (!ctx) {
        throw new Error('AudioContext tidak tersedia');
      }
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      vadSampleRate = ctx.sampleRate || 48000;
      vadPreRollChunks = [];
      vadPreRollSamples = 0;
      vadCapturedChunks = [];
      vadCapturedSamples = 0;

      vadSource = ctx.createMediaStreamSource(stream);
      vadAnalyser = ctx.createAnalyser();
      vadAnalyser.fftSize = 512;
      vadAnalyser.smoothingTimeConstant = 0.45;
      vadSource.connect(vadAnalyser);
      vadDataArray = new Uint8Array(vadAnalyser.fftSize);

      // Direct PCM capture (works natively on Huawei even when MediaRecorder WebM fails!)
      const maxPreRoll = Math.floor(vadSampleRate * 0.35);
      const maxSegmentSamples = Math.floor(vadSampleRate * 32); // safety cap per chunk (unlimited chunks per turn!)
      const proc = ctx.createScriptProcessor(2048, 1, 1);
      const muteGain = ctx.createGain();
      muteGain.gain.value = 0;
      proc.onaudioprocess = (ev) => {
        if (!vadActive || !isCallActive || vadPaused) return;
        const input = ev.inputBuffer.getChannelData(0);
        const copy = new Float32Array(input.length);
        copy.set(input);

        if (isRecordingClip && vadSpeaking) {
          if (vadCapturedSamples < maxSegmentSamples) {
            vadCapturedChunks.push(copy);
            vadCapturedSamples += copy.length;
          }
        } else if (!isAISpeaking && !isRequestInFlight) {
          vadPreRollChunks.push(copy);
          vadPreRollSamples += copy.length;
          while (vadPreRollSamples > maxPreRoll && vadPreRollChunks.length > 1) {
            const removed = vadPreRollChunks.shift();
            vadPreRollSamples -= removed.length;
          }
        }
      };
      vadSource.connect(proc);
      proc.connect(muteGain);
      muteGain.connect(ctx.destination);
      vadProcessor = proc;
      vadMuteGain = muteGain;

      vadActive = true;
      vadPaused = false;
      speechServiceBlocked = true;
      updateVadButtonUI();

      if (micCompatHint) {
        micCompatHint.style.color = '#047857';
        micCompatHint.innerHTML = '✅ <strong>Mode Telepon Otomatis aktif!</strong> Bicara selama yang Anda butuhkan (bahkan 2+ menit) tanpa dipotong — AI hanya membalas setelah Anda selesai jeda.';
      }

      if (!isAISpeaking && !isRequestInFlight) {
        statusTxt.textContent = '🟢 Mendengarkan — silakan bicara selama yang Anda butuhkan.';
      }

      vadLoopId = setInterval(() => {
        if (!vadActive || !vadAnalyser || !vadDataArray || !isCallActive) return;

        vadAnalyser.getByteTimeDomainData(vadDataArray);
        let sumSq = 0;
        for (let i = 0; i < vadDataArray.length; i++) {
          const normalized = (vadDataArray[i] - 128) / 128;
          sumSq += normalized * normalized;
        }
        const rms = Math.sqrt(sumSq / vadDataArray.length);
        const pct = Math.min(100, Math.round(rms * 480));

        if (vadPaused) {
          setPauseBar(0);
          setMicMeterUI(0, '🔇 Mic dijeda (Mute)', '#9ca3af');
          return;
        }
        if (isAISpeaking || isRequestInFlight) {
          setPauseBar(0);
          setMicMeterUI(pct, isRequestInFlight ? '✨ Merespons...' : '🔊 AI sedang bicara...', '#3b82f6');
          return;
        }

        const now = Date.now();
        if (!vadSpeaking) {
          setPauseBar(0);
          setMicMeterUI(pct, rms >= VAD_START_THRESHOLD ? '🟢 Suara terdeteksi!' : '🎙️ Mendengarkan otomatis', rms >= VAD_START_THRESHOLD ? '#10b981' : '#9ca3af');
          if (rms >= VAD_START_THRESHOLD) {
            startVadUtteranceCapture(rms);
          }
        } else {
          if (rms > vadPeakRms) vadPeakRms = rms;
          if (rms >= VAD_KEEP_THRESHOLD) {
            vadLastVoice = now;
            if (vadWasPausing) {
              vadWasPausing = false;
              setPauseBar(0);
              statusTxt.textContent = '🗣️ Mendengarkan ucapan Anda... silakan lanjut bicara.';
              updatePocketVisual('Mendengarkan ucapan Anda...', '#10b981');
            }
          }
          const silenceElapsed = now - vadLastVoice;
          const totalElapsed = now - vadSpeechStart;
          const segmentElapsed = now - vadSegmentStart;

          // Only end turn after user truly takes the full end-of-turn pause
          if (silenceElapsed >= pauseMs) {
            finishVadUtteranceCapture(false);
            return;
          }

          // Background breath-chunk streaming: lets user speak 1, 2, 5+ minutes with zero cutoff & fast end reply!
          const shouldSoftFlush = segmentElapsed >= SEGMENT_SOFT_MS && silenceElapsed >= SEGMENT_SOFT_BREATH_MS;
          const shouldDipFlush = segmentElapsed >= SEGMENT_DIP_MS && rms < VAD_START_THRESHOLD * 1.4;
          const shouldHardFlush = segmentElapsed >= SEGMENT_HARD_MS;
          if ((shouldSoftFlush || shouldDipFlush || shouldHardFlush) && vadCapturedChunks.length > 0) {
            const chunkSnap = vadCapturedChunks.slice();
            vadCapturedChunks = [];
            vadCapturedSamples = 0;
            vadSegmentStart = now;
            queueBackgroundSegmentTranscribe(chunkSnap, turnGenerationId);
          }

          const elapsedLabel = formatMinutesSeconds(Math.floor(totalElapsed / 1000));
          const warnStartMs = Math.max(1200, Math.round(pauseMs * 0.42));
          if (silenceElapsed > warnStartMs) {
            const ratio = Math.min(1, (silenceElapsed - warnStartMs) / Math.max(500, pauseMs - warnStartMs));
            const remainSec = Math.max(0, (pauseMs - silenceElapsed) / 1000).toFixed(1);
            setPauseBar(ratio);
            setMicMeterUI(pct, `⏸️ Menunggu Anda lanjut... (${remainSec}s)`, '#f59e0b');
            if (!vadWasPausing) {
              vadWasPausing = true;
              statusTxt.textContent = `⏸️ Jeda sejenak (${elapsedLabel}) — lanjutkan bicara kapan saja.`;
            }
          } else {
            setPauseBar(0);
            setMicMeterUI(pct, `🗣️ Mendengarkan (${elapsedLabel})`, '#10b981');
          }
        }
      }, 75);
    } catch (err) {
      handleMicOpenError(err);
    } finally {
      vadStarting = false;
    }
  }

  if (recordClipBtn) {
    recordClipBtn.onclick = async () => {
      if (!isCallActive || isRequestInFlight) return;

      if (vadActive && vadPaused) {
        vadPaused = false;
        isAISpeaking = false;
        clearWatchdog();
        if ('speechSynthesis' in window) {
          try { window.speechSynthesis.cancel(); } catch {}
        }
        updateVadButtonUI();
        statusTxt.textContent = '🟢 Mendengarkan — silakan bicara selama yang Anda butuhkan.';
        return;
      }

      clearWatchdog();
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch {}
      }
      isAISpeaking = false;

      if (!vadActive) {
        await startHandsFreeVadMode();
      }
    };
  }

  manualForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = manualInput.value.trim();
    if (!text) return;
    manualInput.value = '';
    if (liveSessionActive && liveWs && liveWs.readyState === 1) {
      ensureTimerStarted();
      userTurnCount++;
      turnsTxt.textContent = `${userTurnCount} interaksi`;
      chatHistory.push({ role: 'user', text });
      appendTranscript('user', text);
      try {
        liveWs.send(JSON.stringify({
          clientContent: {
            turns: [{ role: 'user', parts: [{ text }] }],
            turnComplete: true
          }
        }));
      } catch {}
      return;
    }
    submitUserSpeech(text);
  });

  toggleMicBtn.onclick = async () => {
    if (liveSessionActive) {
      liveMuted = !liveMuted;
      updateLiveMicBtnUI();
      if (liveMuted) {
        setMicMeterUI(0, '🔇 Mic Live dijeda (Mute)', '#9ca3af');
        statusTxt.textContent = '🔇 Mikrofon Live dijeda. Ketuk untuk bicara lagi.';
      } else {
        setMicMeterUI(5, '🔥 Live mendengarkan', '#16a34a');
        statusTxt.textContent = '🔥 Mikrofon Live aktif — langsung bicara saja!';
      }
      return;
    }
    if (vadActive) {
      // Clean phone-style Mute / Unmute toggle (no manual "Send" button!)
      vadPaused = !vadPaused;
      if (vadPaused) {
        resetTurnBufferState();
      }
      updateVadButtonUI();
      statusTxt.textContent = vadPaused
        ? '🔇 Mikrofon dijeda. Ketuk "🔇 Mic Dijeda" untuk bicara lagi.'
        : '🟢 Mendengarkan — silakan bicara selama yang Anda butuhkan.';
      return;
    }

    if (!recognition || speechServiceBlocked) {
      clearWatchdog();
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch {}
      }
      isAISpeaking = false;
      await startHandsFreeVadMode();
      return;
    }

    if (isListening) {
      stopListeningSafely();
    } else {
      speechServiceBlocked = false;
      isAISpeaking = false;
      clearWatchdog();
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      startListeningSafely();
    }
  };

  if (repeatBtn) {
    repeatBtn.onclick = () => {
      unlockMobileAudio();
      if (!isCallActive) return;
      if (liveSessionActive && liveWs && liveWs.readyState === 1) {
        try {
          liveWs.send(JSON.stringify({
            clientContent: {
              turns: [{ role: 'user', parts: [{ text: 'Please repeat your last sentence slowly and clearly.' }] }],
              turnComplete: true
            }
          }));
        } catch {}
        return;
      }
      if (lastAiReply) speakTextWithWatchdog(lastAiReply);
    };
  }

  async function handoffToTelegram(role, msgEl) {
    if (msgEl) {
      msgEl.style.color = '#5f6368';
      msgEl.textContent = 'Mengirim sesi Speaking ke Telegram...';
    }
    try {
      const res = await sendTelegramAction('speaking', { role });
      if (res?.ok) {
        if (msgEl) {
          msgEl.style.color = '#137333';
          msgEl.textContent = `✅ Terkirim ke Telegram! Buka bot Anda & balas pakai Voice Note (layar HP boleh mati).`;
        } else {
          statusTxt.textContent = `✅ Sesi "${role}" terkirim ke Telegram! Bisa lanjut lewat Voice Note walau layar mati.`;
        }
      } else if (msgEl) {
        msgEl.style.color = '#c5221f';
        msgEl.textContent = `⚠️ ${res?.error || 'Tautkan Telegram dulu di menu Settings.'}`;
      } else {
        statusTxt.textContent = `⚠️ ${res?.error || 'Tautkan Telegram dulu di menu Settings.'}`;
      }
    } catch (err) {
      if (msgEl) {
        msgEl.style.color = '#c5221f';
        msgEl.textContent = `Gagal mengirim ke Telegram: ${err.message}`;
      }
    }
  }

  if (tgVoiceSetupBtn) {
    tgVoiceSetupBtn.onclick = () => {
      const selectedRole = container.querySelector('#select-role').value;
      handoffToTelegram(selectedRole, tgVoiceSetupMsg);
    };
  }

  if (tgVoiceActiveBtn) {
    tgVoiceActiveBtn.onclick = () => handoffToTelegram(currentRole, null);
  }

  pocketBtn.onclick = () => {
    if (isCallActive) {
      pocketOverlay.style.display = 'flex';
      acquireWakeLock();
    }
  };

  let tapCount = 0;
  let tapResetTimer = null;
  const handleOverlayTap = (e) => {
    if (e.type === 'touchend') e.preventDefault();
    tapCount++;
    clearTimeout(tapResetTimer);
    tapResetTimer = setTimeout(() => {
      if (tapCount === 2) {
        pocketOverlay.style.display = 'none';
      } else if (tapCount >= 3 && isCallActive && lastAiReply) {
        speakTextWithWatchdog(lastAiReply);
      }
      tapCount = 0;
    }, 320);
  };
  pocketOverlay.addEventListener('click', handleOverlayTap);
  pocketOverlay.addEventListener('touchend', handleOverlayTap);

  function base64ToArrayBuffer(b64) {
    const clean = String(b64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    const binary = atob(clean);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }

  function pickBestEnglishVoice(gender) {
    if (!('speechSynthesis' in window)) return null;
    const liveList = window.speechSynthesis.getVoices() || [];
    const voices = liveList.length > 0 ? liveList : cachedVoices;
    if (!voices.length) return null;
    if (liveList.length > 0) cachedVoices = liveList;

    const wantMale = gender === 'male';
    let bestVoice = null;
    let bestScore = -999;

    const targetPrefix = activeBcp47.split('-')[0].toLowerCase();
    for (const v of voices) {
      const lang = String(v.lang || '').toLowerCase();
      if (!lang.startsWith(targetPrefix)) continue;
      const name = String(v.name || '').toLowerCase();
      let score = 0;

      if (lang === activeBcp47.toLowerCase()) score += 14;
      else if (activeLang === 'en' && (lang === 'en-gb' || lang === 'en-au')) score += 8;
      else score += 4;

      // Strongly prefer neural / natural / online voices (clear & human-like)
      if (/natural|neural|online|wavenet|studio|premium|enhanced/i.test(name)) score += 35;
      if (/google us english|google uk english/i.test(name)) score += 26;
      if (/aria|jenny|ava|samantha|allison|sonia|libby|natasha|karen|moira|serena|tessa|zira/i.test(name)) {
        score += wantMale ? -12 : 20;
      }
      if (/guy|andrew|brian|eric|christopher|daniel|oliver|ryan|thomas|david|mark/i.test(name)) {
        score += wantMale ? 20 : -12;
      }
      if (wantMale && /\bfemale\b/i.test(name)) score -= 18;
      if (!wantMale && /\bmale\b/i.test(name) && !/\bfemale\b/i.test(name)) score -= 18;
      if (wantMale && /\bmale\b/i.test(name) && !/\bfemale\b/i.test(name)) score += 14;
      if (!wantMale && /\bfemale\b/i.test(name)) score += 14;
      if (/compact|espeak|festival|eloquence|pico/i.test(name)) score -= 25;
      if (!v.localService) score += 6;

      if (score > bestScore) {
        bestScore = score;
        bestVoice = v;
      }
    }
    return bestVoice;
  }

  function speakBrowserFallback(text, finishSpeaking, myGen, onSilentFallback = null) {
    if (!('speechSynthesis' in window) || myGen !== ttsPlaybackGen || !isCallActive) {
      if (onSilentFallback) {
        onSilentFallback();
      } else {
        finishSpeaking();
      }
      return;
    }

    const wasBusy = window.speechSynthesis.speaking || window.speechSynthesis.pending;
    if (wasBusy) {
      try { window.speechSynthesis.cancel(); } catch {}
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = activeBcp47;
    utterance.rate = activeLang === 'en' ? 0.96 : 0.88;
    utterance.pitch = chosenGender === 'male' ? 0.94 : 1.03;

    const selectedVoice = pickBestEnglishVoice(chosenGender);
    if (selectedVoice) {
      utterance.voice = selectedVoice;
      utterance.lang = selectedVoice.lang || activeBcp47;
    }

    let started = false;
    utterance.onstart = () => {
      started = true;
      if (ttsStartCheckTimer) {
        clearTimeout(ttsStartCheckTimer);
        ttsStartCheckTimer = null;
      }
    };
    utterance.onend = finishSpeaking;
    utterance.onerror = () => {
      if (myGen !== ttsPlaybackGen) return;
      if (!started && onSilentFallback) {
        onSilentFallback();
      } else {
        finishSpeaking();
      }
    };

    if (onSilentFallback) {
      ttsStartCheckTimer = setTimeout(() => {
        ttsStartCheckTimer = null;
        if (!started && myGen === ttsPlaybackGen && isCallActive && !window.speechSynthesis.speaking) {
          onSilentFallback();
        }
      }, 1150);
    }

    ttsResumeTimer = setInterval(() => {
      try {
        if (window.speechSynthesis.speaking && window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {}
    }, 3500);

    const words = String(text).split(/\s+/).length;
    ttsWatchdog = setTimeout(finishSpeaking, Math.max(4000, words * 600 + 2200));

    const doSpeak = () => {
      if (myGen !== ttsPlaybackGen || !isCallActive) return;
      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        if (onSilentFallback) onSilentFallback();
        else finishSpeaking();
      }
    };
    if (wasBusy) {
      setTimeout(doSpeak, 40);
    } else {
      doSpeak();
    }
  }

  async function playNaturalWavBuffer(arrayBuf, mimeType, myGen, finishSpeaking, estWords = 12) {
    if (myGen !== ttsPlaybackGen || !isCallActive) return false;

    // 1. Primary: Web Audio API (only if AudioContext truly reaches 'running' within 1.0s!)
    const ctx = ensureAudioCtx();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          await Promise.race([
            ctx.resume().catch(() => {}),
            new Promise((resolve) => setTimeout(resolve, 1000))
          ]);
        }
        if (myGen !== ttsPlaybackGen || !isCallActive) return true;
        if (ctx.state === 'running') {
          const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
          if (myGen !== ttsPlaybackGen || !isCallActive) return true;

          const src = ctx.createBufferSource();
          src.buffer = decoded;
          src.connect(ctx.destination);
          currentAudioSource = src;
          src.onended = () => {
            if (myGen !== ttsPlaybackGen) return;
            currentAudioSource = null;
            finishSpeaking();
          };
          const durMs = Math.max(1500, Math.ceil((decoded.duration || 3) * 1000) + 1200);
          ttsWatchdog = setTimeout(() => {
            if (myGen === ttsPlaybackGen) finishSpeaking();
          }, durMs);
          src.start(0);
          return true;
        }
        console.warn('AudioContext still not running (' + ctx.state + '), switching to HTMLAudio.');
      } catch (decodeErr) {
        console.warn('WebAudio TTS decode fallback to HTMLAudio:', decodeErr?.message || decodeErr);
      }
    }

    // 2. Secondary: Unlocked HTMLAudioElement (survives async fetch & mobile gesture restrictions!)
    try {
      const blob = new Blob([arrayBuf], { type: mimeType || 'audio/wav' });
      const url = URL.createObjectURL(blob);
      currentAudioBlobUrl = url;
      const audio = unlockedHtmlAudio || new Audio();
      audio.setAttribute('playsinline', '');
      audio.playsInline = true;
      audio.muted = false;
      audio.volume = 1;
      audio.src = url;
      currentHtmlAudio = audio;
      audio.onended = () => {
        if (myGen !== ttsPlaybackGen) return;
        finishSpeaking();
      };
      audio.onerror = () => {
        if (myGen !== ttsPlaybackGen) return;
        finishSpeaking();
      };
      const safeCap = Math.max(6000, Math.min(13000, estWords * 550 + 3000));
      ttsWatchdog = setTimeout(() => {
        if (myGen === ttsPlaybackGen) finishSpeaking();
      }, safeCap);
      await audio.play();
      return true;
    } catch (playErr) {
      console.warn('HTMLAudio TTS play failed:', playErr?.message || playErr);
      if (currentAudioBlobUrl) {
        try { URL.revokeObjectURL(currentAudioBlobUrl); } catch {}
        currentAudioBlobUrl = '';
      }
      clearWatchdog();
      return false;
    }
  }

  async function fetchAndPlayGeminiTts(cleanText, myGen, finishSpeaking, preloadedAudio = null) {
    const cacheKey = `${activeLang}:${activeDialect}:${chosenVoice}:${cleanText}`;
    let audioBuf = null;
    let audioMime = 'audio/wav';

    try {
      if (preloadedAudio?.base64) {
        audioBuf = base64ToArrayBuffer(preloadedAudio.base64);
        audioMime = preloadedAudio.mimeType || 'audio/wav';
        if (ttsAudioCache.size < 18) {
          ttsAudioCache.set(cacheKey, { buffer: audioBuf, mimeType: audioMime });
        }
      } else if (ttsAudioCache.has(cacheKey)) {
        const cached = ttsAudioCache.get(cacheKey);
        audioBuf = cached.buffer;
        audioMime = cached.mimeType;
      } else {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6500);
        try {
          const res = await fetch('/api/speaking', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ttsOnly: true, text: cleanText, gender: chosenGender, voice: chosenVoice, lang: activeLang, dialect: activeDialect }),
            signal: controller.signal
          });
          if (res.ok) {
            const buf = await res.arrayBuffer();
            if (buf && buf.byteLength > 200) {
              audioBuf = buf;
              audioMime = res.headers.get('content-type') || 'audio/wav';
              if (ttsAudioCache.size < 18) {
                ttsAudioCache.set(cacheKey, { buffer: audioBuf, mimeType: audioMime });
              }
            }
          }
        } finally {
          clearTimeout(timeoutId);
        }
      }
    } catch (err) {
      console.warn('Gemini natural TTS fetch warning:', err?.message || err);
    }

    if (myGen !== ttsPlaybackGen || !isCallActive) {
      if (isAISpeaking && !isRequestInFlight) isAISpeaking = false;
      return false;
    }

    if (audioBuf) {
      const words = String(cleanText).split(/\s+/).length;
      return await playNaturalWavBuffer(audioBuf, audioMime, myGen, finishSpeaking, words);
    }
    return false;
  }

  async function speakTextWithWatchdog(text, preloadedAudio = null) {
    const cleanText = String(text || '').trim();
    if (!cleanText) return;

    clearWatchdog();
    stopAllAiAudio();
    const myGen = ttsPlaybackGen;
    isAISpeaking = true;
    updatePocketVisual(`${currentRole} sedang bicara...`, '#4a3d1a');

    let finished = false;
    const finishSpeaking = () => {
      if (finished || myGen !== ttsPlaybackGen) return;
      finished = true;
      clearWatchdog();
      if (currentAudioSource) {
        try { currentAudioSource.onended = null; currentAudioSource.stop(); } catch {}
        currentAudioSource = null;
      }
      if (currentHtmlAudio) {
        try { currentHtmlAudio.pause(); currentHtmlAudio.src = ''; } catch {}
        currentHtmlAudio = null;
      }
      if (currentAudioBlobUrl) {
        try { URL.revokeObjectURL(currentAudioBlobUrl); } catch {}
        currentAudioBlobUrl = '';
      }
      if (!isCallActive) return;

      // Brief 350ms echo guard so speaker reverb doesn't immediately re-trigger the mic!
      echoGuardTimer = setTimeout(() => {
        echoGuardTimer = null;
        if (!isCallActive || myGen !== ttsPlaybackGen) return;
        isAISpeaking = false;
        statusTxt.textContent = `🎙️ Giliranmu! Jawab ${currentRole} dalam ${activeLangDisplayName}.`;
        updatePocketVisual('Giliranmu bicara...', '#1a5c38');
        playChime('your_turn');
        startListeningSafely();
      }, 350);
    };

    const cacheKey = `${activeLang}:${activeDialect}:${chosenVoice}:${cleanText}`;
    const hasReadyCloudAudio = Boolean(preloadedAudio?.base64) || ttsAudioCache.has(cacheKey);

    // 1. Play immediately if cloud audio is already delivered with the text (zero wait!)
    if (hasReadyCloudAudio) {
      const played = await fetchAndPlayGeminiTts(cleanText, myGen, finishSpeaking, preloadedAudio);
      if (played) return;
      speakBrowserFallback(cleanText, finishSpeaking, myGen);
      return;
    }

    // 2. Instant Mode (default): speak at 0ms RIGHT WITH THE TEXT using best natural device voice!
    // If device speechSynthesis is silent/missing (e.g. Huawei without GMS TTS), auto-fallback to fast Gemini TTS.
    if (voiceMode === 'instant') {
      let fellBackToCloud = false;
      speakBrowserFallback(cleanText, finishSpeaking, myGen, async () => {
        if (fellBackToCloud || myGen !== ttsPlaybackGen || !isCallActive) return;
        fellBackToCloud = true;
        clearWatchdog();
        try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch {}
        const played = await fetchAndPlayGeminiTts(cleanText, myGen, finishSpeaking, null);
        if (!played) finishSpeaking();
      });
      return;
    }

    // 3. Natural AI Mode (without preloaded audio, e.g., opener/repeat): fetch 16kHz Gemini TTS (max 6s), fallback to instant voice
    const played = await fetchAndPlayGeminiTts(cleanText, myGen, finishSpeaking, null);
    if (played) return;

    try {
      speakBrowserFallback(cleanText, finishSpeaking, myGen);
    } catch {
      finishSpeaking();
    }
  }

  async function getAIResponse(userText, isOpener = false) {
    isRequestInFlight = true;
    isAISpeaking = true;
    clearWatchdog();
    stopAllAiAudio();

    const syncNatural = voiceMode === 'natural';
    statusTxt.textContent = syncNatural
      ? `🎙️ ${currentRole} sedang menyiapkan suara...`
      : `⚡ ${currentRole} sedang menjawab...`;

    let aiReply = '';
    let inlineAudio = null;
    const maxAttempts = syncNatural ? 1 : 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(
        () => controller.abort(),
        syncNatural ? 8500 : (attempt === 1 ? 6500 : 4500)
      );
      try {
        const res = await fetch('/api/speaking', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: userText,
            history: chatHistory.slice(-8),
            roleplay: currentRole,
            lang: activeLang,
            dialect: activeDialect,
            level: getSnapshot().profile.level || 'B1',
            isFinalReport: false,
            turnIndex: userTurnCount,
            wantAudio: syncNatural,
            gender: chosenGender,
            voice: chosenVoice
          }),
          signal: controller.signal
        });

        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data && typeof data.reply === 'string' && data.reply.trim()) {
            aiReply = data.reply.trim();
            if (data.audioBase64) {
              inlineAudio = { base64: data.audioBase64, mimeType: data.audioMimeType || 'audio/wav' };
            }
            break;
          }
        }
      } catch (err) {
        console.warn(`Speaking attempt ${attempt} warning:`, err?.message || err);
      } finally {
        clearTimeout(timeoutId);
      }
    }

    if (!aiReply) {
      aiReply = buildClientFallback(userText, userTurnCount);
    }

    isRequestInFlight = false;
    if (!isCallActive) return;

    if (!isOpener) {
      chatHistory.push({ role: 'user', text: userText });
    }
    chatHistory.push({ role: 'model', text: aiReply });
    lastAiReply = aiReply;
    appendTranscript('model', aiReply);

    statusTxt.textContent = `"${aiReply}"`;
    speakTextWithWatchdog(aiReply, inlineAudio);
  }

  function startClassicCallFallback() {
    if (!isCallActive) return;
    const opener = INSTANT_OPENERS[currentRole] || `Hello! I am your ${currentRole}. How can we start practicing today?`;
    if (chatHistory.length === 0) {
      chatHistory.push({ role: 'model', text: opener });
      lastAiReply = opener;
      appendTranscript('model', opener);
      statusTxt.textContent = `"${opener}"`;
      speakTextWithWatchdog(opener);
    }

    if (preferredMicEngine === 'vad' || !recognition) {
      if (micCompatHint && voiceMode !== 'instant') {
        micCompatHint.style.color = '#047857';
        micCompatHint.innerHTML = '✅ <strong>Mode Live Otomatis aktif</strong> (cocok untuk Huawei/Tablet). Bicara santai selama yang Anda butuhkan!';
      }
      startHandsFreeVadMode();
    } else {
      setMicMeterUI(0, '🎙️ Google Speech aktif (Mode HP)', '#1d4ed8');
      if (micCompatHint) {
        micCompatHint.style.color = '#1d4ed8';
        micCompatHint.innerHTML = '✅ <strong>Google Speech aktif otomatis untuk HP</strong>. Setelah AI selesai menyapa, langsung bicara!';
      }
    }
  }

  startBtn.onclick = async () => {
    chatHistory = [];
    userTurnCount = 0;
    timerStarted = false;
    preferredMicEngine = getPreferredMicEngine();
    speechServiceBlocked = preferredMicEngine === 'vad' || !recognition;
    lastAiReply = '';
    pendingBuffer = '';
    transcriptBox.innerHTML = '';
    currentRole = container.querySelector('#select-role').value;
    chosenVoice = container.querySelector('#select-gender').value || 'Zephyr';
    chosenGender = MALE_VOICE_SET.has(chosenVoice) ? 'male' : 'female';
    try { localStorage.setItem(VOICE_NAME_KEY, chosenVoice); } catch {}

    roleLabel.textContent = currentRole;
    setVoiceBadge(
      voiceMode === 'live'
        ? `⏳ Menghubungkan suara manusia (${chosenVoice})...`
        : voiceMode === 'instant'
          ? '⚡ Suara Instan HP'
          : `🎙️ Suara Natural AI (${chosenVoice})`,
      voiceMode === 'live' ? '#e0f2fe' : '#f1f5f9',
      voiceMode === 'live' ? '#075985' : '#334155'
    );
    turnsTxt.textContent = '0 interaksi';
    timerTxt.textContent = '00:00';
    setupDiv.style.display = 'none';
    reportDiv.style.display = 'none';
    activeDiv.style.display = 'block';
    isCallActive = true;

    stopLiveCallMode();
    stopHandsFreeVadMode();
    unlockMobileAudio();
    startAudioKeepAlive();
    setupMediaSession();
    acquireWakeLock().catch(() => {});

    // Default: True Real-Time Gemini 4 Live (~0.5s phone-call latency on HP, Huawei Tablet, & Laptop!)
    if (voiceMode === 'live') {
      await startLiveCallMode();
      return;
    }

    startClassicCallFallback();
  };

  endBtn.onclick = async () => {
    stopTimer();
    clearTimeout(silenceTimer);
    clearWatchdog();
    stopLiveCallMode();
    stopHandsFreeVadMode();
    stopAudioKeepAlive();
    clearMediaSession();
    isCallActive = false;
    isAISpeaking = false;
    isRequestInFlight = false;
    pocketOverlay.style.display = 'none';
    stopListeningSafely();
    stopAllAiAudio();

    // Flush final speaking seconds so total across tablet + HP + laptop updates immediately
    flushStudyDelta(true);

    statusTxt.textContent = 'Menganalisis percakapan dan merangkum rapor...';

    const snapAfter = getSnapshot();
    const totalSecToday = snapAfter.summary.skills.speaking.seconds;
    const computedScore = calculateSpeakingScore(totalSecToday, userTurnCount);
    await recordSkillScore('speaking', computedScore, {
      completed: totalSecToday >= targetMinutes * 60 || userTurnCount >= 3,
      note: `Rapor Speaking (${currentRole}) - ${formatMinutesSeconds(sessionSeconds)}`
    });

    let reportData = { mistakes: [], summary: '' };
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 14000);
      const res = await fetch('/api/speaking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          history: chatHistory,
          roleplay: currentRole,
          lang: activeLang,
          dialect: activeDialect,
          level: snapAfter.profile.level || 'B1',
          isFinalReport: true
        }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (res.ok) reportData = await res.json();
    } catch (err) {
      console.warn('Speaking report fallback:', err?.message || err);
    }

    activeDiv.style.display = 'none';
    reportDiv.style.display = 'block';

    const mistakesList = Array.isArray(reportData.mistakes) ? reportData.mistakes : [];
    const totalPct = Math.min(100, Math.round((totalSecToday / (targetMinutes * 60)) * 100));

    reportDiv.innerHTML = `
      <div style="border-bottom:1px solid #eee; padding-bottom:14px; margin-bottom:16px; text-align:center;">
        <span style="font-size:2.8rem;">📊</span>
        <h3 style="margin:8px 0 4px 0; color:#1a73e8;">Rapor Evaluasi AI Speaking</h3>
        <p style="color:#5f6368; font-size:0.9rem; margin:0;">Roleplay: <strong>${escapeHtml(currentRole)}</strong></p>
      </div>

      <div style="display:grid; grid-template-columns: repeat(2, 1fr); gap:10px; margin-bottom:16px; text-align:center;">
        <div style="background:#f8f9fa; border:1px solid #dadce0; padding:12px; border-radius:10px;">
          <div style="font-size:1.1rem; font-weight:bold; color:#202124;">${formatMinutesSeconds(sessionSeconds)}</div>
          <div style="font-size:0.78rem; color:#5f6368;">Sesi Ini (${escapeHtml(detectDeviceLabel())})</div>
        </div>
        <div style="background:#e6f4ea; border:1px solid #a8dab5; padding:12px; border-radius:10px;">
          <div style="font-size:1.1rem; font-weight:bold; color:#137333;">${formatMinutesSeconds(totalSecToday)} (${totalPct}%)</div>
          <div style="font-size:0.78rem; color:#137333;">Total Akumulasi Hari Ini</div>
        </div>
      </div>

      <div style="text-align:center; margin-bottom:18px;">
        <div style="display:inline-block; background:#1a73e8; color:#fff; padding:9px 26px; border-radius:30px; font-weight:bold; font-size:1.15rem;">
          Skor Speaking: ${computedScore} / 100
        </div>
      </div>

      ${reportData.summary ? `<p style="background:#e8f0fe; color:#174ea6; padding:10px 14px; border-radius:8px; font-size:0.88rem; margin-bottom:14px;">${escapeHtml(reportData.summary)}</p>` : ''}

      <h4 style="color:#ea4335; margin-bottom:10px; font-size:1rem;">🛠️ Koreksi &amp; Saran:</h4>
      ${mistakesList.length > 0 ? `
        <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:18px;">
          ${mistakesList.map((m) => `
            <div style="border-left:4px solid #ea4335; background:#fdf5f5; padding:10px 14px; border-radius:8px;">
              <div style="color:#c5221f; font-size:0.9rem;">❌ <strong>Ucapan:</strong> "${escapeHtml(m.user || '-')}"</div>
              <div style="color:#137333; font-weight:bold; font-size:0.9rem; margin-top:4px;">✅ <strong>Perbaikan:</strong> "${escapeHtml(m.correct || '-')}"</div>
              <div style="color:#5f6368; font-size:0.82rem; margin-top:4px;">💡 <em>${escapeHtml(m.explanation || '')}</em></div>
            </div>
          `).join('')}
        </div>
      ` : `
        <div style="background:#f4faf6; border-left:4px solid #34a853; padding:12px; border-radius:8px; color:#137333; font-size:0.9rem; margin-bottom:18px;">
          🎉 Masya Allah! Percakapan berjalan lancar tanpa kesalahan besar.
        </div>
      `}

      <button id="btn-done-speaking" class="action-btn" style="width:100%; background:#1a73e8; color:white; border:none; padding:12px; border-radius:8px; font-weight:bold; cursor:pointer;">Selesai &amp; Latihan Lagi</button>
    `;

    reportDiv.querySelector('#btn-done-speaking').onclick = () => {
      reportDiv.style.display = 'none';
      setupDiv.style.display = 'block';
    };
  };

  // Cleanup callback if user navigates to another page
  return () => {
    window.removeEventListener('pagehide', onPageHide);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('online', onLiveNetworkOnline);
    window.removeEventListener('offline', onLiveNetworkOffline);
    if ('speechSynthesis' in window && typeof window.speechSynthesis.removeEventListener === 'function') {
      window.speechSynthesis.removeEventListener('voiceschanged', refreshCachedVoices);
    }
    unsubscribeStore();
    stopAudioKeepAlive();
    clearMediaSession();
    stopLiveCallMode();
    if (isCallActive) {
      flushStudyDelta(true);
      isCallActive = false;
      stopTimer();
      clearTimeout(silenceTimer);
      clearWatchdog();
      stopHandsFreeVadMode();
      stopListeningSafely();
      stopAllAiAudio();
    }
  };
}
