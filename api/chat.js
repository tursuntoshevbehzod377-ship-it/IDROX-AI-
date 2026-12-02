import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Faqat POST" });

  try {
    const { message, type, image, history = [], userName = "" } = req.body;

    if (type === "draw" || type === "edit") {
      let baseDescription = message || "artistic masterpiece";

      if (type === "edit" && image) {
        const base64Data = image.split(",")[1];
        const mimeType = image.split(";")[0].split(":")[1] || "image/jpeg";
        const visionRes = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: [
            { inlineData: { data: base64Data, mimeType } },
            `Describe the main subject and composition of this image in detail in English, then apply this user edit request: "${message}". Return ONLY the final detailed English image generation prompt, nothing else.`
          ]
        });
        baseDescription = visionRes.text.trim();
      } else {
        const promptRes = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: `Translate this request into a rich, detailed English image prompt (8k, cinematic lighting, photorealistic). Return ONLY the prompt: "${message}"`
        });
        baseDescription = promptRes.text.trim();
      }

      const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(baseDescription)}?model=flux&width=1024&height=1024&nologo=true&enhance=true`;
      return res.status(200).json({ type: "image", result: imageUrl });
    }

    const contextText = history
      .filter(h => !h.isImage)
      .map(h => `${h.sender === "user" ? "Foydalanuvchi" : "IDROX AI"}: ${h.content}`)
      .join("\n");

    const systemPrompt = `Sen IDROX AI — aqlli, samimiy va kuchli o'zbekcha sun'iy intellekt yordamchisan. ${userName ? `Foydalanuvchining ismi: ${userName}.` : ""} Oldingi suhbatlar tarixini doim eslab qol va unga tayanib javob ber.\n\nOldingi suhbat:\n${contextText}\n\nYangi xabar: ${message}`;

    const aiResponse = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: systemPrompt
    });

    return res.status(200).json({ type: "text", result: aiResponse.text });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "API kalitni Vercel'ga kiritish kerak yoki serverda xatolik." });
  }
}

