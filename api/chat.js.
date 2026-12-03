
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Faqat POST so'rovi qabul qilinadi"
    });
  }

  const key = process.env.GEMINI_API_KEY;

  if (!key) {
    return res.status(500).json({
      error: "Gemini API kaliti sozlanmagan"
    });
  }

  try {
    const messages = req.body?.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Xabarlar ro'yxati bo'sh"
      });
    }

    const contents = messages.slice(-16).map((m) => {
      if (!["user", "assistant"].includes(m.role) ||
          typeof m.text !== "string") {
        throw new Error("Xabar formati noto'g'ri");
      }

      return {
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.text.slice(0, 12000) }]
      };
    });

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" +
        encodeURIComponent(key),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "Sen IDROX AI yordamchisisan. O'zbek tilida sodda, aniq va foydali javob ber."
            }]
          },
          contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status >= 400 &&
        response.status < 600 ? response.status : 500).json({
        error: data.error?.message || "Gemini xatosi"
      });
    }

    const answer = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("")
      .trim();

    if (!answer) {
      return res.status(502).json({
        error: "AI javob qaytarmadi. Qayta urinib ko'ring."
      });
    }

    return res.status(200).json({ text: answer });

  } catch (error) {
    return res.status(500).json({
      error: error.message || "Serverda noma'lum xatolik"
    });
  }
}

