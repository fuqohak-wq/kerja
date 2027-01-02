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
  languageLabel = 'English',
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
                text: `Transcribe the spoken ${languageLabel} words in this audio clip accurately. Output ONLY the transcribed words, with no labels, quotes, or commentary. If there is only silence or noise with no speech, output exactly: [NO_SPEECH]`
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

let preferredAudioReplyCfg = null;

export async function transcribeAndReplyWithGemini({
  base64Audio,
  mimeType = 'audio/wav',
  systemInstruction = '',
  conversationHistory = '',
  roleplay = 'Guru Bahasa Inggris',
  languageLabel = 'English',
  timeoutMs = 9500
}) {
  const keys = getGeminiKeys();
  if (keys.length === 0) {
    throw new Error('GEMINI_API_KEY belum tersedia di environment server.');
  }

  const normalizedMime = String(mimeType || 'audio/wav').split(';')[0].trim().toLowerCase() || 'audio/wav';
  const baseAttempts = [
    { model: 'gemini-3.5-flash-lite', apiVersion: undefined, thinkingLevel: '' },
    { model: 'gemini-3.5-flash-lite', apiVersion: 'v1beta', thinkingLevel: '' },
    { model: 'gemini-helium', apiVersion: undefined, thinkingLevel: 'minimal' },
    { model: 'gemini-helium', apiVersion: 'v1beta', thinkingLevel: 'minimal' }
  ];
  const attempts = preferredAudioReplyCfg
    ? [
        preferredAudioReplyCfg,
        ...baseAttempts.filter(
          (a) =>
            a.model !== preferredAudioReplyCfg.model ||
            a.apiVersion !== preferredAudioReplyCfg.apiVersion
        )
      ]
    : baseAttempts;

  const deadline = Date.now() + Math.max(timeoutMs, 8500);
  const perAttemptCap = 4800;
  let lastError = null;

  const compactRules = systemInstruction
    ? `${systemInstruction}\n`
    : `Roleplay as ${roleplay}. Reply ONLY in 1-2 short natural ${languageLabel} sentences (max 30 words), ending with one follow-up question.\n`;

  const promptText = `${compactRules}Roleplay character: ${roleplay}
${conversationHistory ? `Conversation so far:\n${conversationHistory}\n` : ''}Listen to the student's spoken audio and output EXACTLY two lines with no extra commentary:
If there is only silence or background noise with no clear ${languageLabel} words, output:
TRANSCRIPT: [NO_SPEECH]
REPLY:

Otherwise, output:
TRANSCRIPT: <exact ${languageLabel} words spoken by the student>
REPLY: <your direct, natural in-character reply in 1-2 short sentences, no markdown or emojis>`;

  for (const key of keys) {
    for (const cfg of attempts) {
      const remaining = deadline - Date.now();
      if (remaining < 1600) break;

      let timerId = null;
      try {
        const client = createGeminiClient(key, cfg.apiVersion);
        const request = {
          model: cfg.model,
          input: [
            { type: 'audio', data: base64Audio, mime_type: normalizedMime },
            { type: 'text', text: promptText }
          ],
          store: false
        };
        if (cfg.thinkingLevel) {
          request.generation_config = { thinking_level: cfg.thinkingLevel };
        }

        const interaction = await Promise.race([
          client.interactions.create(request),
          new Promise((_, reject) => {
            timerId = setTimeout(
              () => reject(new Error('Audio reply timeout')),
              Math.min(remaining, perAttemptCap)
            );
          })
        ]);
        const raw = (interaction?.output_text || '').trim();
        if (!raw) throw new Error('Empty audio reply output');

        let transcript = '';
        let reply = '';

        const trMatch = raw.match(/TRANSCRIPT\s*:\s*([^\n]*)/i);
        const rpMatch = raw.match(/REPLY\s*:\s*([\s\S]*)/i);
        if (trMatch) {
          transcript = trMatch[1].trim().replace(/^["']|["']$/g, '');
          reply = rpMatch ? rpMatch[1].trim().replace(/^["']|["']$/g, '') : '';
        } else if (raw.includes('{')) {
          try {
            const parsed = extractJsonFromText(raw);
            if (parsed && typeof parsed === 'object') {
              transcript = String(parsed.transcript || '').trim();
              reply = String(parsed.reply || '').trim();
            }
          } catch {}
        } else if (/^\[?no[_\s-]?speech\]?$/i.test(raw)) {
          transcript = '[NO_SPEECH]';
        }

        if (!trMatch && !transcript && !reply) {
          throw new Error('Unparseable audio reply format');
        }

        preferredKeyValue = key;
        preferredAudioReplyCfg = cfg;
        badKeyCooldownUntil.delete(key);

        if (/^\[?no[_\s-]?speech\]?$/i.test(transcript)) {
          return { transcript: '', reply: '', model: cfg.model };
        }
        return { transcript, reply, model: cfg.model };
      } catch (err) {
        lastError = err;
        console.warn(`[Audio Single-Shot Retry] (${cfg.model} / ${cfg.apiVersion || 'default'}):`, formatGeminiError(err));
      } finally {
        if (timerId) clearTimeout(timerId);
      }
    }
  }
  const cleanErr = new Error(formatGeminiError(lastError));
  cleanErr.status = lastError?.status;
  throw cleanErr;
}

function downsamplePcm16Wav(wavBuf, targetSampleRate = 16000) {
  try {
    if (!Buffer.isBuffer(wavBuf) || wavBuf.length < 44) return wavBuf;
    if (wavBuf.toString('ascii', 0, 4) !== 'RIFF' || wavBuf.toString('ascii', 8, 12) !== 'WAVE') {
      return wavBuf;
    }

    let offset = 12;
    let audioFormat = 0;
    let numChannels = 0;
    let sampleRate = 0;
    let bitsPerSample = 0;
    let dataOffset = -1;
    let dataSize = 0;

    while (offset + 8 <= wavBuf.length) {
      const chunkId = wavBuf.toString('ascii', offset, offset + 4);
      const chunkSize = wavBuf.readUInt32LE(offset + 4);
      if (chunkId === 'fmt ' && chunkSize >= 16 && offset + 24 <= wavBuf.length) {
        audioFormat = wavBuf.readUInt16LE(offset + 8);
        numChannels = wavBuf.readUInt16LE(offset + 10);
        sampleRate = wavBuf.readUInt32LE(offset + 12);
        bitsPerSample = wavBuf.readUInt16LE(offset + 22);
      } else if (chunkId === 'data') {
        dataOffset = offset + 8;
        dataSize = Math.min(chunkSize, wavBuf.length - dataOffset);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }

    if (
      audioFormat !== 1 ||
      numChannels !== 1 ||
      bitsPerSample !== 16 ||
      dataOffset < 0 ||
      dataSize < 4 ||
      sampleRate <= targetSampleRate
    ) {
      return wavBuf;
    }

    const inSamples = Math.floor(dataSize / 2);
    const ratio = sampleRate / targetSampleRate;
    const outSamples = Math.max(1, Math.floor(inSamples / ratio));
    const outBuf = Buffer.allocUnsafe(44 + outSamples * 2);

    outBuf.write('RIFF', 0, 4, 'ascii');
    outBuf.writeUInt32LE(36 + outSamples * 2, 4);
    outBuf.write('WAVE', 8, 4, 'ascii');
    outBuf.write('fmt ', 12, 4, 'ascii');
    outBuf.writeUInt32LE(16, 16);
    outBuf.writeUInt16LE(1, 20);
    outBuf.writeUInt16LE(1, 22);
    outBuf.writeUInt32LE(targetSampleRate, 24);
    outBuf.writeUInt32LE(targetSampleRate * 2, 28);
    outBuf.writeUInt16LE(2, 32);
    outBuf.writeUInt16LE(16, 34);
    outBuf.write('data', 36, 4, 'ascii');
    outBuf.writeUInt32LE(outSamples * 2, 40);

    for (let i = 0; i < outSamples; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(inSamples, Math.max(start + 1, Math.floor((i + 1) * ratio)));
      let sum = 0;
      let count = 0;
      for (let j = start; j < end; j++) {
        sum += wavBuf.readInt16LE(dataOffset + j * 2);
        count++;
      }
      const avg = Math.max(-32768, Math.min(32767, Math.round(sum / count)));
      outBuf.writeInt16LE(avg, 44 + i * 2);
    }
    return outBuf;
  } catch {
    return wavBuf;
  }
}

export async function synthesizeSpeechWithGemini({
  text,
  voice = 'Kore',
  language = 'en-US',
  style = 'Warm, clear, friendly English conversation partner',
  timeoutMs = 5500,
  totalTimeoutMs = 0,
  targetSampleRate = 16000
}) {
  const keys = getGeminiKeys();
  if (keys.length === 0) {
    throw new Error('GEMINI_API_KEY belum tersedia di environment server.');
  }
  const cleanText = String(text || '').trim().slice(0, 900);
  if (!cleanText) throw new Error('Teks TTS kosong.');

  const deadline = Date.now() + (totalTimeoutMs > 0 ? totalTimeoutMs : timeoutMs);
  let lastError = null;
  for (const key of keys) {
    const remaining = deadline - Date.now();
    if (remaining < 900) break;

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
                  style
                }
              ]
            }
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language,
                voice
              }
            ]
          },
          store: false
        }),
        new Promise((_, reject) => {
          timerId = setTimeout(
            () => reject(new Error('TTS timeout')),
            Math.min(timeoutMs, remaining)
          );
        })
      ]);
      const audio = interaction?.output_audio;
      if (audio?.data) {
        preferredKeyValue = key;
        const rawBuf = Buffer.from(audio.data, 'base64');
        const mimeType = audio.mime_type || 'audio/wav';
        const isWav = /wav/i.test(mimeType);
        const finalBuf = isWav && targetSampleRate > 0
          ? downsamplePcm16Wav(rawBuf, targetSampleRate)
          : rawBuf;
        return {
          buffer: finalBuf,
          mimeType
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

export async function createLiveEphemeralToken({
  systemInstruction = '',
  voice = 'Kore',
  model = 'gemini-4-live',
  ttlMinutes = 30,
  resumeHandle = ''
} = {}) {
  const keys = getGeminiKeys();
  if (keys.length === 0) {
    throw new Error('GEMINI_API_KEY belum tersedia di environment server.');
  }

  const now = Date.now();
  const expireTime = new Date(now + ttlMinutes * 60 * 1000).toISOString();
  const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString();
  const ALLOWED_LIVE_VOICES = new Set(['Zephyr', 'Aoede', 'Kore', 'Puck', 'Charon', 'Orus']);
  const cleanVoice = ALLOWED_LIVE_VOICES.has(voice) ? voice : 'Zephyr';
  const cleanModel = String(model || 'gemini-4-live').replace(/^models\//, '');
  const cleanResumeHandle = typeof resumeHandle === 'string' ? resumeHandle.trim().slice(0, 1024) : '';

  const baseLiveConfig = {
    responseModalities: ['AUDIO'],
    speechConfig: {
      voiceConfig: { prebuiltVoiceConfig: { voiceName: cleanVoice } }
    },
    systemInstruction,
    inputAudioTranscription: {},
    outputAudioTranscription: {}
  };

  const attempts = [
    {
      hasResumption: true,
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
        liveConnectConstraints: {
          model: cleanModel,
          config: {
            ...baseLiveConfig,
            contextWindowCompression: { slidingWindow: {} },
            sessionResumption: cleanResumeHandle ? { handle: cleanResumeHandle } : {}
          }
        }
      }
    },
    {
      hasResumption: false,
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
        liveConnectConstraints: {
          model: cleanModel,
          config: baseLiveConfig
        }
      }
    },
    {
      hasResumption: false,
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime
      }
    }
  ];

  let lastError = null;
  for (const key of keys) {
    const tokenAi = createGeminiClient(key, 'v1alpha');
    for (let i = 0; i < attempts.length; i++) {
      let timerId = null;
      try {
        const tok = await Promise.race([
          tokenAi.authTokens.create({ config: attempts[i].config }),
          new Promise((_, reject) => {
            timerId = setTimeout(() => reject(new Error('Live token timeout')), 4500);
          })
        ]);
        if (tok?.name) {
          preferredKeyValue = key;
          return {
            token: tok.name,
            constrained: i < 2,
            resumptionEnabled: attempts[i].hasResumption,
            resumed: Boolean(attempts[i].hasResumption && cleanResumeHandle),
            model: cleanModel,
            voice: cleanVoice,
            apiVersion: 'v1alpha',
            wsUrl: `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(tok.name)}`
          };
        }
        throw new Error('Token Live kosong.');
      } catch (err) {
        lastError = err;
        console.warn(`[Live Token Attempt ${i + 1} Warning]:`, formatGeminiError(err));
      } finally {
        if (timerId) clearTimeout(timerId);
      }
    }
  }
  const cleanErr = new Error(formatGeminiError(lastError));
  cleanErr.status = lastError?.status;
  throw cleanErr;
}


