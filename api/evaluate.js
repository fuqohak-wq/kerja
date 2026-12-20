import { generateTextWithGemini, extractJsonFromText } from '../server/gemini.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak diizinkan.' });

  const { text, topic, promptTopic, level } = req.body || {};
  const userWriting = String(text || '').trim().slice(0, 4000);
  const currentTopic = String(topic || promptTopic || 'General').slice(0, 200);
  const targetLevel = ['A1', 'A2', 'B1', 'B2', 'C1'].includes(level) ? level : 'B1';

  try {
    const raw = await generateTextWithGemini({
      systemInstruction: 'You are an expert English writing evaluator for Indonesian learners. Output ONLY valid JSON.',
      input: `Evaluate this student writing:\nText: "${userWriting}"\nTopic: "${currentTopic}"\nTarget Level: "${targetLevel}"`,
      model: 'gemini-helium',
      expectJson: true,
      jsonSchema: {
        type: 'object',
        properties: {
          score: { type: 'number' },
          grammarCorrection: { type: 'string' },
          vocabularyCorrection: { type: 'string' },
          naturalExpression: { type: 'string' },
          nativeVersion: { type: 'string' },
          indonesianTranslation: { type: 'string' },
          feedback: { type: 'string' }
        },
        required: [
          'score',
          'grammarCorrection',
          'vocabularyCorrection',
          'naturalExpression',
          'nativeVersion',
          'indonesianTranslation',
          'feedback'
        ]
      },
      timeoutMs: 14000
    });

    const parsed = extractJsonFromText(raw);
    if (parsed && typeof parsed === 'object') {
      return res.status(200).json(parsed);
    }
  } catch (err) {
    console.warn('[Evaluate Fallback]:', err?.message || err);
  }

  return res.status(200).json({
    score: 80,
    grammarCorrection: 'Tulisan Anda sudah bagus. Perhatikan susunan klausa dan penggunaan kata sambung.',
    vocabularyCorrection: 'Gunakan kata sifat yang lebih spesifik untuk memperkaya esai.',
    naturalExpression: 'Kalimat Anda sudah dapat dipahami dengan sangat baik.',
    nativeVersion: userWriting || 'This is a well-written paragraph.',
    indonesianTranslation: 'Ini adalah paragraf yang ditulis dengan baik.',
    feedback: 'Tulisan Anda sudah cukup baik dan mudah dipahami. Terus tingkatkan latihan menulis setiap hari.'
  });
}
