// api/chat.js - IDROX AI + Google Search (tuzatilgan versiya)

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

  try {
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
        return m.content
          .map((p) => {
            if (typeof p === 'string') return p;
            if (p && typeof p.text === 'string') return p.text;
            if (p && typeof p.content === 'string') return p.content;
            return '';
          })
          .join(' ');
      }
      return '';
    }

    const contents = [];
    for (const m of messages.slice(-4)) {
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

    const bugungiSana = new Date().toLocaleDateString('uz-UZ', {
      timeZone: 'Asia/Tashkent',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'long'
    });

    const KEY = process.env.GEMINI_API_KEY;
    const modellar = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'];

    let oxirgiXato = 'Server band';

    for (const model of modellar) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);

      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${KEY}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              system_instruction: {
                parts: [
                  {
                    text: `Sen IDROX AI san. O'zbek tilida, aniq va tushunarli javob berasan. Bugungi sana (Toshkent vaqti bilan): ${bugungiSana}. Kerak bo'lsa internetdan qidirib yangi ma'lumotlardan foydalan va javob oxirida manbalarni qisqa yoz. Matnda ** kabi yulduzchalarni ishlatma.`
                  }
                ]
              },
              tools: [{ google_search: {} }],
              contents,
              generationConfig: {
                temperature: 0.4,
                maxOutputTokens: 700
              }
            })
          }
        );

        clearTimeout(timer);
        const rawText = await response.text();
        let data = {};
        try {
          data = JSON.parse(rawText);
        } catch {
          oxirgiXato = `Noto‘g‘ri JSON (${model})`;
          continue;
        }

        if (!response.ok) {
          oxirgiXato = data?.error?.message || `HTTP ${response.status}`;
          continue;
        }

        let reply =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => (typeof p?.text === 'string' ? p.text : ''))
            .join('')
            .trim() || '';

        if (!reply) continue;

        const chunks = data?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const manbalar = [];
        for (const c of chunks) {
          const uri = c?.web?.uri;
          const title = c?.web?.title || uri;
          if (uri && !manbalar.some((x) => x.uri === uri)) {
            manbalar.push({ title, uri });
          }
        }

        if (manbalar.length > 0) {
          const royxat = manbalar
            .slice(0, 3)
            .map((m, i) => `${i + 1}. ${m.title} (${m.uri})`)
            .join('\n');
          reply += `\n\nManbalar:\n${royxat}`;
        }

        return res.status(200).json({
          reply,
          text: reply,
          answer: reply,
          content: reply,
          message: reply,
          choices: [{ message: { role: 'assistant', content: reply } }]
        });
      } catch (e) {
        clearTimeout(timer);
        oxirgiXato = e?.name === 'AbortError' ? 'Vaqt tugadi' : e?.message || 'Tarmoq xatosi';
        continue;
      }
    }

    return res.status(503).json({
      error: `Server hozir band, qayta urinib ko‘ring (${oxirgiXato})`
    });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || 'Ichki server xatosi'
    });
  }
}
