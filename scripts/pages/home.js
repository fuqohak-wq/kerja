import {
  SKILLS,
  SKILL_META,
  getSnapshot,
  subscribeStore,
  saveDailyQuote,
  syncFromTelegram,
  sendTelegramAction,
  formatMinutesSeconds
} from '../services/progressStore.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderHome(container, { onNavigate } = {}) {
  const snap = getSnapshot();

  container.innerHTML = `
    <div class="welcome-section" style="background: linear-gradient(135deg, #1a73e8 0%, #0d47a1 100%); color: white; padding: 18px; border-radius: 16px; margin-bottom: 14px; text-align:left;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
        <div>
          <h2 style="margin:0; color: white !important; font-size:1.3rem;">Halo, <span id="home-user-name">${escapeHtml(snap.profile.displayName)}</span>! 👋</h2>
          <p id="home-sync-label" style="margin:4px 0 0 0; color:#e8f0fe !important; font-size:0.8rem;">
            ${snap.user ? '☁️ Tersinkron lintas perangkat' : '💾 Mode lokal — masuk Google di Settings untuk sinkron Tablet/HP/Laptop'}
          </p>
        </div>
        <button id="home-sync-tg-btn" type="button" style="background:rgba(255,255,255,0.2); color:#fff; border:1px solid rgba(255,255,255,0.35); border-radius:20px; padding:6px 12px; font-size:0.75rem; font-weight:600; cursor:pointer;">🔄 Sinkron Telegram</button>
      </div>

      <div style="margin-top:14px; background:rgba(255,255,255,0.14); border-radius:12px; padding:10px 12px;">
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.82rem; font-weight:600; gap:8px; flex-wrap:wrap;">
          <span>Progres Harian Terakumulasi</span>
          <span id="home-overall-pct">${snap.summary.overallPct}% (${snap.summary.completedCount}/6 selesai)</span>
        </div>
        <div style="height:8px; background:rgba(255,255,255,0.25); border-radius:999px; overflow:hidden; margin-top:6px;">
          <div id="home-overall-bar" style="height:100%; width:${snap.summary.overallPct}%; background:#ffeb3b; transition:width 0.3s ease;"></div>
        </div>
        <div id="home-points-row" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; font-size:0.78rem; color:#fff59d; margin-top:7px;">
          <strong>⭐ Poin Hari Ini: ${snap.summary.totalPoints || 0} Poin</strong>
          <span style="color:#e8f0fe; font-size:0.72rem;">Speaking ${snap.summary.durationPoints || 0} • Ketepatan Soal ${snap.summary.challengePoints || 0} • Bonus ${snap.summary.bonusPoints || 0}</span>
        </div>
        <div id="home-devices-row" style="font-size:0.74rem; color:#e8f0fe; margin-top:5px;">
          Total hari ini: <strong>${snap.summary.totalMinutes} menit</strong> • Perangkat: <strong>${escapeHtml((snap.progress.devicesUsed?.length ? snap.progress.devicesUsed : [snap.device]).join(', '))}</strong>
        </div>
      </div>
    </div>

    <!-- KATA PENYEMANGAT HARIAN -->
    <div id="motivation-card" style="background:#fff8e1; border:1px solid #ffe082; border-left:5px solid #f9ab00; border-radius:12px; padding:14px 16px; margin-bottom:14px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
        <span style="font-weight:700; font-size:0.82rem; color:#b06000;">🔥 KATA PENYEMANGAT HARI INI</span>
        <div style="display:flex; gap:6px;">
          <button id="btn-refresh-quote" type="button" style="background:#fff; border:1px solid #ffe082; color:#8c6d00; border-radius:6px; padding:4px 8px; font-size:0.74rem; font-weight:600; cursor:pointer;">🔄 Ganti</button>
          <button id="btn-send-quote-tg" type="button" style="background:#0088cc; border:none; color:#fff; border-radius:6px; padding:4px 9px; font-size:0.74rem; font-weight:600; cursor:pointer;">✈️ Kirim ke Telegram</button>
        </div>
      </div>
      <p id="daily-quote-text" style="margin:0; font-size:0.9rem; color:#4d3b00; line-height:1.45; font-style:italic;">
        "${escapeHtml(snap.progress.dailyQuote || 'Memuat kata penyemangat harian...')}"
      </p>
      <div id="quote-feedback" style="font-size:0.75rem; color:#137333; margin-top:6px;"></div>
    </div>

    <!-- MENU GRID DENGAN PROGRESS AKUMULASI -->
    <div class="menu-grid" id="home-skill-grid" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; max-width: 800px; margin: 0 auto; padding: 0; box-sizing: border-box;">
      ${SKILLS.map((skill) => {
        const meta = SKILL_META[skill];
        const s = snap.summary.skills[skill];
        return `
          <div class="menu-card" data-skill="${skill}" style="border-left: 5px solid ${meta.color}; cursor:pointer; padding:16px 12px; align-items:stretch; text-align:left;">
            <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">
              <span class="menu-icon" style="font-size:1.9rem; margin-bottom:4px;">${meta.icon}</span>
              <span data-badge="${skill}" style="font-size:0.7rem; font-weight:700; padding:2px 7px; border-radius:999px; background:${s.completed ? '#e6f4ea' : '#e8f0fe'}; color:${s.completed ? '#137333' : '#185abc'};">
                ${s.completed ? '✅ Selesai' : `${s.effectivePct}%`}
              </span>
            </div>
            <span class="menu-title" style="font-size:0.98rem;">${meta.label}</span>
            <div data-time="${skill}" style="font-size:0.76rem; color:#5f6368; margin-top:2px;">
              ${skill === 'speaking'
                ? `Durasi ${formatMinutesSeconds(s.seconds)} / ${s.targetMinutes}:00 • ⭐ ${s.points || 0} Poin`
                : `Ketepatan: Skor ${s.score}/100 • ⭐ ${s.points || 0} Poin`}
            </div>
            <div style="height:6px; background:#e8eaed; border-radius:999px; overflow:hidden; margin-top:7px;">
              <div data-bar="${skill}" style="height:100%; width:${s.effectivePct}%; background:${s.completed ? '#34a853' : meta.color}; transition:width 0.3s ease;"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>

    <div style="max-width: 800px; margin: 18px auto 0 auto; background: #fff; padding: 14px; border-radius: 12px; text-align: center; border: 2px dashed #1a73e8;">
      <h4 style="margin: 0 0 4px 0; color: #1a73e8; font-size: 0.98rem;">🏁 Evaluasi Akhir Belajar Hari Ini?</h4>
      <p style="margin: 0 0 10px 0; font-size: 0.78rem; color: #5f6368;">Kirim akumulasi nilai Anda ke Google Sheet B6 &amp; laporan Telegram.</p>
      <button id="btn-submit-all-sessions" type="button" style="background: linear-gradient(135deg, #1a73e8 0%, #0d47a1 100%); color: white; border: none; padding: 10px 22px; border-radius: 25px; font-weight: bold; cursor: pointer; font-size:0.9rem;">Saya Selesai Ujian Hari Ini 🚀</button>
      <div id="submit-feedback" style="font-size:0.8rem; color:#137333; margin-top:8px;"></div>
    </div>
  `;

  // Wire menu card navigation
  container.querySelectorAll('.menu-card').forEach((card) => {
    card.addEventListener('click', () => {
      const target = card.getAttribute('data-skill');
      if (target && typeof onNavigate === 'function') onNavigate(target);
    });
  });

  // Subscribe live store updates
  const unsub = subscribeStore((cur) => {
    const nameEl = container.querySelector('#home-user-name');
    const syncLabel = container.querySelector('#home-sync-label');
    const pctEl = container.querySelector('#home-overall-pct');
    const barEl = container.querySelector('#home-overall-bar');
    const devRow = container.querySelector('#home-devices-row');
    const quoteEl = container.querySelector('#daily-quote-text');

    if (nameEl) nameEl.textContent = cur.profile.displayName || 'Pelajar';
    if (syncLabel) {
      syncLabel.textContent = cur.user
        ? `☁️ Tersinkron real-time (${cur.user.email || cur.device})`
        : '💾 Mode lokal — masuk Google di Settings untuk sinkron Tablet/HP/Laptop';
    }
    if (pctEl) pctEl.textContent = `${cur.summary.overallPct}% (${cur.summary.completedCount}/6 selesai)`;
    if (barEl) barEl.style.width = `${cur.summary.overallPct}%`;
    const pointsRow = container.querySelector('#home-points-row');
    if (pointsRow) {
      pointsRow.innerHTML = `<strong>⭐ Poin Hari Ini: ${cur.summary.totalPoints || 0} Poin</strong><span style="color:#e8f0fe; font-size:0.72rem;">Speaking ${cur.summary.durationPoints || 0} • Ketepatan Soal ${cur.summary.challengePoints || 0} • Bonus ${cur.summary.bonusPoints || 0}</span>`;
    }
    if (devRow) {
      const list = cur.progress.devicesUsed?.length ? cur.progress.devicesUsed : [cur.device];
      devRow.innerHTML = `Total hari ini: <strong>${cur.summary.totalMinutes} menit</strong> • Perangkat: <strong>${escapeHtml(list.join(', '))}</strong>`;
    }
    if (quoteEl && cur.progress.dailyQuote) {
      quoteEl.textContent = `"${cur.progress.dailyQuote}"`;
    }

    SKILLS.forEach((skill) => {
      const s = cur.summary.skills[skill];
      const badge = container.querySelector(`[data-badge="${skill}"]`);
      const time = container.querySelector(`[data-time="${skill}"]`);
      const bar = container.querySelector(`[data-bar="${skill}"]`);
      if (badge) {
        badge.textContent = s.completed ? '✅ Selesai' : `${s.effectivePct}%`;
        badge.style.background = s.completed ? '#e6f4ea' : '#e8f0fe';
        badge.style.color = s.completed ? '#137333' : '#185abc';
      }
      if (time) {
        time.textContent = skill === 'speaking'
          ? `Durasi ${formatMinutesSeconds(s.seconds)} / ${s.targetMinutes}:00 • ⭐ ${s.points || 0} Poin`
          : `Ketepatan: Skor ${s.score}/100 • ⭐ ${s.points || 0} Poin`;
      }
      if (bar) {
        bar.style.width = `${s.effectivePct}%`;
        bar.style.background = s.completed ? '#34a853' : SKILL_META[skill].color;
      }
    });
  });

  // Load daily encouragement quote if empty
  async function loadMotivation(refresh = false) {
    const quoteEl = container.querySelector('#daily-quote-text');
    const fb = container.querySelector('#quote-feedback');
    if (refresh && quoteEl) quoteEl.textContent = '⏳ Mengambil kata penyemangat baru...';
    try {
      const res = await fetch(`/api/motivation?level=${encodeURIComponent(getSnapshot().profile.level || 'B1')}${refresh ? '&refresh=1' : ''}`);
      const data = await res.json();
      if (data?.quote) {
        await saveDailyQuote(data.quote);
        if (quoteEl) quoteEl.textContent = `"${data.quote}"`;
        if (fb && refresh) fb.textContent = '✨ Kata penyemangat diperbarui.';
      }
    } catch {
      if (fb) fb.textContent = '';
    }
  }

  if (!snap.progress.dailyQuote) {
    loadMotivation(false);
  }

  container.querySelector('#btn-refresh-quote').onclick = () => loadMotivation(true);

  container.querySelector('#btn-send-quote-tg').onclick = async (e) => {
    const btn = e.currentTarget;
    const fb = container.querySelector('#quote-feedback');
    btn.disabled = true;
    fb.textContent = 'Mengirim ke Telegram...';
    try {
      const q = getSnapshot().progress.dailyQuote;
      const result = await sendTelegramAction('semangat', { quote: q, manual: true });
      if (result.ok) {
        fb.style.color = '#137333';
        fb.textContent = '✅ Terkirim ke Telegram Anda!';
      } else {
        fb.style.color = '#c5221f';
        fb.textContent = `ℹ️ ${result.error || 'Hubungkan bot Telegram dulu di tab Settings.'}`;
      }
    } catch {
      fb.style.color = '#c5221f';
      fb.textContent = 'Gagal mengirim ke Telegram.';
    } finally {
      btn.disabled = false;
    }
  };

  container.querySelector('#home-sync-tg-btn').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.textContent = '⏳ Menyinkron...';
    btn.disabled = true;
    const res = await syncFromTelegram();
    btn.textContent = res.merged > 0 ? `✅ +${res.merged} dari TG` : '🔄 Sinkron Telegram';
    btn.disabled = false;
    setTimeout(() => {
      if (btn) btn.textContent = '🔄 Sinkron Telegram';
    }, 2500);
  };

  container.querySelector('#btn-submit-all-sessions').onclick = async (e) => {
    const btn = e.currentTarget;
    const fb = container.querySelector('#submit-feedback');
    const cur = getSnapshot();
    const s = cur.summary.skills;

    const totalScore = SKILLS.reduce((acc, k) => acc + (Number(s[k].score) || 0), 0);
    const percentage = Math.round((totalScore / 600) * 100);

    btn.disabled = true;
    btn.textContent = '⏳ Mengirim...';
    fb.style.color = '#5f6368';
    fb.textContent = 'Mengirim laporan ke Google Sheet & Telegram...';

    try {
      await fetch('/api/submit-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          finalScore: percentage,
          details: {
            speaking: s.speaking.score,
            listening: s.listening.score,
            reading: s.reading.score,
            writing: s.writing.score,
            vocab: s.vocab.score,
            grammar: s.grammar.score
          }
        })
      });
      await sendTelegramAction('progress').catch(() => {});
      fb.style.color = '#137333';
      fb.textContent = `✅ Laporan nilai (${percentage}%) & progres (${cur.summary.overallPct}%) berhasil dikirim!`;
    } catch (err) {
      fb.style.color = '#c5221f';
      fb.textContent = `⚠️ Gagal mengirim sebagian laporan: ${err.message}`;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Saya Selesai Ujian Hari Ini 🚀';
    }
  };

  return () => unsub();
}
