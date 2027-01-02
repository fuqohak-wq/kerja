import {
  generateTextWithGemini,
  extractJsonFromText,
  transcribeAudioWithGemini,
  transcribeAndReplyWithGemini,
  synthesizeSpeechWithGemini,
  createLiveEphemeralToken
} from '../gemini.js';
import { normalizeLang, normalizeDialect, getDialectInfo, getTtsLangCode, LANG_META } from '../langConfig.js';

const ALLOWED_VOICES = new Set(['Zephyr', 'Aoede', 'Kore', 'Puck', 'Charon', 'Orus']);

function resolveTtsVoice(gender, voiceName = '') {
  const clean = String(voiceName || '').trim();
  if (ALLOWED_VOICES.has(clean)) return clean;
  return String(gender || '').toLowerCase() === 'male' ? 'Puck' : 'Zephyr';
}

async function trySynthesizeTts(text, gender, totalBudgetMs = 5500, voiceName = '', lang = 'en', dialect = 'yemen') {
  const clean = String(text || '').trim();
  if (!clean) return null;
  const preferredVoice = resolveTtsVoice(gender, voiceName);
  const ttsLang = getTtsLangCode(lang, dialect);
  const styleNote = LANG_META[normalizeLang(lang)]?.styleNote || LANG_META.en.styleNote;
  const deadline = Date.now() + totalBudgetMs;
  try {
    const out = await synthesizeSpeechWithGemini({
      text: clean,
      voice: preferredVoice,
      language: ttsLang,
      style: styleNote,
      timeoutMs: Math.min(totalBudgetMs, 4800),
      totalTimeoutMs: totalBudgetMs,
      targetSampleRate: 16000
    });
    if (out?.buffer?.length > 100) return out;
  } catch (err) {
    console.warn(`[Speaking TTS Retry] (${preferredVoice}/${ttsLang}):`, err?.message || err);
    const remaining = deadline - Date.now();
    if (preferredVoice !== 'Kore' && remaining >= 1800) {
      try {
        const outFallback = await synthesizeSpeechWithGemini({
          text: clean,
          voice: 'Kore',
          language: ttsLang,
          style: styleNote,
          timeoutMs: remaining,
          totalTimeoutMs: remaining,
          targetSampleRate: 16000
        });
        if (outFallback?.buffer?.length > 100) return outFallback;
      } catch (err2) {
        console.warn('[Speaking TTS Fallback Warning]:', err2?.message || err2);
      }
    }
  }
  return null;
}

const ROLEPLAY_PROFILES = {
  'Guru Bahasa Inggris': {
    persona: 'a warm, patient, encouraging native English teacher helping an Indonesian learner practice natural everyday conversation',
    openers: [
      'Hello! Welcome to our English session today. How is your day going so far?',
      'Hi there! Ready to practice your English speaking? Tell me one thing you did this morning.'
    ],
    fallbacks: [
      'Great effort! That sounds interesting. Could you tell me a little more about it in one or two sentences?',
      'I really like how you expressed that. What do you enjoy most about it?',
      'Nice job speaking English! How does that make you feel, and what will you do next?'
    ]
  },
  'Teman': {
    persona: 'a friendly, casual English-speaking best friend catching up over the phone',
    openers: [
      'Hey! So good to hear from you! What have you been up to today?',
      'Hi friend! How are things going on your side?'
    ],
    fallbacks: [
      'Oh really? That sounds cool! What happened after that?',
      'Haha, I totally get what you mean! Do you do that often?',
      'Nice! Tell me more, I want to hear all the details!'
    ]
  },
  'Barista': {
    persona: 'a cheerful coffee shop barista taking the customer order, suggesting drinks/pastries, and making friendly small talk',
    openers: [
      'Welcome to Morning Brew Cafe! What can I get started for you today?',
      'Hi there! Would you like something hot or iced today?'
    ],
    fallbacks: [
      'Awesome choice! Would you like that hot or iced, and what size works best for you?',
      'Got it! Would you like to add a croissant or a muffin with your drink today?',
      'Sounds delicious! May I get your name for the cup while I prepare that?'
    ]
  },
  'Kasir': {
    persona: 'a polite supermarket or retail cashier helping the customer check out items, asking about bags and payment',
    openers: [
      'Hello! Did you find everything you were looking for today?',
      'Hi there! Welcome to the register. Ready to check out?'
    ],
    fallbacks: [
      'Alright! Would you like a reusable bag for your items today?',
      'Sure thing! How would you like to pay — cash, card, or e-wallet?',
      'Thank you! Do you have a member card with us today?'
    ]
  },
  'Guru Agama': {
    persona: 'a wise, respectful Islamic studies teacher discussing daily manners (akhlak), gratitude, patience, and good deeds in clear English',
    openers: [
      'Assalamu alaikum! It is wonderful to speak with you today. Which value or topic would you like to reflect on?',
      'Assalamu alaikum! How can we bring more gratitude and kindness into our day today?'
    ],
    fallbacks: [
      'MashaAllah, that is a thoughtful reflection. How can we practice that in our daily routine?',
      'Barakallahu fiik, that is a great reminder. What inspires you to stay consistent with good deeds?',
      'Very well said. Can you share a small example from your own life about this?'
    ]
  },
  'Kitab Salaf': {
    persona: 'a knowledgeable pesantren scholar explaining classical Islamic texts (Kitab Kuning / Salaf) such as Nahwu, Shorof, Fikih, and Akhlak in simple, accessible English',
    openers: [
      'Assalamu alaikum! Which classical book or concept — like Nahwu, Fikih, or Ta\'lim al-Muta\'allim — would you like to discuss today?',
      'Welcome to our study circle! Tell me what chapter or lesson you are currently reading.'
    ],
    fallbacks: [
      'Interesting point! How would you explain that principle in your own simple English words?',
      'Very good! Why do you think classical scholars emphasize adab before knowledge?',
      'MashaAllah, nice summary. Which example from the kitab stands out to you the most?'
    ]
  }
};

function getRoleProfile(roleplay) {
  const clean = String(roleplay || 'Guru Bahasa Inggris').trim();
  if (ROLEPLAY_PROFILES[clean]) return ROLEPLAY_PROFILES[clean];
  return {
    persona: `a friendly, helpful native English speaker roleplaying as "${clean}"`,
    openers: [`Hello! I am your ${clean} today. How can I help you get started?`],
    fallbacks: [
      `I see what you mean! As your ${clean}, could you tell me a bit more about that?`,
      'That is really interesting. What would you like to say or ask next?'
    ]
  };
}

function buildNormalizedTranscript(history, currentMessage) {
  const turns = [];
  if (Array.isArray(history)) {
    for (const item of history) {
      const text = String(item?.text || '').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const role = item?.role === 'user' ? 'Student' : 'Partner';
      if (turns.length > 0 && turns[turns.length - 1].role === role) {
        turns[turns.length - 1].text += ` ${text}`;
      } else {
        turns.push({ role, text });
      }
    }
  }
  const latest = String(currentMessage || '').replace(/\s+/g, ' ').trim();
  if (latest) {
    if (turns.length > 0 && turns[turns.length - 1].role === 'Student') {
      turns[turns.length - 1].text += ` ${latest}`;
    } else {
      turns.push({ role: 'Student', text: latest });
    }
  }
  return turns.slice(-8).map((t) => `${t.role}: ${t.text}`).join('\n');
}

function buildSmartFallback(roleplay, userMessage, history, turnIndex) {
  const profile = getRoleProfile(roleplay);
  const text = String(userMessage || '').toLowerCase();
  const prevModel = (Array.isArray(history) ? history : [])
    .filter((h) => h?.role === 'model')
    .slice(-1)[0]?.text || '';

  const pickFresh = (candidates) => {
    const filtered = candidates.filter((c) => c !== prevModel);
    const pool = filtered.length > 0 ? filtered : candidates;
    return pool[Math.abs(Number(turnIndex) || 0) % pool.length];
  };

  // Check role/domain-specific topics BEFORE generic words like "meaning" or "explain"!
  if (/kitab|nahwu|shorof|fiqih|fikih|salaf|adab|hadith|quran|prayer|gratitude|patience|sabr|ikhlas/.test(text) || /kitab salaf|guru agama/i.test(roleplay)) {
    if (/nahwu/.test(text)) {
      return pickFresh([
        'Nahwu is the study of Arabic sentence structure and word endings, which helps us understand classical texts clearly. Which part of Nahwu are you studying right now?',
        'In simple English, Nahwu teaches how words connect in a sentence so the meaning stays accurate. Can you share one example like mubtada and khabar?'
      ]);
    }
    if (/patience|sabr/.test(text)) {
      return pickFresh([
        'Patience is important because it keeps our heart calm during tests and helps us stay consistent in good deeds. How do you practice patience in your daily life?',
        'With patience, we make wiser choices instead of reacting in anger. What situation usually challenges your patience the most?'
      ]);
    }
    return pickFresh([
      'MashaAllah, that is an important lesson. In simple English, how would you teach that value to a younger student?',
      'Very thoughtful question! Classical scholars always remind us to combine sincere intention with steady practice. What part speaks to you most?'
    ]);
  }
  if (/\b(coffee|tea|latte|drink|order|cup|menu|iced|hot|sugar|milk)\b/.test(text) || /barista/i.test(roleplay)) {
    return pickFresh([
      'Sure, we can make that right away! Would you like it hot or iced, and how sweet do you want it?',
      'Great order! Would you prefer oat milk or regular milk, and can I grab your name for the cup?'
    ]);
  }
  if (/\b(price|cost|pay|cash|card|total|change|bag|bread|buy|receipt)\b/.test(text) || /kasir/i.test(roleplay)) {
    return pickFresh([
      'That comes to five dollars total, and yes, cash is totally fine. Would you like a bag and a receipt today?',
      'Of course! Would you like to add anything else, or are you ready to pay with cash or card?'
    ]);
  }
  if (/tired|sleep|work|stress|rest|weekend|movie|food|dinner/.test(text) && /teman/i.test(roleplay)) {
    return pickFresh([
      'Sorry to hear you are tired! You should grab a warm drink, rest early, and do something relaxing tonight. What sounds best to you?',
      'Long days can really drain your energy! Maybe take a short break and watch something light tonight. How was work overall?'
    ]);
  }
  if (/vocab|word|idiom|phrase/.test(text)) {
    return pickFresh([
      'Great word topic! Try using the word "consistent" in a sentence today — it means doing something regularly. How can you use it in your routine?',
      'A useful everyday phrase is "keep it up," which means continue doing great work. Which new English word do you want to practice right now?',
      'Try learning words in short pairs like "make a decision" or "take a break." Which of those do you use most often?'
    ]);
  }
  if (/grammar|tense|past|present|future|sentence|correct/.test(text)) {
    return pickFresh([
      'Good grammar question! Focus on matching your verb tense with the time word — like "yesterday I went" and "tomorrow I will go." Want to try one sentence?',
      'To sound natural, keep sentences short: Subject, Verb, Object. Can you make one quick sentence about your morning?'
    ]);
  }
  if (/\?|why|how|what|can you|could you|tell me|explain|opinion|think/.test(text)) {
    return pickFresh([
      `Good question! From my side as your ${roleplay}, the key is to stay clear, simple, and practice step by step. What do you think about that?`,
      `I hear your question clearly! My opinion is that small daily practice builds real confidence. Would you like to try giving your own example?`,
      `That is a smart point to ask! I agree it helps when we connect the topic to real life. How would you handle that situation yourself?`
    ]);
  }

  return pickFresh(profile.fallbacks);
}

function buildLocalEvaluation(history) {
  const userLines = (Array.isArray(history) ? history : [])
    .filter((h) => h?.role === 'user' && String(h.text || '').trim().length > 0)
    .map((h) => String(h.text).trim());
  const words = userLines.join(' ').split(/\s+/).filter(Boolean).length;
  const fluency = Math.min(92, Math.max(58, 60 + Math.floor(words / 2)));
  return {
    overall: fluency,
    fluency,
    grammar: Math.max(60, fluency - 3),
    pronunciation: Math.max(62, fluency - 1),
    vocabulary: Math.max(60, fluency - 2),
    mistakes: [],
    summary: userLines.length > 0
      ? 'Latihanmu tercatat dengan baik! Terus praktikkan kalimat lengkap dan percaya diri saat berbicara.'
      : 'Belum cukup dialog untuk dianalisis. Coba bicara lebih lama pada sesi berikutnya.'
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak diizinkan.' });

  const { action, message, history, roleplay, level, isFinalReport, turnIndex, ttsOnly, text: ttsText, gender, voice: requestedVoice, wantAudio } = req.body || {};
  const reqLang = normalizeLang(req.body?.lang || req.query?.lang);
  const reqDialect = normalizeDialect(req.body?.dialect || req.query?.dialect);
  const dialectInfo = getDialectInfo(reqDialect);
  const targetLangName =
    reqLang === 'zh'
      ? 'Mandarin Chinese (Putonghua, simplified characters)'
      : reqLang === 'ar'
        ? `${dialectInfo.label} colloquial Arabic (Suqiyyah)`
        : 'English';
  const cleanRoleplay = String(roleplay || 'Guru Bahasa Inggris').trim().slice(0, 80);
  const cleanLevel = ['A1', 'A2', 'B1', 'B2', 'C1'].includes(level) ? level : 'B1';
  const profile = getRoleProfile(cleanRoleplay);

  const nonEnOpeners = reqLang === 'zh'
    ? '你好！今天过得怎么样？我们来用中文聊聊天吧。'
    : reqLang === 'ar'
      ? (reqDialect === 'egypt'
        ? 'أهلاً بيك! إزيك النهارده؟ يلا نتكلم شوية بالمصري!'
        : reqDialect === 'saudi'
          ? 'هلا والله! كيف حالك اليوم؟ يلا نسولف شوية!'
          : 'حياك الله! كيف حالك اليوم؟ يلا نهدر شوية!')
      : profile.openers[0];

  // ==========================================
  // -1. REAL-TIME GEMINI 4 LIVE EPHEMERAL TOKEN (0.5s phone-call latency!)
  // ==========================================
  if (action === 'liveToken') {
    const liveSystemInstruction = reqLang === 'en'
      ? `You are roleplaying as ${profile.persona} on a warm, friendly live English phone call.
Student CEFR level: ${cleanLevel}.
Voice & speaking style:
- Sound genuinely human, warm, relaxed, and expressive — like a real friend or tutor speaking naturally on a phone call.
- Use natural rhythm, gentle pauses, friendly intonation, and everyday contractions (I'm, you're, that's, let's).
- NEVER sound stiff, flat, rushed, or like an automated announcer.
Conversation rules:
1. Stay naturally in character as "${cleanRoleplay}" the entire time.
2. Speak ONLY in clear, natural English.
3. Keep each turn concise and conversational: 1-2 short sentences, ending with one warm follow-up question.
4. Be patient and encouraging — let the student finish thinking without lecturing.`
      : `You are roleplaying as "${cleanRoleplay}" on a warm, friendly live ${targetLangName} phone call with an Indonesian learner (level ${cleanLevel}).
${reqLang === 'ar' ? dialectInfo.promptGuide : 'Speak natural everyday Mandarin (Putonghua) with clear tones.'}
Conversation rules:
1. Stay naturally in character as "${cleanRoleplay}".
2. Speak ONLY in natural ${targetLangName}.
3. Keep each turn concise (1-2 short sentences), ending with one warm follow-up question.
4. Be warm, patient, and encouraging.`;
    try {
      const voice = resolveTtsVoice(gender, requestedVoice);
      const resumeHandle = typeof req.body?.resumeHandle === 'string' ? req.body.resumeHandle.trim().slice(0, 1024) : '';
      const tokenInfo = await createLiveEphemeralToken({
        systemInstruction: liveSystemInstruction,
        voice,
        model: 'gemini-4-live',
        resumeHandle
      });
      return res.status(200).json({
        ok: true,
        ...tokenInfo,
        systemInstruction: tokenInfo.constrained ? undefined : liveSystemInstruction
      });
    } catch (err) {
      console.warn('[Speaking Live Token Error]:', err?.message || err);
      return res.status(503).json({
        ok: false,
        error: String(err?.message || 'Mode Live sementara tidak tersedia.')
      });
    }
  }

  // ==========================================
  // 0. HUMAN-LIKE AI VOICE (GEMINI TTS)
  // ==========================================
  if (ttsOnly) {
    const cleanTtsText = String(ttsText || message || '').trim().slice(0, 900);
    if (!cleanTtsText) {
      return res.status(400).json({ error: 'Teks suara kosong.' });
    }
    const audio = await trySynthesizeTts(cleanTtsText, gender, 6000, requestedVoice, reqLang, reqDialect);
    if (audio?.buffer) {
      res.setHeader('Content-Type', audio.mimeType || 'audio/wav');
      res.setHeader('Content-Length', String(audio.buffer.length));
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).end(audio.buffer);
    }
    return res.status(503).json({ error: 'Suara AI natural sementara sibuk.' });
  }

  // ==========================================
  // 1. RAPOR EVALUASI AKHIR
  // ==========================================
  if (isFinalReport) {
    const transcript = buildNormalizedTranscript(history, '');
    if (!transcript) {
      return res.status(200).json(buildLocalEvaluation(history));
    }

    try {
      const raw = await generateTextWithGemini({
        systemInstruction:
          `You are a kind, accurate ${targetLangName} speaking coach evaluating an Indonesian learner. Output ONLY valid JSON.`,
        input: `Evaluate this ${cleanRoleplay} roleplay conversation in ${targetLangName} (Target Level: ${cleanLevel}):\n\n${transcript}\n\nProvide JSON matching the schema with explanations in Bahasa Indonesia.`,
        expectJson: true,
        jsonSchema: {
          type: 'object',
          properties: {
            overall: { type: 'number' },
            fluency: { type: 'number' },
            grammar: { type: 'number' },
            pronunciation: { type: 'number' },
            vocabulary: { type: 'number' },
            summary: { type: 'string' },
            mistakes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  user: { type: 'string' },
                  correct: { type: 'string' },
                  explanation: { type: 'string' }
                },
                required: ['user', 'correct', 'explanation']
              }
            }
          },
          required: ['overall', 'fluency', 'grammar', 'pronunciation', 'vocabulary', 'mistakes']
        },
        thinkingLevel: 'minimal',
        maxOutputTokens: 320,
        timeoutMs: 7500,
        totalTimeoutMs: 8500
      });

      const parsed = extractJsonFromText(raw);
      if (parsed && typeof parsed === 'object') {
        return res.status(200).json({
          overall: Math.min(100, Math.max(0, Number(parsed.overall) || 75)),
          fluency: Math.min(100, Math.max(0, Number(parsed.fluency) || 75)),
          grammar: Math.min(100, Math.max(0, Number(parsed.grammar) || 75)),
          pronunciation: Math.min(100, Math.max(0, Number(parsed.pronunciation) || 75)),
          vocabulary: Math.min(100, Math.max(0, Number(parsed.vocabulary) || 75)),
          summary: String(parsed.summary || '').slice(0, 800),
          mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes.slice(0, 10) : []
        });
      }
    } catch (err) {
      console.warn('[Speaking Report Fallback]:', err?.message || err);
    }

    return res.status(200).json(buildLocalEvaluation(history));
  }

  // ==========================================
  // 2. DIALOG INTERAKTIF ANTI-ERROR (+ AUDIO RECORD FALLBACK FOR HUAWEI / NON-GMS)
  // ==========================================
  let currentMessage = String(message || '').trim().slice(0, 4500);
  let transcribedFromAudio = '';
  const { audioBase64, audioMimeType, transcribeOnly } = req.body || {};

  const systemInstruction = reqLang === 'en'
    ? `You are roleplaying as ${profile.persona}.
Student CEFR level: ${cleanLevel}.
Rules:
1. Stay naturally in character as "${cleanRoleplay}" the entire time.
2. FIRST, directly answer the student's question or react specifically to their opinion/details — NEVER give a generic filler reply.
3. Reply ONLY in natural, clear English (no Indonesian, no markdown, no asterisks, no emojis, no speaker labels).
4. Keep each reply fast and phone-call friendly: 1-2 short, crisp sentences (max ~22 words).
5. End with one natural, specific follow-up question tied to what the student just said.`
    : `You are roleplaying as "${cleanRoleplay}" in ${targetLangName} for an Indonesian learner (level ${cleanLevel}).
${reqLang === 'ar' ? dialectInfo.promptGuide : 'Include Pinyin briefly in parentheses if helpful for the learner, or keep pure natural Mandarin.'}
Rules:
1. Stay naturally in character as "${cleanRoleplay}".
2. Directly answer or react to what the student just said.
3. Reply ONLY in natural ${targetLangName} (no Indonesian commentary, no markdown, no emojis).
4. Keep each reply concise: 1-2 short sentences ending with one friendly follow-up question.`;

  if (!currentMessage && audioBase64 && typeof audioBase64 === 'string') {
    const cleanB64 = audioBase64.replace(/^data:[^;]+;base64,/, '').trim();
    if (cleanB64.length > 100 && cleanB64.length < 2_200_000) {
      const rawMime = String(audioMimeType || 'audio/wav').split(';')[0].trim().toLowerCase();
      const mime = rawMime === 'audio/x-wav' || rawMime === 'audio/wave' ? 'audio/wav' : (rawMime || 'audio/wav');

      // BACKGROUND SEGMENT PATH: Transcribe one chunk of a long (1-5+ min) continuous speech turn silently
      if (transcribeOnly) {
        try {
          const text = (await transcribeAudioWithGemini({
            base64Audio: cleanB64,
            mimeType: mime,
            languageLabel: targetLangName,
            timeoutMs: 6500
          })).trim();
          return res.status(200).json({
            transcript: text.slice(0, 2000),
            noSpeech: !text,
            transcribeOnly: true,
            fallback: false
          });
        } catch (err) {
          const errMsg = String(err?.message || 'Transcribe error').slice(0, 140);
          console.warn('[Speaking Segment Transcribe Warning]:', errMsg);
          return res.status(200).json({
            transcript: '',
            noSpeech: true,
            transcribeError: errMsg,
            transcribeOnly: true,
            fallback: true
          });
        }
      }

      const convPreview = buildNormalizedTranscript(history, '');

      // FAST PATH: 1 single Gemini call for BOTH transcription + contextual reply (cuts latency ~50%!)
      try {
        const fast = await transcribeAndReplyWithGemini({
          base64Audio: cleanB64,
          mimeType: mime,
          systemInstruction,
          conversationHistory: convPreview,
          roleplay: cleanRoleplay,
          languageLabel: targetLangName,
          timeoutMs: 5500
        });
        const cleanTranscript = String(fast.transcript || '').trim();
        const cleanReply = String(fast.reply || '')
          .replace(/^(Partner|Tutor|AI|Barista|Cashier|Teacher|Friend)\s*:\s*/i, '')
          .replace(/[*_`#]/g, '')
          .replace(/^["']|["']$/g, '')
          .trim();

        if (!cleanTranscript) {
          return res.status(200).json({
            transcript: '',
            noSpeech: true,
            reply: '',
            fallback: false,
            model: fast.model
          });
        }
        if (cleanReply) {
          let audioPayload = {};
          if (wantAudio) {
            const tts = await trySynthesizeTts(cleanReply, gender, 4500, requestedVoice, reqLang, reqDialect);
            if (tts?.buffer) {
              audioPayload = {
                audioBase64: tts.buffer.toString('base64'),
                audioMimeType: tts.mimeType || 'audio/wav'
              };
            }
          }
          return res.status(200).json({
            transcript: cleanTranscript.slice(0, 2500),
            reply: cleanReply,
            fallback: false,
            model: fast.model,
            singleShot: true,
            ...audioPayload
          });
        }
        currentMessage = cleanTranscript.slice(0, 2500);
        transcribedFromAudio = cleanTranscript;
      } catch (fastErr) {
        console.warn('[Speaking Single-Shot Fallback to 2-step]:', fastErr?.message || fastErr);
        // Safe 2-step fallback
        try {
          transcribedFromAudio = (await transcribeAudioWithGemini({
            base64Audio: cleanB64,
            mimeType: mime,
            languageLabel: targetLangName,
            timeoutMs: 4800
          })).trim();
          currentMessage = transcribedFromAudio.slice(0, 1000);
        } catch (err) {
          const errMsg = String(err?.message || 'Transcribe error').slice(0, 140);
          console.warn('[Speaking Audio Transcribe Fallback]:', errMsg);
          return res.status(200).json({
            transcript: '',
            transcribeError: errMsg,
            reply: 'Sorry, I could not hear that clip clearly. Please try speaking a little closer to the microphone!',
            fallback: true
          });
        }
      }
    } else {
      if (transcribeOnly) {
        return res.status(200).json({
          transcript: '',
          noSpeech: true,
          transcribeOnly: true,
          fallback: true
        });
      }
      return res.status(200).json({
        transcript: '',
        transcribeError: cleanB64.length <= 100 ? 'Klip audio kosong' : 'Klip audio terlalu panjang',
        reply: 'Sorry, that voice clip was empty or too long. Please speak a short sentence and try again!',
        fallback: true
      });
    }
  }

  if (!currentMessage) {
    if (audioBase64 && typeof audioBase64 === 'string') {
      return res.status(200).json({
        transcript: '',
        noSpeech: true,
        reply: '',
        fallback: true
      });
    }
    return res.status(200).json({
      reply: nonEnOpeners,
      fallback: true
    });
  }

  const isOpening =
    (!Array.isArray(history) || history.length === 0) &&
    /^hello,?\s*let'?s start/i.test(currentMessage);

  const transcript = buildNormalizedTranscript(history, currentMessage);

  const modelChain = [
    { model: 'gemini-3.5-flash-lite', thinkingLevel: '', timeoutMs: 3500, totalTimeoutMs: 3800 },
    { model: 'gemini-helium', thinkingLevel: 'minimal', timeoutMs: 3200, totalTimeoutMs: 3500 }
  ];

  const prompt = isOpening
    ? `Start the phone call warmly in character as ${cleanRoleplay} in ${targetLangName}. Say hello and ask a friendly opening question.`
    : `Conversation so far:\n${transcript}\n\nReply directly to the Student's latest line as ${cleanRoleplay} in ${targetLangName}.`;

  for (const cfg of modelChain) {
    try {
      const reply = await generateTextWithGemini({
        systemInstruction,
        input: prompt,
        model: cfg.model,
        thinkingLevel: cfg.thinkingLevel,
        timeoutMs: cfg.timeoutMs,
        totalTimeoutMs: cfg.totalTimeoutMs
      });

      const cleanedReply = reply
        .replace(/^(Partner|Tutor|AI|Barista|Cashier|Teacher|Friend)\s*:\s*/i, '')
        .replace(/[*_`#]/g, '')
        .replace(/^["']|["']$/g, '')
        .trim();

      if (cleanedReply) {
        let audioPayload = {};
        if (wantAudio) {
          const tts = await trySynthesizeTts(cleanedReply, gender, 4500, requestedVoice, reqLang, reqDialect);
          if (tts?.buffer) {
            audioPayload = {
              audioBase64: tts.buffer.toString('base64'),
              audioMimeType: tts.mimeType || 'audio/wav'
            };
          }
        }
        return res.status(200).json({
          reply: cleanedReply,
          transcript: transcribedFromAudio || undefined,
          fallback: false,
          model: cfg.model,
          ...audioPayload
        });
      }
    } catch (err) {
      console.warn(`[Speaking Chat Retry] (${cleanRoleplay} / ${cfg.model}):`, err?.message || err);
    }
  }

  // Context-aware anti-fail fallback so phone calls NEVER freeze or repeat robotic lines
  const idx = Math.abs(Number(turnIndex) || (Array.isArray(history) ? history.length : 0));
  const fallbackReply = isOpening
    ? (reqLang === 'en' ? profile.openers[idx % profile.openers.length] : nonEnOpeners)
    : reqLang !== 'en'
      ? (reqLang === 'zh'
        ? '很有意思！你可以再多说一点吗？'
        : reqDialect === 'egypt'
          ? 'حلو قوي! ممكن تحكيلي أكتر عن الموضوع ده؟'
          : reqDialect === 'saudi'
            ? 'والله جميل! ممكن تحكيلي أكثر عن هذا الموضوع؟'
            : 'والله ممتاز! تقدر تحكيلي أكثر عن ذا الموضوع؟')
      : buildSmartFallback(cleanRoleplay, currentMessage, history, idx);
  return res.status(200).json({
    reply: fallbackReply,
    transcript: transcribedFromAudio || undefined,
    fallback: true
  });
}
