// Global Screen Wake Lock manager with fallback silent video keep-alive
// Keeps tablet/phone/laptop screen awake even during battery-saver throttling where supported.

let wakeLockSentinel = null;
let keepAliveVideo = null;
let isEnabled = localStorage.getItem('inggrisku_wakelock_enabled') !== 'false';
let isActive = false;
let gestureBound = false;
const listeners = new Set();

function notify() {
  const state = { enabled: isEnabled, active: isActive, mode: getModeLabel() };
  listeners.forEach((cb) => {
    try { cb(state); } catch {}
  });
}

function getModeLabel() {
  if (!isEnabled) return 'Nonaktif';
  if (wakeLockSentinel) return 'WakeLock Aktif';
  if (keepAliveVideo && !keepAliveVideo.paused) return 'Fallback Video Aktif';
  return 'Menunggu Sentuhan';
}

function ensureFallbackVideo() {
  if (keepAliveVideo) return keepAliveVideo;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 2, 2);
      setInterval(() => {
        if (!isEnabled) return;
        ctx.fillStyle = ctx.fillStyle === '#000000' ? '#010101' : '#000000';
        ctx.fillRect(0, 0, 1, 1);
      }, 15000);
    }

    const video = document.createElement('video');
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0.001;pointer-events:none;bottom:0;right:0;z-index:-1;';

    if (typeof canvas.captureStream === 'function') {
      video.srcObject = canvas.captureStream(1);
    }

    document.body.appendChild(video);
    keepAliveVideo = video;
  } catch (err) {
    console.warn('Fallback wake video init warning:', err?.message || err);
  }
  return keepAliveVideo;
}

export async function acquireWakeLock() {
  if (!isEnabled) {
    isActive = false;
    notify();
    return false;
  }

  let acquired = false;

  if ('wakeLock' in navigator && document.visibilityState === 'visible') {
    try {
      if (!wakeLockSentinel) {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinel.addEventListener('release', () => {
          wakeLockSentinel = null;
          if (isEnabled && document.visibilityState === 'visible') {
            setTimeout(() => acquireWakeLock(), 1000);
          } else {
            isActive = Boolean(keepAliveVideo && !keepAliveVideo.paused);
            notify();
          }
        });
      }
      acquired = true;
    } catch (err) {
      console.warn('Native WakeLock unavailable (trying fallback):', err?.message || err);
    }
  }

  // Fallback silent canvas-stream video keeps screen awake on iOS Safari / restricted battery-saver modes
  if (!acquired) {
    const video = ensureFallbackVideo();
    if (video && video.srcObject) {
      try {
        await video.play();
        acquired = true;
      } catch {
        // Needs user gesture — handled automatically by gesture listener
      }
    }
  }

  isActive = acquired;
  notify();
  return acquired;
}

export async function releaseWakeLock() {
  if (wakeLockSentinel) {
    try { await wakeLockSentinel.release(); } catch {}
    wakeLockSentinel = null;
  }
  if (keepAliveVideo) {
    try { keepAliveVideo.pause(); } catch {}
  }
  isActive = false;
  notify();
}

export async function setWakeLockEnabled(enabled) {
  isEnabled = Boolean(enabled);
  localStorage.setItem('inggrisku_wakelock_enabled', String(isEnabled));
  if (isEnabled) {
    await acquireWakeLock();
  } else {
    await releaseWakeLock();
  }
  return { enabled: isEnabled, active: isActive, mode: getModeLabel() };
}

export function getWakeLockState() {
  return { enabled: isEnabled, active: isActive, mode: getModeLabel() };
}

export function subscribeWakeLock(callback) {
  listeners.add(callback);
  callback(getWakeLockState());
  return () => listeners.delete(callback);
}

export function initGlobalWakeLock() {
  if (!gestureBound) {
    gestureBound = true;
    const onGesture = () => {
      if (isEnabled && (!isActive || !wakeLockSentinel)) {
        acquireWakeLock();
      }
    };
    document.addEventListener('pointerdown', onGesture, { passive: true });
    document.addEventListener('touchstart', onGesture, { passive: true });
    document.addEventListener('click', onGesture, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && isEnabled) {
        acquireWakeLock();
      }
    });
  }

  // Heartbeat check ensures WakeLock stays alive while app is open
  setInterval(() => {
    if (isEnabled && document.visibilityState === 'visible' && !wakeLockSentinel && (!keepAliveVideo || keepAliveVideo.paused)) {
      acquireWakeLock();
    }
  }, 20000);

  if (isEnabled) {
    acquireWakeLock();
  }
}
