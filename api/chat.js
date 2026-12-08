// api/chat.js - IDROX AI (Mistral -> Gemini -> OpenRouter + Tavily qidiruv)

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

    const mistralKey = (process.env.MISTRAL_API_KEY || '').trim();
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    const openRouterKey = (process.env.OPENROUTER_API_KEY || '').trim();
    const tavilyKey = (process.env.TAVILY_API_KEY || '').trim();

    if (!mistralKey && !geminiKey && !openRouterKey) {
      return res.status(500).json({
        error: 'Vercel da MISTRAL_API_KEY, GEMINI_API_KEY yoki OPENROUTER_API_KEY qo‘yilmagan'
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
    for (const m of messages.slice(-6)) {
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

    // Tavily faqat haqiqiy yangilik, kurs, ob-havo yoki narx so'ralganda ishlaydi
    let qidiruvKonteksti = '';
    const qidiruvKerakmi =
      /(yangilik|valyuta|dollar|kurs|narx|ob-havo|ob havo|internetdan|qidirib)/i.test(
        oxirgiSavol
      );

    if (tavilyKey && qidiruvKerakmi) {
      const tController = new AbortController();
      const tTimer = setTimeout(() => tController.abort(), 4500);
      try {
        const tRes = await fetch('https://api.tavily.com/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: tController.signal,
          body: JSON.stringify({
            api_key: tavilyKey,
            query: oxirgiSavol.slice(0, 200),
            max_results: 3,
            include_answer: false
          })
        });
        clearTimeout(tTimer);
        if (tRes.ok) {
          const tData = await tRes.json().catch(() => ({}));
          const results = Array.isArray(tData?.results) ? tData.results : [];
          if (results.length > 0) {
            qidiruvKonteksti =
              '\n\nInternet qidiruv natijalari:\n' +
              results
                .map(
                  (r, idx) =>
                    `${idx + 1}. ${r.title || 'Manba'}: ${(r.content || '').slice(0, 220)} (${r.url || ''})`
                )
                .join('\n');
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

    const systemPrompt = `Sen IDROX AI san. O'zbek tilida, qisqa, aniq va tushunarli javob berasan. Bugungi sana (Toshkent vaqti bilan): ${bugungiSana}. Matnda ** kabi yulduzchalarni ishlatma.${qidiruvKonteksti}`;

    function javobQaytar(reply) {
      const toza = String(reply || '').trim();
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

    // 1. MISTRAL (12 soniya kutish)
    if (mistralKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${mistralKey}`
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: 'mistral-small-latest',
            messages: [{ role: 'system', content: systemPrompt }, ...cleanMessages],
            temperature: 0.5,
            max_tokens: 700
          })
        });
        clearTimeout(timer);
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          if (javobQaytar(data?.choices?.[0]?.message?.content)) return;
        } else {
          xatolar.push(`Mistral: ${data?.message || data?.error?.message || response.status}`);
        }
      } catch (e) {
        clearTimeout(timer);
        xatolar.push(`Mistral: ${e?.name === 'AbortError' ? 'vaqt tugadi' : e?.message}`);
      }
    }

    // 2. GEMINI (12 soniya kutish)
    if (geminiKey) {
      const geminiContents = cleanMessages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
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
              generationConfig: { temperature: 0.5, maxOutputTokens: 600 }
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
          xatolar.push(`Gemini: ${data?.error?.message || response.status}`);
        }
      } catch (e) {
        clearTimeout(timer);
        xatolar.push(`Gemini: ${e?.name === 'AbortError' ? 'vaqt tugadi' : e?.message}`);
      }
    }

    // 3. OPENROUTER (14 soniya kutish)
    if (openRouterKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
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
            temperature: 0.5,
            max_tokens: 600
          })
        });
        clearTimeout(timer);
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          if (javobQaytar(data?.choices?.[0]?.message?.content)) return;
        } else {
          xatolar.push(`OpenRouter: ${data?.error?.message || response.status}`);
        }
      } catch (e) {
        clearTimeout(timer);
        xatolar.push(`OpenRouter: ${e?.name === 'AbortError' ? 'vaqt tugadi' : e?.message}`);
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
  
