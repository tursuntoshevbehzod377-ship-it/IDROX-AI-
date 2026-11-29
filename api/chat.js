export default async function handler(req, res) {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  try {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    const message = (body && body.message) || 'Salom';
    const key = process.env.GEMINI_KEY;
    if (!key) return res.status(200).json({ reply: 'Kalit topilmadi: Vercel da GEMINI_KEY yoq' });

    const models = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-3.8-flash'];
    for (const m of models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent?key=' + key, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: message }] }] })
          });
          const data = await r.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) return res.status(200).json({ reply: text });
          // 503 band bo'lsa - 2 soniya kutib yana urinamiz
          if (data?.error?.status === 'UNAVAILABLE' || data?.error?.code === 503) {
            await sleep(2000);
            continue;
          }
          // Bu model ishlamasa - keyingi modelga o'tamiz
          break;
        } catch (e) { await sleep(1000); }
      }
    }
    return res.status(200).json({ reply: 'Hozir Google band. Iltimos 1 daqiqa kutib yana yozing 🙏' });
  } catch (e) {
    return res.status(200).json({ reply: 'Server xatosi: ' + e.message });
  }
}
