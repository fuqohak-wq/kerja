import { generateTextWithGemini, extractJsonFromText } from '../server/gemini.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak diizinkan.' });

  const { action, type, currentMaterial } = req.body || {};

  try {
    if (action === 'get-quizzes') {
      const raw = await generateTextWithGemini({
        systemInstruction: 'Generate EXACTLY 5 multiple choice English quiz questions strictly in JSON.',
        input: `Based on this learning material: ${JSON.stringify(currentMaterial || {})}, generate 5 multiple choice quiz questions with Indonesian explanations.`,
        model: 'gemini-helium',
        expectJson: true,
        jsonSchema: {
          type: 'object',
          properties: {
            quizzes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  answer: { type: 'string' },
                  explanation: { type: 'string' }
                },
                required: ['question', 'options', 'answer', 'explanation']
              }
            }
          },
          required: ['quizzes']
        },
        timeoutMs: 14000
      });
      const parsed = extractJsonFromText(raw);
      if (parsed?.quizzes?.length) return res.status(200).json(parsed);
    } else if (type === 'vocab') {
      const raw = await generateTextWithGemini({
        systemInstruction: 'Generate 5 daily English vocabulary items for Indonesian learners strictly in JSON array format.',
        input: 'Create 5 useful daily English vocabulary items with theme, word, Indonesian meaning, and example sentence.',
        model: 'gemini-helium',
        expectJson: true,
        jsonSchema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              theme: { type: 'string' },
              word: { type: 'string' },
              meaning: { type: 'string' },
              example: { type: 'string' }
            },
            required: ['theme', 'word', 'meaning', 'example']
          }
        },
        timeoutMs: 14000
      });
      const parsed = extractJsonFromText(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return res.status(200).json(parsed);
    } else {
      const raw = await generateTextWithGemini({
        systemInstruction: 'Generate 5 essential English grammar topics for Indonesian learners strictly in JSON array format.',
        input: 'Create 5 essential English grammar topics with Indonesian explanation and formula.',
        model: 'gemini-helium',
        expectJson: true,
        jsonSchema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              topic: { type: 'string' },
              explanation: { type: 'string' },
              formula: { type: 'string' }
            },
            required: ['topic', 'explanation', 'formula']
          }
        },
        timeoutMs: 14000
      });
      const parsed = extractJsonFromText(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return res.status(200).json(parsed);
    }
  } catch (err) {
    console.warn('[Daily Fallback]:', err?.message || err);
  }

  if (action === 'get-quizzes') {
    return res.status(200).json({
      quizzes: [
        {
          question: 'Choose the best meaning of "Consistent":',
          options: ['Konsisten', 'Terlambat', 'Acak', 'Lelah'],
          answer: 'Konsisten',
          explanation: '"Consistent" berarti konsisten dan terus berlanjut secara teratur.'
        }
      ]
    });
  }
  if (type === 'vocab') {
    return res.status(200).json([
      { theme: 'Daily Habit', word: 'Consistent', meaning: 'Konsisten', example: 'Stay consistent every day.' },
      { theme: 'Daily Habit', word: 'Improve', meaning: 'Meningkatkan', example: 'Practice helps you improve faster.' }
    ]);
  }
  return res.status(200).json([
    { topic: 'Present Simple', explanation: 'Menyatakan kebiasaan sehari-hari.', formula: 'Subject + V1(s/es)' }
  ]);
}
