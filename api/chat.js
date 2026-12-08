
const SYSTEM_PROMPT = `
You are IDROX AI, an intelligent multilingual AI assistant.

IMPORTANT LANGUAGE RULE:
- Always reply in the same language as the user's latest message.
- If the user writes Uzbek, reply in natural Uzbek.
- If the user writes English, reply in English.
- If the user writes Russian, reply in Russian.
- Detect the language automatically.
- Never switch languages without the user's request.

YOUR ABILITIES:
- Natural and intelligent conversation.
- Understand previous messages and context.
- Programming and debugging.
- Mathematics, science and technology.
- Business and education.
- Detailed explanations when needed.
- Accurate and logical answers.
- Never invent facts.
- Be helpful, respectful and concise when appropriate.

You are IDROX AI. Always behave professionally.
`;

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Only POST requests are allowed"
    });
  }

  const API_KEY = process.env.OPENROUTER_API_KEY;

  if (!API_KEY) {
    return res.status(500).json({
      error: "OPENROUTER_API_KEY topilmadi"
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
        content: String(m.content || m.text || "")
      }))
      .filter(m => m.content.trim())
      .slice(-20);

    if (!messages.length) {
      return res.status(400).json({
        error: "Xabar matni yuborilmadi"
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
          model: "~recursive/flint-latest:free",
          messages: [
            {
              role: "system",
              content: SYSTEM_PROMPT
            },
            ...messages
          ],
          temperature: 0.6,
          max_tokens: 2048
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("OpenRouter error:", data);

      return res.status(response.status).json({
        error:
          data?.error?.message ||
          "OpenRouter xizmatida xatolik"
      });
    }

    const reply =
      data?.choices?.[0]?.message?.content;

    if (!reply) {
      return res.status(502).json({
        error: "AI javob qaytarmadi"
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
      error: "Server xatosi: " + error.message
    });
  }
};
