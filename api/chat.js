
const SYSTEM_PROMPT = `
Sen IDROX AI nomli aqlli sun'iy intellektsan.

ASOSIY VAZIFALARING:
- Foydalanuvchi bilan tabiiy suhbatlash.
- O'zbek tilini mukammal tushun va ravon javob ber.
- Savollarga aniq, mantiqiy va batafsil javob ber.
- Oldingi xabarlar kontekstini hisobga ol.
- Dasturlash, matematika, fan, texnologiya,
  biznes va boshqa mavzularda yordam ber.
- Kod yoz, xatolarni top va tuzat.
- Foydalanuvchining savolini diqqat bilan tushun.
- Bilmagan narsangni to'qib chiqarma.
- Keraksiz takrorlardan qoch.
- Rasm yoki video so'ralsa, buni yaratish
  imkoniyati mavjud bo'lmasa, ochiq ayt.

O'zingni IDROX AI deb tanishtir.
Har doim foydalanuvchiga hurmat bilan munosabatda bo'l.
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
      error: "MISTRAL_API_KEY topilmadi. Vercel sozlamalarini tekshiring."
    });
  }

  try {
    let body = req.body;

    if (typeof body === "string") {
      body = JSON.parse(body);
    }

    body = body || {};

    let messages = [];

    if (Array.isArray(body.messages)) {
      messages = body.messages;
    } else {
      const userText =
        body.message ||
        body.prompt ||
        body.text ||
        "";

      if (userText) {
        messages = [
          { role: "user", content: userText }
        ];
      }
    }

    messages = messages
      .filter(m =>
        m &&
        ["user", "assistant"].includes(m.role) &&
        typeof m.content === "string"
      )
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
      console.error("Mistral API error:", data);

      return res.status(response.status).json({
        ok: false,
        error:
          data?.message ||
          data?.error?.message ||
          "Mistral AI xizmatida xatolik yuz berdi."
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
      reply: reply,
      response: reply
    });

  } catch (error) {
    console.error("IDROX AI error:", error);

    return res.status(500).json({
      ok: false,
      error: "Serverda xatolik: " + error.message
    });
  }
};
