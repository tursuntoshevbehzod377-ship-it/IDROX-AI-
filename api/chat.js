export default async function handler(req, res) {
  try {
    const body = req.body || {};
    const message = body.message || 'Salom';
    const key = process.env.GEMINI_KEY;
    if (!key) {
      return res.status(200).json({ reply: 'Kalit topilmadi' });
    }
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + key, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: message }] }]
      })
    });
    const data = await r.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'Javob olinmadi: ' + JSON.stringify(data).slice(0, 200);
    return res.status(200).json({ reply: text });
  } catch (e) {
    return res.status(200).json({ reply: 'Xato: ' + e.message });
  }
}
