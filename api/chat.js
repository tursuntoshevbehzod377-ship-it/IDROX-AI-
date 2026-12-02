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

    // Avtomatik rasm chizish so'rovini aniqlash (+ tugmasi bosilmagan bo'lsa ham)
    const lowerText = text.toLowerCase();
    const isAutoImageRequest =
      !image &&
      type !== 'edit' &&
      (type === 'image' ||
        /(rasm(ini|ni)?\s*(chiz|yarat|yasab|tayyorla)|chizib\s*ber|yaratib\s*ber)/i.test(lowerText));

    // 1. BEPUL RASM YARATISH (Pollinations AI + Groq tarjimon)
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
            model: 'llama-3.1-8b-instant',
            messages: [
              {
                role: 'system',
                content:
                  'Convert the user request into a detailed, vivid English prompt for an AI image generator (remove words like "draw", "chiz", "rasmini chiz"). Output ONLY the English visual description.'
              },
              { role: 'user', content: englishPrompt }
            ],
            temperature: 0.4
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

    // Groq'da mavjud barcha modellarni olamiz
    const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { 'Authorization': `Bearer ${apiKey}` }
    });
    const modelsData = await modelsRes.json();
    const availableIds = (modelsData.data || []).map((m) => m.id);

    // 2. YUKLANGAN RASMNI TAHLIL QILISH (Mavjud Vision modelni avtomatik tanlaydi)
    if (image) {
      const visionPrompt = text
        ? text
        : 'Ushbu rasmda nimalar tasvirlangan? Batafsil va tushunarli o‘zbek tilida tahlil qilib ber.';

      const visionCandidates = [
        'llama-3.2-90b-vision-preview',
        'llama-3.2-11b-vision-preview',
        'meta-llama/llama-4-maverick-17b-128e-instruct',
        'meta-llama/llama-4-scout-17b-16e-instruct'
      ];

      const visionModel =
        visionCandidates.find((id) => availableIds.includes(id)) ||
        availableIds.find((id) => id.includes('vision') || id.includes('llama-4'));

      if (!visionModel) {
        return res.status(400).json({
          error:
            'Groq hisobingizda rasm tahlil qiluvchi (Vision) model yoqilmagan. Mavjud modellar: ' +
            availableIds.join(', ')
        });
      }

      const visionRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: visionModel,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: `Sen IDROX AI yordamchisisan. Quyidagi rasmni tahlil qilib, foydalanuvchiga ravon o‘zbek tilida javob ber: ${visionPrompt}`
                },
                {
                  type: 'image_url',
                  image_url: { url: image }
                }
              ]
            }
          ],
          temperature: 0.6,
          max_tokens: 1024
        })
      });

      const visionData = await visionRes.json();

      if (!visionRes.ok) {
        return res.status(visionRes.status).json({
          error: visionData?.error?.message || 'Rasmni tahlil qilishda xatolik yuz berdi'
        });
      }

      const analysis = visionData.choices?.[0]?.message?.content || 'Rasm tahlili olinmadi.';
      return res.status(200).json({
        type: 'text',
        result: analysis
      });
    }

    // 3. ODDIY MATNLI SUHBAT (Xotira bilan)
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

    const preferred = [
      'llama-3.3-70b-versatile',
      'qwen/qwen3-32b',
      'llama-3.1-8b-instant',
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b'
    ];

    const selectedModel =
      preferred.find((id) => availableIds.includes(id)) ||
      availableIds.find((id) => !id.includes('whisper') && !id.includes('guard')) ||
      'llama-3.1-8b-instant';

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: selectedModel,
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
