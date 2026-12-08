export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Faqat POST ishlaydi" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const messages = Array.isArray(body.messages) ? body.messages : [];

    if (messages.length === 0) {
      return res.status(400).json({ error: "Xabar bo'sh" });
    }

    const openRouterKey = (process.env.OPENROUTER_API_KEY || "").trim();
    const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
    const tavilyKey = (process.env.TAVILY_API_KEY || "").trim();

    if (!openRouterKey && !geminiKey) {
      return res.status(500).json({ error: "API kalit topilmadi" });
    }

    const cleanMessages = [];
    for (const m of messages.slice(-8)) {
      let text = "";
      if (typeof m?.content === "string") {
        text = m.content;
      } else if (typeof m?.text === "string") {
        text = m.text;
      } else if (Array.isArray(m?.content)) {
        text = m.content.map((p) => (typeof p === "string" ? p : p?.text || "")).join(" ");
      }
      text = text.trim();
      if (!text || m?.role === "system") continue;

      const role = m.role === "assistant" ? "assistant" : "user";
      const prev = cleanMessages[cleanMessages.length - 1];
      if (prev && prev.role === role) {
        prev.content += "\n" + text;
      } else {
        cleanMessages.push({ role, content: text });
      }
    }

    if (cleanMessages.length === 0) {
      return res.status(400).json({ error: "Matn topilmadi" });
    }
    if (cleanMessages[0].role !== "user") {
      cleanMessages.shift();
    }

    const now = new Date();
    const todayUz = now.toLocaleDateString("uz-UZ", {
      timeZone: "Asia/Tashkent",
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long"
    });

    const lastQuestion = cleanMessages[cleanMessages.length - 1]?.content || "";
    let searchText = "";

    const needSearch = /(yangilik|bugun|kecha|ertaga|hozir|kurs|dollar|ob-havo|ob havo|narx)/i.test(lastQuestion);
    if (tavilyKey && needSearch) {
      const tCtrl = new AbortController();
      const tTimer = setTimeout(() => tCtrl.abort(), 4000);
      try {
        const tRes = await fetch("https://api.tavily.com/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: tCtrl.signal,
          body: JSON.stringify({
            api_key: tavilyKey,
            query: lastQuestion.slice(0, 200),
            max_results: 3,
            include_answer: true
          })
        });
        clearTimeout(tTimer);
        if (tRes.ok) {
          const tJson = await tRes.json().catch(() => null);
          const list = [];
          if (tJson?.answer) list.push("Xulosa: " + String(tJson.answer).trim());
          if (Array.isArray(tJson?.results)) {
            for (const item of tJson.results.slice(0, 3)) {
              if (item?.title || item?.content) {
                list.push("- " + (item.title || "") + ": " + String(item.content || "").slice(0, 220));
              }
            }
          }
          if (list.length > 0) {
            searchText = "\n\nInternet natijalari:\n" + list.join("\n");
          }
        }
      } catch {
        clearTimeout(tTimer);
      }
    }

    const systemPrompt =
      "Sen IDROX AI san. O'zbek tilida aniq, tushunarli va to'liq javob ber. " +
      "Bugungi sana (Toshkent): " +
      todayUz +
      ". " +
      "Matnda ** yulduzchalarini ishlatma. " +
      "Qisqa yoki yarim yozilgan savollarni oldingi suhbatga bog'lab tushun va javob ber." +
      searchText;

    function sendReply(rawText) {
      const cleaned = String(rawText || "").replace(/\*\*/g, "").trim();
      if (!cleaned) return false;
      res.status(200).json({
        reply: cleaned,
        text: cleaned,
        answer: cleaned,
        content: cleaned,
        message: cleaned,
        choices: [{ message: { role: "assistant", content: cleaned } }]
      });
      return true;
    }

    const errors = [];

    if (openRouterKey) {
      const orModels = [
        "openrouter/free",
        "meta-llama/llama-3.3-70b-instruct:free",
        "google/gemma-3-27b-it:free"
      ];
      for (const model of orModels) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 9000);
        try {
          const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + openRouterKey,
              "HTTP-Referer": "https://idrox-ai.vercel.app",
              "X-Title": "IDROX AI"
            },
            signal: ctrl.signal,
            body: JSON.stringify({
              model,
              messages: [{ role: "system", content: systemPrompt }, ...cleanMessages],
              temperature: 0.35,
              max_tokens: 900
            })
          });
          clearTimeout(timer);
          const j = await r.json().catch(() => null);
          if (r.ok && sendReply(j?.choices?.[0]?.message?.content)) {
            return;
          }
          errors.push("OR: " + (j?.error?.message || r.status));
        } catch (e) {
          clearTimeout(timer);
          errors.push("OR: " + (e?.name === "AbortError" ? "vaqt tugadi" : e?.message || "xato"));
        }
      }
    }

    if (geminiKey) {
      const gContents = cleanMessages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }]
      }));
      const gModels = ["gemini-3.5-flash-lite", "gemini-3.6-flash"];
      for (const model of gModels) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 9000);
        try {
          const r = await fetch(
            "https://generativelanguage.googleapis.com/v1beta/models/" +
              model +
              ":generateContent?key=" +
              geminiKey,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: ctrl.signal,
              body: JSON.stringify({
                system_instruction: { parts: [{ text: systemPrompt }] },
                contents: gContents,
                generationConfig: { temperature: 0.35, maxOutputTokens: 900 }
              })
            }
          );
          clearTimeout(timer);
          const j = await r.json().catch(() => null);
          if (r.ok) {
            const partsText =
              j?.candidates?.[0]?.content?.parts
                ?.map((p) => (typeof p?.text === "string" ? p.text : ""))
                .join("") || "";
            if (sendReply(partsText)) {
              return;
            }
          }
          errors.push("Gemini: " + (j?.error?.message || r.status));
        } catch (e) {
          clearTimeout(timer);
          errors.push("Gemini: " + (e?.name === "AbortError" ? "vaqt tugadi" : e?.message || "xato"));
        }
      }
    }

    return res.status(503).json({
      error: "Javob olinmadi (" + errors.slice(-2).join(" | ") + ")"
    });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || "Server xatosi"
    });
  }
}
data?.candidates?.[0]?.content?.parts
                ?.map((p) => (typeof p?.text === 'string' ? p.text : ''))
                .join('') || '';
            if (javobQaytar(reply)) return;
          } else {
            xatolar.push(`Gemini (${model}): ${data?.error?.message || response.status}`);
            }
          '
    });
  }
          }
