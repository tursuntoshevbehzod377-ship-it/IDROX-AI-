// api/chat.js - IDROX AI (Bitta oynada barcha savollar: Oddiy + Qidiruv + Kontekst)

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

    // Oxirgi 10 ta xabarni tozalab olamiz (bitta oynada uzoqroq suhbat xotirasi)
    const cleanMessages = [];
    for (const m of messages.slice(-10)) {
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

    // Toshkent vaqti bilan aniq sanalar
    const hozir = new Date();
    const kechaVaqt = new Date(hozir.getTime() - 24 * 60 * 60 * 1000);
    const ertagaVaqt = new Date(hozir.getTime() + 24 * 60 * 60 * 1000);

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

    const ertangiSana = ertagaVaqt.toLocaleDateString('uz-UZ', {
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

    // Yangi ma'lumot / internet qidiruvi kerakligini aniqlash
    let qidiruvBloki = '';
    const qidiruvKerakmi =
      /(internet|qidir|yangilik|bugun|kecha|ertaga|hozir|yaqinda|konsert|premyera|valyuta|dollar|kurs|narx|ob-havo|ob havo|natija|hisob|o‘yin|oyin|manba)/i.test(
        oxirgiSavol
      );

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

    if (tavilyKey && qidiruvKerakmi) {
      let boyitilgan = oxirgiSavol
        .replace(/\bkecha\b/gi, kechagiSana)
        .replace(/\bbugun\b/gi, bugungiSana)
        .replace(/\bertaga\b/gi, ertangiSana);

      if (oldingiUserSavollar && oxirgiSavol.length < 45) {
        boyitilgan = `${oldingiUserSavollar} ${boyitilgan}`.trim();
      }

      let topilganlar = await tavilyQidir(boyitilgan);
      if (topilganlar.length === 0) {
        const zaxiraSorov = `${oldingiUserSavollar || oxirgiSavol} ${hozirgiYil}`.trim();
        topilganlar = await tavilyQidir(zaxiraSorov);
      }

      if (topilganlar.length > 0) {
        qidiruvBloki = `\n\nInternetdan olingan ma'lumotlar:\n${topilganlar.join('\n')}`;
      }
    }

    const systemPrompt = [
      'Sen IDROX AI san — aqlli, fahmli va universal yordamchi.',
      `Bugungi sana (Toshkent vaqti bilan): ${bugungiSana}. Kechagi sana: ${kechagiSana}.`,
      "Foydalanuvchining har qanday savoliga (ilm-fan, tarix, texnologiya, kundalik hayot, tarjima, matn yozish yoki yangiliklar) o'zbek tilida aniq, mantiqli va to'liq javob ber.",
      "Agar foydalanuvchi gapni yarim qoldirgan yoki 1-3 ta so'z bilan qisqa yozgan bo'lsa, oldingi suhbat mavzusiga bog'lab ma'nosini tushun va to'liq javob ber; oldingi mavzu bo'lmasa, eng ehtimoliy ma'nosiga javob berib, oxirida qisqa aniqlashtir.",
      "Hech qachon 'real vaqt ma'lumotlariga ega emasman' yoki 'kuzatib bora olmayman' deb yozma. Agar ma'lum bir sanada aniq fakt topilmasa, buni qisqa aytib, shu mavzu bo'yicha eng so'nggi ma'lumotlarni keltir.",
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

    // 1. OPENROUTER (bepul modellar zanjiri)
    if (openRouterKey) {
      const orModellar = [
        'openrouter/free',
        'meta-llama/llama-3.3-70b-instruct:free',
        'google/gemma-3-27b-it:free'
      ];

      for (const model of orModellar) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9500);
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
              model,
              messages: [{ role: 'system', content: systemPrompt }, ...cleanMessages],
              temperature: 0.35,
              max_tokens: 950
            })
          });
          clearTimeout(timer);
          const data = await response.json().catch(() => ({}));
          if (response.ok) {
            if (javobQaytar(data?.choices?.[0]?.message?.content)) return;
          } else {
            xatolar.push(`OR (${model}): ${data?.error?.message || response.status}`);
          }
        } catch (e) {
          clearTimeout(timer);
          xatolar.push(`OR (${model}): ${e?.name === 'AbortError' ? 'vaqt tugadi' : e?.message}`);
        }
      }
    }

    // 2. GEMINI (zaxira modellar)
    if (geminiKey) {
      const geminiContents = cleanMessages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));

      const geminiModellar = ['gemini-3.5-flash-lite', 'gemini-3.6-flash'];

      for (const model of geminiModellar) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9000);
        try {
          const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                system_instruction: { parts: [{ text: systemPrompt }] },
                contents: geminiContents,
                generationConfig: { temperature: 0.35, maxOutputTokens: 950 }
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
          } else {
            xatolar.push(`Gemini (${model}): ${data?.error?.message || response.status}`);
            }
          '
    });
  }
          }
