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

    // 1. BEPUL RASM YARATISH (Pollinations AI + Groq tarjimon)
    if (type === 'image') {
      if (!message || !message.trim()) {
        return res.status(400).json({ error: 'Qanday rasm chizish kerakligini yozing!' });
      }

      let englishPrompt = message.trim();

      // O'zbekcha so'rovni sifatli inglizcha promptga aylantiramiz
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
                content: 'Translate the user image description into a detailed, vivid English prompt for an AI image generator. Output ONLY the English prompt, no explanations or quotes.'
              },
              { role: 'user', content: englishPrompt }
            ],
            temperature: 0.4
          })
        });
        const transData = await transRes.json();
        const translated = transData.choices?.[0]?.message?.content?.trim();
        if (translated) englishPrompt = translated;
      } catch (e) {
        // Tarjima xato bersa, asl matn bilan davom etadi
      }

      const seed = Math.floor(Math.random() * 1000000);
      const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(englishPrompt)}?width=1024&height=1024&seed=${seed}&nologo=true&model=flux`;

      return res.status(200).json({
        type: 'image',
        result: imageUrl
      });
    }

    // 2. YUKLANGAN RASMNI TAHLIL QILISH (Groq Vision - Llama 4 Scout)
    if (type === 'edit' && image) {
      const visionPrompt = message && message.trim()
        ? message.trim()
        : 'Ushbu rasmda nimalar tasvirlangan? Batafsil va tushunarli o‘zbek tilida tahlil qilib ber.';

      const visionRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'meta-llama/llama-4-scout-17b-16e-instruct',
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
    if (message && (!lastMsg || lastMsg.content !== message)) {
      chatMessages.push({ role: 'user', content: message });
    }

    if (chatMessages.length <= 1) {
      return res.status(400).json({ error: 'Xabar bo‘sh' });
    }

    const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { 'Authorization': `Bearer ${apiKey}` }
    });
    const modelsData = await modelsRes.json();
    const availableIds = (modelsData.data || []).map((m) => m.id);

    const preferred = [
      'llama-3.3-70b-versatile',
      'meta-llama/llama-4-scout-17b-16e-instruct',
      'meta-llama/llama-4-maverick-17b-128e-instruct',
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
