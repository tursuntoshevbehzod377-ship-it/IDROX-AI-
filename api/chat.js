
export default async function handler(req, res) {
  // Faqat POST so'rovlariga ruxsat
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Faqat POST so'rovi qabul qilinadi"
    });
  }

  try {
    // Vercel API kaliti
    const API_KEY = process.env.GEMINI_API_KEY;

    if (!API_KEY) {
      return res.status(500).json({
        error: "GEMINI_API_KEY topilmadi. Vercel sozlamalarini tekshiring."
      });
    }

    const { messages } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Xabarlar topilmadi."
      });
    }

    // Gemini uchun suhbat tarixini tayyorlash
    const contents = messages
      .filter(m =>
        m &&
        typeof m.text === "string" &&
        ["user", "assistant"].includes(m.role)
      )
      .slice(-30)
      .map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.text.slice(0, 12000) }]
      }));

    if (!contents.length) {
      return res.status(400).json({
        error: "Yuborilgan xabar noto'g'ri."
      });
    }

    // Gemini API
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" +
      encodeURIComponent(API_KEY),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: `Sen IDROX AI nomli aqlli sun'iy intellekt yordamchisisan.
              Foydalanuvchi bilan doimo o'zbek tilida samimiy gaplash.
              Savollarga aniq, tushunarli va foydali javob ber.
              Dasturlash, texnologiya, ta'lim, ijod va boshqa mavzularda yordam ber.
              Foydalanuvchining oldingi xabarlarini hisobga ol.
              O'zingni IDROX AI deb tanishtir.`
            }]
          },
          contents,
          generationConfig: {
            temperature: 0.8,
            maxOutputTokens: 4096,
            topP: 0.95
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API xatosi:", data);

      return res.status(response.status).json({
        error:
          data.error?.message ||
          "Gemini xizmatida xatolik yuz berdi."
      });
    }

    const answer = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      return res.status(502).json({
        error: "AI javob qaytarmadi. Qayta urinib ko'ring."
      });
    }

    return res.status(200).json({
      success: true,
      text: answer
    });

  } catch (error) {
    console.error("IDROX AI server xatosi:", error);

    return res.status(500).json({
      error: "Server xatosi: " + error.message
    });
  }
        }
