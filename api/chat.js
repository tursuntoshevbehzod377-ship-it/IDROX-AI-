// api/chat.js - IDROX AI (Aqlli sana va 2 bosqichli qidiruv bilan)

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

    // Toshkent vaqti bilan bugungi va kechagi aniq sanalar
    const hozir = new Date();
    const kechaVaqt = new Date(hozir.getTime() - 24 * 60 * 60 * 1000);

    const bugungiSana = hozir.toLocaleDateString('uz-UZ', {
      timeZone: 'Asia/Tashkent',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'long'
    });

    const kechagiSana = kechaVaqt.toLocaleDateString('uz-UZ', {
      timeZone: 'Asia/Tashkent',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const hozirgiYil = hozir.toLocaleDateString('en-US', {
      timeZone: 'Asia/Tashkent',
      year: 'numeric'
    });

    const oxirgiSavol = cleanMessages[cleanMessages.length - 1]?.content || '';
    const oldingiUserSavollar = cleanMessages
      .slice(0, -1)
      .filter((m) => m.role === 'user')
      .slice(-2)
      .map((m) => m.content)
      .join(' ')
      .slice(0, 120);

    // "kecha" va "bugun" so'zlarini aniq sanaga aylantiramiz
    let boyitilganSavol = oxirgiSavol
      .replace(/\bkecha\b/gi, kechagiSana)
      .replace(/\bbugun\b/gi, bugungiSana);

    const sozSoni = oxirgiSavol.split(/\s+/).filter(Boolean).length;
    if (sozSoni <= 5 && oldingiUserSavollar) {
      boyitilganSavol = `${oldingiUserSavollar} ${boyitilganSavol}`.trim();
    }

    // Tavily qidiruv funksiyasi
    async function tavilyQidir(sorov) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const resT = await fetch('https://api.tavily.com/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            api_key: tavilyKey,
            query: sorov.slice(0, 220),
            max_results: 4,
            include_answer: true
          })
        });
        clearTimeout(timer);
        if (!resT.ok) return [];
        const dataT = await resT.json().catch(() => ({}));
        const natijalar = [];
        if (typeof dataT?.answer === 'string' && dataT.answer.trim()) {
          natijalar.push(`Xulosa: ${dataT.answer.trim()}`);
        }
        const list = Array.isArray(dataT?.results) ? dataT.results : [];
        for (const r of list.slice(0, 3)) {
          const title = (r?.title || '').trim();
          const content = (r?.content || '').trim().slice(0, 240);
          if (title || content) {
            natijalar.push(`- ${title}: ${content}`);
          }
        }
        return natijalar;
      } catch {
        clearTimeout(timer);
        return [];
      }
    }

    let qidiruvBloki = '';
    const qidiruvKerakmi =
      /(internet|qidir|yangilik|bugun|kecha|ertaga|hozir|yaqinda|qo‘shiq|qoshiq|konsert|chiqdi|valyuta|dollar|kurs|narx|ob-havo|ob havo|manba|qachon|qayer|kim)/i.test(
        oxirgiSavol
      ) || sozSoni <= 5;

    if (tavilyKey && qidiruvKerakmi) {
      let topilganlar = await tavilyQidir(boyitilganSavol);

      // Agar aniq sana bilan topilmasa, shu mavzuning eng yangi (joriy yilgi) ma'lumotini qidiramiz
      if (topilganlar.length === 0) {
        const umumiySorov = `${oldingiUserSavollar || oxirgiSavol} ${hozirgiYil} yangi`.trim();
        topilganlar = await tavilyQidir(umumiySorov);
      }

      if (topilganlar.length > 0) {
        qidiruvBloki = `\n\nInternetdan olingan ma'lumotlar:\n${topilganlar.join('\n')}`;
      }
    }

    const systemPrompt = [
      'Sen IDROX AI san — aqlli, fahmli va aniq javob beruvchi yordamchi.',
      `Bugungi sana (Toshkent vaqti bilan): ${bugungiSana}. Kechagi sana: ${kechagiSana}.`,
      "Savollarga o'zbek tilida, aniq, tartibli va foydali javob ber.",
      "Hech qachon 'real vaqt ma'lumotlariga ega emasman' yoki 'kuzatib bora olmayman' deb yozma.",
      "Agar aniq bir sana bo'yicha ma'lumot topilmasa: 1) Shu sanada aniq ma'lumot qayd etilmaganini qisqa ayt; 2) O'sha mavzu yoki shaxs bo'yicha eng so'nggi ma'lumotlarni keltir; 3) Aniqroq topish uchun qaysi qo'shimcha ma'lumot (joy, tadbir yoki manba) kerakligini so'ra.",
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
            temperature: 0.35,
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
              generationConfig: { temperature: 0.35, maxOutputTokens: 900 }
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
