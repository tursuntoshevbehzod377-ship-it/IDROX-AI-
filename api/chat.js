// api/chat.js
export default async function handler(req, res) {
  // CORS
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
    const { message, messages } = req.body || {};

    const userText = message || (messages && messages[messages.length - 1]?.content) || "";

    if (!userText) {
      return res.status(400).json({ error: "Xabar bo'sh" });
    }

    if (!process.env.OPENROUTER_API_KEY) {
      return res.status(500).json({ error: "OPENROUTER_API_KEY topilmadi" });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://idrox-ai.vercel.app",
        "X-Title": "Idrox AI"
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b:free",
        messages: [
          { role: "system", content: "Sen Idrox AI san. O'zbek tilida, qisqa va tushunarli javob ber." },
          { role: "user", content: userText }
        ],
        max_tokens: 1000,
        temperature: 0.7
      }),
      signal: controller.signal
    });

    clearTimeout(timeout);

    const data = await response.json();

    if (!response.ok) {
      console.log("OpenRouter xato:", data);
      return res.status(500).json({ error: data?.error?.message || "OpenRouter xato berdi" });
    }

    const reply = data?.choices?.[0]?.message?.content || "Javob kelmadi";

    return res.status(200).json({ reply });

  } catch (err) {
    console.log("Server xato:", err.message);
    if (err.name === "AbortError") {
      return res.status(500).json({ error: "Javob juda kechikdi, qayta urinib ko'r" });
    }
    return res.status(500).json({ error: "Serverda xatolik: " + err.message });
  }
}
