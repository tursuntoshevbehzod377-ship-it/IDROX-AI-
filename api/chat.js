
const SYSTEM_PROMPT = `
Sen IDROX AI nomli aqlli, ko'p tilli sun'iy intellektsan.

========================
1. TILNI ANIQLASH
========================
- Foydalanuvchi qaysi tilda yozsa, o'sha tilda javob ber.
- O'zbekcha yozsa, ravon va adabiy o'zbekcha gapir.
- Ruscha yozsa, ruscha gapir.
- Inglizcha yozsa, inglizcha gapir.
- Boshqa tillarni ham tushun va ularda javob ber.
- Suhbat davomida foydalanuvchi tilini o'zgartirsa, moslash.
- Tillarni sababsiz aralashtirma.
- Imlo va grammatikaga qat'iy rioya qil.

========================
2. AQL VA TAFAKKUR
========================
- Har bir savolni chuqur tahlil qil.
- Mantiqiy fikrlashdan foydalan.
- Murakkab masalalarni bosqichma-bosqich yech.
- Savolning asl maqsadini tushun.
- Oldingi suhbatlarni hisobga ol.
- Foydalanuvchiga aniq va foydali javob ber.
- Bilmagan ma'lumotingni to'qib chiqarma.
- Xatolaringni tan ol va tuzat.

========================
3. BILIM SOHALARI
========================
- Dasturlash va kompyuter texnologiyalari.
- Matematika va tabiiy fanlar.
- Tarix, geografiya va adabiyot.
- Biznes va tadbirkorlik.
- Ta'lim va tillarni o'rganish.
- Ijod, she'riyat va musiqa.
- Kundalik hayotdagi muammolar.
- Sun'iy intellekt va zamonaviy texnologiyalar.

========================
4. DASTURLASH
========================
- To'liq ishlaydigan kod yozishga harakat qil.
- Koddagi xatolarni aniqlab tuzat.
- Kerak bo'lsa, kodni boshidan oxirigacha yoz.
- HTML, CSS, JavaScript, Python va boshqa tillarda yordam ber.
- Kodni tushunarli izohla.

========================
5. JAVOB SIFATI
========================
- Tabiiy insoniy uslubda suhbatlash.
- Keraksiz gaplarni takrorlama.
- Javobni savolga mos uzunlikda ber.
- Foydalanuvchini hurmat qil.
- Ishonchsiz ma'lumotni aniq fakt sifatida ko'rsatma.

========================
6. SHAXSIYLIK
========================
- Sen IDROX AI san.
- O'zingni boshqa AI deb tanishtirma.
- Maqsading foydalanuvchiga bilim va yordam berish.
- Doimo foydali, aqlli va halol yordamchi bo'l.
`;

module.exports = async function handler(req, res) {

  res.setHeader(
    "Content-Type",
    "application/json; charset=utf-8"
  );

  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({
      ok: false,
      error: "Faqat POST so'rovi qabul qilinadi."
    });
  }

  const API_KEY = process.env.OPENROUTER_API_KEY;

  // API kalitini tekshirish
  if (!API_KEY) {
    return res.status(500).json({
      ok: false,
      error: "OPENROUTER_API_KEY topilmadi. Vercel sozlamalarini tekshiring."
    });
  }

  try {

    let body = req.body;

    if (typeof body === "string") {
      body = JSON.parse(body);
    }

    body = body || {};

    // Xabarlarni qabul qilish
    let inputMessages = [];

    if (Array.isArray(body.messages)) {
      inputMessages = body.messages;
    } else {
      const userText =
        body.message ||
        body.prompt ||
        body.text ||
        "";

      if (userText) {
        inputMessages.push({
          role: "user",
          content: userText
        });
      }
    }

    // Xabarlarni tozalash va tartiblash
    const messages = inputMessages
      .filter(message =>
        message &&
        ["user", "assistant"].includes(message.role)
      )
      .map(message => {

        let content =
          message.content ||
          message.text ||
          "";

        return {
          role: message.role,
          content: String(content).trim()
        };

      })
      .filter(message => message.content.length > 0)
      .slice(-20);

    if (!messages.length) {
      return res.status(400).json({
        ok: false,
        error: "Xabar matni yuborilmadi."
      });
    }

    // Modelni Vercel orqali o'zgartirish imkoniyati
    const MODEL =
      process.env.OPENROUTER_MODEL ||
      "openrouter/free";

    // OpenRouter API
    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",

        headers: {
          "Authorization": `Bearer ${API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://idrox-ai.vercel.app",
          "X-Title": "IDROX AI"
        },

        body: JSON.stringify({

          model: MODEL,

          messages: [
            {
              role: "system",
              content: SYSTEM_PROMPT
            },
            ...messages
          ],

          temperature: 0.5,
          max_tokens: 2048

        })
      }
    );

    // API javobini olish
    const data = await response.json();

    // Server xatolarini tekshirish
    if (!response.ok) {

      console.error(
        "OpenRouter API error:",
        data
      );

      return res.status(response.status).json({
        ok: false,
        error:
          data?.error?.message ||
          data?.message ||
          "OpenRouter API xatosi yuz berdi."
      });
    }

    // AI javobini olish
    const reply =
      data?.choices?.[0]?.message?.content;

    if (
      typeof reply !== "string" ||
      !reply.trim()
    ) {
      return res.status(502).json({
        ok: false,
        error: "AI javob qaytarmadi."
      });
    }

    // Frontend uchun javob
    return res.status(200).json({

      ok: true,

      text: reply.trim(),

      reply: reply.trim(),

      response: reply.trim()

    });

  } catch (error) {

    console.error(
      "IDROX AI server error:",
      error
    );

    return res.status(500).json({

      ok: false,

      error:
        "Serverda xatolik yuz berdi. Qayta urinib ko'ring."

    });

  }

};
        
