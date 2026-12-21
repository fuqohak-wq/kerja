import { GoogleGenAI } from '@google/genai';

// Cache the last working key so we don't repeatedly hit a failing/placeholder key first
let preferredKeyValue = '';
const badKeyCooldownUntil = new Map();
const COOLDOWN_MS = 30 * 60 * 1000;

function formatGeminiError(err) {
  const raw = String(err?.message || err || 'Unknown Gemini error');
  if (err?.status === 400 || /\b400\b/.test(raw)) {
    if (raw.includes('httpMeta')) return 'HTTP 400 (request or key rejected by Gemini API)';
  }
  return raw.slice(0, 140);
}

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

  return active.length > 0 ? [...active, ...cooled] : cooled;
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
  maxOutputTokens,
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
  const genCfg = {};
  if (thinkingLevel) genCfg.thinking_level = thinkingLevel;
  if (Number(maxOutputTokens) > 0) genCfg.max_output_tokens = Math.round(Number(maxOutputTokens));
  if (Object.keys(genCfg).length > 0) {
    request.generation_config = genCfg;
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
  maxOutputTokens = 0,
  timeoutMs = 15000,
  totalTimeoutMs = 0
}) {
  const keys = getGeminiKeys();
  if (keys.length === 0) {
    throw new Error('GEMINI_API_KEY belum tersedia di environment server.');
  }

  const deadline = Date.now() + (totalTimeoutMs > 0 ? totalTimeoutMs : Math.max(timeoutMs, 14000));
  let lastError = null;

  for (const key of keys) {
    const remaining = deadline - Date.now();
    if (remaining < 1200) break;

    const perAttemptTimeout = Math.min(timeoutMs, remaining);
    // Ordered retry attempts for compatibility:
    // 1. Default API version with requested thinkingLevel
    // 2. v1beta API version without generation_config (if 400)
    const attempts = [
      { apiVersion: undefined, tl: thinkingLevel, mot: maxOutputTokens },
      { apiVersion: 'v1beta', tl: '', mot: 0 }
    ];

    let keySucceeded = false;

    for (let i = 0; i < attempts.length; i++) {
      const attemptRemaining = deadline - Date.now();
      if (attemptRemaining < 1200) break;

      const { apiVersion, tl, mot } = attempts[i];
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
          maxOutputTokens: mot,
          timeoutMs: Math.min(perAttemptTimeout, attemptRemaining)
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

  const cleanErr = new Error(formatGeminiError(lastError));
  cleanErr.status = lastError?.status;
  throw cleanErr;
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

let preferredTranscribeCfg = null;

export async function transcribeAudioWithGemini({
  base64Audio,
  mimeType = 'audio/wav',
  timeoutMs = 15000
}) {
  const keys = getGeminiKeys();
  if (keys.length === 0) {
    throw new Error('GEMINI_API_KEY belum tersedia di environment server.');
  }

  const normalizedMime = String(mimeType || 'audio/wav').split(';')[0].trim().toLowerCase() || 'audio/wav';
  const baseAttempts = [
    { model: 'gemini-3.5-transcribe', apiVersion: 'v1beta' },
    { model: 'gemini-3.5-flash-lite', apiVersion: undefined },
    { model: 'gemini-3.5-flash-lite', apiVersion: 'v1beta' },
    { model: 'gemini-helium', apiVersion: undefined },
    { model: 'gemini-helium', apiVersion: 'v1beta' }
  ];
  const attempts = preferredTranscribeCfg
    ? [
        preferredTranscribeCfg,
        ...baseAttempts.filter(
          (a) => a.model !== preferredTranscribeCfg.model || a.apiVersion !== preferredTranscribeCfg.apiVersion
        )
      ]
    : baseAttempts;

  const deadline = Date.now() + Math.max(timeoutMs, 9500);
  let lastError = null;

  for (const key of keys) {
    for (const cfg of attempts) {
      const remaining = deadline - Date.now();
      if (remaining < 1800) break;

      let timerId = null;
      try {
        const audioAi = createGeminiClient(key, cfg.apiVersion);
        const interaction = await Promise.race([
          audioAi.interactions.create({
            model: cfg.model,
            input: [
              {
                type: 'audio',
                data: base64Audio,
                mime_type: normalizedMime
              },
              {
                type: 'text',
                text: 'Transcribe the spoken English words in this audio clip accurately. Output ONLY the transcribed words, with no labels, quotes, or commentary. If there is only silence or noise with no speech, output exactly: [NO_SPEECH]'
              }
            ],
            store: false
          }),
          new Promise((_, reject) => {
            timerId = setTimeout(() => reject(new Error('Audio transcription timeout')), Math.min(remaining, timeoutMs));
          })
        ]);
        const text = (interaction?.output_text || '').trim();
        preferredKeyValue = key;
        preferredTranscribeCfg = cfg;
        badKeyCooldownUntil.delete(key);
        if (/^\[?no[_\s-]?speech\]?$/i.test(text)) {
          return '';
        }
        if (text) {
          return text;
        }
        // Successful response from model, just empty transcript (silence)
        return '';
      } catch (err) {
        lastError = err;
        console.warn(`[Audio Transcribe Retry] (${cfg.model} / ${cfg.apiVersion || 'default'}):`, formatGeminiError(err));
      } finally {
        if (timerId) clearTimeout(timerId);
      }
    }
  }
  const cleanErr = new Error(formatGeminiError(lastError));
  cleanErr.status = lastError?.status;
  throw cleanErr;
}

export async function synthesizeSpeechWithGemini({
  text,
  voice = 'Kore',
  timeoutMs = 15000
}) {
  const keys = getGeminiKeys();
  if (keys.length === 0) {
    throw new Error('GEMINI_API_KEY belum tersedia di environment server.');
  }
  const cleanText = String(text || '').trim().slice(0, 1200);
  if (!cleanText) throw new Error('Teks TTS kosong.');

  let lastError = null;
  for (const key of keys) {
    let timerId = null;
    try {
      const audioAi = createGeminiClient(key, 'v1beta');
      const interaction = await Promise.race([
        audioAi.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text: cleanText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: 'Warm, clear, friendly English conversation partner'
                }
              ]
            }
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: 'en-US',
                voice
              }
            ]
          },
          store: false
        }),
        new Promise((_, reject) => {
          timerId = setTimeout(() => reject(new Error('TTS timeout')), timeoutMs);
        })
      ]);
      const audio = interaction?.output_audio;
      if (audio?.data) {
        preferredKeyValue = key;
        return {
          buffer: Buffer.from(audio.data, 'base64'),
          mimeType: audio.mime_type || 'audio/wav'
        };
      }
      throw new Error('Output audio TTS kosong.');
    } catch (err) {
      lastError = err;
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }
  throw lastError || new Error('Gagal membuat suara TTS.');
}

