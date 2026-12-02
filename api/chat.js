export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Faqat POST so‘rov ruxsat etilgan' });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GROQ_API_KEY topilmadi' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { message, history, type, image, userName } = body;
    const text = (message || '').trim();

    // Groq hisobidagi mavjud matnli modelni olamiz
    const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { 'Authorization': `Bearer ${apiKey}` }
    });
    const modelsData = await modelsRes.json();
    const availableIds = (modelsData.data || []).map((m) => m.id);

    const preferredTextModels = [
      'openai/gpt-oss-120b',
      'qwen/qwen3.8-27b',
      'openai/gpt-oss-20b',
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant'
    ];

    const textModel =
      preferredTextModels.find((id) => availableIds.includes(id)) ||
      availableIds.find((id) => !id.includes('whisper') && !id.includes('guard') && !id.includes('orpheus')) ||
      'openai/gpt-oss-20b';

    // Avtomatik rasm chizish so'rovini aniqlash
    const lowerText = text.toLowerCase();
    const isAutoImageRequest =
      !image &&
      type !== 'edit' &&
      (type === 'image' ||
        /(rasm(ini|ni)?\s*(chiz|yarat|yasab|tayyorla)|chizib\s*ber|yaratib\s*ber)/i.test(lowerText));

    // 1. BEPUL RASM YARATISH (Mavjud Groq modeli tarjima qiladi -> Pollinations chizadi)
    if (isAutoImageRequest) {
      if (!text) {
        return res.status(400).json({ error: 'Qanday rasm chizish kerakligini yozing!' });
      }

      let englishPrompt = text;

      try {
        const transRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: textModel,
            messages: [
              {
                role: 'system',
                content:
                  'Translate the user request into a clear, detailed English prompt for an image generator. Remove command words like "rasmini chiz", "chizib ber", "draw". Output ONLY the English visual description, nothing else.'
              },
              { role: 'user', content: englishPrompt }
            ],
            temperature: 0.3
          })
        });
        const transData = await transRes.json();
        const translated = transData.choices?.[0]?.message?.content?.trim();
        if (translated) englishPrompt = translated;
      } catch (e) {}

      const seed = Math.floor(Math.random() * 1000000);
      const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(englishPrompt)}?width=1024&height=1024&seed=${seed}&nologo=true&model=flux`;

      return res.status(200).json({
        type: 'image',
        result: imageUrl
      });
    }

    // 2. YUKLANGAN RASMNI BEPUL TAHLIL QILISH (Pollinations Vision + Groq o'zbekcha tahlil)
    if (image) {
      const userQuestion = text || 'Ushbu rasmda nimalar tasvirlangan? Batafsil tushuntirib ber.';

      const visionRes = await fetch('https://text.pollinations.ai/openai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'openai',
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: `Describe everything in this image in full detail and answer this question in Uzbek: ${userQuestion}`
                },
                {
                  type: 'image_url',
                  image_url: { url: image }
                }
              ]
            }
          ]
        })
      });

      const visionRaw = await visionRes.text();
      let visionText = '';

      try {
        const parsed = JSON.parse(visionRaw);
        visionText = parsed.choices?.[0]?.message?.content || '';
      } catch (e) {
        visionText = visionRaw;
      }

      if (!visionText || visionText.length < 5) {
        return res.status(500).json({ error: 'Rasmni o‘qib bo‘lmadi, boshqa kichikroq rasm yuklab ko‘ring.' });
      }

      // Natijani Groq orqali chiroyli o'zbek tiliga sayqallaymiz
      try {
        const polishRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: textModel,
            messages: [
              {
                role: 'system',
                content:
                  'Sen IDROX AI yordamchisisan. Quyidagi rasm tahlili ma’lumotlari asosida foydalanuvchiga ravon, chiroyli va tushunarli o‘zbek tilida javob yoz.'
              },
              {
                role: 'user',
                content: `Foydalanuvchi savoli: ${userQuestion}\n\nRasm haqida ma’lumot: ${visionText}`
              }
            ],
            temperature: 0.6
          })
        });
        const polishData = await polishRes.json();
        const finalUzbek = polishData.choices?.[0]?.message?.content?.trim();
        if (finalUzbek) {
          return res.status(200).json({ type: 'text', result: finalUzbek });
        }
      } catch (e) {}

      return res.status(200).json({
        type: 'text',
        result: visionText
      });
    }

    // 3. ODDIY MATNLI SUHBAT
    const userIntro = userName ? ` Foydalanuvchining ismi: ${userName}.` : '';
    let chatMessages = [
      {
        role: 'system',
        content: `Sen IDROX AI yordamchisisan.${userIntro} Foydalanuvchiga doimo ravon, samimiy, aniq va tushunarli o‘zbek tilida javob ber.`
      }
    ];

    if (Array.isArray(history) && history.length > 0) {
      history.forEach((m) => {
        if (!m.isImage && m.content) {
          chatMessages.push({
            role: m.sender === 'ai' || m.role === 'assistant' ? 'assistant' : 'user',
            content: m.content
          });
        }
      });
    }

    const lastMsg = chatMessages[chatMessages.length - 1];
    if (text && (!lastMsg || lastMsg.content !== text)) {
      chatMessages.push({ role: 'user', content: text });
    }

    if (chatMessages.length <= 1) {
      return res.status(400).json({ error: 'Xabar bo‘sh' });
    }

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: textModel,
        messages: chatMessages,
        temperature: 0.7
      })
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || 'Groq API xatoligi'
      });
    }

    const reply = data.choices?.[0]?.message?.content || 'Javob olinmadi.';

    return res.status(200).json({
      type: 'text',
      result: reply
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Serverda xatolik yuz berdi' });
  }
        }
