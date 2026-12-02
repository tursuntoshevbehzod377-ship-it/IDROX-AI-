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
    const message = body.message || body.prompt || body.text || body.input || '';
    const messages = body.messages;
    const history = body.history;

    let chatMessages = [
      {
        role: 'system',
        content: 'Sen IDROX AI yordamchisisan. Foydalanuvchiga doimo ravon, aniq va tushunarli o‘zbek tilida javob ber.'
      }
    ];

    if (Array.isArray(messages) && messages.length > 0) {
      chatMessages = chatMessages.concat(
        messages.map((m) => ({
          role: m.role === 'assistant' || m.role === 'model' ? 'assistant' : 'user',
          content: m.content || m.text || ''
        }))
      );
    } else if (Array.isArray(history) && history.length > 0) {
      chatMessages = chatMessages.concat(
        history.map((m) => ({
          role: m.role === 'assistant' || m.role === 'model' ? 'assistant' : 'user',
          content: m.content || m.text || ''
        }))
      );
      if (message) {
        chatMessages.push({ role: 'user', content: message });
      }
    } else if (message) {
      chatMessages.push({ role: 'user', content: message });
    } else {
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
      reply,
      response: reply,
      answer: reply,
      content: reply,
      text: reply,
      message: reply,
      output: reply,
      choices: data.choices
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Serverda xatolik yuz berdi' });
  }
}
