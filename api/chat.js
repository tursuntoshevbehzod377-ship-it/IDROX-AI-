
export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Faqat POST so‘rovi qabul qilinadi."
    });
  }

  try {
    const API_KEY = process.env.GEMINI_API_KEY;

    if (!API_KEY) {
      return res.status(500).json({
        error: "GEMINI_API_KEY Vercel sozlamalarida topilmadi."
      });
    }

    const body = req.body || {};
    const messages = body.messages || [];
    const attachments = body.attachments || [];

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Xabar yuborilmadi."
      });
    }

    const contents = [];

    for (const message of messages) {
      if (!message.text) continue;

      contents.push({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: String(message.text) }]
      });
    }

    // Biriktirilgan rasm va PDF fayllar
    if (attachments.length > 0) {
      const parts = [];

      for (const file of attachments) {
        if (!file.data || !file.type) continue;

        const match = file.data.match(
          /^data:([^;]+);base64,(.+)$/
        );

        if (!match) continue;

        const mimeType = match[1];
        const base64 = match[2];

        if (
          mimeType.startsWith("image/") ||
          mimeType === "application/pdf"
        ) {
          parts.push({
            inline_data: {
              mime_type: mimeType,
              data: base64
            }
          });
        } else if (mimeType.startsWith("text/")) {
          const decoded = Buffer.from(base64, "base64").toString("utf8");
          parts.push({
            text: "Fayl: " + file.name + "\n" + decoded
          });
        }
      }

      if (parts.length > 0) {
        if (contents.length > 0) {
          contents[contents.length - 1].parts.push(...parts);
        } else {
          contents.push({
            role: "user",
            parts
          });
        }
      }
    }

    if (contents.length === 0) {
      return res.status(400).json({
        error: "Yuboriladigan matn yoki fayl topilmadi."
      });
    }

    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text:
                "Sen IDROX AI nomli aqlli yordamchisan. " +
                "Foydalanuvchi bilan doimo o‘zbek tilida, " +
                "samimiy, tushunarli va foydali muloqot qil. " +
                "O‘zingni IDROX AI deb tanishtir. " +
                "Bilmagan narsangni to‘qib chiqarmagin."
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

    const raw = await response.text();

    let result;

    try {
      result = JSON.parse(raw);
    } catch {
      return res.status(502).json({
        error: "Gemini serveridan noto‘g‘ri javob keldi."
      });
    }

    if (!response.ok) {
      return res.status(response.status).json({
        error:
          result.error?.message ||
          "Gemini API xatosi."
      });
    }

    const answer =
      result.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

    if (!answer) {
      return res.status(502).json({
        error: "Gemini javob matnini qaytarmadi."
      });
    }

    return res.status(200).json({
      success: true,
      text: answer
    });

  } catch (error) {
    console.error("IDROX AI:", error);

    return res.status(500).json({
      error: error.message || "Ichki server xatosi."
    });
  }
                }

