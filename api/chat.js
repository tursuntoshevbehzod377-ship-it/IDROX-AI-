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
    const tavilyKey = String(process.env.TAVILY_API_KEY || "").trim();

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

    const lastQuestion = messages[messages.length - 1]?.content || "";

    // Foydalanuvchi kod yozishni so'raganini aniqlaymiz
    const isCodingRequest =
      /(kod|code|html|css|javascript|\bjs\b|python|php|bot|sayt|skript|script|react|node|api|dastur|funksiya|function|sql|json|vercel|firebase|tuzib ber|yozib ber)/i.test(
        lastQuestion
      );

    let searchInfo = "";
    if (
      !isCodingRequest &&
      tavilyKey &&
      /(yangilik|bugun|kecha|ertaga|hozir|kurs|dollar|valyuta|ob-havo|ob havo|narx|konsert|o'yin|natija|news|weather|price)/i.test(
        lastQuestion
      )
    ) {
      const tCtrl = new AbortController();
      const tTimer = setTimeout(() => tCtrl.abort(), 2500);
      try {
        const tRes = await fetch("https://api.tavily.com/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: tCtrl.signal,
          body: JSON.stringify({
            api_key: tavilyKey,
            query: lastQuestion.slice(0, 180),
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
                parts.push("- " + (r.title || "") + ": " + String(r.content || "").slice(0, 200));
              }
            }
          }
          if (parts.length > 0) {
            searchInfo = "\n\nInternet ma'lumotlari:\n" + parts.join("\n");
          }
        }
      } catch (e) {
        clearTimeout(tTimer);
      }
    }

    const codingInstruction = isCodingRequest
      ? " Dasturlash va kod yozish rejimi faol: to'liq, ishlaydigan, o'rtasidan kesilmagan va xatosiz kod yoz. Kodni har doim ```til_nomi va ``` bloklari ichida ber (masalan: ```html, ```javascript, ```python). Qisqa izoh yoz, ortiqcha gap bilan kodni qisqartirma."
      : "";

    const systemPrompt =
      "Sen IDROX AI san — ko'p tilli, tezkor, aqlli, dasturlashni mukammal biladigan va imlo jihatdan puxta yordamchi. " +
      "Foydalanuvchi qaysi tilda yozsa, o'sha tilda tabiiy, lo'nda va xatosiz javob ber. " +
      "Agar tarjima so'ralsa, tarjimani aniq va o'sha tilning imlo qoidalariga rioya qilib bajar. " +
      "O'zbek tilining ham amaldagi lotin alifbosini (O' o', G' g', Sh sh, Ch ch, Ng ng), ham 2026-yil 21-oktabrdagi O'RQ-1184-son Qonun bilan tasdiqlangan 28 harf va 1 ta tutuq belgisidan iborat yangi alifboni (Ö ö, Ğ ğ, Ş ş, Ç ç; 2027-yil 22-apreldan kuchga kiradi) mukammal bilasan. " +
      "Foydalanuvchi qaysi alifboda yozsa yoki qaysi alifboda javob so'rasa, o'sha alifboda xatosiz javob ber. " +
      "So'zlarni o'rtasidan bo'lib tashlama, takror so'zlardan saqlan. " +
      "Hech qachon ichki fikrlash (constraints, checked) yoki ortiqcha servis izohlari yozma. " +
      "Bugungi sana (Toshkent): " +
      todayUz +
      ". " +
      "Oddiy matnda ** yulduzchalarini ishlatma. " +
      "Qisqa yoki yarim yozilgan savollarni oldingi suhbatga bog'lab tushun." +
      codingInstruction +
      searchInfo;

    function fixUzbekTypos(text) {
      return text
        .replace(/\btashqi\s+ko\s+me'?yori\b/gi, "tashqi ko'rinishi")
        .replace(/\bko\s+me'?yori\b/gi, "ko'rinishi")
        .replace(/\bbo'?lgan\s+bo'?lgan\b/gi, "bo'lgan");
    }

    function cleanFinalText(raw) {
      let text = String(raw || "");
      text = text.replace(/^\s*constraints\s*:[\s\S]*?(?=\n\s*\n|$)/i, "");
      text = text
        .split("\n")
        .filter(
          (line) =>
            !/^\s*\*?\s*(no `.*`|pure uzbek\??|accurate facts\??|checked\.?)\s*$/i.test(line.trim())
        )
        .join("\n");

      // Kod bloklarini (```...```) buzmasdan, faqat oddiy matn qismini tozalaymiz
      const parts = text.split(/(```[\s\S]*?```)/g);
      const cleanedParts = parts.map((part, idx) => {
        if (idx % 2 === 1) {
          return part; // Kod bloki o'z holicha (indentatsiyasi bilan) saqlanadi
        }
        return fixUzbekTypos(part)
          .replace(/\*\*/g, "")
          .replace(/[ \t]{2,}/g, " ");
      });

      return cleanedParts
        .join("")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    }

    function sendOk(raw) {
      const cleaned = cleanFinalText(raw);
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
    const maxTokens = isCodingRequest ? 3500 : 800;
    const timeoutMs = isCodingRequest ? 14000 : 6500;

    if (geminiKey) {
      const gContents = messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }]
      }));
      const gModels = isCodingRequest
        ? ["gemini-3.6-flash", "gemini-3.5-flash-lite"]
        : ["gemini-3.5-flash-lite", "gemini-3.6-flash"];

      for (const model of gModels) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
          const r = await fetch(
            "[https://generativelanguage.googleapis.com/v1beta/models/](https://generativelanguage.googleapis.com/v1beta/models/)" +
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
                generationConfig: {
                  temperature: isCodingRequest ? 0.2 : 0.25,
                  maxOutputTokens: maxTokens,
                  thinkingConfig: { thinkingBudget: 0 }
                }
              })
            }
          );
          clearTimeout(timer);
          const j = await r.json().catch(() => null);
          if (r.ok) {
            const parts = Array.isArray(j?.candidates?.[0]?.content?.parts)
              ? j.candidates[0].content.parts
              : [];
            const txt = parts
              .filter((p) => !p?.thought && typeof p?.text === "string")
              .map((p) => p.text)
              .join("");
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

    if (openRouterKey) {
      const models = [
        "google/gemma-3-27b-it:free",
        "meta-llama/llama-3.3-70b-instruct:free",
        "openrouter/free"
      ];
      for (const model of models) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
          const r = await fetch("[https://openrouter.ai/api/v1/chat/completions](https://openrouter.ai/api/v1/chat/completions)", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + openRouterKey,
              "HTTP-Referer": "[https://idrox-ai.vercel.app](https://idrox-ai.vercel.app)",
              "X-Title": "IDROX AI"
            },
            signal: ctrl.signal,
            body: JSON.stringify({
              model,
              messages: [{ role: "system", content: systemPrompt }, ...messages],
              temperature: isCodingRequest ? 0.2 : 0.25,
              max_tokens: maxTokens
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
        
