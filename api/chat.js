
const SYSTEM_PROMPT = `
You are IDROX AI, a multilingual intelligent assistant.
Reply in the same language as the latest user message.
Use natural, correct language.
Support Uzbek, Russian, English and other languages.
Understand context and explain clearly.
Never invent facts.
You are helpful, respectful and honest.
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

  let body = req.body || {};

  try {
    if (typeof body === "string") body = JSON.parse(body);

    const messages = (Array.isArray(body.messages) ? body.messages : [])
      .filter(m => m && ["user", "assistant"].includes(m.role))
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

    const lastMessage = [...messages]
      .reverse()
      .find(m => m.role === "user")?.content || "";

    const searchPattern =
      /internet|qidir|izla|yangilik|bugun|hozir|so'nggi|oxirgi|joriy|ob.?havo|kursi|narxi|latest|news|search|current|today|weather|price|новости|сегодня|сейчас|погода|найди|поиск/i;

    const needsSearch = searchPattern.test(lastMessage);

    // INTERNET QIDIRUVI
    if (needsSearch) {
      const tavilyKey = process.env.TAVILY_API_KEY;

      if (!tavilyKey) {
        return res.status(500).json({
          ok: false,
          error: "TAVILY_API_KEY topilmadi."
        });
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);

      try {
        const searchResponse = await fetch(
          "https://api.tavily.com/search",
          {
            method: "POST",
            signal: controller.signal,
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              api_key: tavilyKey,
              query: lastMessage,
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
            error: "Tavily qidiruv xatosi: " +
              (searchData?.detail || searchData?.message || searchResponse.status)
          });
        }

        const results = Array.isArray(searchData.results)
          ? searchData.results
          : [];

        const answer = searchData.answer || "";

        if (!answer && !results.length) {
          return res.status(200).json({
            ok: true,
            searched: true,
            text: "Internetdan mos ma'lumot topilmadi. Boshqa so'zlar bilan qidirib ko'ring."
          });
        }

        const sources = results.map((item, index) =>
          `${index + 1}. ${item.title || "Manba"}\n${item.url || ""}`
        ).join("\n\n");

        const reply = [
          answer || "Internetdan quyidagi ma'lumotlar topildi:",
          sources ? "\n\nManbalar:\n" + sources : ""
        ].join("");

        return res.status(200).json({
          ok: true,
          searched: true,
          text: reply
        });

      } catch (error) {
        console.error("Tavily:", error);

        return res.status(504).json({
          ok: false,
          error: error.name === "AbortError"
            ? "Internet qidiruvi vaqti tugadi. Qayta urinib ko'ring."
            : "Internet qidiruvida xatolik yuz berdi."
        });

      } finally {
        clearTimeout(timer);
      }
    }

    // ODDIY AI SUHBATI
    const openRouterKey = process.env.OPENROUTER_API_KEY;

    if (!openRouterKey) {
      return res.status(500).json({
        ok: false,
        error: "OPENROUTER_API_KEY topilmadi."
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const date = new Intl.DateTimeFormat("uz-UZ", {
        timeZone: "Asia/Tashkent",
        dateStyle: "full",
        timeStyle: "short"
      }).format(new Date());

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
                  "\nTashkent date and time: " + date
              },
              ...messages
            ],
            temperature: 0.5,
            max_tokens: 1200
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        console.error("OpenRouter:", data);

        return res.status(502).json({
          ok: false,
          error: data?.error?.message || "OpenRouter xatosi."
        });
      }

      const content = data?.choices?.[0]?.message?.content;
      const reply = typeof content === "string"
        ? content
        : Array.isArray(content)
          ? content.filter(x => x.type === "text")
              .map(x => x.text || "").join("\n")
          : "";

      if (!reply.trim()) {
        return res.status(502).json({
          ok: false,
          error: "AI javob qaytarmadi."
        });
      }

      return res.status(200).json({
        ok: true,
        searched: false,
        text: reply.trim()
      });

    } finally {
      clearTimeout(timer);
    }

  } catch (error) {
    console.error("IDROX AI:", error);

    return res.status(500).json({
      ok: false,
      error: "Server xatosi: " + error.message
    });
  }
};
                
