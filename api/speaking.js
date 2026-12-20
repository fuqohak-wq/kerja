import { generateTextWithGemini, extractJsonFromText } from '../server/gemini.js';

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
  return turns.slice(-14).map((t) => `${t.role}: ${t.text}`).join('\n');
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

  const { message, history, roleplay, level, isFinalReport, turnIndex } = req.body || {};
  const cleanRoleplay = String(roleplay || 'Guru Bahasa Inggris').trim().slice(0, 80);
  const cleanLevel = ['A1', 'A2', 'B1', 'B2', 'C1'].includes(level) ? level : 'B1';
  const profile = getRoleProfile(cleanRoleplay);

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
          'You are a kind, accurate English speaking coach evaluating an Indonesian learner. Output ONLY valid JSON.',
        input: `Evaluate this ${cleanRoleplay} roleplay conversation (Target CEFR: ${cleanLevel}):\n\n${transcript}\n\nProvide JSON matching the schema with explanations in Indonesian.`,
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
        thinkingLevel: 'low',
        timeoutMs: 16000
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
  // 2. DIALOG INTERAKTIF ANTI-ERROR
  // ==========================================
  const currentMessage = String(message || '').trim().slice(0, 1000);
  if (!currentMessage) {
    return res.status(200).json({
      reply: profile.openers[0],
      fallback: true
    });
  }

  const isOpening =
    (!Array.isArray(history) || history.length === 0) &&
    /^hello,?\s*let'?s start/i.test(currentMessage);

  const transcript = buildNormalizedTranscript(history, currentMessage);
  const systemInstruction = `You are roleplaying as ${profile.persona}.
Student CEFR level: ${cleanLevel}.
Rules:
1. Stay warmly in character as "${cleanRoleplay}" the entire time.
2. Reply ONLY in natural, clear English (no Indonesian, no markdown formatting, no asterisks, no emojis).
3. Keep each reply short and phone-call friendly: 1-2 short sentences.
4. Always end with a simple, natural follow-up question so the conversation keeps flowing.
5. Do not output speaker labels like "Partner:" or "Tutor:".`;

  try {
    const prompt = isOpening
      ? `Start the phone call warmly in character as ${cleanRoleplay}. Say hello and ask a friendly opening question.`
      : `Here is the conversation so far:\n${transcript}\n\nRespond naturally as ${cleanRoleplay} to the Student's latest line.`;

    const reply = await generateTextWithGemini({
      systemInstruction,
      input: prompt,
      model: 'gemini-helium',
      thinkingLevel: 'minimal',
      timeoutMs: 12000
    });

    const cleanedReply = reply
      .replace(/^(Partner|Tutor|AI|Barista|Cashier|Teacher|Friend)\s*:\s*/i, '')
      .replace(/[*_`#]/g, '')
      .replace(/^["']|["']$/g, '')
      .trim();

    if (cleanedReply) {
      return res.status(200).json({ reply: cleanedReply, fallback: false });
    }
  } catch (err) {
    console.warn(`[Speaking Chat Fallback] (${cleanRoleplay}):`, err?.message || err);
  }

  // Graceful anti-error fallback so phone calls NEVER crash or freeze
  const idx = Math.abs(Number(turnIndex) || (Array.isArray(history) ? history.length : 0));
  const fallbackPool = isOpening ? profile.openers : profile.fallbacks;
  return res.status(200).json({
    reply: fallbackPool[idx % fallbackPool.length],
    fallback: true
  });
}
