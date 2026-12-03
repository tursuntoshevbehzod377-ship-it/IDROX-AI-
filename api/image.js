
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Faqat POST so'rovi qabul qilinadi"
    });
  }

  const key = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_IMAGE_MODEL;

  if (!key) {
    return res.status(500).json({
      error: "OPENROUTER_API_KEY sozlanmagan"
    });
  }

  if (!model) {
    return res.status(500).json({
      error: "OPENROUTER_IMAGE_MODEL sozlanmagan"
    });
  }

  try {
    const prompt = req.body?.prompt;

    if (typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({
        error: "Rasm tavsifi kiritilmadi"
      });
    }

    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${key}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://idrox-ai.vercel.app",
          "X-Title": "IDROX AI"
        },
        body: JSON.stringify({
          model: model,
          messages: [
            {
              role: "user",
              content: prompt.trim()
            }
          ],
          modalities: ["image", "text"]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        error:
          data.error?.message ||
          "OpenRouter rasm yaratish xizmati xatosi"
      });
    }

    const message = data.choices?.[0]?.message;

    let imageUrl =
      message?.images?.[0]?.image_url?.url ||
      message?.images?.[0]?.url;

    if (!imageUrl && Array.isArray(message?.content)) {
      const imagePart = message.content.find(
        item =>
          item.type === "image_url" ||
          item.type === "image"
      );

      imageUrl =
        imagePart?.image_url?.url ||
        imagePart?.image_url ||
        imagePart?.url;
    }

    if (!imageUrl) {
      return res.status(502).json({
        error:
          "Model rasm qaytarmadi. Tanlangan model rasm yaratishni qo'llashi kerak."
      });
    }

    return res.status(200).json({
      imageUrl: imageUrl
    });

  } catch (error) {
    console.error("IDROX AI IMAGE:", error);

    return res.status(500).json({
      error: "Rasm yaratish serverida xatolik yuz berdi"
    });
  }
}
