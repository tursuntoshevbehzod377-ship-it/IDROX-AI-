export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      reply: 'POST so‘rovi kerak.'
    });
  }

  try {
    let body = req.body;

    if (typeof body === 'string') {
      body = JSON.parse(body);
    }

    const message = body?.message || body?.prompt;

    if (!message) {
      return res.status(400).json({
        reply: 'Xabar yozing.'
      });
    }

    const key =
      process.env.GEMINI_API_KEY ||
      process.env.GEMINI_KEY;

    if (!key) {
      return res.status(500).json({
        reply: 'Google API kaliti topilmadi.'
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: message }
              ]
            }
          ]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(200).json({
        reply: 'Google API xatosi: ' +
          (data?.error?.message || response.status)
      });
    }

    const answer = data?.candidates?.[0]?.content?.parts
      ?.map(part => part.text || '')
      .join('');

    if (!answer) {
      return res.status(200).json({
        reply: 'AI javob bera olmadi. Qayta urinib ko‘ring.'
      });
    }

    return res.status(200).json({
      reply: answer
    });

  } catch (error) {
    return res.status(500).json({
      reply: 'Server xatosi: ' + error.message
    });
  }
}
