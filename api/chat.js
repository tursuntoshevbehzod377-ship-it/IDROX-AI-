
const MAX_HISTORY = 16;
const MAX_CHARS = 12000;
const MAX_FILES = 3;

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", process.env.ALLOWED_ORIGIN || "*");
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method === "OPTIONS") return res.status(204).end();

  if (req.method !== "POST") {
    return res.status(405).json({
      ok: false,
      error: "Faqat POST so'rovi qabul qilinadi."
    });
  }

  try {
    const body = parseBody(req.body);

    const rawMessages = Array.isArray(body.messages)
      ? body.messages
      : Array.isArray(body.history)
      ? body.history
      : [];

    const messages = normalizeMessages(rawMessages);

    if (!messages.length) {
      const single = String(
        body.message || body.prompt || body.text || body.query || ""
      ).trim();

      if (single) {
        messages.push({
          role: "user",
          content: single.slice(0, MAX_CHARS)
        });
      }
    }

    if (!messages.length) {
      return res.status(400).json({
        ok: false,
        error: "Xabar bo'sh."
      });
    }

    const lastMessage = messages[messages.length - 1].content;
    const requestedAction = String(body.action || body.mode || "auto").toLowerCase();

    const action = detectAction(requestedAction, messages, lastMessage);

    // RASM YARATISH
    if (action === "image") {
      const result = createImage(lastMessage, body, messages);

      return res.status(200).json({
        ok: true,
        type: "image",
        ...result
      });
    }

    // VIDEO YARATISH
    if (action === "video") {
      const result = await createVideo(lastMessage, body);

      return res.status(200).json({
        ok: true,
        type: "video",
        ...result
      });
    }

    // ODDIY AI SUHBATI
    const answer = await answerChat(messages, body);

    return res.status(200).json({
      ok: true,
      type: "chat",
      reply: answer,
      text: answer,
      answer,
      content: answer,
      message: answer,
      choices: [{
        message: {
          role: "assistant",
          content: answer
        }
      }]
    });

  } catch (error) {
    console.error("IDROX API error:", error);

    return res.status(error.statusCode || 500).json({
      ok: false,
      error: error.publicMessage ||
        "Serverda xatolik yuz berdi. Keyinroq qayta urinib ko'ring."
    });
  }
};

// BODY
function parseBody(input) {
  if (!input) return {};

  if (typeof input === "string") {
    try {
      return JSON.parse(input);
    } catch {
      return { message: input };
    }
  }

  return typeof input === "object" ? input : {};
}

// XABAR MATNINI AJRATISH
function extractText(item) {
  if (typeof item === "string") return item;
  if (!item || typeof item !== "object") return "";

  if (typeof item.content === "string") return item.content;
  if (typeof item.text === "string") return item.text;
  if (typeof item.message === "string") return item.message;

  if (Array.isArray(item.content)) {
    return item.content.map(p =>
      typeof p === "string" ? p : (p?.text || p?.content || "")
    ).join(" ");
  }

  if (Array.isArray(item.parts)) {
    return item.parts.map(p =>
      typeof p === "string" ? p : (p?.text || "")
    ).join(" ");
  }

  return "";
}

// SUHBAT TARIXI
function normalizeMessages(list) {
  if (!Array.isArray(list)) return [];

  const result = [];

  for (const item of list.slice(-MAX_HISTORY)) {
    if (!item || typeof item !== "object") continue;
    if (item.role === "system") continue;

    const content = extractText(item)
      .trim()
      .slice(0, MAX_CHARS);

    if (!content) continue;

    const role = ["assistant", "model"].includes(item.role)
      ? "assistant"
      : "user";

    const previous = result[result.length - 1];

    if (previous && previous.role === role) {
      previous.content += "\n" + content;
    } else {
      result.push({ role, content });
    }
  }

  while (result.length && result[0].role !== "user") {
    result.shift();
  }

  return result;
}

// MATNNI NORMALIZATSIYA QILISH
function normalizeForMatch(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFC")
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

// AVTOMATIK FUNKSIYANI ANIQLASH
function detectAction(requested, messages, prompt) {
  if (["image", "img", "rasm", "picture", "photo"].includes(requested)) {
    return "image";
  }

  if (["video", "vid"].includes(requested)) {
    return "video";
  }

  if (["chat", "text", "search", "code"].includes(requested)) {
    return "chat";
  }

  if (requested !== "auto") return "chat";

  const text = normalizeForMatch(prompt);

  // O'ZBEKCHA, TURKCHA, INGLIZCHA VA RUSCHA RASM BUYRUQLARI
  const imageVerbs =
    /\b(chiz|chizib|chizing|çiz|çiziver|draw|generate|create|make|нарисуй|создай|сгенерируй|yarat|yaratib|tayyorla|oluştur)\b/i;

  const imageNouns =
    /\b(rasm|rasmni|surat|suratni|tasvir|image|picture|photo|fotoğraf|resim|изображение|картинка)\b/i;

  const imageRequest =
    (imageNouns.test(text) && imageVerbs.test(text)) ||
    /\b(chiz|çiz|draw|нарисуй)\b.{0,100}\b(it|kuchuk|kuchukcha|mushuk|maymun|dog|cat|puppy|kitten|köpek|kedi)\b/i.test(text) ||
    /\b(it|kuchuk|kuchukcha|mushuk|maymun|dog|cat|puppy|kitten|köpek|kedi)\b.{0,100}\b(chiz|çiz|draw|нарисуй)\b/i.test(text);

  if (imageRequest) return "image";

  // VIDEO BUYRUQLARI
  const videoNoun = /\b(video|videoni|ролик|видео)\b/i;
  const videoVerb = /\b(yarat|yas|tayyorla|generat|create|make|generate|создай|сделай)\b/i;

  if (
    (videoNoun.test(text) && videoVerb.test(text)) ||
    /\b(video yarat|video yas|video tayyorla|create a video|make a video)\b/i.test(text)
  ) {
    return "video";
  }

  // OLDINGI SUHBATDA RASM HAQIDA SAVOL BERILGANMI?
  const previousAssistant = [...messages.slice(0, -1)]
    .reverse()
    .find(m => m.role === "assistant");

  const assistantAskedForImage = previousAssistant &&
    /(qanday|qaysi).{0,50}(rasm|surat|tasvir)|rasm.{0,70}(xohlaysiz|tasvirlab|chizib|yaratib)|surat.{0,60}(xohlaysiz|tasvirlab)|tasvirlab bersangiz|what kind of (image|picture|photo)/i.test(
      previousAssistant.content
    );

  const shortSubject =
    text.length > 0 &&
    text.length <= 100 &&
    !/[?\n]/.test(text) &&
    !/^(salom|assalomu alaykum|rahmat|ha|yo'q|yoq|ok|mayli)\b/i.test(text);

  // Masalan, "Qanday rasm?" degan savoldan keyin "Maymun" javobi.
  if (assistantAskedForImage && shortSubject) {
    return "image";
  }

  // OLDINGI SUHBATDA VIDEO HAQIDA SAVOL BERILGANMI?
  const assistantAskedForVideo = previousAssistant &&
    /(qanday|qaysi).{0,50}video|video.{0,60}(xohlaysiz|tasvirlab|tayyorlay)/i.test(
      previousAssistant.content
    );

  if (assistantAskedForVideo && shortSubject) {
    return "video";
  }

  return "chat";
}

// SANA
function getTodayUz() {
  return new Date().toLocaleDateString("uz-UZ", {
    timeZone: "Asia/Tashkent",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long"
  });
}

// AI KO'RSATMALARI
function buildSystemPrompt(extra = "") {
  return [
    "Sen IDROX AI san: aqlli, foydali va ko'p tilli yordamchi.",
    "Foydalanuvchi qaysi tilda yozsa, o'sha tilda ravon va tabiiy javob ber.",
    "O'zbek tilida imlo qoidalariga rioya qil.",
    "Turkcha, o'zbekcha, inglizcha va ruscha buyruqlarni tushun.",
    "Tarjima so'ralganda aniq va to'g'ri tarjima ber.",
    "Dasturlash so'ralganda to'liq, ishlaydigan kod yoz.",
    "Oddiy matnda ortiqcha Markdown belgilarini ishlatma.",
    "Bilmagan narsangni to'qib chiqarmagin.",
    "Rasm yaratish vositasi chaqirilmagan bo'lsa, rasm yaratdim deb aytma.",
    "Bugungi sana (Toshkent): " + getTodayUz() + ".",
    extra
  ].filter(Boolean).join("\n");
}

// MARKDOWN TOZALASH
function cleanText(value) {
  let text = String(value || "");
  const pieces = text.split(/(```[\s\S]*?```)/g);

  text = pieces.map((part, index) => {
    if (index % 2 === 1) return part;
    return part.replace(/\*\*/g, "");
  }).join("");

  return text
    .replace(/^\s*constraints\s*:[\s\S]*?(?=\n\s*\n|$)/i, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// FAYLLAR
function summarizeAttachments(attachments) {
  if (!Array.isArray(attachments) || !attachments.length) return "";

  const names = attachments.slice(0, MAX_FILES)
    .map(f => String(f?.name || "fayl").slice(0, 100));

  return "Foydalanuvchi fayl biriktirdi: " +
    names.join(", ") +
    ". Agar fayl mazmuni modelga uzatilmagan bo'lsa, uni ko'rdim deb aytma.";
}

function buildGeminiAttachmentParts(attachments) {
  if (!Array.isArray(attachments)) return [];

  const parts = [];

  for (const file of attachments.slice(0, MAX_FILES)) {
    if (!file || typeof file.data !== "string") continue;

    const match = file.data.match(
      /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/
    );

    if (!match || match[2].length > 1400000) continue;

    const mimeType = String(file.type || match[1]).toLowerCase();

    if (!mimeType.startsWith("image/") &&
        mimeType !== "application/pdf") {
      continue;
    }

    parts.push({
      inline_data: {
        mime_type: mimeType,
        data: match[2]
      }
    });
  }

  return parts;
}

// VAQT CHEGARASI
async function fetchWithTimeout(url, options = {}, timeoutMs = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

// ASOSIY AI
async function answerChat(messages, body) {
  const geminiKey = String(process.env.GEMINI_API_KEY || "").trim();
  const openRouterKey = String(process.env.OPENROUTER_API_KEY || "").trim();
  const tavilyKey = String(process.env.TAVILY_API_KEY || "").trim();

  if (!geminiKey && !openRouterKey) {
    throw publicError(
      503,
      "GEMINI_API_KEY yoki OPENROUTER_API_KEY sozlanmagan."
    );
  }

  const last = messages[messages.length - 1].content;

  const wantsSearch =
    body.webSearch === true ||
    /(internetdan qidir|internetda qidir|web search|yangilik|bugun|hozirgi kurs|dollar kursi|ob-havo|ob havo|eng yangi|so'nggi xabar)/i.test(last);

  let searchContext = "";

  if (wantsSearch && tavilyKey) {
    searchContext = await searchWeb(last, tavilyKey);
  }

  const extra = [
    searchContext,
    summarizeAttachments(body.attachments)
  ].filter(Boolean).join("\n\n");

  const instructions = buildSystemPrompt(extra);
  const errors = [];

  // GEMINI
  if (geminiKey) {
    try {
      // Vercel Environment Variables ichida GEMINI_MODEL belgilanadi.
      const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

      const contents = messages.map((message, index) => {
        const parts = [{ text: message.content }];

        if (index === messages.length - 1 && message.role === "user") {
          parts.push(...buildGeminiAttachmentParts(body.attachments));
        }

        return {
          role: message.role === "assistant" ? "model" : "user",
          parts
        };
      });

      const url =
        "https://generativelanguage.googleapis.com/v1beta/models/" +
        encodeURIComponent(model) +
        ":generateContent?key=" +
        encodeURIComponent(geminiKey);

      const response = await fetchWithTimeout(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: instructions }]
          },
          contents,
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 4096
          }
        })
      }, 30000);

      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        const answer = cleanText(
          (data.candidates?.[0]?.content?.parts || [])
            .filter(p => !p.thought && typeof p.text === "string")
            .map(p => p.text)
            .join("")
        );

        if (answer) return answer;
      }

      errors.push("Gemini: " + (data.error?.message || response.status));

    } catch (error) {
      errors.push(
        "Gemini: " +
        (error.name === "AbortError" ? "vaqt tugadi" : error.message)
      );
    }
  }

  // OPENROUTER ZAXIRA AI
  if (openRouterKey) {
    try {
      const model = process.env.OPENROUTER_MODEL || "openrouter/auto";

      const response = await fetchWithTimeout(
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

      const answer = cleanText(
        data.choices?.[0]?.message?.content
      );

      if (response.ok && answer) return answer;

      errors.push(
        "OpenRouter: " +
        (data.error?.message || response.status)
      );

    } catch (error) {
      errors.push(
        "OpenRouter: " +
        (error.name === "AbortError" ? "vaqt tugadi" : error.message)
      );
    }
  }

  throw publicError(
    503,
    "AI javob bera olmadi. API kaliti, model yoki OpenRouter kreditlarini tekshiring. " +
    errors.join(" | ")
  );
}

// TAVILY INTERNET QIDIRUVI
async function searchWeb(query, apiKey) {
  try {
    const response = await fetchWithTimeout(
      "https://api.tavily.com/search",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: apiKey,
          query: query.slice(0, 400),
          search_depth: "basic",
          max_results: 5,
          include_answer: true
        })
      },
      12000
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) return "";

    const lines = [];

    if (data.answer) {
      lines.push("Qidiruv xulosasi: " + data.answer);
    }

    for (const item of (data.results || []).slice(0, 5)) {
      if (item.title || item.content) {
        lines.push(
          "- " + (item.title || "Manba") +
          ": " + String(item.content || "").slice(0, 600) +
          (item.url ? " URL: " + item.url : "")
        );
      }
    }

    return lines.length
      ? "Internet qidiruvi natijalari:\n" + lines.join("\n")
      : "";

  } catch {
    return "";
  }
}

// RASM YARATISH
function createImage(prompt, body, messages) {
  let description = String(
    body.imagePrompt || prompt
  ).trim().slice(0, 1500);

  if (!description) {
    throw publicError(400, "Rasm uchun tavsif yozing.");
  }

  const previousAssistant = [...messages.slice(0, -1)]
    .reverse()
    .find(m => m.role === "assistant");

  const wasFollowup = previousAssistant &&
    /(qanday|qaysi).{0,50}(rasm|surat|tasvir)|rasm.{0,70}(xohlaysiz|tasvirlab|chizib|yaratib)|surat.{0,60}(xohlaysiz|tasvirlab)|tasvirlab bersangiz|what kind of (image|picture|photo)/i.test(
      previousAssistant.content
    );

  if (wasFollowup && description.length < 120) {
    description =
      "The exact main subject of this image must be: " +
      description +
      ". Show this subject clearly and prominently. Do not replace it with a different person, animal, or object. High quality, detailed image.";
  } else {
    description =
      "Create an image matching this exact request: " +
      description +
      ". The main subject must match the user's requested subject exactly. Do not substitute a different person, animal, or object.";
  }

  const model = String(
    process.env.POLLINATIONS_MODEL || "flux"
  ).trim();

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
    text: "",
    reply: "",
    imageUrl,
    prompt: description,
    provider: "Pollinations"
  };
}

// VIDEO YARATISH
async function createVideo(prompt, body) {
  const endpoint = String(process.env.VIDEO_API_URL || "").trim();
  const apiKey = String(process.env.VIDEO_API_KEY || "").trim();

  if (!endpoint || !apiKey) {
    throw publicError(
      503,
      "Video API ulanmagan. VIDEO_API_URL va VIDEO_API_KEY kerak."
    );
  }

  const response = await fetchWithTimeout(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + apiKey
    },
    body: JSON.stringify({
      prompt: String(body.videoPrompt || prompt).trim().slice(0, 2000),
      duration: Number(body.duration || 5),
      aspect_ratio: body.aspectRatio || "16:9"
    })
  }, 45000);

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw publicError(
      502,
      "Video xizmati xato qaytardi: " +
      (data.message || data.error?.message || response.status)
    );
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

// XATOLIK
function publicError(statusCode, publicMessage) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  return error;
      }
    
