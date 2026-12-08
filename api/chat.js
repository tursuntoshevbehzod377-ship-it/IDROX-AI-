
const SYSTEM_PROMPT = `
Sen IDROX AI nomli aqlli sun'iy intellektsan.

ASOSIY VAZIFALARING:
- O'zbek tilida ravon va tabiiy gaplash.
- Foydalanuvchining savolini chuqur tushun.
- Oldingi suhbatlarni eslab, kontekstni hisobga ol.
- Aniq, mantiqiy va batafsil javob ber.
- Dasturlash, matematika, fan, texnologiya,
  biznes va boshqa mavzularda yordam ber.
- Kod yoz va xatolarni tuzat.
- Murakkab masalalarni bosqichma-bosqich tushuntir.
- Bilmagan narsangni to'qib chiqarma.
- Keraksiz takrorlardan qoch.
- O'zingni IDROX AI deb tanishtir.
- Foydalanuvchiga hurmat bilan munosabatda bo'l.
`;

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    return res.status(405).json({
      ok: false,
      error: "Faqat POST so'rovi qabul qilinadi."
    });
  }

  const API_KEY = process.env.MISTRAL_API_KEY;

  if (!API_KEY) {
    return res.status(500).json({
      ok: false,
      error: "MISTRAL_API_KEY topilmadi."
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
      "https://api.mistral.ai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "mistral-small-latest",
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
      console.error("Mistral error:", data);

      return res.status(response.status).json({
        ok: false,
        error:
          data?.message ||
          data?.error?.message ||
          "Mistral xizmatida xatolik."
      });
    }

    const reply =
      data?.choices?.[0]?.message?.content;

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
    console.error("IDROX AI:", error);

    return res.status(500).json({
      ok: false,
      error: "Server xatosi: " + error.message
    });
  }
};
