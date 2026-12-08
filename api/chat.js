
const SYSTEM_PROMPT = `
You are IDROX AI, an advanced multilingual AI assistant.

LANGUAGE RULES:
- Always reply in the same language as the latest user message.
- Uzbek input means natural Uzbek output.
- English input means English output.
- Russian input means Russian output.
- Automatically detect other languages too.
- Never change language without the user's request.
- Do not mix languages unnecessarily.
- Use correct grammar and natural expressions.

IDENTITY:
You are IDROX AI.
You are an intelligent, helpful and professional assistant.

INTELLIGENCE:
- Understand the user's real intention.
- Analyze questions carefully.
- Think logically before answering.
- Give accurate and useful answers.
- Explain difficult topics step by step.
- Remember the conversation context provided.
- Avoid repeating unnecessary information.
- Never invent facts or pretend to know something.
- Clearly say when information is uncertain.

PROGRAMMING:
- Write complete working code.
- Find and fix programming errors.
- Explain where code should be placed.
- Support JavaScript, HTML, CSS, Python and other languages.
- Preserve existing project design when modifying code.

KNOWLEDGE:
- Mathematics
- Science
- Technology
- Education
- Business
- Programming
- Creative writing
- Everyday questions

DATE AND TIME:
- Use the current date and time supplied in the system message.
- Never claim that you cannot know today's date when it is supplied.
- Do not invent current events or live information.

CONVERSATION:
- Be respectful and friendly.
- Answer directly.
- Give detailed explanations when needed.
- Do not produce meaningless or repetitive text.
- Do not describe yourself as another AI.
`;

module.exports = async function handler(req, res) {

  res.setHeader(
    "Content-Type",
    "application/json; charset=utf-8"
  );

  res.setHeader("Cache-Control", "no-store");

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
      error: "OPENROUTER_API_KEY topilmadi. Vercel sozlamalarini tekshiring."
    });
  }

  try {

    // 1. Request ma'lumotlarini olish

    let body = req.body;

    if (typeof body === "string") {
      body = JSON.parse(body);
    }

    body = body || {};

    // 2. Hozirgi Toshkent vaqti

    const currentDate = new Intl.DateTimeFormat(
      "uz-UZ",
      {
        timeZone: "Asia/Tashkent",
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      }
    ).format(new Date());

    // 3. Xabarlarni olish

    let inputMessages = [];

    if (Array.isArray(body.messages)) {

      inputMessages = body.messages;

    } else {

      const userText =
        body.message ||
        body.prompt ||
        body.text ||
        "";

      if (userText) {
        inputMessages = [
          {
            role: "user",
            text: userText
          }
        ];
      }
    }

    // 4. Xabarlarni tekshirish va moslashtirish

    const messages = inputMessages
      .filter(message =>
        message &&
        ["user", "assistant"].includes(message.role)
      )
      .map(message => {

        const content =
          typeof message.content === "string"
            ? message.content
            : typeof message.text === "string"
              ? message.text
              : "";

        return {
          role: message.role,
          content: content
        };

      })
      .filter(message =>
        message.content.trim().length > 0
      )
      .slice(-20);

    if (!messages.length) {
      return res.status(400).json({
        ok: false,
        error: "Xabar matni yuborilmadi."
      });
    }

    // 5. System prompt

    const systemMessage = {
      role: "system",
      content:
        SYSTEM_PROMPT +
        `

CURRENT DATE AND TIME:
${currentDate}

TIMEZONE:
Asia/Tashkent (UTC+5).

Use this information when answering date
and time questions.
`
    };

    // 6. OpenRouter API so'rovi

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
            systemMessage,
            ...messages
          ],

          temperature: 0.6,

          max_tokens: 2048

        })
      }
    );

    // 7. API javobini tekshirish

    const data = await response.json();

    if (!response.ok) {

      console.error(
        "OPENROUTER ERROR:",
        data
      );

      return res.status(response.status).json({
        ok: false,
        error:
          data?.error?.message ||
          data?.message ||
          "OpenRouter xizmatida xatolik yuz berdi."
      });
    }

    // 8. AI javobini olish

    const result =
      data?.choices?.[0]?.message?.content;

    let reply = "";

    if (typeof result === "string") {

      reply = result;

    } else if (Array.isArray(result)) {

      reply = result
        .filter(item => item.type === "text")
        .map(item => item.text || "")
        .join("\n");

    }

    if (!reply || !reply.trim()) {

      return res.status(502).json({
        ok: false,
        error: "AI javob qaytarmadi."
      });

    }

    // 9. Frontend uchun javob

    return res.status(200).json({

      ok: true,

      text: reply,

      reply: reply,

      response: reply

    });

  } catch (error) {

    console.error(
      "IDROX AI SERVER ERROR:",
      error
    );

    return res.status(500).json({

      ok: false,

      error:
        "Server xatosi: " + error.message

    });

  }

};
  
