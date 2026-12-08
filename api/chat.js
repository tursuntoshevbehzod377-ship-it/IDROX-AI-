export const config = {
  runtime: "nodejs"
};

async function readRequestBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "string") {
      try {
        return JSON.parse(req.body);
      } catch {
        return { message: req.body };
      }
    }
    if (typeof req.body === "object") {
      return req.body;
    }
  }

  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({ message: raw });
      }
    });
    req.on("error", () => resolve({}));
  });
}

function extractItemText(item) {
  if (!item) return "";
  if (typeof item === "string") return item;
  if (typeof item.content === "string") return item.content;
  if (typeof item.text === "string") return item.text;
  if (typeof item.message === "string") return item.message;
  if (Array.isArray(item.content)) {
    return item.content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part.text === "string") return part.text;
        if (part && typeof part.content === "string") return part.content;
        return "";
      })
      .join(" ");
  }
  if (Array.isArray(item.parts)) {
    return item.parts
      .map((part) => (typeof part === "string" ? part : part?.text || ""))
      .join(" ");
  }
  return "";
}

function cleanReplyText(raw) {
  return String(raw || "")
    .replace(/\*\*/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export default async function handler(req, res) {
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
    const body = await readRequestBody(req);

    const sourceList = Array.isArray(body?.messages)
      ? body.messages
      : Array.isArray(body?.history)
      ? body.history
      : [];

    const messages = [];
    for (const item of sourceList.slice(-8)) {
      if (!item || typeof item !== "object") continue;
      if (item.role === "system") continue;

      const text = cleanReplyText(extractItemText(item));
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
      const directText = cleanReplyText(
        body?.message || body?.prompt || body?.text || body?.query || body?.input || ""
      );
      if (directText) {
        messages.push({ role: "user", content: directText });
      }
    }

    if (messages.length === 0) {
      return res.status(400).json({ error: "Xabar matni topilmadi" });
    }

    if (messages[0].role !== "user") {
      messages.shift();
    }

    const openRouterKey = String(process.env.OPENROUTER_API_KEY || "").trim();
    const geminiKey = String(process.env.GEMINI_API_KEY || "").trim();

    if (!openRouterKey && !geminiKey) {
      return res.status(500).json({
        error: "Vercel Environment Variables da OPENROUTER_API_KEY yoki GEMINI_API_KEY yo'q"
      });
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
      "Sen IDROX AI san. O'zbek tilida aniq, tushunarli va to'liq javob ber. " +
      "Bugungi sana (Toshkent): " +
      todayUz +
      ". " +
      "Matnda ** yulduzchalarini ishlatma. " +
      "Qisqa yoki yarim yozilgan savollarni oldingi suhbatga bog'lab tushun va javob ber.";

    const sendOk = (rawText) => {
      const cleaned = cleanReplyText(rawText);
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
    };

    const errors = [];

    if (openRouterKey) {
      const orModels = [
        "openrouter/free",
        "meta-llama/llama-3.3-70b-instruct
        
