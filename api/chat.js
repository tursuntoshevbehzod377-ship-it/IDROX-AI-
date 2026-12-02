// IDROX AI — Vercel Serverless API
// Environment variables:
// GROQ_API_KEY
// GROQ_MODEL (optional)
// GROQ_VISION_MODEL (optional)

const GROQ_BASE = 'https://api.groq.com/openai/v1';
const POLLINATIONS_IMAGE_BASE = 'https://image.pollinations.ai/prompt/';

const REQUEST_TIMEOUT_MS = 45000;
const MAX_MESSAGE_LENGTH = 12000;
const MAX_HISTORY_ITEMS = 20;
const MAX_HISTORY_ITEM_LENGTH = 6000;
const MAX_IMAGE_LENGTH = 8 * 1024 * 1024;
const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;

let cachedModel = null;
let cachedVisionModel = null;
let modelCacheExpiresAt = 0;

function jsonError(res, status, message) {
  return res.status(status).json({ error: message });
}

async function fetchWithTimeout(
  url,
  options = {},
  timeoutMs = REQUEST_TIMEOUT_MS
) {
  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    timeoutMs
  );

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

async function readJson(response) {
  const raw = await response.text();

  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error(
      'Tashqi xizmat noto‘g‘ri javob qaytardi.'
    );
  }
}

async function getAvailableModels(apiKey) {
  if (
    cachedModel &&
    Date.now() < modelCacheExpiresAt
  ) {
    return null;
  }

  const response = await fetchWithTimeout(
    `${GROQ_BASE}/models`,
    {
      headers: {
        Authorization: `Bearer ${apiKey}`
      }
    },
    15000
  );

  const data = await readJson(response);

  if (!response.ok) {
    throw new Error(
      data?.error?.message ||
      'Groq modellari ro‘yxatini olish imkoni bo‘lmadi.'
    );
  }

  return Array.isArray(data.data)
    ? data.data.map(model => model?.id).filter(Boolean)
    : [];
}

// Oddiy matnli model
async function getGroqModel(apiKey) {
  if (
    cachedModel &&
    Date.now() < modelCacheExpiresAt
  ) {
    return cachedModel;
  }

  const availableIds = await getAvailableModels(apiKey);

  const preferredModels = [
    'openai/gpt-oss-120b',
    'openai/gpt-oss-20b',
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant'
  ];

  const selectedModel =
    (
      process.env.GROQ_MODEL &&
      availableIds.includes(process.env.GROQ_MODEL)
    )
      ? process.env.GROQ_MODEL
      : preferredModels.find(
          id => availableIds.includes(id)
        ) ||
        availableIds.find(
          id => !/(whisper|guard|orpheus|speech|tts)/i.test(id)
        );

  if (!selectedModel) {
    throw new Error(
      'Groq hisobida foydalanish mumkin bo‘lgan matnli model topilmadi.'
    );
  }

  cachedModel = selectedModel;
  modelCacheExpiresAt =
    Date.now() + MODEL_CACHE_TTL_MS;

  return selectedModel;
}

// Rasmni tushunadigan model
async function getGroqVisionModel(apiKey) {
  if (cachedVisionModel) {
    return cachedVisionModel;
  }

  const availableIds = await getAvailableModels(apiKey);

  const visionCandidates = [
    process.env.GROQ_VISION_MODEL,
    'meta-llama/llama-4-scout-17b-16e-instruct',
    'meta-llama/llama-4-maverick-17b-128e-instruct',
    'llama-3.2-90b-vision-preview',
    'llama-3.2-11b-vision-preview'
  ].filter(Boolean);

  const selectedModel = visionCandidates.find(
    id => availableIds.includes(id)
  );

  if (!selectedModel) {
    throw new Error(
      'Groq hisobida mos rasm tahlil qilish modeli topilmadi. GROQ_VISION_MODEL sozlamasini tekshiring.'
    );
  }

  cachedVisionModel = selectedModel;

  return selectedModel;
}

// Oddiy matnli so‘rov
async function groqChat(
  apiKey,
  model,
  messages,
  temperature = 0.7
) {
  const response = await fetchWithTimeout(
    `${GROQ_BASE}/chat/completions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        messages,
        temperature
      })
    }
  );

  const data = await readJson(response);

  if (!response.ok) {
    const error = new Error(
      data?.error?.message ||
      'Groq API so‘rovni bajara olmadi.'
    );

    error.status = response.status;
    throw error;
  }

  const content =
    data?.choices?.[0]?.message?.content;

  if (
    typeof content !== 'string' ||
    !content.trim()
  ) {
    throw new Error(
      'AI dan bo‘sh javob keldi.'
    );
  }

  return content.trim();
}

// Rasm tahlili — Groq Vision
async function groqVision(
  apiKey,
  model,
  image,
  question
) {
  const response = await fetchWithTimeout(
    `${GROQ_BASE}/chat/completions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        messages: [
          {
            role: 'system',
            content:
              'Sen IDROX AI yordamchisisan. Rasmlarni diqqat bilan tahlil qil. Faqat rasmda haqiqatan ko‘rinadigan narsalar haqida gapir. Javobni ravon va tushunarli o‘zbek tilida ber. Bilmagan tafsilotlaringni to‘qib chiqarmagin.'
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text:
                  `Ushbu rasmni tahlil qil. Foydalanuvchining savoli: ${question}`
              },
              {
                type: 'image_url',
                image_url: {
                  url: image
                }
              }
            ]
          }
        ]
      })
    }
  );

  const data = await readJson(response);

  if (!response.ok) {
    const error = new Error(
      data?.error?.message ||
      'Rasmni tahlil qilishda xatolik yuz berdi.'
    );

    error.status = response.status;
    throw error;
  }

  const content =
    data?.choices?.[0]?.message?.content;

  if (
    typeof content !== 'string' ||
    content.trim().length < 5
  ) {
    throw new Error(
      'Rasmni o‘qib bo‘lmadi. Boshqa rasm yuborib ko‘ring.'
    );
  }

  return content.trim();
}

// Suhbat tarixini tartibga keltirish
function normalizeHistory(history) {
  if (!Array.isArray(history)) {
    return [];
  }

  return history
    .slice(-MAX_HISTORY_ITEMS)
    .filter(
      item =>
        item &&
        typeof item.content === 'string' &&
        item.content.trim() &&
        !item.isImage
    )
    .map(item => ({
      role:
        item.sender === 'ai' ||
        item.role === 'assistant'
          ? 'assistant'
          : 'user',
      content: item.content
        .trim()
        .slice(0, MAX_HISTORY_ITEM_LENGTH)
    }));
}

// Rasm yaratish so‘rovini aniqlash
function isImageRequest(text, type, image) {
  if (image || type === 'edit') {
    return false;
  }

  if (type === 'image') {
    return true;
  }

  return /(rasm(ni|ini)?\s*(chiz|yarat|yasab|tayyorla)|chizib\s*ber|rasm\s*kerak|surat\s*(chiz|yarat)|draw\s*(an|a|me)?\s*image|generate\s*(an|a)?\s*image)/i.test(text);
}

// Asosiy API
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');

    return jsonError(
      res,
      405,
      'Faqat POST so‘rov ruxsat etilgan.'
    );
  }

  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    return jsonError(
      res,
      500,
      'Serverda GROQ_API_KEY sozlanmagan.'
    );
  }

  try {
    const body =
      typeof req.body === 'string'
        ? JSON.parse(req.body)
        : (req.body || {});

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body)
    ) {
      return jsonError(
        res,
        400,
        'So‘rov ma’lumotlari noto‘g‘ri.'
      );
    }

    const message =
      typeof body.message === 'string'
        ? body.message.trim()
        : '';

    const history = body.history;

    const type =
      typeof body.type === 'string'
        ? body.type
        : '';

    const image =
      typeof body.image === 'string'
        ? body.image.trim()
        : '';

    const userName =
      typeof body.userName === 'string'
        ? body.userName.trim().slice(0, 80)
        : '';

    if (message.length > MAX_MESSAGE_LENGTH) {
      return jsonError(
        res,
        413,
        `Xabar juda uzun. Eng ko‘pi ${MAX_MESSAGE_LENGTH} ta belgi yuboring.`
      );
    }

    if (image.length > MAX_IMAGE_LENGTH) {
      return jsonError(
        res,
        413,
        'Rasm hajmi juda katta. Kichikroq rasm yuboring.'
      );
    }

    if (
      image &&
      !/^(https:\/\/|data:image\/(png|jpeg|jpg|webp);base64,)/i.test(image)
    ) {
      return jsonError(
        res,
        400,
        'Rasm manzili yoki formati qo‘llab-quvvatlanmaydi.'
      );
    }

    // 1. RASM YARATISH

    if (isImageRequest(message, type, image)) {
      if (!message) {
        return jsonError(
          res,
          400,
          'Qanday rasm kerakligini yozing.'
        );
      }

      const model = await getGroqModel(apiKey);

      let englishPrompt = message;

      try {
        englishPrompt = await groqChat(
          apiKey,
          model,
          [
            {
              role: 'system',
              content:
                'Translate the user request into a detailed, faithful English image-generation prompt. Preserve the requested subject, age, clothing, pose, setting and style. Output only the visual prompt.'
            },
            {
              role: 'user',
              content: message
            }
          ],
          0.3
        );
      } catch (error) {
        console.warn(
          'Image prompt translation failed:',
          error.message
        );
      }

      const seed = Math.floor(
        Math.random() * 1000000000
      );

      const imageUrl =
        `${POLLINATIONS_IMAGE_BASE}${encodeURIComponent(englishPrompt)}?width=1024&height=1024&seed=${seed}&nologo=true&model=flux`;

      return res.status(200).json({
        type: 'image',
        result: imageUrl
      });
    }

    // 2. YUKLANGAN RASMNI TAHLIL QILISH

    if (image) {
      const visionModel =
        await getGroqVisionModel(apiKey);

      const userQuestion =
        message ||
        'Ushbu rasmda nimalar tasvirlangan? Batafsil tushuntirib ber.';

      const visionText = await groqVision(
        apiKey,
        visionModel,
        image,
        userQuestion
      );

      return res.status(200).json({
        type: 'text',
        result: visionText
      });
    }

    // 3. ODDIY MATNLI SUHBAT

    const model = await getGroqModel(apiKey);

    const chatMessages = [
      {
        role: 'system',
        content:
          `Sen IDROX AI yordamchisisan.${userName ? ` Foydalanuvchining ismi: ${userName}.` : ''} Foydalanuvchiga ravon, samimiy, aniq va tushunarli o‘zbek tilida javob ber. Bilmagan narsangni to‘qib chiqarmagin. Ma’lumot noaniq bo‘lsa, buni ochiq ayt.`
      }
    ];

    chatMessages.push(
      ...normalizeHistory(history)
    );

    const lastMessage =
      chatMessages[chatMessages.length - 1];

    if (
      message &&
      (
        !lastMessage ||
        lastMessage.role !== 'user' ||
        lastMessage.content !== message
      )
    ) {
      chatMessages.push({
        role: 'user',
        content: message
      });
    }

    if (chatMessages.length === 1) {
      return jsonError(
        res,
        400,
        'Xabar bo‘sh.'
      );
    }

    const reply = await groqChat(
      apiKey,
      model,
      chatMessages,
      0.7
    );

    return res.status(200).json({
      type: 'text',
      result: reply
    });

  } catch (error) {
    console.error(
      'IDROX AI API error:',
      error
    );

    const status =
      Number.isInteger(error.status)
        ? error.status
        : 500;

    const errorMessage =
      error.name === 'AbortError'
        ? 'So‘rov vaqti tugadi. Qayta urinib ko‘ring.'
        : (
            error.message ||
            'Serverda kutilmagan xatolik yuz berdi.'
          );

    return jsonError(
      res,
      status,
      errorMessage
    );
  }
    }
