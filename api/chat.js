export default async function handler(req, res) {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  try {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    const message = (body && body.message) || 'Salom';
    const key = process.env.GEMINI_KEY;
    if (!key) return res.status(200).json({ reply: 'Kalit topilmadi' });

    const tries = [
      ['v1', 'gemini-2.5-flash'],
      ['v1beta', 'gemini-2.5-flash-lite'],
      ['v1', 'gemini-2.0-flash'],
      ['v1beta', 'gemini-2.5-flash']
    ];
    for (const [ver, m] of tries) {
      try {
        const r = await fetch('https://generativelanguage.googleapis.com/' + ver + '/models/' + m + ':generateContent?key=' + key, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: message }] }] })
        });
        const data = await r.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return res.status(200).json({ reply: text });
        if (data?.error?.code === 503 || data?.error?.code === 429) { await sleep(2000); continue; }
      } catch (e) { await sleep(1000); }
    }
    return res.status(200).json({ reply: 'Hozir Google band. Iltimos 5 daqiqa kutib yana yozing 🙏' });
  } catch (e) {
    return res.status(200).json({ reply: 'Server xatosi: ' + e.message });
  }
}
