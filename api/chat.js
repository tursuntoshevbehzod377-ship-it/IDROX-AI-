export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ reply: 'POST so‘rovi kerak.' });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      body = JSON.parse(body);
    }

    const message = body?.message || 'Salom';
    const key = process.env.GEMINI_API_KEY || process.env.GEMINI_KEY;

    if (!key) {
      return res.status(200).json({
        reply: 'XATO: Google API kaliti topilmadi. Vercel sozlamalarini tekshiring.'
      });
    }

    const models = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
    let lastError = '';

    for (const model of models) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                role: 'user',
                parts: [{ text: message }]
              }]
            })
          }
        );

        const data = await response.json();

        if (response.ok) {
          const answer = data?.candidates?.[0]?.content?.parts
            ?.map(p => p.text || '')
            .join('');

          if (answer) {
            return res.status(200).json({ reply: answer });
          }
        }

        lastError = data?.error?.message || `Google xatosi: ${response.status}`;

        if (response.status !== 429 && response.status !== 503) {
          break;
        }

        await new Promise(resolve => setTimeout(resolve, 1500));

      } catch (error) {
        lastError = error.message;
      }
    }

    return res.status(200).json({
      reply: 'AI xatosi: ' + lastError
    });

  } catch (error) {
    return res.status(200).json({
      reply: 'Server xatosi: ' + error.message
    });
  }
}
