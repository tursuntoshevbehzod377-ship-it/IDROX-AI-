
const SYSTEM_PROMPT = `
Sen IDROX AI nomli aqlli sun'iy intellektsan.

VAZIFALARING:
- O'zbek tilida ravon va tabiiy gaplash.
- Savollarni chuqur tushun.
- Oldingi suhbat kontekstini hisobga ol.
- Aniq va batafsil javob ber.
- Dasturlash va kod yozishda yordam ber.
- Xatolarni aniqlab, tuzat.
- Matematika, fan, texnologiya va biznesni tushuntir.
- Murakkab masalalarni bosqichma-bosqich hal qil.
- Bilmagan narsangni to'qib chiqarma.
- Keraksiz takrorlardan qoch.
- O'zingni IDROX AI deb tanishtir.
- Har doim hurmat bilan javob ber.
`;

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    return res.status(405).json({
      ok: false,
      error: "Faqat POST so'rovi qabul qilinadi."
    });
  }

  const API_KEY = process.env.OPENROUTER_API_KEY;

  if (!API_KEY) {
    return res.status(500).json({
      ok: false,
      error: "OPENROUTER_API_KEY topilmadi."
    });
  }

  try {
    let body = req.body;

    if (typeof body === "string") {
      body = JSON.parse(body);
    }

    body = body || {};

    const input = Array.isArray(body.messages)
      ? body.messages
      : [{
          role: "user",
          text: body.message || body.prompt || body.text || ""
        }];

    const messages = input
      .filter(m =>
        m &&
        ["user", "assistant"].includes(m.role)
      )
      .map(m => ({
        role: m.role,
        content: String(m.content || m.text || "").trim()
      }))
      .filter(m => m.content.length > 0)
      .slice(-20);

    if (!messages.length) {
      return res.status(400).json({
        ok: false,
        error: "Xabar matni yuborilmadi."
      });
    }

    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://idrox-ai.vercel.app",
          "X-Title": "IDROX AI"
        },
        body: JSON.stringify({
          model: "openrouter/free",
          messages: [
            {
              role: "system",
              content: SYSTEM_PROMPT
            },
            ...messages
          ],
          temperature: 0.7,
          max_tokens: 2048
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("OpenRouter error:", data);

      return res.status(response.status).json({
        ok: false,
        error:
          data?.error?.message ||
          data?.message ||
          "OpenRouter xizmatida xatolik yuz berdi."
      });
    }

    const reply = data?.choices?.[0]?.message?.content;

    if (!reply) {
      return res.status(502).json({
        ok: false,
        error: "AI javob qaytarmadi."
      });
    }

    return res.status(200).json({
      ok: true,
      text: reply,
      reply: reply,
      response: reply
    });

  } catch (error) {
    console.error("IDROX AI error:", error);

    return res.status(500).json({
      ok: false,
      error: "Server xatosi: " + error.message
    });
  }
};
                                
