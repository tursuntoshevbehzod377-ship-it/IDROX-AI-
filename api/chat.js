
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

INTERNET SEARCH:
- When search results are provided, use them to answer current questions.
- Do not invent facts or claim you searched if no results are provided.
- Include relevant source links in your answer.
- If sources disagree, explain the uncertainty.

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

  const openRouterKey = process.env.OPENROUTER_API_KEY;
  const tavilyKey = process.env.TAVILY_API_KEY;

  if (!openRouterKey) {
    return res.status(500).json({
      ok: false,
      error: "OPENROUTER_API_KEY topilmadi."
    });
  }

  let body = req.body || {};

  try {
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

    const lastUserMessage = [...messages]
      .reverse()
      .find(m => m.role === "user")?.content || "";

    // Internet qidiruvi kerakligini aniqlash
    const searchPattern =
      /internet|qidir|izla|qidiruv|yangilik|bugun|hozir|so'nggi|oxirgi|joriy|ob.?havo|kursi|narxi|kim prezident|latest|news|search|look up|current|today|weather|price|стоимость|новости|сегодня|сейчас|погода|найди|поиск/i;

    const needsSearch = searchPattern.test(lastUserMessage);

    let searchContext = "";

    // Tavily orqali internetdan qidirish
    if (needsSearch) {
      if (!tavilyKey) {
        return res.status(500).json({
          ok: false,
          error: "TAVILY_API_KEY topilmadi. Vercel Environment Variables sozlamasini tekshiring."
        });
      }

      const searchController = new AbortController();
      const searchTimer = setTimeout(
        () => searchController.abort(),
        12000
      );

      try {
        const searchResponse = await fetch(
          "https://api.tavily.com/search",
          {
            method: "POST",
            signal: searchController.signal,
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              api_key: tavilyKey,
              query: lastUserMessage,
              search_depth: "basic",
              topic: "general",
              max_results: 5,
              include_answer: true
            })
          }
        );

        const searchData = await searchResponse.json();

        if (!searchResponse.ok) {
          console.error("Tavily error:", searchData);

          return res.status(502).json({
            ok: false,
            error:
              searchData?.detail ||
              searchData?.message ||
              "Internet qidiruvi ishlamadi. Keyinroq urinib ko'ring."
          });
        }

        const results = Array.isArray(searchData.results)
          ? searchData.results
          : [];

        if (!results.length && !searchData.answer) {
          return res.status(502).json({
            ok: false,
            error: "Internetdan ma'lumot topilmadi. Boshqa so'zlar bilan qidirib ko'ring."
          });
        }

        searchContext = `
INTERNET SEARCH RESULTS:

Tavily summary:
${searchData.answer || "Summary mavjud emas."}

Sources:
${results.map((item, index) => `
${index + 1}. ${item.title || "Manba"}
URL: ${item.url || ""}
Content: ${item.content || ""}
`).join("\n")}

Use these results to answer the user's question.
Include the relevant source URLs in your answer.
Do not invent information not supported by the results.
`;

      } catch (error) {
        console.error("Tavily request:", error);

        return res.status(504).json({
          ok: false,
          error: error.name === "AbortError"
            ? "Internet qidiruvi vaqti tugadi. Qayta urinib ko'ring."
            : "Internet qidiruvida xatolik yuz berdi."
        });

      } finally {
        clearTimeout(searchTimer);
      }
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

    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      25000
    );

    try {
      const response = await fetch(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Authorization": `Bearer ${openRouterKey}`,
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
                  "\nTimezone: Asia/Tashkent (UTC+5)." +
                  (searchContext
                    ? "\n\n" + searchContext
                    : "")
              },
              ...messages
            ],
            temperature: 0.5,
            max_tokens: 1800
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
        reply: reply.trim(),
        searched: needsSearch
      });

    } finally {
      clearTimeout(timer);
    }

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
  }
};
        
