

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Faqat POST so'rovi qabul qilinadi"
    });
  }

  const key = process.env.GEMINI_API_KEY;

  if (!key) {
    return res.status(500).json({
      error: "Gemini API kaliti sozlanmagan"
    });
  }

  try {
    const prompt = req.body?.prompt;

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({
        error: "Rasm uchun tavsif yozing"
      });
    }

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/imagen-4.0-generate-001:predict?key=" + key,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          instances: [
            {
              prompt: prompt.trim()
            }
          ],
          parameters: {
            sampleCount: 1,
            aspectRatio: "1:1"
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Rasm yaratishda xatolik"
      });
    }

    const image = data.predictions?.[0]?.bytesBase64Encoded;

    if (!image) {
      return res.status(502).json({
        error: "AI rasm qaytarmadi"
      });
    }

    return res.status(200).json({
      success: true,
      image: "data:image/png;base64," + image
    });

  } catch (error) {
    return res.status(500).json({
      error: error.message || "Server xatosi"
    });
  }
}
  
