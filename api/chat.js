export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Faqat POST so‘rov ruxsat etilgan' });

  try {
    const key = process.env.OPENROUTER_API_KEY;
    if (!key) {
      return res.status(500).json({ error: 'OPENROUTER_API_KEY sozlanmagan' });
    }

    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }
    body = body || {};

    let userText = '';
    if (typeof body.message === 'string') userText = body.message;
    else if (typeof body.prompt === 'string') userText = body.prompt;
    else if (typeof body.text === 'string') userText = body.text;
    else if (typeof body.question === 'string') userText = body.question;
    else if (Array.isArray(body.messages) && body.messages.length) {
      const last = body.messages[body.messages.length - 1];
      if (typeof last === 'string') userText = last;
      else if (last) userText = last.content || last.text || last.message || '';
    }

    userText = String(userText || '').trim();
    if (!userText) {
      return res.status(400).json({ error: 'Bo‘sh xabar keldi' });
    }

    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${key}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://idrox-ai.vercel.app',
        'X-Title': 'Idrox AI'
      },
      body: JSON.stringify({
        model: 'openai/gpt-oss-120b:free',
        messages: [
          { role: 'system', content: 'Sen Idrox AI san. O‘zbekchada qisqa va aniq javob ber.' },
          { role: 'user', content: userText }
        ],
        max_tokens: 1000
      })
    });

    const data = await r.json().catch(() => ({}));

    if (!r.ok) {
      return res.status(r.status).json({
        error: `OpenRouter xato (${r.status}): ${data?.error?.message || 'Noma’lum xato'}`
      });
    }

    const reply = data?.choices?.[0]?.message?.content?.trim() || '';
    if (!reply) {
      return res.status(502).json({ error: 'OpenRouter bo‘sh javob qaytardi' });
    }

    return res.status(200).json({ reply });
  } catch (e) {
    return res.status(500).json({ error: `Server xato: ${e.message}` });
  }
}
