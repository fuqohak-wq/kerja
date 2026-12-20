import { GoogleGenAI } from '@google/genai';

// Cache the last working key so we don't repeatedly hit a failing/placeholder key first
let preferredKeyValue = '';
const badKeyCooldownUntil = new Map();
const COOLDOWN_MS = 10 * 60 * 1000;

export function getGeminiKeys() {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_KEY_1,
    process.env.GEMINI_KEY_2,
    process.env.GEMINI_KEY_3
  ]
    .map((k) => (typeof k === 'string' ? k.trim() : ''))
    .filter(Boolean);

  const unique = Array.from(new Set(candidates));
  const now = Date.now();

  const active = unique.filter((k) => (badKeyCooldownUntil.get(k) || 0) <= now);
  const cooled = unique.filter((k) => (badKeyCooldownUntil.get(k) || 0) > now);

  if (preferredKeyValue && active.includes(preferredKeyValue)) {
    const rest = active.filter((k) => k !== preferredKeyValue);
    return [preferredKeyValue, ...rest, ...cooled];
  }

  if (active.length > 1) {
    const nonPlaceholder = active.filter((k) => !/^(YOUR_|MY_)?[A-Z0-9_]*_KEY$/i.test(k));
    const placeholder = active.filter((k) => /^(YOUR_|MY_)?[A-Z0-9_]*_KEY$/i.test(k));
    if (nonPlaceholder.length > 0) {
      return [...nonPlaceholder, ...placeholder, ...cooled];
    }
  }

  return [...active, ...cooled];
}

export function createGeminiClient(apiKey, apiVersion) {
  const opts = {
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
  };
  if (apiVersion) {
    opts.apiVersion = apiVersion;
  }
  return new GoogleGenAI(opts);
}

async function runSingleAttempt({
  key,
  apiVersion,
  model,
  input,
  systemInstruction,
  jsonSchema,
  expectJson,
  thinkingLevel,
  timeoutMs
}) {
  const ai = createGeminiClient(key, apiVersion);
  const request = {
    model,
    input,
    store: false
  };
  if (systemInstruction) {
    request.system_instruction = systemInstruction;
  }
  if (thinkingLevel) {
    request.generation_config = { thinking_level: thinkingLevel };
  }
  if (expectJson || jsonSchema) {
    request.response_format = jsonSchema
      ? { type: 'text', mime_type: 'application/json', schema: jsonSchema }
      : { type: 'text', mime_type: 'application/json' };
  }

  let timerId = null;
  try {
    const interaction = await Promise.race([
      ai.interactions.create(request),
      new Promise((_, reject) => {
        timerId = setTimeout(() => reject(new Error('Gemini request timeout')), timeoutMs);
      })
    ]);
    const text = (interaction?.output_text || '').trim();
    if (!text) throw new Error('Respons Gemini kosong.');
    return text;
  } finally {
    if (timerId) clearTimeout(timerId);
  }
}

function isBadRequestError(err) {
  const msg = String(err?.message || '');
  return err?.status === 400 || /\b400\b/.test(msg);
}

export async function generateTextWithGemini({
  input,
  systemInstruction = '',
  model = 'gemini-helium',
  jsonSchema = null,
  expectJson = false,
  thinkingLevel = 'low',
  timeoutMs = 15000
}) {
  const keys = getGeminiKeys();
  if (keys.length === 0) {
    throw new Error('GEMINI_API_KEY belum tersedia di environment server.');
  }

  let lastError = null;

  for (const key of keys) {
    // Ordered retry attempts for compatibility:
    // 1. Default API version with requested thinkingLevel
    // 2. Default API version without generation_config (if 400)
    // 3. v1beta API version without generation_config (if 400)
    const attempts = [
      { apiVersion: undefined, tl: thinkingLevel },
      ...(thinkingLevel ? [{ apiVersion: undefined, tl: '' }] : []),
      { apiVersion: 'v1beta', tl: '' }
    ];

    let keySucceeded = false;

    for (let i = 0; i < attempts.length; i++) {
      const { apiVersion, tl } = attempts[i];
      try {
        const text = await runSingleAttempt({
          key,
          apiVersion,
          model,
          input,
          systemInstruction,
          jsonSchema,
          expectJson,
          thinkingLevel: tl,
          timeoutMs
        });
        preferredKeyValue = key;
        badKeyCooldownUntil.delete(key);
        keySucceeded = true;
        return text;
      } catch (err) {
        lastError = err;
        // Stop alternate retries on this key for non-400 errors (e.g., 429, timeout, 403)
        if (!isBadRequestError(err)) {
          break;
        }
      }
    }

    if (!keySucceeded && isBadRequestError(lastError)) {
      badKeyCooldownUntil.set(key, Date.now() + COOLDOWN_MS);
    }
  }

  throw lastError || new Error('Gagal menghubungi Gemini.');
}

export function extractJsonFromText(rawText) {
  if (!rawText) return null;
  let cleaned = String(rawText).replace(/```json/gi, '').replace(/```/g, '').trim();
  const objStart = cleaned.indexOf('{');
  const arrStart = cleaned.indexOf('[');
  const start =
    objStart === -1 ? arrStart : arrStart === -1 ? objStart : Math.min(objStart, arrStart);
  const end = start === arrStart ? cleaned.lastIndexOf(']') : cleaned.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    cleaned = cleaned.slice(start, end + 1);
  }
  return JSON.parse(cleaned);
}
