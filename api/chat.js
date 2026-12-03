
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
          "Dolzarb ma'lumot so'ralganda internet qidiruvidan foydalan. " +
          "Faqat topilgan manbalarga asoslan. " +
          "Yangiliklarni o'ylab topma. " +
          "Har bir muhim fakt uchun manba havolasini ko'rsat. " +
          "Ma'lumot topilmasa, buni ochiq ayt. " +
          "Havolalarni imkon qadar to'g'ridan-to'g'ri maqolaga ber."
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
          temperature: 0.5,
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

    const aiMessage = data.choices?.[0]?.message;

    let answer = aiMessage?.content;

    if (Array.isArray(answer)) {
      answer = answer
        .map(part => part.text || "")
        .join("");
    }

    if (typeof answer !== "string" || !answer.trim()) {
      return res.status(502).json({
        error: "AI javob qaytarmadi"
      });
    }

    // Internet qidiruvi manbalarini olish
    const rawCitations = [
      ...(Array.isArray(aiMessage?.citations)
        ? aiMessage.citations
        : []),
      ...(Array.isArray(aiMessage?.annotations)
        ? aiMessage.annotations
            .map(item => item.url_citation || item)
        : [])
    ];

    const seen = new Set();

    const sources = rawCitations
      .map(item => {
        if (typeof item === "string") {
          return { url: item, title: item };
        }

        return {
          url: item.url,
          title: item.title || item.url
        };
      })
      .filter(item => {
        if (
          !item.url ||
          !/^https?:\/\//i.test(item.url) ||
          seen.has(item.url)
        ) {
          return false;
        }

        seen.add(item.url);
        return true;
      });

    if (sources.length > 0) {
      answer += "\n\n### Manbalar\n";

      sources.forEach((source, index) => {
        answer +=
          `\n${index + 1}. [${source.title}](${source.url})`;
      });
    }

    return res.status(200).json({
      text: answer,
      sources
    });

  } catch (error) {
    console.error("IDROX AI:", error);

    return res.status(500).json({
      error: "Serverda xatolik yuz berdi"
    });
  }
}
