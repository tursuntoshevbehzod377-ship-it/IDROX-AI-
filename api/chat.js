// api/chat.js - IDROX AI uchun to'liq kod

export default async function handler(req, res) {
  // Faqat POST ga ruxsat
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Faqat POST ishlaydi' });
  }

  // CORS - hamma joydan kirishga ruxsat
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

  // API kalit tekshirish
  if (!process.env.OPENAI_API_KEY) {
    return res.status(500).json({ error: 'OPENAI_API_KEY Vercel da qo‘yilmagan' });
  }

  const controller = new AbortController();
  // 50 soniya kutadi, oldingi 10 soniya juda kam edi
  const timeout = setTimeout(() => controller.abort(), 50000);

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: messages,
        temperature: 0.7,
        max_tokens: 1000,
        stream: false
      }),
      signal: controller.signal
    });

    clearTimeout(timeout);

    const data = await response.json();

    // OpenAI xato qaytarsa
    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || 'OpenAI xatosi'
      });
    }

    const reply = data.choices?.[0]?.message?.content || 'Javob kelmadi';

    return res.status(200).json({ reply });

  } catch (error) {
    clearTimeout(timeout);

    // Timeout bo'lsa - endi 500 emas, tushunarli xabar qaytadi
    if (error.name === 'AbortError') {
      return res.status(504).json({
        error: 'AI javobi kechikdi, iltimos qayta urinib ko‘ring'
      });
    }

    return res.status(500).json({ error: error.message });
  }
}
