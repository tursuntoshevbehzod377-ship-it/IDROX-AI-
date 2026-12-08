
const MAX_HISTORY = 16;
const MAX_CHARS = 12000;

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", process.env.ALLOWED_ORIGIN || "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Faqat POST ishlaydi." });
  }

  try {
    const body = parseBody(req.body);
    const raw = Array.isArray(body.messages) ? body.messages :
      Array.isArray(body.history) ? body.history : [];

    const messages = normalize(raw);

    if (!messages.length) {
      const text = String(body.message || body.prompt || body.text || body.query || "").trim();
      if (text) messages.push({ role: "user", content: text.slice(0, MAX_CHARS) });
    }

    if (!messages.length) {
      return res.status(400).json({ ok: false, error: "Xabar bo'sh." });
    }

    const prompt = messages[messages.length - 1].content;
    const action = detectAction(body.action || body.mode || "auto", prompt);

    if (action === "image") {
      const result = await createImage(prompt, body);
      return res.status(200).json({ ok: true, type: "image", ...result });
    }

    if (action === "video") {
      const result = await createVideo(prompt, body);
      return res.status(200).json({ ok: true, type: "video", ...result });
    }

    const answer = await answerAI(messages, body);

    return res.status(200).json({
      ok: true,
      type: "chat",
      text: answer,
      reply: answer,
      answer: answer,
      content: answer,
      message: answer,
      choices: [{ message: { role: "assistant", content: answer } }]
    });

  } catch (error) {
    console.error("IDROX AI:", error);
    return res.status(error.statusCode || 500).json({
      ok: false,
      error: error.publicMessage || "Server xatosi. Qayta urinib ko'ring."
    });
  }
};

function parseBody(body) {
  if (!body) return {};
  if (typeof body === "string") {
    try { return JSON.parse(body); }
    catch { return { message: body }; }
  }
  return typeof body === "object" ? body : {};
}

function extractText(item) {
  if (typeof item === "string") return item;
  if (!item || typeof item !== "object") return "";
  if (typeof item.content === "string") return item.content;
  if (typeof item.text === "string") return item.text;
  if (typeof item.message === "string") return item.message;

  if (Array.isArray(item.content)) {
    return item.content.map(p => typeof p === "string" ? p : p?.text || "").join(" ");
  }
  if (Array.isArray(item.parts)) {
    return item.parts.map(p => typeof p === "string" ? p : p?.text || "").join(" ");
  }
  return "";
}

function normalize(list) {
  if (!Array.isArray(list)) return [];
  const result = [];

  for (const item of list.slice(-MAX_HISTORY)) {
    if (!item || typeof item !== "object" || item.role === "system") continue;
    const content = extractText(item).trim().slice(0, MAX_CHARS);
    if (!content) continue;

    const role = ["assistant", "model"].includes(item.role) ? "assistant" : "user";
    const previous = result[result.length - 1];

    if (previous && previous.role === role) {
      previous.content += "\n" + content;
    } else {
      result.push({ role, content });
    }
  }

  while (result.length && result[0].role !== "user") result.shift();
  return result;
}

function detectAction(action, prompt) {
  action = String(action).toLowerCase();

  if (["image", "img", "rasm"].includes(action)) return "image";
  if (["video", "vid"].includes(action)) return "video";
  if (["chat", "text", "search", "code"].includes(action)) return "chat";

  if (/(video|videoni).{0,50}(yarat|yas|tayyorla|generat)|video (yarat|yas|tayyorla)/i.test(prompt)) {
    return "video";
  }

  if (/(rasm|surat|image|picture|photo).{0,50}(yarat|chiz|generat|tayyorla)|rasm (chiz|yarat)|chizib ber/i.test(prompt)) {
    return "image";
  }

  return "chat";
}

function systemPrompt(extra = "") {
  const today = new Date().toLocaleDateString("uz-UZ", {
    timeZone: "Asia/Tashkent",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long"
  });

  return `Sen IDROX AI san.
Foydalanuvchi qaysi tilda yozsa, o'sha tilda javob ber.
O'zbek tilida ravon, tushunarli va imloviy to'g'ri yoz.
Dasturlash so'ralganda to'liq ishlaydigan kod ber.
Bilmagan narsangni to'qib chiqarmagin.
Bugungi sana: ${today}.
${extra}`;
}

async function fetchAPI(url, options, timeout = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function attachmentParts(files) {
  if (!Array.isArray(files)) return [];
  const parts = [];

  for (const file of files.slice(0, 3)) {
    if (!file || typeof file.data !== "string") continue;

    const match = file.data.match(/^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) continue;

    const mime = String(file.type || match[1]).toLowerCase();
    if (!mime.startsWith("image/") && mime !== "application/pdf") continue;
    if (match[2].length > 1500000) continue;

    parts.push({
      inline_data: {
        mime_type: mime,
        data: match[2]
      }
    });
  }

  return parts;
}

async function answerAI(messages, body) {
  const geminiKey = String(process.env.GEMINI_API_KEY || "").trim();
  const openRouterKey = String(process.env.OPENROUTER_API_KEY || "").trim();
  const tavilyKey = String(process.env.TAVILY_API_KEY || "").trim();

  if (!geminiKey && !openRouterKey) {
    throw apiError(503, "Gemini yoki OpenRouter API kaliti sozlanmagan.");
  }

  const last = messages[messages.length - 1].content;
  let searchInfo = "";

  const wantsSearch = body.webSearch === true ||
    /(internetdan qidir|internetda qidir|yangilik|bugun|hozirgi kurs|dollar kursi|ob-havo|ob havo|eng yangi)/i.test(last);

  if (wantsSearch && tavilyKey) {
    searchInfo = await searchWeb(last, tavilyKey);
  }

  const fileNames = Array.isArray(body.attachments)
    ? body.attachments.slice(0, 3).map(f => f.name || "fayl").join(", ")
    : "";

  const instructions = systemPrompt(
    searchInfo + (fileNames ? "\nBiriktirilgan fayllar: " + fileNames : "")
  );

  const errors = [];

  // GEMINI — asosiy AI
  if (geminiKey) {
    try {
      const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

      const contents = messages.map((m, i) => {
        const parts = [{ text: m.content }];

        if (i === messages.length - 1 && m.role === "user") {
          parts.push(...attachmentParts(body.attachments));
        }

        return {
          role: m.role === "assistant" ? "model" : "user",
          parts
        };
      });

      const url =
        "https://generativelanguage.googleapis.com/v1beta/models/" +
        encodeURIComponent(model) +
        ":generateContent?key=" +
        encodeURIComponent(geminiKey);

      const response = await fetchAPI(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: instructions }] },
          contents,
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 4096
          }
        })
      }, 30000);

      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        const answer = (data.candidates?.[0]?.content?.parts || [])
          .filter(p => !p.thought && typeof p.text === "string")
          .map(p => p.text)
          .join("")
          .trim();

        if (answer) return answer;
      }

      errors.push("Gemini: " + (data.error?.message || response.status));

    } catch (e) {
      errors.push("Gemini: " + e.message);
    }
  }

  // OPENROUTER — zaxira AI
  if (openRouterKey) {
    try {
      const model = process.env.OPENROUTER_MODEL || "openrouter/auto";

      const response = await fetchAPI(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + openRouterKey,
            "HTTP-Referer": process.env.APP_URL || "https://idrox-ai.vercel.app",
            "X-Title": "IDROX AI"
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: instructions },
              ...messages
            ],
            temperature: 0.35,
            max_tokens: 4096
          })
        },
        30000
      );

      const data = await response.json().catch(() => ({}));
      const answer = data.choices?.[0]?.message?.content;

      if (response.ok && answer) return String(answer).trim();

      errors.push("OpenRouter: " + (data.error?.message || response.status));

    } catch (e) {
      errors.push("OpenRouter: " + e.message);
    }
  }

  throw apiError(
    503,
    "AI javob bermadi. API kalitlari, model nomi va limitlarni tekshiring. " +
    errors.join(" | ")
  );
}

async function searchWeb(query, key) {
  try {
    const response = await fetchAPI("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: key,
        query: query.slice(0, 400),
        max_results: 5,
        include_answer: true
      })
    }, 12000);

    const data = await response.json().catch(() => ({}));
    if (!response.ok) return "";

    const results = [];
    if (data.answer) results.push("Xulosa: " + data.answer);

    for (const item of (data.results || []).slice(0, 5)) {
      results.push(
        "- " + (item.title || "Manba") + ": " +
        String(item.content || "").slice(0, 600) +
        (item.url ? " URL: " + item.url : "")
      );
    }

    return results.length
      ? "Internet qidiruvi:\n" + results.join("\n")
      : "";

  } catch {
    return "";
  }
}

// RASM YARATISH
async function createImage(prompt, body) {
  const description = String(body.imagePrompt || prompt).trim().slice(0, 1500);

  if (!description) throw apiError(400, "Rasm tavsifini yozing.");

  const model = process.env.POLLINATIONS_MODEL || "flux";
  const params = new URLSearchParams({
    model,
    nologo: "true",
    safe: "true"
  });

  const imageUrl =
    "https://image.pollinations.ai/prompt/" +
    encodeURIComponent(description) +
    "?" + params.toString();

  return {
    text: "Rasm yaratish so'rovi yuborildi.",
    reply: "Rasm yaratish so'rovi yuborildi.",
    imageUrl,
    provider: "Pollinations"
  };
}

// VIDEO YARATISH
async function createVideo(prompt, body) {
  const endpoint = String(process.env.VIDEO_API_URL || "").trim();
  const key = String(process.env.VIDEO_API_KEY || "").trim();

  if (!endpoint || !key) {
    throw apiError(503, "Video API hali ulanmagan. VIDEO_API_URL va VIDEO_API_KEY kerak.");
  }

  const response = await fetchAPI(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key
    },
    body: JSON.stringify({
      prompt: String(body.videoPrompt || prompt).slice(0, 2000),
      duration: Number(body.duration || 5),
      aspect_ratio: body.aspectRatio || "16:9"
    })
  }, 45000);

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw apiError(502, "Video xizmati xato qaytardi.");
  }

  const videoUrl =
    data.video_url || data.url || data.output?.url || null;

  return {
    text: "Video yaratish so'rovi qabul qilindi.",
    reply: "Video yaratish so'rovi qabul qilindi.",
    videoUrl,
    jobId: data.id || data.request_id || null,
    status: data.status || "submitted"
  };
}

function apiError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.publicMessage = message;
  return error;
      }
    
