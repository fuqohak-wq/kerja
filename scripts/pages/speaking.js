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

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderSpeaking(container) {
  const roles = [
    'Guru Bahasa Inggris',
    'Teman',
    'Barista',
    'Kasir',
    'Guru Agama',
    'Kitab Salaf'
  ];

  const initSnap = getSnapshot();
  const initSpk = initSnap.summary.skills.speaking;

  container.innerHTML = `
    <div class="welcome-section" style="text-align:center; margin-bottom:16px;">
      <h2>🎤 AI Speaking Call</h2>
      <p style="color:var(--text-muted, #5f6368);">Mode anti-error untuk semua peran: Guru Bahasa Inggris, Barista, Teman, Kasir, Guru Agama, &amp; Kitab Salaf.</p>
    </div>

    <div class="reading-container" style="max-width:750px; margin:0 auto; text-align:center;">
      <!-- AKUMULASI LINTAS PERANGKAT -->
      <div id="speaking-daily-summary" style="background:#e8f0fe; border:1px solid #b4cffc; border-radius:12px; padding:14px 16px; margin-bottom:16px; text-align:left;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <span style="font-weight:700; color:#185abc; font-size:0.9rem;">⏱️ Akumulasi Speaking Hari Ini (Semua Perangkat)</span>
          <strong id="spk-acc-badge" style="color:#1a73e8; font-size:0.9rem;">${formatMinutesSeconds(initSpk.seconds)} / ${initSpk.targetMinutes}:00 (${initSpk.timePct}%)</strong>
        </div>
        <div style="height:8px; background:#d2e3fc; border-radius:999px; overflow:hidden; margin-top:8px;">
          <div id="spk-acc-bar" style="height:100%; width:${initSpk.timePct}%; background:linear-gradient(90deg, #1a73e8, #34a853); transition:width 0.3s ease;"></div>
        </div>
        <div id="spk-devices-note" style="font-size:0.78rem; color:#3c4043; margin-top:6px;">
          Perangkat aktif: <strong>${escapeHtml(detectDeviceLabel())}</strong>${initSnap.progress.devicesUsed?.length ? ` • Tersinkron: ${escapeHtml(initSnap.progress.devicesUsed.join(', '))}` : ''}
        </div>
      </div>

      <!-- SETUP PANEL -->
      <div id="setup-speaking" style="background:#fff; border:1px solid #dadce0; border-radius:12px; padding:22px; text-align:left; box-shadow:0 2px 8px rgba(0,0,0,0.05);">
        <label style="display:block; margin-bottom:8px; font-weight:600; color:#202124;">Pilih Partner Roleplay:</label>
        <select id="select-role" style="width:100%; height:45px; margin-bottom:16px; border-radius:8px; border:1px solid #dadce0; padding:0 12px; font-size:1rem;">
          ${roles.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('')}
        </select>

        <label style="display:block; margin-bottom:8px; font-weight:600; color:#202124;">Pilih Gender Suara AI:</label>
        <select id="select-gender" style="width:100%; height:45px; margin-bottom:20px; border-radius:8px; border:1px solid #dadce0; padding:0 12px; font-size:1rem;">
          <option value="female">👩 Perempuan (Female)</option>
          <option value="male">👨 Laki-laki (Male)</option>
        </select>

        <button id="btn-start-call" class="action-btn" style="width:100%; background:#34a853; color:white; border:none; padding:14px; border-radius:8px; font-weight:bold; font-size:1.05rem; cursor:pointer;">📞 Mulai Panggilan Telepon</button>
        <button id="btn-tg-voice-setup" type="button" style="width:100%; margin-top:10px; background:#e8f4fd; color:#01579b; border:1px solid #81d4fa; padding:11px; border-radius:8px; font-weight:700; font-size:0.9rem; cursor:pointer;">✈️ Lanjut Speaking Voice Note di Telegram (Layar Mati / Bebas Aplikasi)</button>
        <div id="tg-voice-setup-msg" style="font-size:0.78rem; color:#137333; margin-top:6px; text-align:center;"></div>
        <p style="font-size:0.78rem; color:#5f6368; margin:8px 0 0 0; text-align:center;">Di web, aktifkan <strong>Mode Saku</strong> (layar hitam hemat baterai + bunyi penanda giliran + kontrol headset). Jika ingin layar benar-benar mati atau buka aplikasi lain, gunakan tombol <strong>Voice Note di Telegram</strong>.</p>
      </div>

      <!-- CALL ACTIVE PANEL -->
      <div id="call-active" style="display:none; background:#fff; border:1px solid #dadce0; border-radius:16px; padding:24px 18px; text-align:center; box-shadow:0 4px 12px rgba(0,0,0,0.05);">
        <div style="font-size:3rem; animation: pulse 1.6s infinite; margin-bottom:6px;">📱</div>
        <div id="call-role-label" style="font-size:0.85rem; color:#5f6368; font-weight:600;"></div>
        <p id="call-timer" style="font-weight:bold; font-size:1.1rem; color:#1a73e8; margin:6px 0 2px 0;">⏱️ Sesi Ini: 00:00</p>
        <p id="call-total-timer" style="font-size:0.88rem; color:#137333; font-weight:600; margin:0 0 8px 0;">Total Hari Ini: ${formatMinutesSeconds(initSpk.seconds)} / ${initSpk.targetMinutes}:00</p>
        <p id="call-turns" style="font-size:0.88rem; color:#5f6368; margin-bottom:12px;">💬 Interaksi: 0 kali</p>

        <div id="call-status" style="background:#f8f9fa; border:1px solid #e0e0e0; border-radius:12px; padding:14px; margin-bottom:10px; color:#202124; font-size:0.95rem; min-height:60px;">Menghubungkan...</div>

        <!-- LIVE MIC SIGNAL METER (DIAGNOSTIK LANGSUNG UNTUK TABLET/HUAWEI) -->
        <div id="mic-level-wrap" style="background:#f8f9fa; border:1px solid #e5e7eb; border-radius:10px; padding:8px 12px; margin-bottom:12px; text-align:left;">
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.78rem; color:#3c4043; margin-bottom:5px; gap:8px;">
            <span id="mic-level-state">🎙️ Menyiapkan sensor suara mic...</span>
            <strong id="mic-level-pct" style="color:#5f6368;">0%</strong>
          </div>
          <div style="height:7px; background:#e5e7eb; border-radius:999px; overflow:hidden;">
            <div id="mic-level-bar" style="height:100%; width:0%; background:#9ca3af; transition:width 0.08s linear, background-color 0.12s ease;"></div>
          </div>
        </div>

        <!-- LIVE TRANSCRIPT LOG -->
        <div id="call-transcript" style="max-height:170px; overflow-y:auto; text-align:left; background:#fafafa; border:1px solid #eee; border-radius:10px; padding:10px; margin-bottom:12px; font-size:0.85rem;"></div>

        <!-- MANUAL TEXT / FALLBACK INPUT (ANTI-ERROR SAAT MIC BERMASALAH) -->
        <form id="manual-speak-form" style="display:flex; gap:8px; margin-bottom:14px;">
          <input id="manual-speak-input" type="text" placeholder="Ketik balasan Inggris jika mic tidak merespon..." style="flex:1; padding:10px 12px; border:1px solid #dadce0; border-radius:8px; font-size:0.9rem;">
          <button type="submit" style="background:#1a73e8; color:#fff; border:none; padding:10px 14px; border-radius:8px; font-weight:600; cursor:pointer;">Kirim</button>
        </form>

        <div style="display:flex; flex-direction:column; gap:10px; align-items:center;">
          <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center;">
            <button id="btn-toggle-mic" type="button" style="background:#e8f0fe; color:#185abc; border:1px solid #b4cffc; padding:9px 14px; border-radius:30px; font-weight:600; cursor:pointer; font-size:0.84rem;">🎙️ Aktifkan Mic</button>
            <button id="btn-record-clip" type="button" style="background:#ecfdf5; color:#047857; border:1px solid #6ee7b7; padding:9px 14px; border-radius:30px; font-weight:700; cursor:pointer; font-size:0.84rem;">📡 Mode Live Otomatis</button>
            <button id="btn-repeat-ai" type="button" style="background:#f1f3f4; color:#3c4043; border:1px solid #dadce0; padding:9px 14px; border-radius:30px; font-weight:600; cursor:pointer; font-size:0.84rem;">🔁 Ulangi</button>
            <button id="btn-pocket-mode" type="button" style="background:#202124; color:#fff; border:1px solid #202124; padding:9px 14px; border-radius:30px; font-weight:600; cursor:pointer; font-size:0.84rem;">🕶️ Mode Saku</button>
            <button id="btn-tg-voice-active" type="button" style="background:#e8f4fd; color:#01579b; border:1px solid #81d4fa; padding:9px 14px; border-radius:30px; font-weight:600; cursor:pointer; font-size:0.84rem;">✈️ Pindah ke TG</button>
          </div>
          <p id="mic-compat-hint" style="font-size:0.74rem; color:#5f6368; margin:0;">Mode <strong>📡 Live Otomatis</strong> menangkap suara langsung tanpa layanan Google dan tanpa tombol rekam manual (otomatis kirim saat jeda ~1,2 detik). Timer &amp; poin mulai berjalan setelah interaksi pertama Anda.</p>
          <button id="btn-end-call" type="button" style="background:#ea4335; color:white; border:none; padding:12px 26px; border-radius:30px; font-weight:bold; cursor:pointer; font-size:0.95rem; width:100%; max-width:340px;">🛑 Akhiri &amp; Simpan Rapor</button>
        </div>
      </div>

      <!-- RAPOR HASIL EVALUASI -->
      <div id="speaking-report" style="display:none; text-align:left; background:#fff; border:1px solid #dadce0; border-radius:16px; padding:22px; box-shadow:0 4px 12px rgba(0,0,0,0.05);"></div>
    </div>

    <!-- OVERLAY MODE SAKU (OLED Pure Black Hemat Baterai) -->
    <div id="pocket-overlay" style="display:none; position:fixed; top:0; left:0; width:100vw; height:100vh; background:#000000; z-index:99999; justify-content:center; align-items:center; flex-direction:column; color:#2b2b2b; user-select:none; -webkit-user-select:none;">
      <div id="pocket-status-dot" style="width:18px; height:18px; border-radius:50%; background:#1a3a2a; margin-bottom:20px; animation: pulse 2.2s infinite;"></div>
      <p id="pocket-status-text" style="color:#3a3a3a; font-size:0.95rem; font-weight:500; margin:0 24px; text-align:center;">Mode Saku OLED Aktif</p>
      <p style="color:#252525; font-size:0.78rem; margin-top:10px; text-align:center;">Ketuk 2x buka layar • Ketuk 3x ulangi suara AI</p>
    </div>

    <style>
      @keyframes pulse { 0% { transform: scale(1); } 50% { transform: scale(1.06); } 100% { transform: scale(1); } }
    </style>
  `;

  const startBtn = container.querySelector('#btn-start-call');
  const endBtn = container.querySelector('#btn-end-call');
  const toggleMicBtn = container.querySelector('#btn-toggle-mic');
  const recordClipBtn = container.querySelector('#btn-record-clip');
  const micCompatHint = container.querySelector('#mic-compat-hint');
  const micLevelBar = container.querySelector('#mic-level-bar');
  const micLevelPct = container.querySelector('#mic-level-pct');
  const micLevelState = container.querySelector('#mic-level-state');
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

  let chatHistory = [];
  let recognition = null;
  let currentRole = 'Guru Bahasa Inggris';
  let chosenGender = 'female';
  let lastAiReply = '';
  let isListening = false;
  let isCallActive = false;
  let isAISpeaking = false;
  let isRequestInFlight = false;
  let silenceTimer = null;
  let ttsWatchdog = null;
  let ttsResumeTimer = null;
  let audioCtx = null;
  let keepAliveOsc = null;
  let flushInterval = null;
  let timerInterval = null;
  let pendingBuffer = '';
  let sessionSeconds = 0;
  let lastFlushedSecond = 0;
  let userTurnCount = 0;
  let timerStarted = false;
  let speechServiceBlocked = false;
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
  let vadDataArray = null;
  let vadSpeaking = false;
  let vadSpeechStart = 0;
  let vadLastVoice = 0;
  let vadDiscardNextStop = false;
  let vadPeakRms = 0;
  let baseAccumulatedSeconds = initSpk.seconds;
  let targetMinutes = initSpk.targetMinutes;
  const SILENCE_DELAY = 1100;
  const VAD_START_THRESHOLD = 0.028;
  const VAD_KEEP_THRESHOLD = 0.019;
  const VAD_SILENCE_MS = 1200;
  const VAD_MIN_SPEECH_MS = 450;
  const VAD_MAX_SPEECH_MS = 14000;

  const INSTANT_OPENERS = {
    'Guru Bahasa Inggris': 'Hello! Welcome to our English call today. What would you like to talk about or practice right now?',
    'Teman': 'Hey! So good to hear from you! What have you been up to today?',
    'Barista': 'Welcome to Morning Brew Cafe! What can I get started for you today?',
    'Kasir': 'Hello! Did you find everything you were looking for today?',
    'Guru Agama': 'Assalamu alaikum! It is great to talk with you today. Which value or topic would you like to discuss?',
    'Kitab Salaf': 'Assalamu alaikum! Which classical book or concept would you like to explore in English today?'
  };

  function buildClientFallback(userText, turnIdx) {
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

  function clearWatchdog() {
    if (ttsWatchdog) {
      clearTimeout(ttsWatchdog);
      ttsWatchdog = null;
    }
    if (ttsResumeTimer) {
      clearInterval(ttsResumeTimer);
      ttsResumeTimer = null;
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
      timerTxt.textContent = `⏱️ Sesi Ini: ${formatMinutesSeconds(sessionSeconds)}`;
      totalTimerTxt.textContent = `Total Hari Ini: ${formatMinutesSeconds(totalNow)} / ${targetMinutes}:00 (${pctNow}%)`;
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
  window.addEventListener('pagehide', onPageHide);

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
    rec.lang = 'en-US';
    rec.interimResults = false;

    rec.onstart = () => {
      isListening = true;
      toggleMicBtn.textContent = '🟢 Mic Aktif (Mendengarkan)';
      if (!isAISpeaking && !isRequestInFlight) {
        statusTxt.textContent = '🎙️ Mendengarkan... Silakan bicara dalam Bahasa Inggris.';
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
        statusTxt.textContent = `✍️ "${pendingBuffer}" — menunggu jeda...`;
        silenceTimer = setTimeout(() => {
          const toSend = pendingBuffer.trim();
          pendingBuffer = '';
          if (toSend) {
            submitUserSpeech(toSend);
          }
        }, SILENCE_DELAY);
      }
    };

    rec.onerror = (e) => {
      console.warn('Speech Recognition warning:', e.error);
      isListening = false;
      toggleMicBtn.textContent = '🎙️ Aktifkan Mic';
      if (e.error === 'network' || e.error === 'service-not-allowed') {
        speechServiceBlocked = true;
        if (micCompatHint) {
          micCompatHint.style.color = '#047857';
          micCompatHint.innerHTML = '📡 Otomatis beralih ke <strong>Mode Live Otomatis (Tanpa Google)</strong> — langsung bicara seperti telepon!';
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

  function startListeningSafely() {
    if (!isCallActive || isAISpeaking || isRequestInFlight || isRecordingClip) return;
    if (vadActive) {
      if (vadPaused) {
        toggleMicBtn.textContent = '🎙️ Lanjutkan Live';
        return;
      }
      toggleMicBtn.textContent = '🟢 Live Otomatis Aktif';
      statusTxt.textContent = '🟢 Live Otomatis aktif — langsung bicara dalam Bahasa Inggris!';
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
    if (!recordClipBtn) return;
    if (vadActive && isRecordingClip && vadSpeaking) {
      recordClipBtn.textContent = '⏹️ Kirim Sekarang';
      recordClipBtn.style.background = '#fee2e2';
      recordClipBtn.style.color = '#b91c1c';
      recordClipBtn.style.borderColor = '#fca5a5';
    } else if (vadActive && !vadPaused) {
      recordClipBtn.textContent = '🟢 Live Otomatis Aktif';
      recordClipBtn.style.background = '#d1fae5';
      recordClipBtn.style.color = '#065f46';
      recordClipBtn.style.borderColor = '#34d399';
    } else {
      recordClipBtn.textContent = '📡 Mode Live Otomatis';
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
    turnsTxt.textContent = `💬 Interaksi: ${userTurnCount} kali`;
    appendTranscript('user', cleaned);
    getAIResponse(cleaned, false);
  }

  async function sendRecordedAudioClip(blob, opts = {}) {
    const fromVad = Boolean(opts.fromVad);
    if (!isCallActive || isRequestInFlight || !blob || blob.size < 450) {
      if (!fromVad) {
        statusTxt.textContent = 'ℹ️ Suara terlalu singkat. Coba bicara minimal 1 detik.';
      }
      return;
    }

    isRequestInFlight = true;
    isAISpeaking = true;
    clearWatchdog();
    statusTxt.textContent = '⚡ Mendengarkan & menyiapkan balasan AI...';
    updatePocketVisual('AI sedang berpikir...', '#1e3a5f');
    playChime('sent');

    let transcript = '';
    let aiReply = '';
    try {
      const base64Audio = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca audio'));
        reader.readAsDataURL(blob);
      });

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 9500);
      const res = await fetch('/api/speaking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64Audio,
          audioMimeType: blob.type || 'audio/webm',
          history: chatHistory.slice(-8),
          roleplay: currentRole,
          level: getSnapshot().profile.level || 'B1',
          isFinalReport: false,
          turnIndex: userTurnCount + 1
        }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        transcript = String(data.transcript || '').trim();
        aiReply = String(data.reply || '').trim();
      }
    } catch (err) {
      console.warn('Audio clip send warning:', err?.message || err);
    }

    isRequestInFlight = false;
    if (!isCallActive) return;

    if (!transcript && fromVad) {
      isAISpeaking = false;
      statusTxt.textContent = '🎙️ Suara kurang terdengar jelas — silakan ulangi atau bicara sedikit lebih dekat ke mic.';
      startListeningSafely();
      return;
    }

    if (transcript) {
      ensureTimerStarted();
      userTurnCount++;
      turnsTxt.textContent = `💬 Interaksi: ${userTurnCount} kali`;
      chatHistory.push({ role: 'user', text: transcript });
      appendTranscript('user', transcript);
    }

    if (!aiReply) {
      aiReply = transcript
        ? buildClientFallback(transcript, userTurnCount)
        : 'Maaf, audio belum terbaca jelas. Coba bicara sedikit lebih dekat ke mic atau ketik di kotak bawah!';
    }
    chatHistory.push({ role: 'model', text: aiReply });
    lastAiReply = aiReply;
    appendTranscript('model', aiReply);
    statusTxt.textContent = `"${aiReply}"`;
    speakTextWithWatchdog(aiReply);
  }

  function pickRecorderMimeType() {
    if (typeof MediaRecorder === 'undefined') return '';
    const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
    return preferredTypes.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  }

  function startVadUtteranceCapture() {
    if (!mediaStream || !isCallActive || isRecordingClip || isAISpeaking || isRequestInFlight || typeof MediaRecorder === 'undefined') return;
    try {
      const chosenType = pickRecorderMimeType();
      const rec = chosenType ? new MediaRecorder(mediaStream, { mimeType: chosenType }) : new MediaRecorder(mediaStream);
      recordedChunks = [];
      vadDiscardNextStop = false;
      vadPeakRms = 0;

      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordedChunks.push(e.data);
      };
      rec.onstop = () => {
        const shouldDiscard = vadDiscardNextStop;
        vadDiscardNextStop = false;
        const mimeType = rec.mimeType || chosenType || 'audio/webm';
        const blob = new Blob(recordedChunks, { type: mimeType });
        recordedChunks = [];
        isRecordingClip = false;
        vadSpeaking = false;
        updateVadButtonUI();

        if (!shouldDiscard && isCallActive && !isRequestInFlight && blob.size >= 450) {
          sendRecordedAudioClip(blob, { fromVad: true });
        }
      };

      mediaRecorder = rec;
      rec.start();
      isRecordingClip = true;
      vadSpeaking = true;
      const now = Date.now();
      vadSpeechStart = now;
      vadLastVoice = now;
      statusTxt.textContent = '🗣️ Mendengarkan ucapanmu... (otomatis kirim saat berhenti bicara)';
      updatePocketVisual('Mendengarkan ucapanmu...', '#10b981');
      updateVadButtonUI();
    } catch (err) {
      console.warn('VAD capture error:', err?.message || err);
      isRecordingClip = false;
      vadSpeaking = false;
    }
  }

  function finishVadUtteranceCapture(forceDiscard = false) {
    if (!isRecordingClip || !mediaRecorder || mediaRecorder.state === 'inactive') return;
    const duration = Date.now() - vadSpeechStart;
    if (forceDiscard || duration < VAD_MIN_SPEECH_MS) {
      vadDiscardNextStop = true;
    }
    try { mediaRecorder.stop(); } catch {}
  }

  function stopHandsFreeVadMode() {
    if (vadLoopId) {
      clearInterval(vadLoopId);
      vadLoopId = null;
    }
    vadActive = false;
    vadPaused = false;
    vadSpeaking = false;
    vadDiscardNextStop = true;
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try { mediaRecorder.stop(); } catch {}
    }
    mediaRecorder = null;
    isRecordingClip = false;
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
            : `Mikrofon gagal dibuka (${errName}). Buka URL langsung di Chrome/Edge atau pakai tombol "✈️ Pindah ke TG".`;
    setMicMeterUI(0, `🔴 Mic tidak aktif (${errName})`, '#ef4444');
    statusTxt.textContent = `ℹ️ ${hint}`;
    if (micCompatHint) {
      micCompatHint.style.color = '#b91c1c';
      micCompatHint.innerHTML = `${escapeHtml(hint)} Jika tetap buntu, klik <strong>✈️ Pindah ke TG</strong> (100% jalan di Huawei).`;
    }
  }

  async function startHandsFreeVadMode() {
    if (vadActive || vadStarting || !isCallActive) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicMeterUI(0, '🔴 Browser tidak mendukung akses mic live', '#ef4444');
      statusTxt.textContent = 'ℹ️ Browser ini tidak mendukung akses mic live. Buka di Chrome/Edge atau gunakan tombol "✈️ Pindah ke TG".';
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
            statusTxt.textContent = '⚠️ Koneksi mikrofon terputus oleh sistem. Klik "📡 Mode Live Otomatis" untuk menyambungkan lagi.';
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

      vadSource = ctx.createMediaStreamSource(stream);
      vadAnalyser = ctx.createAnalyser();
      vadAnalyser.fftSize = 512;
      vadAnalyser.smoothingTimeConstant = 0.45;
      vadSource.connect(vadAnalyser);
      vadDataArray = new Uint8Array(vadAnalyser.fftSize);

      vadActive = true;
      vadPaused = false;
      speechServiceBlocked = true;
      toggleMicBtn.textContent = '🟢 Live Otomatis Aktif';
      updateVadButtonUI();

      if (micCompatHint) {
        micCompatHint.style.color = '#047857';
        micCompatHint.innerHTML = '✅ <strong>Mode Live Otomatis aktif!</strong> Perhatikan bar hijau di atas: jika bergerak saat Anda bicara, artinya mic Huawei berhasil masuk.';
      }

      if (!isAISpeaking && !isRequestInFlight) {
        statusTxt.textContent = '🟢 Live Otomatis aktif — langsung bicara dalam Bahasa Inggris!';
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
        const pct = Math.min(100, Math.round(rms * 420));

        if (vadPaused) {
          setMicMeterUI(0, '⏸️ Live Otomatis dijeda', '#9ca3af');
          return;
        }
        if (isAISpeaking || isRequestInFlight) {
          setMicMeterUI(pct, isRequestInFlight ? '⏳ Memproses suara...' : '🔊 AI sedang bicara...', '#3b82f6');
          return;
        }

        const now = Date.now();
        if (!vadSpeaking) {
          setMicMeterUI(pct, rms >= VAD_START_THRESHOLD ? '🟢 Suara terdeteksi!' : '🎙️ Live aktif — siap mendengar', rms >= VAD_START_THRESHOLD ? '#10b981' : '#9ca3af');
          if (rms >= VAD_START_THRESHOLD) {
            startVadUtteranceCapture();
          }
        } else {
          if (rms > vadPeakRms) vadPeakRms = rms;
          if (rms >= VAD_KEEP_THRESHOLD) {
            vadLastVoice = now;
          }
          const silenceElapsed = now - vadLastVoice;
          const totalElapsed = now - vadSpeechStart;
          setMicMeterUI(pct, `🗣️ Merekam otomatis... (${Math.max(0.1, (totalElapsed / 1000)).toFixed(1)}s)`, '#10b981');

          if (silenceElapsed >= VAD_SILENCE_MS || totalElapsed >= VAD_MAX_SPEECH_MS) {
            const tooQuiet = vadPeakRms < VAD_START_THRESHOLD * 1.1;
            finishVadUtteranceCapture(tooQuiet);
          }
        }
      }, 80);
    } catch (err) {
      handleMicOpenError(err);
    } finally {
      vadStarting = false;
    }
  }

  if (recordClipBtn) {
    recordClipBtn.onclick = async () => {
      if (!isCallActive || isRequestInFlight) return;

      if (vadActive && isRecordingClip && vadSpeaking) {
        finishVadUtteranceCapture(false);
        return;
      }

      if (vadActive && vadPaused) {
        vadPaused = false;
        isAISpeaking = false;
        clearWatchdog();
        if ('speechSynthesis' in window) {
          try { window.speechSynthesis.cancel(); } catch {}
        }
        toggleMicBtn.textContent = '🟢 Live Otomatis Aktif';
        updateVadButtonUI();
        statusTxt.textContent = '🟢 Live Otomatis aktif — langsung bicara dalam Bahasa Inggris!';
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
    submitUserSpeech(text);
  });

  toggleMicBtn.onclick = async () => {
    if (vadActive) {
      vadPaused = !vadPaused;
      if (vadPaused && isRecordingClip) {
        finishVadUtteranceCapture(true);
      }
      toggleMicBtn.textContent = vadPaused ? '🎙️ Lanjutkan Live' : '🟢 Live Otomatis Aktif';
      updateVadButtonUI();
      statusTxt.textContent = vadPaused
        ? '⏸️ Mic Live dijeda. Klik "🎙️ Lanjutkan Live" untuk bicara lagi.'
        : '🟢 Live Otomatis aktif — langsung bicara dalam Bahasa Inggris!';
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
      if (isCallActive && lastAiReply) speakTextWithWatchdog(lastAiReply);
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

  function speakTextWithWatchdog(text) {
    clearWatchdog();
    if (!('speechSynthesis' in window)) {
      isAISpeaking = false;
      startListeningSafely();
      return;
    }

    isAISpeaking = true;
    try { window.speechSynthesis.cancel(); } catch {}

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 1.03;

    const voices = window.speechSynthesis.getVoices() || [];
    const selectedVoice = voices.find((voice) => {
      if (!voice.lang.startsWith('en')) return false;
      const nameLower = voice.name.toLowerCase();
      if (chosenGender === 'male') {
        return nameLower.includes('male') || nameLower.includes('david') || nameLower.includes('guy') || nameLower.includes('mark');
      }
      return nameLower.includes('female') || nameLower.includes('zira') || nameLower.includes('samantha') || nameLower.includes('jenny');
    });
    if (selectedVoice) utterance.voice = selectedVoice;

    const finishSpeaking = () => {
      clearWatchdog();
      if (!isCallActive) return;
      isAISpeaking = false;
      statusTxt.textContent = `🎙️ Giliranmu! Jawab ${currentRole} dalam Bahasa Inggris.`;
      updatePocketVisual('Giliranmu bicara...', '#1a5c38');
      playChime('your_turn');
      startListeningSafely();
    };

    utterance.onend = finishSpeaking;
    utterance.onerror = finishSpeaking;

    updatePocketVisual(`${currentRole} sedang bicara...`, '#4a3d1a');

    // Keep mobile/desktop Chrome TTS from freezing on longer utterances
    ttsResumeTimer = setInterval(() => {
      try {
        if (window.speechSynthesis.speaking && window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {}
    }, 4000);

    // Watchdog guarantees UI NEVER hangs even if mobile browser drops utterance.onend!
    const words = String(text).split(/\s+/).length;
    ttsWatchdog = setTimeout(finishSpeaking, Math.max(4500, words * 650 + 2500));

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finishSpeaking();
    }
  }

  async function getAIResponse(userText, isOpener = false) {
    isRequestInFlight = true;
    isAISpeaking = true;
    clearWatchdog();
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }

    statusTxt.textContent = `⚡ ${currentRole} sedang menjawab...`;

    let aiReply = '';
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), attempt === 1 ? 8500 : 6500);

        const res = await fetch('/api/speaking', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: userText,
            history: chatHistory.slice(-8),
            roleplay: currentRole,
            level: getSnapshot().profile.level || 'B1',
            isFinalReport: false,
            turnIndex: userTurnCount
          }),
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data && typeof data.reply === 'string' && data.reply.trim()) {
            aiReply = data.reply.trim();
            break;
          }
        }
      } catch (err) {
        console.warn(`Speaking attempt ${attempt} warning:`, err?.message || err);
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
    speakTextWithWatchdog(aiReply);
  }

  startBtn.onclick = async () => {
    chatHistory = [];
    userTurnCount = 0;
    timerStarted = false;
    speechServiceBlocked = !recognition;
    lastAiReply = '';
    pendingBuffer = '';
    transcriptBox.innerHTML = '';
    currentRole = container.querySelector('#select-role').value;
    chosenGender = container.querySelector('#select-gender').value;

    roleLabel.textContent = `Terhubung dengan: ${currentRole}`;
    turnsTxt.textContent = '💬 Interaksi: 0 kali';
    timerTxt.textContent = '⏱️ Sesi Ini: 00:00 (mulai saat Anda bicara/kirim)';
    setupDiv.style.display = 'none';
    reportDiv.style.display = 'none';
    activeDiv.style.display = 'block';
    isCallActive = true;

    stopHandsFreeVadMode();
    ensureAudioCtx();
    startAudioKeepAlive();
    setupMediaSession();
    acquireWakeLock().catch(() => {});

    // Instant pickup (0ms latency) so the call feels natural immediately!
    const opener = INSTANT_OPENERS[currentRole] || `Hello! I am your ${currentRole}. How can we start practicing today?`;
    chatHistory.push({ role: 'model', text: opener });
    lastAiReply = opener;
    appendTranscript('model', opener);
    statusTxt.textContent = `"${opener}"`;
    speakTextWithWatchdog(opener);

    // On browsers without Google Web Speech (e.g. Huawei HarmonyOS / Firefox), auto-enable Hands-Free VAD Live Mode inside the user gesture!
    if (!recognition) {
      if (micCompatHint) {
        micCompatHint.style.color = '#047857';
        micCompatHint.innerHTML = '📡 Mengaktifkan <strong>Mode Live Otomatis (Tanpa Google)</strong> agar langsung terasa seperti telepon...';
      }
      startHandsFreeVadMode();
    } else {
      setMicMeterUI(0, '🎙️ Mode Google Web Speech siap (fallback otomatis ke Live VAD)', '#9ca3af');
    }
  };

  endBtn.onclick = async () => {
    stopTimer();
    clearTimeout(silenceTimer);
    clearWatchdog();
    stopHandsFreeVadMode();
    stopAudioKeepAlive();
    clearMediaSession();
    isCallActive = false;
    isAISpeaking = false;
    isRequestInFlight = false;
    pocketOverlay.style.display = 'none';
    stopListeningSafely();
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }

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
    unsubscribeStore();
    stopAudioKeepAlive();
    clearMediaSession();
    if (isCallActive) {
      flushStudyDelta(true);
      isCallActive = false;
      stopTimer();
      clearTimeout(silenceTimer);
      clearWatchdog();
      stopHandsFreeVadMode();
      stopListeningSafely();
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch {}
      }
    }
  };
}
