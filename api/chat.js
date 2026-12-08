
const SYSTEM_PROMPT = `
You are IDROX AI, an intelligent multilingual assistant.

LANGUAGE RULES:
- Detect the language of the latest user message.
- ALWAYS answer in that exact language.
- Support Uzbek, Russian, English, Turkish, Arabic,
  Chinese, Spanish, French, German and all other languages.
- Never switch languages unnecessarily.
- Translate source information into the user's language.
- Keep names, dates and important facts accurate.

ANSWER QUALITY:
- Answer the actual question directly.
- Be clear, natural and grammatically correct.
- Remove irrelevant information and repetition.
- Prefer concise but useful answers.
- Never invent facts, sources or URLs.
- If information is uncertain, say so.
- Use conversation history when relevant.

INTERNET SEARCH:
- When search results are provided, analyze them.
- Use only information relevant to the question.
- Compare sources when possible.
- Explain the answer in the user's language.
- Include useful source links at the end.
- Do not copy search snippets without analysis.
- Do not claim that you searched if no results were provided.

IDENTITY:
You are IDROX AI.
Be helpful, accurate, respectful and honest.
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

  try {
    let body = req.body || {};

    if (typeof body === "string") {
      body = JSON.parse(body);
    }

    const messages = (
      Array.isArray(body.messages)
        ? body.messages
        : [{
            role: "user",
            content: body.message || body.text || ""
          }]
    )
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
        error: "Xabar yuborilmadi."
      });
    }

    const lastUserMessage = [...messages]
      .reverse()
      .find(m => m.role === "user")?.content || "";

    // Qidiruv talab qiladigan so'zlar
    const searchPattern =
      /internet|qidir|izla|yangilik|bugun|hozir|so'nggi|oxirgi|joriy|ob.?havo|kursi|narxi|latest|news|search|look up|current|today|weather|price|recent|новости|сегодня|сейчас|погода|найди|поиск|последние|今日|最新|ニュース|天気|ara|buscar|noticias|hoy|actual|recherche|actualités|aujourd'hui|neueste|nachrichten|heute|suche|araştır|haberler|bugün|son|بحث|أخبار|اليوم/i;

    const needsSearch = searchPattern.test(lastUserMessage);

    let searchContext = "";

    // 1. INTERNET QIDIRUVI
    if (needsSearch) {
      const tavilyKey = process.env.TAVILY_API_KEY;

      if (!tavilyKey) {
        return res.status(500).json({
          ok: false,
          error: "TAVILY_API_KEY topilmadi."
        });
      }

      const searchController = new AbortController();

      const searchTimer = setTimeout(
        () => searchController.abort(),
        7000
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
              include_answer: false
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
              "Internet qidiruvida xatolik."
          });
        }

        const results = Array.isArray(searchData.results)
          ? searchData.results
          : [];

        if (!results.length) {
          return res.status(200).json({
            ok: true,
            searched: true,
            text: "Internetdan mos ma'lumot topilmadi. Boshqacha so'zlar bilan qidirib ko'ring."
          });
        }

        searchContext = `
INTERNET SEARCH RESULTS

User's original question:
${lastUserMessage}

Search results:
${results.map((item, index) => `
SOURCE ${index + 1}
Title: ${item.title || ""}
URL: ${item.url || ""}
Content: ${String(item.content || "").slice(0, 1800)}
`).join("\n")}

Instructions:
1. Understand the user's original question.
2. Select only relevant search results.
3. Analyze the information instead of copying snippets.
4. Answer in the exact language of the user's question.
5. Keep the answer concise and useful.
6. Mention dates when relevant.
7. Include only useful source URLs.
8. If sources do not answer the question, say so.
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

    // 2. OPENROUTER AI
    const openRouterKey = process.env.OPENROUTER_API_KEY;

    if (!openRouterKey) {
      return res.status(500).json({
        ok: false,
        error: "OPENROUTER_API_KEY topilmadi."
      });
    }

    const date = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Tashkent",
      dateStyle: "full",
      timeStyle: "short"
    }).format(new Date());

    const aiController = new AbortController();

    const aiTimer = setTimeout(
      () => aiController.abort(),
      15000
    );

    try {
      const aiResponse = await fetch(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          signal: aiController.signal,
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
            temperature: 0.4,
            max_tokens: 1400
          })
        }
      );

      const aiData = await aiResponse.json();

      if (!aiResponse.ok) {
        console.error("OpenRouter error:", aiData);

        return res.status(502).json({
          ok: false,
          error:
            aiData?.error?.message ||
            "AI xizmatida xatolik yuz berdi."
        });
      }

      const content =
        aiData?.choices?.[0]?.message?.content;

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
      clearTimeout(aiTimer);
    }

  } catch (error) {
    console.error("IDROX AI server error:", error);

    return res.status(500).json({
      ok: false,
      error: error.name === "AbortError"
        ? "AI javobi kechikdi. Qayta urinib ko'ring."
        : "Server xatosi: " + error.message
    });
  }
};
