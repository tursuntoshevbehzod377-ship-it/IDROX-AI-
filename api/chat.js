// api/chat.js - IDROX AI + OpenRouter BEPUL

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

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 50000);

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'HTTP-Referer': 'https://idro-ai.vercel.app',
        'X-Title': 'IDROX AI'
      },
      body: JSON.stringify({
        model: 'meta-llama/llama-3.1-8b-instruct:free',
        messages: [
          { role: 'system', content: "Sen IDROX AI san. O'zbek tilida, qisqa va tushunarli javob berasan." },
          ...messages
        ],
        temperature: 0.7,
        max_tokens: 1000,
        stream: false
      }),
      signal: controller.signal
    });

    clearTimeout(timeout);

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || 'OpenRouter xatosi'
      });
    }

    const reply = data.choices?.[0]?.message?.content || 'Javob kelmadi';

    return res.status(200).json({ reply });

  } catch (error) {
    clearTimeout(timeout);

    if (error.name === 'AbortError') {
      return res.status(504).json({
        error: 'AI javobi kechikdi, iltimos qayta urinib ko‘ring'
      });
    }

    return res.status(500).json({ error: error.message });
  }
}
