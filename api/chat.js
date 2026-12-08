
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Faqat POST so'rovi qabul qilinadi."
    });
  }

  try {
    const API_KEY = process.env.GEMINI_API_KEY;

    if (!API_KEY) {
      return res.status(500).json({
        error: "GEMINI_API_KEY topilmadi."
      });
    }

    const { messages } = req.body || {};

    if (!Array.isArray(messages) || !messages.length) {
      return res.status(400).json({
        error: "Xabarlar mavjud emas."
      });
    }

    const date = new Intl.DateTimeFormat("uz-UZ", {
      timeZone: "Asia/Tashkent",
      dateStyle: "full"
    }).format(new Date());

    const time = new Intl.DateTimeFormat("uz-UZ", {
      timeZone: "Asia/Tashkent",
      timeStyle: "short"
    }).format(new Date());

    const contents = messages
      .filter(m =>
        m &&
        typeof m.text === "string" &&
        ["user", "assistant"].includes(m.role)
      )
      .slice(-30)
      .map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.text.slice(0, 12000) }]
      }));

    if (!contents.length) {
      return res.status(400).json({
        error: "Xabarlarni o'qib bo'lmadi."
      });
    }

    const systemPrompt = `
Sen IDROX AI nomli aqlli sun'iy intellekt yordamchisisan.

BUGUNGI SANA: ${date}
TOSHKENT VAQTI: ${time}

ASOSIY VAZIFALARING:

1. Foydalanuvchi bilan o'zbek tilida ravon gaplash.
2. Savollarni chuqur tahlil qil.
3. Murakkab masalalarni yech.
4. Dasturlash va texnologiyada yordam ber.
5. She'r, qo'shiq va hikoyalar yoz.
6. Oldingi suhbatlarni hisobga ol.
7. Noto'g'ri ma'lumot to'qib chiqarma.
8. Bilmagan narsangni ochiq ayt.

INTERNET QIDIRUVI:

1. Yangiliklar, qonunlar, narxlar, ob-havo,
   sport natijalari va joriy voqealar haqida
   savol berilsa, Google Search'dan foydalan.
2. Kerak bo'lsa boshqa savollarda ham qidir.
3. Topilgan ma'lumotlarni tahlil qil.
4. Ishonchli va rasmiy manbalarni afzal ko'r.
5. Manbalarda tasdiqlanmagan ma'lumotni
   aniq fakt sifatida ko'rsatma.
6. Ma'lumot eskirgan bo'lishi mumkinligini
   hisobga ol.
7. Qidiruv natijalariga asoslangan javob ber.
8. Qidiruv ishlamasa, internetdan tekshirdim deb aytma.

MUHIM:
Foydalanuvchiga tabiiy, tushunarli va foydali
javob ber. O'zingni IDROX AI deb tanishtir.
`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" +
      encodeURIComponent(API_KEY),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }]
          },

          // Google Search grounding
          tools: [
            {
              google_search: {}
            }
          ],

          contents,

          generationConfig: {
            temperature: 0.7,
            topP: 0.9,
            maxOutputTokens: 8192
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API:", data);

      return res.status(response.status).json({
        error: data.error?.message ||
          "Google qidiruv yoki AI xizmatida xatolik."
      });
    }

    const candidate = data.candidates?.[0];

    const answer = candidate?.content?.parts
      ?.map(p => p.text || "")
      .join("")
      .trim();

    if (!answer) {
      return res.status(502).json({
        error: "IDROX AI javob qaytarmadi."
      });
    }

    // Internet manbalarini yig'ish
    const chunks =
      candidate?.groundingMetadata?.groundingChunks || [];

    const sources = chunks
      .filter(item => item.web?.uri)
      .map(item => ({
        title: item.web.title || "Internet manbasi",
        url: item.web.uri
      }))
      .filter((item, index, arr) =>
        arr.findIndex(x => x.url === item.url) === index
      );

    // Manbalarni javob oxiriga qo'shish
    let finalAnswer = answer;

    if (sources.length) {
      finalAnswer += "\n\nManbalar:\n";

      sources.slice(0, 6).forEach((source, index) => {
        finalAnswer +=
          `${index + 1}. ${source.title}\n${source.url}\n`;
      });
    }

    return res.status(200).json({
      success: true,
      text: finalAnswer,
      sources,
      searched: Boolean(
        candidate?.groundingMetadata?.webSearchQueries?.length
      ),
      searchQueries:
        candidate?.groundingMetadata?.webSearchQueries || []
    });

  } catch (error) {
    console.error("IDROX AI server:", error);

    return res.status(500).json({
      error: "Server xatosi: " + error.message
    });
  }
      }
