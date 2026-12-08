module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).json({ ok: true });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Faqat POST ishlaydi" });
  }

  try {
    let body = req.body;
    if (!body) {
      body = {};
    } else if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch (e) {
        body = { message: body };
      }
    }

    function extractText(item) {
      if (!item) return "";
      if (typeof item === "string") return item;
      if (typeof item.content === "string") return item.content;
      if (typeof item.text === "string") return item.text;
      if (typeof item.message === "string") return item.message;
      if (Array.isArray(item.content)) {
        return item.content
          .map((p) => (typeof p === "string" ? p : p?.text || p?.content || ""))
          .join(" ");
      }
      if (Array.isArray(item.parts)) {
        return item.parts
          .map((p) => (typeof p === "string" ? p : p?.text || ""))
          .join(" ");
      }
      return "";
    }

    const rawList = Array.isArray(body.messages)
      ? body.messages
      : Array.isArray(body.history)
      ? body.history
      : [];

    const messages = [];
    for (const item of rawList.slice(-8)) {
      if (!item || typeof item !== "object" || item.role === "system") continue;
      const text = String(extractText(item) || "").trim();
      if (!text) continue;
      const role = item.role === "assistant" || item.role === "model" ? "assistant" : "user";
      const prev = messages[messages.length - 1];
      if (prev && prev.role === role) {
        prev.content += "\n" + text;
      } else {
        messages.push({ role, content: text });
      }
    }

    if (messages.length === 0) {
      const single = String(
        body.message || body.prompt || body.text || body.query || body.input || ""
      ).trim();
      if (single) {
        messages.push({ role: "user", content: single });
      }
    }

    if (messages.length === 0) {
      return res.status(400).json({ error: "Xabar bo'sh" });
    }

    if (messages[0].role !== "user") {
      messages.shift();
    }

    const openRouterKey = String(process.env.OPENROUTER_API_KEY || "").trim();
    const geminiKey = String(process.env.GEMINI_API_KEY || "").trim();

    if (!openRouterKey && !geminiKey) {
      return res.status(500).json({ error: "API kalit topilmadi" });
    }

    const now = new Date();
    const todayUz = now.toLocaleDateString("uz-UZ", {
      timeZone: "Asia/Tashkent",
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long"
    });

    const systemPrompt =
      "Sen IDROX AI san. Faqat sof, tabiiy va grammatik jihatdan to'g'ri o'zbek tilida javob ber. " +
      "Ma'nosiz so'zlar, aralash tillar yoki noto'g'ri faktlar yozma. " +
      "Bugungi sana (Toshkent): " +
      todayUz +
      ". " +
      "Matnda ** yulduzchalarini ishlatma. " +
      "Savollarga aniq, lo'nda va tushunarli javob ber. Qisqa yoki yarim savollarni oldingi suhbatga bog'lab tushun.";

    function sendOk(raw) {
      const cleaned = String(raw || "").replace(/\*\*/g, "").trim();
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

    // 1. AVVAL GEMINI (o'zbek tilida aniqroq va barqarorroq)
    if (geminiKey) {
      const gContents = messages.map((m) => ({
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
                generationConfig: { temperature: 0.3, maxOutputTokens: 900 }
              })
            }
          );
          clearTimeout(timer);
          const j = await r.json().catch(() => null);
          if (r.ok) {
            const txt =
              j?.candidates?.[0]?.content?.parts
                ?.map((p) => (typeof p?.text === "string" ? p.text : ""))
                .join("") || "";
            if (sendOk(txt)) {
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

    // 2. KEYIN OPENROUTER (zaxira)
    if (openRouterKey) {
      const models = [
        "google/gemma-3-27b-it:free",
        "meta-llama/llama-3.3-70b-instruct:free",
        "openrouter/free"
      ];
      for (const model of models) {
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
              messages: [{ role: "system", content: systemPrompt }, ...messages],
              temperature: 0.3,
              max_tokens: 900
            })
          });
          clearTimeout(timer);
          const j = await r.json().catch(() => null);
          if (r.ok && sendOk(j?.choices?.[0]?.message?.content)) {
            return;
          }
          errors.push("OR: " + (j?.error?.message || r.status));
        } catch (e) {
          clearTimeout(timer);
          errors.push("OR: " + (e?.name === "AbortError" ? "vaqt tugadi" : e?.message || "xato"));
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
};
  
