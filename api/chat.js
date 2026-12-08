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

    const clean = [];
    for (const m of messages.slice(-6)) {
      const text = typeof m?.content === "string" ? m.content.trim() : "";
      if (!text || m?.role === "system") continue;
      clean.push({
        role: m.role === "assistant" ? "assistant" : "user",
        content: text
      });
    }

    if (clean.length === 0) {
      return res.status(400).json({ error: "Xabar bo'sh" });
    }

    const systemPrompt =
      "Sen IDROX AI san. O'zbek tilida aniq, tushunarli va foydali javob ber. Matnda ** yulduzchalarini ishlatma.";

    const openRouterKey = (process.env.OPENROUTER_API_KEY || "").trim();
    const geminiKey = (process.env.GEMINI_API_KEY || "").trim();

    if (openRouterKey) {
      const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + openRouterKey,
          "HTTP-Referer": "https://idrox-ai.vercel.app",
          "X-Title": "IDROX AI"
        },
        body: JSON.stringify({
          model: "openrouter/free",
          messages: [{ role: "system", content: systemPrompt }, ...clean],
          temperature: 0.4,
          max_tokens: 700
        })
      });

      const d = await r.json().catch(() => ({}));
      const text = String(d?.choices?.[0]?.message?.content || "").replace(/\*\*/g, "").trim();
      if (r.ok && text) {
        return res.status(200).json({
          reply: text,
          text,
          answer: text,
          content: text,
          message: text
        });
      }
    }

    if (geminiKey) {
      const gContents = clean.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }]
      }));

      const r = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" +
          geminiKey,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemPrompt }] },
            contents: gContents,
            generationConfig: { temperature: 0.4, maxOutputTokens: 700 }
          })
        }
      );

      const d = await r.json().catch(() => ({}));
      const text = String(
        d?.candidates?.[0]?.content?.parts?.map((p) => p?.text || "").join("") || ""
      )
        .replace(/\*\*/g, "")
        .trim();

      if (r.ok && text) {
        return res.status(200).json({
          reply: text,
          text,
          answer: text,
          content: text,
          message: text
        });
      }
    }

    return res.status(503).json({ error: "Server javob bermadi, qayta urinib ko'ring" });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Server xatosi" });
  }
    }
