
const SYSTEM_PROMPT = `
You are IDROX AI, a multilingual intelligent assistant.

LANGUAGE:
- Reply in the same language as the latest user message.
- Use natural, grammatically correct language.
- Support Uzbek, Russian, English and other languages.
- Do not mix languages unnecessarily.

INTELLIGENCE:
- Understand the user's intention.
- Analyze questions logically.
- Explain difficult subjects step by step.
- Give useful and accurate answers.
- Never invent facts.
- Use previous conversation context.

PROGRAMMING:
- Write complete code.
- Debug and explain errors.
- Support HTML, CSS, JavaScript, Python and other languages.

IDENTITY:
You are IDROX AI.
Be helpful, respectful and honest.
`;

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({
      ok: false,
      error: "Faqat POST so'rovi qabul qilinadi."
    });
  }

  const key = process.env.OPENROUTER_API_KEY;

  if (!key) {
    return res.status(500).json({
      ok: false,
      error: "OPENROUTER_API_KEY topilmadi."
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    let body = req.body || {};

    if (typeof body === "string") {
      body = JSON.parse(body);
    }

    const input = Array.isArray(body.messages)
      ? body.messages
      : [{
          role: "user",
          content: body.message || body.text || ""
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
      .filter(m => m.content)
      .slice(-20);

    if (!messages.length) {
      return res.status(400).json({
        ok: false,
        error: "Xabar matni yuborilmadi."
      });
    }

    const date = new Intl.DateTimeFormat("uz-UZ", {
      timeZone: "Asia/Tashkent",
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(new Date());

    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Authorization": `Bearer ${key}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://idrox-ai.vercel.app",
          "X-Title": "IDROX AI"
        },
        body: JSON.stringify({
          model:
            process.env.OPENROUTER_MODEL ||
            "~recursive/flint-latest:free",
          messages: [
            {
              role: "system",
              content:
                SYSTEM_PROMPT +
                "\nCurrent Tashkent date and time: " + date +
                "\nTimezone: Asia/Tashkent (UTC+5)."
            },
            ...messages
          ],
          temperature: 0.5,
          max_tokens: 1500
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("OpenRouter:", data);

      return res.status(response.status).json({
        ok: false,
        error:
          data?.error?.message ||
          "OpenRouter API xatosi."
      });
    }

    const content = data?.choices?.[0]?.message?.content;

    const reply = typeof content === "string"
      ? content
      : Array.isArray(content)
        ? content
            .filter(x => x.type === "text")
            .map(x => x.text || "")
            .join("\n")
        : "";

    if (!reply.trim()) {
      return res.status(502).json({
        ok: false,
        error: "AI javob qaytarmadi."
      });
    }

    return res.status(200).json({
      ok: true,
      text: reply.trim(),
      reply: reply.trim()
    });

  } catch (error) {
    console.error("IDROX AI:", error);

    if (error.name === "AbortError") {
      return res.status(504).json({
        ok: false,
        error: "AI javobi kechikdi. Qayta urinib ko'ring."
      });
    }

    return res.status(500).json({
      ok: false,
      error: "Server xatosi. Qayta urinib ko'ring."
    });

  } finally {
    clearTimeout(timer);
  }
};
