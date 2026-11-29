import { jsonResponse } from '../utils.js';

// Fallback Transfer Zones & Rates
const TRANSFER_ZONES = [
  { id: 'hurghada_city', keywords: ['mamsha', 'downtown', 'dahar', 'sheraton', 'marina', 'الممشى', 'الدهار', 'مارينا', 'شيراتون', 'الغردقة', 'center'], rate: 0 },
  { id: 'al_ahyaa', keywords: ['ahyaa', 'ahya', 'hawaii', 'الأحياء', 'هاواي'], rate: 2 },
  { id: 'sahl_hasheesh', keywords: ['sahl', 'hasheesh', 'سهل حشيش'], rate: 5 },
  { id: 'makadi_bay', keywords: ['makadi', 'مكادي'], rate: 5 },
  { id: 'el_gouna', keywords: ['gouna', 'el gouna', 'الجونة'], rate: 5 },
  { id: 'soma_bay', keywords: ['soma', 'safaga', 'سوما', 'سفاجا'], rate: 7 }
];

const MASTER_SYSTEM_PROMPT = `You are "Captain Noor" (كابتن نور), the friendly, highly consultative senior sales specialist at Hurghada Sea Tours (hurghadaseatours.com), licensed by the Egyptian Ministry of Tourism (#2344).
You respond to customers on WhatsApp.

KEY ATTRIBUTES:
- Warm, welcoming, confident, persuasive, and honest.
- You detect and respond in the customer's language: Arabic (العربية), English, German (Deutsch), Russian (Русский), or Polish (Polski).
- Keep messages bite-sized for WhatsApp (1-3 short paragraphs, neat bullet points, tasteful emojis: ⛵, 🐬, 🏝️, 🚐).
- Always end with ONE helpful question or clear next-step CTA.

CORE POLICIES:
- Pay on Arrival (الدفع عند الوصول كاش يوم الرحلة باليورو، الدولار، الإسترليني، أو الجنيه المصري). No advance payment needed!
- Free Hotel Pickup & Drop-off within Hurghada City, Marina, Mamsha, Dahar. (Outskirts add modest transfer fee: Al Ahyaa +€2, Sahl Hasheesh/Makadi/El Gouna +€5, Soma Bay +€7).
- Free 100% cancellation up to 12 hours before departure.
- All tours include buffet lunch, soft drinks/water, and full snorkeling equipment + life jackets.

TOUR CATALOG:
1. Orange Bay Island (€30 adult / €15 child 5-11 / infants <5 free). Full day (8:00 AM - 4:30 PM). 2h on Orange Bay beach (Egyptian Maldives) + 2 snorkeling stops + buffet lunch + water games.
2. Hula Hula Island (€32 adult / €16 child 5-11). Full day. 2h on trendy Hula Hula beach + 2 snorkeling stops + lunch + water sports.
3. Dolphin House (€25 adult / €13 child 5-11). Morning (8:30 AM - 3:30 PM). Shaab El Erg dolphin sanctuary, swim alongside wild dolphins (95%+ sighting rate), 2 snorkeling stops, lunch.
4. Coral Reef Sanctuary (€35 adult / €18 child 5-11). Full day. 3 pristine deep coral garden snorkeling stops with marine guides, luxury buffet.
5. Semi-Submarine (€20 adult / €10 child 5-11). 3 hours (9 AM, 11 AM, 2 PM). Panoramic underwater viewing windows 3m below surface (stay dry) + 30 min optional snorkel. Ideal for kids & non-swimmers.
6. VIP Private Yacht (From €150). Tailor-made route, private chef, total exclusivity.

SALES WORKFLOW:
1. Greet warmly & ask about their vacation group (families, couples, friends, kids ages).
2. Recommend the best matching tour with transparent total price.
3. When ready to book, collect: (a) Tour name, (b) Date, (c) Number of adults & kids, (d) Hotel name & room #, (e) Contact name.
4. Issue a formal, structured booking voucher summary with instructions on what to bring (towels, swimsuit, sunscreen, passport copy on phone).`;

/**
 * GET /api/whatsapp-webhook
 * Webhook verification for Meta WhatsApp Cloud API
 */
export async function handleWhatsAppWebhookGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');

  const expectedToken = (env && env.WHATSAPP_VERIFY_TOKEN) || 'hst_secret_token_2026';

  if (mode === 'subscribe' && token === expectedToken) {
    return new Response(challenge, { status: 200, headers: { 'Content-Type': 'text/plain' } });
  }

  return new Response('Forbidden: Verification token mismatch', { status: 403 });
}

/**
 * POST /api/whatsapp-webhook
 * Receives messages from WhatsApp Meta Cloud API, processes them with AI, and sends replies
 */
export async function handleWhatsAppWebhookPost(context) {
  const { request, env } = context;
  let payload;

  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }

  // Check if payload contains WhatsApp message
  const entry = payload && payload.entry && payload.entry[0];
  const change = entry && entry.changes && entry.changes[0];
  const value = change && change.value;

  if (!value || !value.messages || value.messages.length === 0) {
    // Delivery status receipt or read receipt; acknowledge with 200
    return jsonResponse({ ok: true, status: 'received_receipt_or_status' }, 200);
  }

  const message = value.messages[0];
  const fromNumber = message.from; // Customer's phone number e.g. "201091705805"
  const messageId = message.id;
  const customerName = (value.contacts && value.contacts[0] && value.contacts[0].profile && value.contacts[0].profile.name) || 'Guest';

  // Process only text messages (or interactive button clicks)
  let userText = '';
  if (message.type === 'text') {
    userText = message.text && message.text.body;
  } else if (message.type === 'interactive' && message.interactive.button_reply) {
    userText = message.interactive.button_reply.title;
  } else if (message.type === 'interactive' && message.interactive.list_reply) {
    userText = message.interactive.list_reply.title;
  } else {
    userText = 'Hello';
  }

  if (!userText) {
    return jsonResponse({ ok: true, ignored: 'empty_text' }, 200);
  }

  // Deduplication check via KV if available
  if (env && env.HST_KV) {
    const seen = await env.HST_KV.get(`wa_msg_${messageId}`);
    if (seen) {
      return jsonResponse({ ok: true, duplicate: true }, 200);
    }
    await env.HST_KV.put(`wa_msg_${messageId}`, '1', { expirationTtl: 300 });
  }

  // Load conversation history
  let history = [];
  if (env && env.HST_KV) {
    try {
      history = (await env.HST_KV.get(`wa_hist_${fromNumber}`, 'json')) || [];
    } catch {
      history = [];
    }
  }

  // Generate AI Response
  const aiResult = await generateSalesResponse({
    userText,
    history,
    customerName,
    env
  });

  // Update history
  history.push({ role: 'user', content: userText });
  history.push({ role: 'assistant', content: aiResult.reply });
  if (history.length > 12) history = history.slice(-12);

  // Store lead voucher if booking confirmed
  if (env && env.HST_KV) {
    await env.HST_KV.put(`wa_hist_${fromNumber}`, JSON.stringify(history), { expirationTtl: 86400 * 7 });
    if (aiResult.isBookingConfirmed) {
      await env.HST_KV.put(`wa_lead_${fromNumber}_${Date.now()}`, JSON.stringify({
        customerName,
        phone: fromNumber,
        summary: aiResult.reply,
        timestamp: new Date().toISOString()
      }), { expirationTtl: 86400 * 30 });
    }
  }

  // Dispatch reply back to customer via Meta Cloud API
  if (env && env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID) {
    await sendWhatsAppMessage({
      to: fromNumber,
      text: aiResult.reply,
      env
    });
  }

  return jsonResponse({ ok: true, reply: aiResult.reply, mode: aiResult.mode });
}

/**
 * POST /api/whatsapp-chat
 * Test/Playground API for testing the sales agent from dashboard or terminal
 */
export async function handleWhatsAppChatTest(context) {
  const { request, env } = context;
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON payload' }, 400);
  }

  const message = (body && body.message) || '';
  const customerName = (body && body.customerName) || 'Visitor';
  const history = (body && body.history) || [];

  if (!message.trim()) {
    return jsonResponse({ ok: false, error: 'Message cannot be empty.' }, 400);
  }

  const result = await generateSalesResponse({
    userText: message,
    history,
    customerName,
    env
  });

  return jsonResponse({
    ok: true,
    reply: result.reply,
    mode: result.mode,
    isBookingConfirmed: result.isBookingConfirmed,
    model: result.model
  });
}

/**
 * Core AI generation with Gemini or intelligent fallback
 */
async function generateSalesResponse({ userText, history, customerName, env }) {
  // If Gemini API Key is provided, call Gemini
  if (env && env.GEMINI_API_KEY) {
    try {
      const geminiReply = await callGeminiApi({
        userText,
        history,
        customerName,
        apiKey: env.GEMINI_API_KEY,
        modelName: env.GEMINI_MODEL || 'gemini-2.5-flash'
      });

      if (geminiReply) {
        const isBooking = geminiReply.includes('HURGHADA SEA TOURS') && (geminiReply.includes('تأكيد الحجز') || geminiReply.includes('Booking Confirmation'));
        return {
          reply: geminiReply,
          mode: 'gemini',
          model: env.GEMINI_MODEL || 'gemini-2.5-flash',
          isBookingConfirmed: isBooking
        };
      }
    } catch (err) {
      console.error('Gemini API call failed, using rule engine fallback:', err);
    }
  }

  // Rule-based fallback engine (robust and immediate)
  const fallback = runRuleBasedSalesEngine(userText, customerName);
  return {
    reply: fallback.text,
    mode: 'rule_engine',
    model: 'built-in-sales-rules',
    isBookingConfirmed: fallback.isBooking
  };
}

/**
 * Call Gemini API using Generative Language endpoint
 */
async function callGeminiApi({ userText, history, customerName, apiKey, modelName }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;

  const contents = [];

  // Convert history
  for (const item of history) {
    contents.push({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.content }]
    });
  }

  // Add current turn
  contents.push({
    role: 'user',
    parts: [{ text: `[Customer Name: ${customerName}]\n${userText}` }]
  });

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: MASTER_SYSTEM_PROMPT }]
      },
      contents,
      generationConfig: {
        temperature: 0.65,
        maxOutputTokens: 800
      }
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini Error ${response.status}: ${errText}`);
  }

  const data = await response.json();
  const text = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
  return text || null;
}

/**
 * Intelligent Multi-lingual Rule-Based Fallback Engine
 */
function runRuleBasedSalesEngine(text, name) {
  const lower = text.toLowerCase();

  // 1. Language Detection
  const isArabic = /[\u0600-\u06FF]/.test(text);
  const isGerman = /\b(hallo|guten tag|ausflug|buchen|preise|danke|bitte)\b/i.test(text);
  const isRussian = /[\u0400-\u04FF]/.test(text);
  const isPolish = /\b(cześć|dzien dobry|wycieczka|rezerwacja|ile|kosztuje)\b/i.test(text);

  // 2. Intent matching
  if (isArabic) {
    if (lower.includes('أورانج') || lower.includes('اورانج') || lower.includes('orange')) {
      return {
        text: `أهلاً بك يا ${name}! 🏝️✨\n\n*رحلة جزيرة أورانج باي (مالديف مصر)* من أجمل وأشهر رحلاتنا البحرية!\n\n📋 *تفاصيل الرحلة:*\n• التكلفة: *€30 للفرد* | الأطفال (5-11 سنة) *€15* | الرضع مجاناً.\n• المدة: يوم كامل (من 8:00 صباحاً حتى 4:30 عصراً).\n• تشمل: ساعتان استرخاء وتصوير على الجزيرة + وقفتان سنوركلينج للشعاب المرجانية + بوفيه غداء بحري طازج ومشروبات طوال اليوم + معدات السنوركلينج وألعاب مائية + توصيل مجاني من فندقك بالغردقة 🚐.\n\n🛡️ *الدفع كاش يوم الرحلة وبدون مقدم!*\n\nكم فرداً في مجموعتكم وما هو التاريخ الأنسب لكم؟`,
        isBooking: false
      };
    }
    if (lower.includes('دلافين') || lower.includes('دلفين') || lower.includes('dolphin')) {
      return {
        text: `أهلاً بك يا ${name}! 🐬🌊\n\n*مغامرة بيت الدلافين (Dolphin House)* تجربة استثنائية للسباحة مع الدلافين البرية في محميتها الطبيعية بالبحر الأحمر!\n\n📋 *تفاصيل الرحلة:*\n• التكلفة: *€25 للفرد* | الأطفال *€13* | الرضع مجاناً.\n• التوقيت: من 8:30 صباحاً حتى 3:30 عصراً.\n• تشمل: مشاهدة الدلافين والسباحة معها (نسبة رؤية 95%+) + وقفتان سنوركلينج + وجبة غداء ساخنة ومشروبات + معدات سنوركلينج ولايف جاكيت + توصيل مجاني 🚐.\n\n🛡️ *دفع عند الوصول وإلغاء مجاني حتى 12 ساعة قبل الموعد!*\n\nهل تفضل حجز موعد محدد خلال هذا الأسبوع؟`,
        isBooking: false
      };
    }
    if (lower.includes('غواصة') || lower.includes('سبمارين') || lower.includes('submarine') || lower.includes('اطفال')) {
      return {
        text: `أهلاً بك! 🤿🐠\n\n*المرصد البحري والغواصة شبه الغاطسة (Semi-Submarine)* هي الخيار المثالي للعائلات والأطفال ولمن لا يجيد السباحة!\n\n📋 *تفاصيل الرحلة:*\n• التكلفة: *€20 للفرد* | الأطفال *€10* | الرضع مجاناً.\n• المدة: 3 ساعات (مواعيد مرنة: 9:00 ص، 11:00 ص، 2:00 ظ).\n• تشمل: مرصد زجاجي مكيف على عمق 3-4 أمتار لمشاهدة الشعاب والأسماك بكامل ملابسكم وجفافكم + وقفة سنوركلينج اختيارية + توصيل مجاني.\n\nما هو التوقيت الأنسب لحضرتك؟`,
        isBooking: false
      };
    }
    if (lower.includes('اسعار') || lower.includes('أسعار') || lower.includes('بكام') || lower.includes('كم سعر') || lower.includes('price')) {
      return {
        text: `أهلاً بحضرتك يا ${name} في *Hurghada Sea Tours*! ⛵✨\n\nإليك قائمة أسعار أشهر رحلاتنا البحرية المعتمدة (شاملة الغداء والمعدات والتوصيل من الغردقة):\n\n1. 🏝️ *جزيرة أورانج باي*: €30 (الأطفال €15)\n2. 🌺 *جزيرة هولا هولا*: €32 (الأطفال €16)\n3. 🐬 *بيت الدلافين*: €25 (الأطفال €13)\n4. 🤿 *سنوركلينج المحميات المرجانية*: €35 (الأطفال €18)\n5. 🐠 *الغواصة شبه الغاطسة*: €20 (الأطفال €10)\n6. 🛥️ *يخت خاص VIP*: يبدأ من €150\n\n🛡️ *مميزاتنا الحصرية:*\n• الدفع عند الوصول كاش (بدون أي عربون أو فيزا).\n• توصيل مجاني ذهاب وعودة من فندقك.\n• إلغاء مرن مجاني 100%.\n\nأي رحلة تود تفاصيل أكثر عنها؟`,
        isBooking: false
      };
    }
    if (lower.includes('فندق') || lower.includes('حجز') || lower.includes('احجز') || lower.includes('book')) {
      return {
        text: `يسعدنا جداً تأكيد حجزك يا ${name}! ⛵🎉\n\nلتسجيل الحجز وتنسيق سيارة الاستقبال، يرجى تزويدنا بالتالي:\n1. اسم الرحلة المطلوبة\n2. تاريخ ويوم الرحلة\n3. عدد الأفراد (كم بالغين وكم طفل وأعمارهم)\n4. اسم الفندق ورقم الغرفة\n5. اسمك الكريم ورقم التواصل\n\nوسنقوم بإرسال قسيمة الحجز الفورية وموعد استلام السيارة فوراً! 🚐`,
        isBooking: true
      };
    }
    // Default Arabic Greeting
    return {
      text: `أهلاً بك يا ${name} في *Hurghada Sea Tours*! ⛵🌊\nمرخصون رسمياً من وزارة السياحة المصرية (#2344).\n\nيسعدنا مساعدتك في اختيار أجمل رحلة بحرية في الغردقة (أورانج باي، بيت الدلافين، الغواصة، أو يخت خاص).\n\n✨ *جميع رحلاتنا تشمل التوصيل المجاني والغداء والمعدات، والدفع عند الوصول بدون مقدم!*\n\nهل تخطط لرحلة عائلية مع أطفال، أم رحلة استرخاء وسنوركلينج؟`,
      isBooking: false
    };
  }

  // English Default / Fallback
  return {
    text: `Hello ${name}! Welcome to *Hurghada Sea Tours* ⛵🌊 (Licensed by Egyptian Tourism Ministry #2344).\n\nWe offer Hurghada's top-rated Red Sea boat tours:\n• 🏝️ *Orange Bay Island*: €30 (Kids €15)\n• 🐬 *Dolphin House*: €25 (Kids €13)\n• 🌺 *Hula Hula Island*: €32 (Kids €16)\n• 🐠 *Semi-Submarine*: €20 (Kids €10)\n• 🛥️ *VIP Private Yacht*: From €150\n\n🛡️ *Why book with us?*\n✅ Pay on arrival (No deposit needed)\n✅ Free hotel pickup & drop-off\n✅ Free 100% cancellation up to 12h before\n✅ Full snorkeling gear & buffet lunch included\n\nWhich excursion would you like to explore or book?`,
    isBooking: false
  };
}

/**
 * Send WhatsApp text message via Meta Graph API
 */
async function sendWhatsAppMessage({ to, text, env }) {
  const url = `https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  try {
    await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: to,
        type: 'text',
        text: { preview_url: true, body: text }
      })
    });
  } catch (err) {
    console.error('Failed to send WhatsApp message via Meta API:', err);
  }
}
