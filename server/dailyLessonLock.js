// Shared daily lesson lock (Asia/Jakarta date-keyed) so every device & Telegram
// sees the exact same lesson content throughout a single day.

const dailyLessonStore = new Map();

export function getJakartaDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

export function getJakartaTimeHHMM(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(date);
}

function buildKey(skill, dateKey = getJakartaDateKey(), variant = 'default') {
  return `${dateKey}:${String(skill || '').toLowerCase()}:${String(variant || 'default').toLowerCase()}`;
}

export function getCachedDailyLesson(skill, dateKey = getJakartaDateKey(), variant = 'default') {
  const key = buildKey(skill, dateKey, variant);
  return dailyLessonStore.get(key) || null;
}

export function setCachedDailyLesson(skill, payload, dateKey = getJakartaDateKey(), variant = 'default') {
  if (!payload || typeof payload !== 'object') return;
  // Prune stale days automatically so memory stays tiny
  for (const existingKey of dailyLessonStore.keys()) {
    if (!existingKey.startsWith(`${dateKey}:`)) {
      dailyLessonStore.delete(existingKey);
    }
  }
  const key = buildKey(skill, dateKey, variant);
  dailyLessonStore.set(key, payload);
}
