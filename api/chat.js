// api/chat.js - IDROX AI + Gemini - TEZ, bitta model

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

  const contents = [];
  for (const m of messages.slice(-6)) {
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
  if (contents[0].role !== 'user') contents.shift();

  const KEY = process.env.GEMINI_API_KEY;

  // Faqat 2 ta urinish - ko'p urinish = qotib qolish
  const urinishlar = [
    { model: 'gemini-2.5-flash', version: 'v1beta' },
    { model: 'gemini-2.0-flash', version: 'v1beta' }
  ];

  for (const u of urinishlar) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(
        `https://generativelanguage.googleapis.com/${u.version}/models/${u.model}:generateContent?key=${KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            system_instruction: {
              parts: [{ text: "Sen IDROX AI san. O'zbek tilida, qisqa va tushunarli javob berasan." }]
            },
            contents: contents,
            generationConfig: { temperature: 0.7, maxOutputTokens: 800 }
          })
        }
      );

      clearTimeout(timer);
      const data = await response.json();

      if (!response.ok) {
        continue;
      }

      const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!reply) continue;

      return res.status(200).json({
        reply: reply,
        text: reply,
        answer: reply,
        content: reply,
        message: reply,
        choices: [{ message: { role: 'assistant', content: reply } }]
      });

    } catch (e) {
      continue;
    }
  }

  return res.status(503).json({ error: 'Gemini hozir javob bermadi, qayta urinib ko‘ring' });
}
