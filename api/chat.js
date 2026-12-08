// api/chat.js - IDROX AI (Yarim va qisqa savollarni ham tushunadigan versiya)

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Faqat POST ishlaydi' });
  }

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const { messages } = req.body || {};
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'messages topilmadi' });
    }

    const openRouterKey = (process.env.OPENROUTER_API_KEY || '').trim();
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    const tavilyKey = (process.env.TAVILY_API_KEY || '').trim();

    if (!openRouterKey && !geminiKey) {
      return res.status(500).json({
        error: 'Vercel da OPENROUTER_API_KEY yoki GEMINI_API_KEY qo‘yilmagan'
      });
    }

    function matnniOl(m) {
      if (!m) return '';
      if (typeof m.content === 'string') return m.content;
      if (typeof m.text === 'string') return m.text;
      if (Array.isArray(m.content)) {
        return m.content
          .map((p) => {
            if (typeof p === 'string') return p;
            if (p && typeof p.text === 'string') return p.text;
            if (p && typeof p.content === 'string') return p.content;
            return '';
          })
          .join(' ');
      }
      return '';
    }

    const cleanMessages = [];
    for (const m of messages.slice(-8)) {
      const text = matnniOl(m).trim();
      if (!text) continue;
      if (m.role === 'system') continue;
      const role = m.role === 'assistant' ? 'assistant' : 'user';
      const last = cleanMessages[cleanMessages.length - 1];
      if (last && last.role === role) {
        last.content += '\n' + text;
      } else {
        cleanMessages.push({ role, content: text });
      }
    }

    if (cleanMessages.length === 0) {
      return res.status(400).json({ error: 'Bo‘sh xabar' });
    }
    if (cleanMessages[0].role !== 'user') {
      cleanMessages.shift();
    }

    const oxirgiSavol = cleanMessages[cleanMessages.length - 1]?.content || '';

    // Oldingi foydalanuvchi savollarini kontekst sifatida olamiz
    const oldingiUserSavollar = cleanMessages
      .slice(0, -1)
      .filter((m) => m.role === 'user')
      .slice(-2)
      .map((m) => m.content)
      .join(' ')
      .slice(0, 120);

    // Yarim yoki qisqa xabar (masalan 4 ta so'zdan kam) bo'lsa ham qidiruvni tekshiramiz
    const sozSoni = oxirgiSavol.split(/\s+/).filter(Boolean).length;
    const yarimSavolmi = sozSoni <= 4;

    let qidiruvBloki = '';
    const qidiruvKerakmi =
      /(internet|qidir|yangilik|bugun|kecha|ertaga|hozir|yaqinda|qo‘shiq|qoshiq|konsert|chiqdi|valyuta|dollar|kurs|narx|ob-havo|ob havo|manba|qachon|qayer|kim)/i.test(
        oxirgiSavol
      ) ||
      (yarimSavolmi && oldingiUserSavollar.length > 0);

    if (tavilyKey && qidiruvKerakmi) {
      const qidiruvSorovi =
        yarimSavolmi && oldingiUserSavollar
          ? `${oldingiUserSavollar} ${oxirgiSavol}`.trim().slice(0, 220)
          : oxirgiSavol.slice(0, 220);

      const tController = new AbortController();
      const tTimer = setTimeout(() => tController.abort(), 4500);
      try {
        const tRes = await fetch('https://api.tavily.com/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: tController.signal,
          body: JSON.stringify({
            api_key: tavilyKey,
            query: qidiruvSorovi,
            max_results: 4,
            include_answer: true
          })
        });
        clearTimeout(tTimer);
        if (tRes.ok) {
          const tData = await tRes.json().catch(() => ({}));
          const results = Array.isArray(tData?.results) ? tData.results : [];
          const qisqaXulosa = typeof tData?.answer === 'string' ? tData.answer.trim() : '';

          const bandlar = [];
          if (qisqaXulosa) bandlar.push(`Qisqa xulosa: ${qisqaXulosa}`);
          for (const r of results.slice(0, 3)) {
            const sarlavha = (r?.title || '').trim();
            const mazmun = (r?.content || '').trim().slice(0, 250);
            const manzil = (r?.url || '').trim();
            if (sarlavha || mazmun) {
              bandlar.push(`- ${sarlavha}: ${mazmun}${manzil ? ` (${manzil})` : ''}`);
            }
          }

          if (bandlar.length > 0) {
            qidiruvBloki = `\n\nQidiruv ma'lumotlari (shu faktlarga tayaning, soxta havola yoki sayt nomini o'ylab topmang):\n${bandlar.join('\n')}`;
          }
        }
      } catch {
        clearTimeout(tTimer);
      }
    }

    const bugungiSana = new Date().toLocaleDateString('uz-UZ', {
      timeZone: 'Asia/Tashkent',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'long'
    });

    const systemPrompt = [
      'Sen IDROX AI san — aqlli, fahmli va tabiiy suhbatlashadigan yordamchi.',
      "Savollarga o'zbek tilida, aniq, mantiqli va to'liq javob ber.",
      "Agar foydalanuvchi gapni yarim qoldirgan yoki 1-3 ta so'z bilan qisqa yozgan bo'lsa: avval oldingi suhbat mavzusiga bog'lab ma'nosini tushun va to'liq javob ber; agar oldingi mavzu bo'lmasa, eng ehtimoliy ma'nosiga javob berib, oxirida qisqa aniqlashtirib qo'y.",
      `Bugungi sana (Toshkent vaqti bilan): ${bugungiSana}.`,
      'Javobda ** kabi yulduzchalar ishlatma.',
      qidiruvBloki
    ]
      .filter(Boolean)
      .join(' ');

    function matnniTozala(matn) {
      return String(matn || '')
        .replace(/\*\*/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }

    function javobQaytar(reply) {
      const toza = matnniTozala(reply);
      if (!toza) return false;
      res.status(200).json({
        reply: toza,
        text: toza,
        answer: toza,
        content: toza,
        message: toza,
        choices: [{ message: { role: 'assistant', content: toza } }]
      });
      return true;
    }

    const xatolar = [];

    // 1. OPENROUTER
    if (openRouterKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 11000);
      try {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${openRouterKey}`,
            'HTTP-Referer': 'https://idrox-ai.vercel.app',
            'X-Title': 'IDROX AI'
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: 'openrouter/free',
            messages: [{ role: 'system', content: systemPrompt }, ...cleanMessages],
            temperature: 0.4,
            max_tokens: 900
          })
        });
        clearTimeout(timer);
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          if (javobQaytar(data?.choices?.[0]?.message?.content)) return;
          xatolar.push('OpenRouter: bo‘sh javob');
        } else {
          xatolar.push(`OpenRouter: ${data?.error?.message || data?.message || response.status}`);
        }
      } catch (e) {
        clearTimeout(timer);
        xatolar.push(`OpenRouter: ${e?.name === 'AbortError' ? 'vaqt tugadi' : e?.message}`);
      }
    }

    // 2. GEMINI (zaxira)
    if (geminiKey) {
      const geminiContents = cleanMessages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              system_instruction: { parts: [{ text: systemPrompt }] },
              contents: geminiContents,
              generationConfig: { temperature: 0.4, maxOutputTokens: 900 }
            })
          }
        );
        clearTimeout(timer);
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          const reply =
            data?.candidates?.[0]?.content?.parts
              ?.map((p) => (typeof p?.text === 'string' ? p.text : ''))
              .join('') || '';
          if (javobQaytar(reply)) return;
          xatolar.push('Gemini: bo‘sh javob');
        } else {
          xatolar.push(`Gemini: ${data?.error?.message || response.status}`);
        }
      } catch (e) {
        clearTimeout(timer);
        xatolar.push(`Gemini: ${e?.name === 'AbortError' ? 'vaqt tugadi' : e?.message}`);
      }
    }

    return res.status(503).json({
      error: `Javob olinmadi (${xatolar.join(' | ')})`
    });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || 'Ichki server xatosi'
    });
  }
  }
                     
