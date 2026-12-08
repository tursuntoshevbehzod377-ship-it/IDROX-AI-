// api/chat.js - IDROX AI + Gemini BEPUL - tozalangan versiya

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

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: 'GEMINI_API_KEY Vercel da qo‘yilmagan' });
  }

  // Xabar ichidan faqat matnni olish
  function matnniOl(m) {
    if (!m) return '';
    if (typeof m.content === 'string') return m.content;
    if (typeof m.text === 'string') return m.text;
    if (Array.isArray(m.content)) {
      return m.content.map(p => {
        if (typeof p === 'string') return p;
        if (p && typeof p.text === 'string') return p.text;
        if (p && typeof p.content === 'string') return p.content;
        return '';
      }).join(' ');
    }
    if (typeof m.content === 'object' && m.content) {
      if (typeof m.content.text === 'string') return m.content.text;
      return '';
    }
    return '';
  }

  // Gemini uchun tozalash: bo'shlarni olib tashlash, ketma-ket bir xil rollarni birlashtirish
  const contents = [];
  for (const m of messages.slice(-10)) {
    const text = matnniOl(m).trim();
    if (!text) continue;
    if (m.role === 'system') continue;

    const role = m.role === 'assistant' ? 'model' : 'user';
    const last = contents[contents.length - 1];

    if (last && last.role === role) {
      last.parts[0].text += '\n' + text;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }

  if (contents.length === 0) {
    return res.status(400).json({ error: 'Bo‘sh xabar' });
  }

  // Birinchi xabar user bo'lishi shart
  if (contents[0].role !== 'user') {
    contents.shift();
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: "Sen IDROX AI san. O'zbek tilida, qisqa va tushunarli javob berasan." }]
          },
          contents: contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 1000
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || 'Gemini xatosi'
      });
    }

    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || 'Javob kelmadi';
    return res.status(200).json({ reply });

  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
