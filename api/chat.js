export default async function handler(req, res) {
  try {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    const message = (body && body.message) || 'Salom';
    const key = process.env.GEMINI_KEY;
    if (!key) return res.status(200).json({ reply: 'Kalit topilmadi: Vercel da GEMINI_KEY yoq' });

    const models = ['gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];
    let lastErr = '';
    for (const m of models) {
      try {
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent?key=' + key, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: message }] }] })
        });
        const data = await r.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return res.status(200).json({ reply: text });
        lastErr = data?.error?.message || JSON.stringify(data).slice(0, 200);
      } catch (e) { lastErr = e.message; }
    }
    return res.status(200).json({ reply: 'Google javob bermadi: ' + lastErr });
  } catch (e) {
    return res.status(200).json({ reply: 'Server xatosi: ' + e.message });
  }
}
