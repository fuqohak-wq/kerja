import {
  SKILLS,
  SKILL_META,
  getSnapshot,
  subscribeStore,
  loginWithGoogle,
  logoutGoogle,
  updateProfileSettings,
  setCustomDeviceLabel,
  detectDeviceLabel,
  fetchTelegramStatus,
  syncFromTelegram,
  sendTelegramAction,
  getDailyReportPayload,
  getTelegramPointsMode,
  setTelegramPointsMode
} from '../services/progressStore.js';
import { getWakeLockState, setWakeLockEnabled, subscribeWakeLock } from '../services/wakeLock.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderSettings(container) {
  const snap = getSnapshot();
  const wakeState = getWakeLockState();

  container.innerHTML = `
    <div style="max-width: 800px; margin: 0 auto; display:flex; flex-direction:column; gap:14px;">
      <div class="welcome-section" style="margin-bottom:0;">
        <h2>⚙️ Pengaturan &amp; Integrasi</h2>
        <p>Atur sinkronisasi Tablet/HP/Laptop, layar tetap hidup, target menit, dan bot Telegram.</p>
      </div>

      <!-- 1. SINKRONISASI LINTAS PERANGKAT -->
      <div style="background:#fff; padding:16px; border-radius:14px; border:1px solid #dadce0;">
        <h3 style="margin:0 0 8px 0; font-size:1rem;">☁️ Sinkronisasi Lintas Perangkat (Firebase)</h3>
        <div id="auth-status-box" style="font-size:0.86rem; color:#5f6368; margin-bottom:10px;"></div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
          <button id="btn-google-login" type="button" style="background:#1a73e8; color:#fff; border:none; padding:9px 16px; border-radius:8px; font-weight:600; cursor:pointer;">Masuk dengan Google</button>
          <button id="btn-google-logout" type="button" style="display:none; background:#f1f3f4; color:#3c4043; border:1px solid #dadce0; padding:9px 16px; border-radius:8px; font-weight:600; cursor:pointer;">Keluar</button>
        </div>
        <label style="display:block; font-size:0.82rem; font-weight:600; color:#3c4043; margin-bottom:4px;">Label Perangkat Ini (untuk riwayat akumulasi):</label>
        <select id="select-device-label" style="width:100%; height:40px; border-radius:8px; border:1px solid #dadce0; padding:0 10px;">
          <option value="">Otomatis (${escapeHtml(detectDeviceLabel())})</option>
          <option value="Tablet">Tablet</option>
          <option value="HP">HP</option>
          <option value="Laptop">Laptop</option>
        </select>
      </div>

      <!-- 2. LAYAR TETAP HIDUP (WAKE LOCK) -->
      <div style="background:#fff; padding:16px; border-radius:14px; border:1px solid #dadce0;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
          <div>
            <h3 style="margin:0 0 2px 0; font-size:1rem;">🔆 Layar Tetap Hidup (Always-On)</h3>
            <p id="wakelock-mode-label" style="margin:0; font-size:0.8rem; color:#5f6368;">Status: ${escapeHtml(wakeState.mode)}</p>
          </div>
          <label style="display:flex; align-items:center; gap:6px; font-weight:600; font-size:0.88rem; cursor:pointer;">
            <input id="toggle-wakelock" type="checkbox" ${wakeState.enabled ? 'checked' : ''} style="width:18px; height:18px;">
            Aktif
          </label>
        </div>
        <p style="margin:8px 0 0 0; font-size:0.78rem; color:#5f6368;">Menggunakan Screen Wake Lock + fallback video hening agar layar tetap menyala selama web terbuka, termasuk saat mode hemat baterai bila diizinkan browser.</p>
      </div>

      <!-- 3. TARGET BELAJAR HARIAN -->
      <div style="background:#fff; padding:16px; border-radius:14px; border:1px solid #dadce0;">
        <h3 style="margin:0 0 10px 0; font-size:1rem;">🎯 Target Harian (Menit) &amp; Level</h3>
        <div style="margin-bottom:10px;">
          <label style="display:block; font-size:0.82rem; font-weight:600; margin-bottom:4px;">Level CEFR Target:</label>
          <select id="select-cefr-level" style="width:100%; height:40px; border-radius:8px; border:1px solid #dadce0; padding:0 10px;">
            ${['A1', 'A2', 'B1', 'B2', 'C1'].map((lv) => `<option value="${lv}" ${snap.profile.level === lv ? 'selected' : ''}>${lv}</option>`).join('')}
          </select>
        </div>
        <div style="display:grid; grid-template-columns:repeat(2, 1fr); gap:10px; margin-bottom:12px;">
          ${SKILLS.map((skill) => `
            <label style="font-size:0.82rem; color:#3c4043;">
              ${SKILL_META[skill].icon} ${SKILL_META[skill].label}
              <input id="target-${skill}" type="number" min="1" max="180" value="${snap.profile.dailyTargets?.[skill] || SKILL_META[skill].defaultTargetMin}" style="width:100%; height:36px; margin-top:3px; border:1px solid #dadce0; border-radius:8px; padding:0 10px;">
            </label>
          `).join('')}
        </div>
        <button id="btn-save-targets" type="button" style="width:100%; background:#34a853; color:#fff; border:none; padding:10px; border-radius:8px; font-weight:700; cursor:pointer;">💾 Simpan Target &amp; Profil</button>
        <div id="settings-save-feedback" style="font-size:0.8rem; color:#137333; margin-top:6px;"></div>
      </div>

      <!-- 4. INTEGRASI PENUH BOT TELEGRAM -->
      <div style="background:#fff; padding:16px; border-radius:14px; border:1px solid #dadce0;">
        <h3 style="margin:0 0 6px 0; font-size:1rem;">✈️ Integrasi Bot Telegram (2 Arah)</h3>
        <div id="tg-server-status" style="font-size:0.82rem; padding:8px 10px; border-radius:8px; background:#f8f9fa; border:1px solid #e0e0e0; margin-bottom:10px;">Memeriksa status bot Telegram...</div>

        <div style="background:#e8f0fe; border:1px dashed #1a73e8; border-radius:10px; padding:12px; margin-bottom:12px;">
          <div style="font-size:0.78rem; color:#185abc; font-weight:700;">CARA PALING MUDAH (1 KLIK):</div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
            <a id="btn-open-tg-bot" href="#" target="_blank" rel="noopener noreferrer" style="display:none; background:#0088cc; color:#fff; text-decoration:none; padding:8px 14px; border-radius:8px; font-size:0.82rem; font-weight:700;">✈️ Buka Bot &amp; Klik Start</a>
            <button id="btn-tg-detect" type="button" style="background:#34a853; color:#fff; border:none; padding:8px 14px; border-radius:8px; font-size:0.82rem; font-weight:700; cursor:pointer;">🔍 Auto-Deteksi Chat</button>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:10px; padding-top:8px; border-top:1px solid #c6dafc;">
            <div>
              <span style="font-size:0.74rem; color:#185abc; font-weight:600;">Kode Sinkron: </span>
              <code id="tg-link-code" style="font-size:0.95rem; font-weight:800; color:#0d47a1;">${escapeHtml(snap.profile.telegramLinkCode)}</code>
            </div>
            <button id="btn-copy-tg-code" type="button" style="background:#1a73e8; color:#fff; border:none; padding:5px 10px; border-radius:6px; font-size:0.74rem; font-weight:600; cursor:pointer;">Salin Perintah</button>
          </div>
          <div style="font-size:0.75rem; color:#3c4043; margin-top:6px;">
            Cukup klik <strong>Buka Bot &amp; Klik Start</strong> lalu tekan Start di Telegram. Bisa juga dipakai <strong>Speaking Voice Note</strong> saat layar HP mati!
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr auto; gap:10px; align-items:center; margin-bottom:10px;">
          <label style="font-size:0.82rem; font-weight:600;">
            Jadwal Pengingat Harian (maks. 1x/hari, WIB):
            <input id="tg-daily-time" type="time" value="${escapeHtml(snap.profile.telegramDailyTime || '07:00')}" style="width:100%; height:36px; margin-top:3px; border:1px solid #dadce0; border-radius:8px; padding:0 10px;">
          </label>
          <label style="display:flex; align-items:center; gap:6px; font-size:0.82rem; font-weight:600; margin-top:18px; cursor:pointer;">
            <input id="tg-auto-send" type="checkbox" ${snap.profile.telegramAutoSend !== false ? 'checked' : ''} style="width:16px; height:16px;">
            Otomatis
          </label>
        </div>

        <label style="display:block; font-size:0.82rem; font-weight:600; margin-bottom:12px;">
          Notifikasi Poin Otomatis (Anti-Spam):
          <select id="tg-points-mode" style="width:100%; height:38px; margin-top:3px; border:1px solid #dadce0; border-radius:8px; padding:0 10px; background:#fff;">
            <option value="off" ${getTelegramPointsMode() === 'off' ? 'selected' : ''}>🔕 Mati — hanya kirim saat saya klik tombol (Default)</option>
            <option value="milestone" ${getTelegramPointsMode() === 'milestone' ? 'selected' : ''}>🏆 Pencapaian saja (maks. 1x tiap 3 jam)</option>
            <option value="hourly" ${getTelegramPointsMode() === 'hourly' ? 'selected' : ''}>⏱️ Ringkasan tiap 1 jam (saat ada poin baru)</option>
          </select>
        </label>

        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
          <button id="btn-tg-webhook" type="button" style="background:#0088cc; color:#fff; border:none; padding:8px 12px; border-radius:8px; font-size:0.8rem; font-weight:600; cursor:pointer;">🔗 Aktifkan Webhook</button>
          <button id="btn-tg-sync-now" type="button" style="background:#f1f3f4; color:#202124; border:1px solid #dadce0; padding:8px 12px; border-radius:8px; font-size:0.8rem; font-weight:600; cursor:pointer;">🔄 Tarik Progres TG</button>
        </div>

        <div style="font-size:0.8rem; font-weight:700; color:#3c4043; margin-bottom:6px;">Kirim ke Telegram Sekarang (Tes &amp; Latihan):</div>
        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px;">
          <button class="tg-quick-btn" data-action="points_notify" type="button" style="padding:8px 4px; border-radius:8px; border:1px solid #f59e0b; background:#fffbeb; color:#92400e; font-size:0.76rem; font-weight:700; cursor:pointer;">⭐ Kirim Poin</button>
          <button class="tg-quick-btn" data-action="semangat" type="button" style="padding:8px 4px; border-radius:8px; border:1px solid #fb7185; background:#fff1f2; color:#9f1239; font-size:0.76rem; font-weight:700; cursor:pointer;">🔥 Semangat</button>
          <button class="tg-quick-btn" data-action="reminder9am" type="button" style="padding:8px 4px; border-radius:8px; border:1px solid #34a853; background:#ecfdf5; color:#065f46; font-size:0.76rem; font-weight:700; cursor:pointer;">⏰ Ingat 09.00</button>
          <button class="tg-quick-btn" data-action="speaking" type="button" style="padding:8px 4px; border-radius:8px; border:1px solid #0088cc; background:#e8f4fd; color:#01579b; font-size:0.76rem; font-weight:700; cursor:pointer;">🎤 Speaking</button>
          <button class="tg-quick-btn" data-action="vocab" type="button" style="padding:8px 4px; border-radius:8px; border:1px solid #dadce0; background:#fff; font-size:0.76rem; font-weight:600; cursor:pointer;">📚 Vocab</button>
          <button class="tg-quick-btn" data-action="reading" type="button" style="padding:8px 4px; border-radius:8px; border:1px solid #dadce0; background:#fff; font-size:0.76rem; font-weight:600; cursor:pointer;">📖 Reading</button>
          <button class="tg-quick-btn" data-action="grammar" type="button" style="padding:8px 4px; border-radius:8px; border:1px solid #dadce0; background:#fff; font-size:0.76rem; font-weight:600; cursor:pointer;">⚙️ Grammar</button>
          <button class="tg-quick-btn" data-action="writing" type="button" style="padding:8px 4px; border-radius:8px; border:1px solid #dadce0; background:#fff; font-size:0.76rem; font-weight:600; cursor:pointer;">✍️ Writing</button>
          <button class="tg-quick-btn" data-action="listening" type="button" style="padding:8px 4px; border-radius:8px; border:1px solid #dadce0; background:#fff; font-size:0.76rem; font-weight:600; cursor:pointer;">🎧 Listening</button>
        </div>
        <div id="tg-action-feedback" style="font-size:0.8rem; margin-top:8px; color:#137333;"></div>
      </div>
    </div>
  `;

  const authBox = container.querySelector('#auth-status-box');
  const loginBtn = container.querySelector('#btn-google-login');
  const logoutBtn = container.querySelector('#btn-google-logout');
  const tgStatusBox = container.querySelector('#tg-server-status');
  const tgFeedback = container.querySelector('#tg-action-feedback');

  const unsubStore = subscribeStore((cur) => {
    if (cur.user) {
      authBox.textContent = `✅ Masuk sebagai ${cur.user.displayName || cur.user.email}. Progres di Tablet, HP, dan Laptop terakumulasi real-time.`;
      loginBtn.style.display = 'none';
      logoutBtn.style.display = 'inline-block';
    } else {
      authBox.textContent = 'Belum masuk Google. Masuk agar progres belajar Anda terakumulasi otomatis di Tablet, HP, dan Laptop.';
      loginBtn.style.display = 'inline-block';
      logoutBtn.style.display = 'none';
    }
  });

  const unsubWake = subscribeWakeLock((st) => {
    const lbl = container.querySelector('#wakelock-mode-label');
    const toggle = container.querySelector('#toggle-wakelock');
    if (lbl) lbl.textContent = `Status: ${st.mode}`;
    if (toggle) toggle.checked = st.enabled;
  });

  async function refreshTelegramStatus() {
    const status = await fetchTelegramStatus();
    const openBotBtn = container.querySelector('#btn-open-tg-bot');
    if (!tgStatusBox) return;
    if (!status) {
      tgStatusBox.textContent = 'Tidak dapat memeriksa status Telegram saat ini.';
      return;
    }
    if (openBotBtn && status.deepLinkUrl) {
      openBotBtn.href = status.deepLinkUrl;
      openBotBtn.style.display = 'inline-block';
    }
    if (!status.configured) {
      tgStatusBox.style.background = '#fff8e1';
      tgStatusBox.style.color = '#8c6d00';
      tgStatusBox.textContent = '⚠️ TELEGRAM_BOT_TOKEN belum disetel di Settings > Secrets (AI Studio) atau Environment Variables (Vercel).';
    } else if (status.tokenValid === false && status.tokenError) {
      tgStatusBox.style.background = '#fce8e6';
      tgStatusBox.style.color = '#c5221f';
      tgStatusBox.textContent = `⚠️ ${status.tokenError}`;
    } else if (status.chatIdError) {
      tgStatusBox.style.background = '#fce8e6';
      tgStatusBox.style.color = '#c5221f';
      tgStatusBox.textContent = `⚠️ ${status.chatIdError}`;
    } else if (!status.linked) {
      tgStatusBox.style.background = '#e8f0fe';
      tgStatusBox.style.color = '#185abc';
      tgStatusBox.textContent = `Bot aktif${status.botUsername ? ` (@${status.botUsername})` : ''}. Belum tertaut — klik "Buka Bot & Klik Start" atau "Auto-Deteksi Chat".`;
    } else {
      const whNote = status.webhookUrl
        ? ' • Webhook aktif'
        : ' • Webhook belum aktif (klik Aktifkan Webhook)';
      const cronNote = status.defaultChatConfigured
        ? ' • Pengingat otomatis 07.00 & 09.00 WIB siap'
        : ' • Isi TELEGRAM_DEFAULT_CHAT_ID di Vercel agar pengingat 07.00 & 09.00 WIB terkirim walau web tidak dibuka';
      const whErr = status.webhookError ? ` • Peringatan: ${status.webhookError}` : '';
      tgStatusBox.style.background = status.defaultChatConfigured ? '#e6f4ea' : '#fff8e1';
      tgStatusBox.style.color = status.defaultChatConfigured ? '#137333' : '#8c6d00';
      tgStatusBox.textContent = `✅ Bot tersambung${status.botUsername ? ` (@${status.botUsername})` : ''} • Chat ${status.chatIdMasked}${whNote}${cronNote}${whErr}`;
    }
  }
  refreshTelegramStatus();

  loginBtn.onclick = async () => {
    authBox.style.color = '#5f6368';
    authBox.textContent = 'Membuka jendela masuk Google...';
    try {
      await loginWithGoogle();
    } catch (err) {
      const code = err?.code || '';
      authBox.style.color = '#c5221f';
      if (code === 'auth/popup-blocked') {
        authBox.textContent = 'Popup diblokir browser. Izinkan popup untuk situs ini (ikon gembok/popup di address bar), atau buka aplikasi di tab baru lalu coba lagi.';
      } else if (code === 'auth/unauthorized-domain') {
        authBox.textContent = `Domain "${window.location.hostname}" belum terdaftar di Firebase Authentication → Settings → Authorized domains. Tambahkan domain ini di Firebase Console agar login Google aktif.`;
      } else if (code === 'auth/popup-closed-by-user') {
        authBox.style.color = '#5f6368';
        authBox.textContent = 'Login Google dibatalkan.';
      } else {
        authBox.textContent = `Gagal masuk Google: ${err.message}`;
      }
    }
  };
  logoutBtn.onclick = async () => {
    await logoutGoogle();
  };

  container.querySelector('#select-device-label').onchange = (e) => {
    setCustomDeviceLabel(e.target.value);
  };

  container.querySelector('#toggle-wakelock').onchange = async (e) => {
    const enabled = e.target.checked;
    await setWakeLockEnabled(enabled);
    await updateProfileSettings({ wakeLockEnabled: enabled });
  };

  container.querySelector('#tg-points-mode').onchange = (e) => {
    const chosen = setTelegramPointsMode(e.target.value);
    const desc = {
      off: '🔕 Notifikasi poin otomatis dimatikan (anti-spam). Telegram hanya dikirim jika Anda menekan tombol manual atau pengingat harian 1x.',
      milestone: '🏆 Mode pencapaian aktif (maks. 1x tiap 3 jam).',
      hourly: '⏱️ Mode ringkasan aktif (maks. 1x tiap jam saat ada poin baru).'
    }[chosen];
    tgFeedback.style.color = '#137333';
    tgFeedback.textContent = desc;
  };

  container.querySelector('#btn-save-targets').onclick = async () => {
    const targets = {};
    SKILLS.forEach((s) => {
      const val = Number(container.querySelector(`#target-${s}`).value);
      targets[s] = Math.min(180, Math.max(1, Math.round(val || SKILL_META[s].defaultTargetMin)));
    });
    const level = container.querySelector('#select-cefr-level').value;
    const telegramDailyTime = container.querySelector('#tg-daily-time').value || '07:00';
    const telegramAutoSend = container.querySelector('#tg-auto-send').checked;

    await updateProfileSettings({ level, dailyTargets: targets, telegramDailyTime, telegramAutoSend });
    const fb = container.querySelector('#settings-save-feedback');
    fb.textContent = '✅ Pengaturan & target harian berhasil disimpan dan disinkronkan!';
    setTimeout(() => { if (fb) fb.textContent = ''; }, 3000);
  };

  container.querySelector('#btn-copy-tg-code').onclick = async () => {
    const cmd = `/start ${getSnapshot().profile.telegramLinkCode}`;
    try {
      await navigator.clipboard.writeText(cmd);
      tgFeedback.style.color = '#137333';
      tgFeedback.textContent = `✅ Disalin: "${cmd}". Tempel di chat bot Telegram Anda.`;
    } catch {
      tgFeedback.style.color = '#185abc';
      tgFeedback.textContent = `Salin manual perintah ini: ${cmd}`;
    }
  };

  container.querySelector('#btn-tg-detect').onclick = async () => {
    tgFeedback.style.color = '#5f6368';
    tgFeedback.textContent = 'Mendeteksi chat Telegram Anda...';
    try {
      const res = await fetch('/api/telegram/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ linkCode: getSnapshot().profile.telegramLinkCode })
      });
      const data = await res.json();
      if (data.ok) {
        tgFeedback.style.color = '#137333';
        tgFeedback.textContent = `✅ Chat Telegram terdeteksi & tersambung (${data.chatIdMasked || ''})!`;
        await refreshTelegramStatus();
      } else {
        tgFeedback.style.color = '#c5221f';
        tgFeedback.textContent = `ℹ️ ${data.error || 'Belum terdeteksi.'}`;
      }
    } catch (err) {
      tgFeedback.style.color = '#c5221f';
      tgFeedback.textContent = `Gagal mendeteksi: ${err.message}`;
    }
  };

  container.querySelector('#btn-tg-webhook').onclick = async () => {
    tgFeedback.style.color = '#5f6368';
    tgFeedback.textContent = 'Mengaktifkan webhook Telegram...';
    try {
      const res = await fetch('/api/telegram/setup-webhook', { method: 'POST' });
      const data = await res.json();
      if (data.ok) {
        tgFeedback.style.color = '#137333';
        tgFeedback.textContent = `✅ Webhook aktif: ${data.webhookUrl}`;
        await refreshTelegramStatus();
      } else {
        tgFeedback.style.color = '#c5221f';
        tgFeedback.textContent = `⚠️ ${data.error || 'Gagal mengaktifkan webhook.'}`;
      }
    } catch (err) {
      tgFeedback.style.color = '#c5221f';
      tgFeedback.textContent = `Gagal: ${err.message}`;
    }
  };

  container.querySelector('#btn-tg-sync-now').onclick = async () => {
    tgFeedback.style.color = '#5f6368';
    tgFeedback.textContent = 'Menarik tugas selesai dari Telegram...';
    const res = await syncFromTelegram();
    await refreshTelegramStatus();
    tgFeedback.style.color = '#137333';
    tgFeedback.textContent = res.merged > 0
      ? `✅ ${res.merged} aktivitas Telegram berhasil disinkronkan ke Web!`
      : '✅ Sudah sinkron (belum ada tugas baru dari Telegram).';
  };

  container.querySelectorAll('.tg-quick-btn').forEach((btn) => {
    btn.onclick = async () => {
      const action = btn.getAttribute('data-action');
      tgFeedback.style.color = '#5f6368';
      tgFeedback.textContent = `Mengirim ${action} ke Telegram...`;
      try {
        const extraPayload = action === 'points_notify'
          ? {
              manual: true,
              deltaPoints: 0,
              reason: 'Laporan progres & poin harian dari Web',
              ...getDailyReportPayload()
            }
          : { manual: true };
        const res = await sendTelegramAction(action, extraPayload);
        if (res.ok) {
          const labels = {
            points_notify: 'Laporan poin & penyemangat',
            reminder9am: 'Pengingat hangat jam 09.00 WIB',
            semangat: 'Kata penyemangat harian'
          };
          tgFeedback.style.color = '#137333';
          tgFeedback.textContent = `✅ ${labels[action] || `Latihan "${action}"`} berhasil dikirim ke Telegram Anda!`;
        } else {
          tgFeedback.style.color = '#c5221f';
          tgFeedback.textContent = `⚠️ ${res.error || 'Gagal mengirim.'}`;
        }
      } catch (err) {
        tgFeedback.style.color = '#c5221f';
        tgFeedback.textContent = `Gagal mengirim: ${err.message}`;
      }
    };
  });

  return () => {
    unsubStore();
    unsubWake();
  };
}
