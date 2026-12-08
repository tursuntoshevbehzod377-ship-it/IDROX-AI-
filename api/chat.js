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
    let body = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        body = { text: body };
      }
    }
    if (!body || typeof body !== "object") {
      body = {};
    }

    function findAnyString(obj, depth = 0) {
      if (!obj || depth > 4) return "";
      if (typeof obj === "string") return obj.trim();
      if (Array.isArray(obj)) {
        for (let i = obj.length - 1; i >= 0; i--) {
          const found = findAnyString(obj[i], depth + 1);
          if (found) return found;
        }
        return "";
      }
      if (typeof obj === "object") {
        const priorityKeys = ["content", "text", "message", "prompt", "query", "question", "input"];
        for (const k of priorityKeys) {
          if (obj[k]) {
            const found = findAnyString(obj[k], depth + 1);
            if (found) return found;
          }
        }
        for (const k of Object.keys(obj)) {
          if (k === "role" || k === "model" || k === "id") continue;
          const found = findAnyString(obj[k], depth + 1);
          if (found) return found;
        }
      }
      return "";
    }

    const clean = [];
    const list = Array.isArray(body.messages)
      ? body.messages
      : Array.isArray(body.history)
      ? body.history
      : [];

    for (const m of list.slice(-8)) {
      if (!m || m.role === "system") continue;
      const text = findAnyString(m);
      if (!text) continue;
      const role = m.role === "assistant" || m.role === "model" ? "assistant" : "user";
      const prev = clean[clean.length - 1];
      if (prev && prev.role === role) {
        prev.content += "\n" + text;
      } else {
        clean.push({ role, content: text });
      }
    }

    if (clean.length === 0) {
      const fallbackText = findAnyString(body);
      if (fallbackText) {
        clean.push({ role: "user", content: fallbackText });
      }
    }

    if (clean.length === 0) {
      return res.status(400).json({ error: "Xabar yuborilmadi" });
    }
    if (clean[0].role !== "user") {
      clean.shift();
    }

    const openRouterKey = (process.env.OPENROUTER_API_KEY || "").trim();
    const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
    const tavilyKey = (process.env.TAVILY_API_KEY || "").trim();

    if (!openRouterKey && !geminiKey) {
      return res.status(500).json({ error: "Vercel da API kalit yo'q" });
    }

    const now = new Date();
    const todayUz = now.toLocaleDateString("uz-UZ", {
      timeZone: "Asia/Tashkent",
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long"
    });

    const lastQuestion = clean[clean.length - 1]?.content || "";
    let searchInfo = "";

    if (
      tavilyKey &&
      /(yangilik|bugun|kecha|ertaga|hozir|kurs|dollar|ob-havo|ob havo|narx|konsert)/i.test(lastQuestion)
    ) {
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
          const tData = await tRes.json().catch(() => null);
          const parts = [];
          if (tData?.answer) parts.push("Xulosa: " + String(tData.answer).trim());
          if (Array.isArray(tData?.results)) {
            for (const r of tData.results.slice(0, 3)) {
              if (r?.title || r?.content) {
                parts.push("- " + (r.title || "") + ": " + String(r.content || "").slice(0, 220));
              }
            }
          }
          if (parts.length > 0) {
            searchInfo = "\n\nInternet ma'lumotlari:\n" + parts.join("\n");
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
      searchInfo;

    function replyOk(raw) {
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

    if (openRouterKey) {
      const models = [
        "openrouter/free",
        "meta-llama/llama-3.3-70b-instruct:free",
        "google/gemma-3-27b-it:free"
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
              messages: [{ role: "system", content: systemPrompt }, ...clean],
              temperature: 0.35,
              max_tokens: 900
            })
          });
          clearTimeout(timer);
          const j = await r.json().catch(() => null);
          if (r.ok && replyOk(j?.choices?.[0]?.message?.content)) {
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
      const gContents = clean.map((m) => ({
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
            const txt =
              j?.candidates?.[0]?.content?.parts
                ?.map((p) => (typeof p?.text === "string" ? p.text : ""))
                .join("") || "";
            if (replyOk(txt)) {
              return;
            }
          }
          errors.push("Gemini: " + (j?.error?.message || r.status
            
