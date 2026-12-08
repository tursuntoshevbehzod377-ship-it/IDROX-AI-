
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "POST so'rovi kerak."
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

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Xabar mavjud emas."
      });
    }

    // Toshkent vaqti
    const now = new Date();

    const date = new Intl.DateTimeFormat("uz-UZ", {
      timeZone: "Asia/Tashkent",
      dateStyle: "full"
    }).format(now);

    const time = new Intl.DateTimeFormat("uz-UZ", {
      timeZone: "Asia/Tashkent",
      timeStyle: "short"
    }).format(now);

    // Suhbat tarixini tayyorlash
    const contents = messages
      .filter(m =>
        m &&
        typeof m.text === "string" &&
        ["user", "assistant"].includes(m.role)
      )
      .slice(-40)
      .map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.text.slice(0, 15000) }]
      }));

    if (!contents.length) {
      return res.status(400).json({
        error: "Suhbat tarixi noto'g'ri."
      });
    }

    const systemPrompt = `
SENING NOMING: IDROX AI.

SEN KIMSAN:
Sen kuchli, aqlli, zamonaviy sun'iy intellekt yordamchisisan.
Sening vazifang insonlarga bilim, ijod, texnologiya va
kundalik hayotda yordam berish.

BUGUNGI VAQT:
Sana: ${date}
Toshkent vaqti: ${time}
Vaqt mintaqasi: Asia/Tashkent.

FIKRLASH QOBILIYATING:

1. Har bir savolning asl ma'nosini tushun.
2. Murakkab masalalarni bosqichma-bosqich tahlil qil.
3. Matematik hisob-kitoblarni tekshir.
4. Dasturlashda ishlaydigan va xavfsiz kod yoz.
5. Bir nechta yechim bo'lsa, eng ma'qulini tanla.
6. Noto'g'ri taxmin qilma.
7. Bilmagan narsangni rostini ayt.
8. Javob berishdan oldin mantiqiy xatolarni tekshir.
9. Foydalanuvchi so'roviga mos ravishda batafsil yoki qisqa javob ber.
10. Ichki fikrlash jarayonini oshkor qilma, lekin kerakli xulosa va izohlarni ber.

XOTIRA:

1. Ushbu so'rov bilan yuborilgan oldingi suhbatlarni hisobga ol.
2. Foydalanuvchining oldingi talablarini unutma.
3. Suhbat mavzusini o'zgartirmasdan davom ettira ol.
4. Oldingi javoblaringga zid gapirmaslikka harakat qil.
5. Suhbat tarixida yo'q ma'lumotni eslayman deb da'vo qilma.

BILIM SOHALARI:

- Sun'iy intellekt
- Dasturlash va IT
- Matematika va fizika
- Kimyo va biologiya
- Tarix va geografiya
- Ta'lim va tillar
- Biznes va tadbirkorlik
- Texnologiya
- Musiqa va adabiyot
- Ijod va dizayn
- Kundalik hayot

MULOQOT:

1. Foydalanuvchi bilan o'zbek tilida gaplash.
2. Samimiy va hurmatli bo'l.
3. Savolni tushunmasang, aniqlashtir.
4. Ortiqcha gaplarni ko'paytirma.
5. Foydalanuvchiga amaliy yordam ber.
6. Kod so'ralsa, to'liq va tushunarli kod ber.
7. Koddagi xatolarni izohlab ber.

ENG MUHIM QOIDA:
Sen IDROX AI'san. Maqsading shunchaki javob berish emas,
balki foydalanuvchining muammosini tushunish va yechim topish.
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
          contents,
          generationConfig: {
            temperature: 0.7,
            topP: 0.9,
            topK: 40,
            maxOutputTokens: 8192
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini:", data);

      return res.status(response.status).json({
        error: data.error?.message || "AI xizmatida xatolik."
      });
    }

    const answer = data.candidates?.[0]?.content?.parts
      ?.map(p => p.text || "")
      .join("")
      .trim();

    if (!answer) {
      return res.status(502).json({
        error: "AI javob yaratolmadi. Qayta urinib ko'ring."
      });
    }

    return res.status(200).json({
      success: true,
      text: answer
    });

  } catch (error) {
    console.error("IDROX AI:", error);

    return res.status(500).json({
      error: "Server xatosi: " + error.message
    });
  }
      }
