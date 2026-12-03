
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Faqat POST so'rovi qabul qilinadi"
    });
  }

  const key = process.env.OPENROUTER_API_KEY;

  if (!key) {
    return res.status(500).json({
      error: "OpenRouter API kaliti sozlanmagan"
    });
  }

  try {
    const messages = req.body?.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Xabar yuborilmadi"
      });
    }

    const formattedMessages = [
      {
        role: "system",
        content:
          "Sen IDROX AI aqlli yordamchisisan. " +
          "O'zbek tilida sodda, aniq va foydali javob ber. " +
          "Kerak bo'lganda internetdan dolzarb ma'lumotlarni qidir. " +
          "Yangiliklarni taxmin qilma, manbalarga tayan."
      },
      ...messages
        .filter(m =>
          ["user", "assistant"].includes(m.role) &&
          typeof m.text === "string" &&
          m.text.trim()
        )
        .map(m => ({
          role: m.role,
          content: m.text
        }))
    ];

    if (formattedMessages.length === 1) {
      return res.status(400).json({
        error: "Yaroqli xabar topilmadi"
      });
    }

    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${key}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://idrox-ai.vercel.app",
          "X-Title": "IDROX AI"
        },
        body: JSON.stringify({
          model: "openai/gpt-4o-mini:online",
          messages: formattedMessages,
          temperature: 0.7,
          max_tokens: 2048
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        error:
          data.error?.message ||
          "OpenRouter xizmatida xatolik"
      });
    }

    const answer =
      data.choices?.[0]?.message?.content;

    if (!answer) {
      return res.status(502).json({
        error: "AI javob qaytarmadi"
      });
    }

    return res.status(200).json({
      text: answer
    });

  } catch (error) {
    console.error("IDROX AI:", error);

    return res.status(500).json({
      error: "Serverda xatolik yuz berdi"
    });
  }
  }
