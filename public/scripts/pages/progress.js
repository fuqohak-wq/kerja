import {
  SKILLS,
  SKILL_META,
  getSnapshot,
  subscribeStore,
  syncFromTelegram,
  resetTodayProgress,
  formatMinutesSeconds
} from '../services/progressStore.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderProgress(container) {
  const snap = getSnapshot();

  container.innerHTML = `
    <div style="max-width: 800px; margin: 0 auto;">
      <div style="background: linear-gradient(135deg, #1a73e8 0%, #0d47a1 100%); color: white; padding: 18px; border-radius: 16px; margin-bottom: 16px; text-align:center;">
        <h2 style="margin:0; color:white !important;">📊 Dashboard Progress</h2>
        <p style="margin:4px 0 0 0; color:#e8f0fe !important; font-size:0.85rem;">Akumulasi otomatis dari Tablet, HP, Laptop, dan Telegram.</p>
      </div>

      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px;">
        <div style="background: #fff8e1; padding: 12px 8px; border-radius: 12px; text-align: center; border: 1px solid #ffe082;">
          <div style="font-size: 1.3rem;">⭐</div>
          <div id="prog-total-points" style="font-weight:700; font-size:1.1rem; color:#b06000;">${snap.summary.totalPoints || 0}</div>
          <div style="font-size:0.7rem; color:#8c6d00;">Poin Hari Ini</div>
        </div>
        <div style="background: #fff; padding: 12px 8px; border-radius: 12px; text-align: center; border: 1px solid #dadce0;">
          <div style="font-size: 1.3rem;">🎯</div>
          <div id="prog-overall-pct" style="font-weight:700; font-size:1.1rem; color:#1a73e8;">${snap.summary.overallPct}%</div>
          <div style="font-size:0.7rem; color:#5f6368;">Target Hari Ini</div>
        </div>
        <div style="background: #fff; padding: 12px 8px; border-radius: 12px; text-align: center; border: 1px solid #dadce0;">
          <div style="font-size: 1.3rem;">⏱️</div>
          <div id="prog-total-min" style="font-weight:700; font-size:1.1rem; color:#137333;">${snap.summary.totalMinutes} mnt</div>
          <div style="font-size:0.7rem; color:#5f6368;">Total Akumulasi</div>
        </div>
        <div style="background: #fff; padding: 12px 8px; border-radius: 12px; text-align: center; border: 1px solid #dadce0;">
          <div style="font-size: 1.3rem;">✅</div>
          <div id="prog-completed" style="font-weight:700; font-size:1.1rem; color:#e37400;">${snap.summary.completedCount}/6</div>
          <div style="font-size:0.7rem; color:#5f6368;">Tugas Selesai</div>
        </div>
      </div>

      <div id="prog-points-breakdown" style="background: #fff8e1; border: 1px solid #ffe082; border-radius: 10px; padding: 9px 14px; font-size: 0.78rem; color: #5c4300; margin-bottom: 16px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px;">
        <span>Rincian Poin: Durasi Speaking <strong>+${snap.summary.durationPoints || 0}</strong> • Ketepatan Soal <strong>+${snap.summary.challengePoints || 0}</strong> • Bonus <strong>+${snap.summary.bonusPoints || 0}</strong></span>
        <span>Reset otomatis ke 0 setiap pukul 00:00 WIB</span>
      </div>

      <div style="background: #fff; padding: 16px; border-radius: 14px; border: 1px solid #dadce0; margin-bottom: 16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; gap:8px; flex-wrap:wrap;">
          <h3 style="margin:0; font-size:1rem; color:#202124;">Rincian Per Skill Hari Ini</h3>
          <button id="btn-prog-sync-tg" type="button" style="background:#0088cc; color:#fff; border:none; padding:6px 12px; border-radius:20px; font-size:0.75rem; font-weight:600; cursor:pointer;">🔄 Sinkron Telegram</button>
        </div>

        <div id="prog-skills-list" style="display:flex; flex-direction:column; gap:12px;"></div>
      </div>

      <div style="background: #fff; padding: 16px; border-radius: 14px; border: 1px solid #dadce0; margin-bottom: 16px;">
        <h3 style="margin:0 0 10px 0; font-size:1rem; color:#202124;">📱 Riwayat Sesi Per Perangkat</h3>
        <div id="prog-sessions-list" style="font-size:0.85rem; color:#5f6368;"></div>
      </div>

      <div style="display:flex; justify-content:flex-end;">
        <button id="btn-reset-scores" type="button" style="background:#fce8e6; color:#d93025; border:1px solid #f5c6cb; padding:9px 14px; border-radius:8px; cursor:pointer; font-weight:600; font-size:0.85rem;">🗑️ Reset Progres Hari Ini</button>
      </div>
    </div>
  `;

  function paint(cur) {
    const ptsEl = container.querySelector('#prog-total-points');
    const breakdownEl = container.querySelector('#prog-points-breakdown');
    const overallEl = container.querySelector('#prog-overall-pct');
    const totalEl = container.querySelector('#prog-total-min');
    const compEl = container.querySelector('#prog-completed');
    const skillsList = container.querySelector('#prog-skills-list');
    const sessList = container.querySelector('#prog-sessions-list');

    if (ptsEl) ptsEl.textContent = `${cur.summary.totalPoints || 0}`;
    if (breakdownEl) {
      breakdownEl.innerHTML = `<span>Rincian Poin: Durasi Speaking <strong>+${cur.summary.durationPoints || 0}</strong> • Ketepatan Soal <strong>+${cur.summary.challengePoints || 0}</strong> • Bonus <strong>+${cur.summary.bonusPoints || 0}</strong></span><span>Reset otomatis ke 0 setiap pukul 00:00 WIB</span>`;
    }
    if (overallEl) overallEl.textContent = `${cur.summary.overallPct}%`;
    if (totalEl) totalEl.textContent = `${cur.summary.totalMinutes} mnt`;
    if (compEl) compEl.textContent = `${cur.summary.completedCount}/6`;

    if (skillsList) {
      skillsList.innerHTML = SKILLS.map((skill) => {
        const meta = SKILL_META[skill];
        const s = cur.summary.skills[skill];
        const detailText = skill === 'speaking'
          ? `Durasi ${formatMinutesSeconds(s.seconds)} / ${s.targetMinutes}:00 (${s.effectivePct}%)`
          : `Ketepatan: Skor ${s.score}/100 (${s.effectivePct}%)`;
        return `
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.86rem; margin-bottom:4px; gap:8px; flex-wrap:wrap;">
              <strong>${meta.icon} ${meta.label} ${s.completed ? '✅' : ''}</strong>
              <span style="color:#5f6368;">${detailText} • <strong style="color:#b06000;">⭐ ${s.points || 0} Poin</strong></span>
            </div>
            <div style="height:9px; background:#f1f3f4; border-radius:999px; overflow:hidden;">
              <div style="height:100%; width:${s.effectivePct}%; background:${s.completed ? '#34a853' : meta.color}; transition:width 0.3s ease;"></div>
            </div>
          </div>
        `;
      }).join('');
    }

    if (sessList) {
      const sessions = cur.sessions || [];
      if (sessions.length === 0) {
        sessList.innerHTML = '<p style="margin:0; text-align:center; padding:14px 0;">Belum ada sesi hari ini. Mulai latihan di Beranda atau Telegram!</p>';
      } else {
        // Aggregate minutes by device for instant clarity (e.g., Tablet: 2m, HP: 4m, Laptop: 5m)
        const byDevice = new Map();
        sessions.forEach((entry) => {
          const dev = entry.device || 'Web';
          byDevice.set(dev, (byDevice.get(dev) || 0) + (Number(entry.seconds) || 0));
        });
        const deviceSummary = Array.from(byDevice.entries())
          .map(([dev, sec]) => `<span style="display:inline-block; background:#e8f0fe; color:#185abc; padding:3px 9px; border-radius:12px; font-size:0.76rem; font-weight:600; margin:0 6px 8px 0;">${escapeHtml(dev)}: ${(sec / 60).toFixed(1)} mnt</span>`)
          .join('');

        const rows = sessions.slice(0, 12).map((entry) => {
          const meta = SKILL_META[entry.skill] || { icon: '📘', label: entry.skill };
          const sourceBadge = entry.source === 'telegram' ? '✈️ Telegram' : `💻 ${escapeHtml(entry.device || 'Web')}`;
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 0; border-top:1px solid #f1f3f4; gap:8px;">
              <div>
                <div style="font-weight:600; color:#202124;">${meta.icon} ${escapeHtml(entry.note || meta.label)}</div>
                <div style="font-size:0.74rem; color:#5f6368;">${sourceBadge}${entry.score ? ` • Skor ${entry.score}` : ''}</div>
              </div>
              <div style="font-weight:700; color:#1a73e8; white-space:nowrap;">+${formatMinutesSeconds(entry.seconds || 0)}</div>
            </div>
          `;
        }).join('');

        sessList.innerHTML = `<div style="margin-bottom:4px;">${deviceSummary}</div>${rows}`;
      }
    }
  }

  const unsub = subscribeStore(paint);

  container.querySelector('#btn-prog-sync-tg').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '⏳ Menyinkron...';
    const res = await syncFromTelegram();
    btn.textContent = res.merged > 0 ? `✅ +${res.merged} diperbarui` : '✅ Sudah terbaru';
    setTimeout(() => {
      btn.disabled = false;
      btn.textContent = '🔄 Sinkron Telegram';
    }, 2000);
  };

  container.querySelector('#btn-reset-scores').onclick = async () => {
    if (window.confirm('Apakah Anda yakin ingin mereset seluruh progres belajar hari ini menjadi 0?')) {
      await resetTodayProgress();
    }
  };

  return () => unsub();
}
