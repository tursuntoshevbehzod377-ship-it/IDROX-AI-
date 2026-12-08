// api/chat.js - IDROX AI + OpenRouter BEPUL - avtomatik zaxira model bilan

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Faqat POST ishlaydi' });
  }

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { messages } = req.body || {};

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages topilmadi' });
  }

  if (!process.env.OPENROUTER_API_KEY) {
    return res.status(500).json({ error: 'OPENROUTER_API_KEY Vercel da qo‘yilmagan' });
  }

  // BEPUL modellar ro'yxati - bittasi ishlamasa keyingisi urinadi
  const models = [
    'deepseek/deepseek-chat-v3-0324:free',
    'qwen/qwen3-235b-a22b:free',
    'google/gemma-3-27b-it:free',
    'meta-llama/llama-3.3-70b-instruct:free'
  ];

  for (const model of models) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 40000);

      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
          'HTTP-Referer': 'https://idro-ai.vercel.app',
          'X-Title': 'IDROX AI'
        },
        body: JSON.stringify({
          model: model,
          messages: [
            { role: 'system', content: "Sen IDROX AI san. O'zbek tilida, qisqa va tushunarli javob berasan." },
            ...messages
          ],
          temperature: 0.7,
          max_tokens: 1000
        }),
        signal: controller.signal
      });

      clearTimeout(timeout);
      const data = await response.json();

      // Agar bu model bepul emas yoki band bo'lsa - keyingi modelga o't
      if (!response.ok) {
        console.log(model + ' ishlamadi, keyingisi...');
        continue;
      }

      const reply = data.choices?.[0]?.message?.content || 'Javob kelmadi';
      return res.status(200).json({ reply });

    } catch (e) {
      // Timeout bo'lsa ham keyingi modelga o't
      continue;
    }
  }

  // Hamma model ishlamasa
  return res.status(503).json({ error: 'Hozir bepul modellar band, 1 daqiqadan keyin qayta urinib ko‘ring' });
}
