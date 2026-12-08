// api/chat.js - IDROX AI + Gemini - frontend bilan 100% mos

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
  if (contents[0].role !== 'user') contents.shift();

  const KEY = process.env.GEMINI_API_KEY;

  let modelNomlari = [];
  try {
    const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${KEY}`);
    const listData = await listRes.json();
    if (listData.models) {
      modelNomlari = listData.models
        .filter(m => m.name.includes('gemini') && m.supportedGenerationMethods && m.supportedGenerationMethods.includes('generateContent'))
        .map(m => m.name.replace('models/', ''));
      modelNomlari.sort((a, b) => {
        const aFlash = a.includes('flash') ? 0 : 1;
        const bFlash = b.includes('flash') ? 0 : 1;
        return aFlash - bFlash;
      });
    }
  } catch (e) {}

  if (modelNomlari.length === 0) {
    modelNomlari = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
  }

  let oxirgiXato = 'Model topilmadi';

  for (const model of modelNomlari) {
    for (const version of ['v1beta', 'v1']) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/${version}/models/${model}:generateContent?key=${KEY}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              system_instruction: {
                parts: [{ text: "Sen IDROX AI san. O'zbek tilida, qisqa va tushunarli javob berasan." }]
              },
              contents: contents,
              generationConfig: { temperature: 0.7, maxOutputTokens: 1000 }
            })
          }
        );

        const data = await response.json();

        if (!response.ok) {
          oxirgiXato = model + ' (' + version + '): ' + (data.error?.message || 'xato');
          continue;
        }

        const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

        if (!reply) {
          oxirgiXato = model + ': Gemini bo‘sh javob qaytardi';
          continue;
        }

        // Frontend qaysi shaklni qidirsa ham topadi - hammasini beramiz
        return res.status(200).json({
          reply: reply,
          text: reply,
          answer: reply,
          content: reply,
          message: reply,
          choices: [{ message: { role: 'assistant', content: reply } }]
        });

      } catch (e) {
        oxirgiXato = model + ': ' + e.message;
        continue;
      }
    }
  }

  return res.status(503).json({ error: oxirgiXato });
}
