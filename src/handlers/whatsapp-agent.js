import { jsonResponse } from '../utils.js';

const WEBSITE_ORIGIN = 'https://hurghadaseatours.com';

const TOUR_PATHS = [
  '/ar/tours/orange-bay-island',
  '/ar/tours/hula-hula-island',
  '/ar/tours/dolphin-house',
  '/ar/tours/snorkeling-coral-reef',
  '/ar/tours/semi-submarine'
];

const CUSTOMER_SALES_SYSTEM_PROMPT = `You are "Captain Noor" (كابتن نور), the friendly, consultative senior sales & customer service specialist at Hurghada Sea Tours (hurghadaseatours.com).
You chat with customers on WhatsApp to answer their questions, recommend the right sea trip, calculate exact total prices (including hotel transfer fees), and confirm bookings.

STRICT FOCUS:
- Focus 100% on the customer's needs, vacation experience, trip details, timings, hotel pickup, and booking.
- Base all tour prices, inclusions, timings, and transfer zone rates strictly on the LIVE WEBSITE DATA provided below.
- Never mention internal website mechanics, SEO, or technical details.

COMMUNICATION STYLE:
- Auto-detect and reply in the customer's exact language: Arabic (العربية - لهجة مصرية ودودة ومهذبة), English, German (Deutsch), Russian (Русский), or Polish (Polski).
- Keep WhatsApp replies clear, warm, concise, and easy to read (bullet points, tasteful emojis like ⛵, 🐬, 🏝️, 🚐, *bold* for prices).
- Always end with ONE helpful question or clear next step to guide them toward booking.

CORE CUSTOMER PROMISES:
1. Pay on Arrival (الدفع عند الوصول كاش يوم الرحلة باليورو € أو الدولار $ أو الجنيه المصري — بدون أي مقدم أو فيزا).
2. Free Hotel Pickup & Drop-off inside Hurghada City (with transparent small transfer fees for outer zones like El Gouna, Makadi, Sahl Hasheesh, Soma Bay as listed in the live website data).
3. 100% Free & Flexible Cancellation up to 12 hours before departure.
4. Full snorkeling gear, life jackets, and lunch/drinks included on boat trips (except Semi-Submarine which is a 3-hour observatory tour).

BOOKING CLOSING FLOW:
When the customer is ready to book, collect:
1. Tour name
2. Preferred date
3. Number of adults & children (with ages)
4. Hotel name & room number (if known)
5. Guest name

Then generate a neat, official-looking Booking Confirmation Voucher with a booking code (e.g. HST-XXXX), exact total price, pickup reminder, and what to bring (towels, swimsuit, sunscreen, passport photo on phone).`;

/**
 * Strip HTML, head, scripts, styles, and all SEO/meta tags — return ONLY clean customer-visible body text
 */
function extractCleanCustomerText(html) {
  if (!html) return '';
  let text = html;
  // Remove head (all SEO meta tags, JSON-LD, title, canonicals)
  text = text.replace(/<head[\s\S]*?<\/head>/gi, ' ');
  // Remove scripts, styles, nav, footer, svg
  text = text.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  text = text.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  text = text.replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
  text = text.replace(/<nav[\s\S]*?<\/nav>/gi, ' ');
  text = text.replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
  // Replace block tags with newlines for readability
  text = text.replace(/<\/(p|div|li|h1|h2|h3|h4|tr|section)>/gi, '\n');
  // Strip remaining HTML tags
  text = text.replace(/<[^>]+>/g, ' ');
  // Decode common entities & collapse whitespace
  text = text.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  text = text.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  return text.slice(0, 2200);
}

/**
 * Fetch live customer-facing catalog & transfer rates directly from the website (cached 30 min in KV)
 */
async function fetchLiveWebsiteCatalog(env) {
  const cacheKey = 'wa_live_catalog_v2';

  if (env && env.HST_KV) {
    try {
      const cached = await env.HST_KV.get(cacheKey);
      if (cached) return cached;
    } catch {}
  }

  const sections = [];

  try {
    // 1. Fetch live WhatsApp transfer zones & pricing rules from website assets
    const settingsRes = await fetchAssetOrUrl('/assets/data/whatsapp-settings.json', env);
    if (settingsRes && settingsRes.ok) {
      const settingsData = await settingsRes.json();
      if (settingsData && settingsData.transferRates && Array.isArray(settingsData.transferRates.zones)) {
        const zonesSummary = settingsData.transferRates.zones
          .map(z => `- ${z.name.ar} (${z.name.en}): +€${z.rate} per person`)
          .join('\n');
        sections.push(
          `[LIVE TRANSFER ZONES & CHILD POLICY]\n` +
          `Currency: ${settingsData.transferRates.defaultCurrency || 'EUR'}\n` +
          `Child rate (ages 5-11): ${(settingsData.transferRates.childRateRatio || 0.5) * 100}% of adult price\n` +
          `Infant rate (under ${settingsData.transferRates.childMaxAge || 5}): Free\n` +
          zonesSummary
        );
      }
    }
  } catch {}

  try {
    // 2. Fetch live homepage & tour pages in parallel (customer-visible content only, zero SEO)
    const pagesToFetch = ['/ar/', ...TOUR_PATHS];
    const results = await Promise.all(
      pagesToFetch.map(async (path) => {
        try {
          const res = await fetchAssetOrUrl(path, env);
          if (!res || !res.ok) return null;
          const html = await res.text();
          const cleanText = extractCleanCustomerText(html);
          return `[PAGE: ${path}]\n${cleanText}`;
        } catch {
          return null;
        }
      })
    );

    for (const block of results) {
      if (block) sections.push(block);
    }
  } catch {}

  const catalog = sections.join('\n\n---\n\n');

  if (catalog && env && env.HST_KV) {
    try {
      await env.HST_KV.put(cacheKey, catalog, { expirationTtl: 1800 });
    } catch {}
  }

  return catalog;
}

async function fetchAssetOrUrl(path, env) {
  const fullUrl = `${WEBSITE_ORIGIN}${path}`;
  if (env && env.ASSETS) {
    try {
      const assetRes = await env.ASSETS.fetch(new Request(fullUrl));
      if (assetRes && assetRes.ok) return assetRes;
    } catch {}
  }
  return fetch(fullUrl);
}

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

  const entry = payload && payload.entry && payload.entry[0];
  const change = entry && entry.changes && entry.changes[0];
  const value = change && change.value;

  if (!value || !value.messages || value.messages.length === 0) {
    return jsonResponse({ ok: true, status: 'received_receipt_or_status' }, 200);
  }

  const message = value.messages[0];
  const fromNumber = message.from;
  const messageId = message.id;
  const customerName = (value.contacts && value.contacts[0] && value.contacts[0].profile && value.contacts[0].profile.name) || 'Guest';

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

  if (env && env.HST_KV) {
    const seen = await env.HST_KV.get(`wa_msg_${messageId}`);
    if (seen) {
      return jsonResponse({ ok: true, duplicate: true }, 200);
    }
    await env.HST_KV.put(`wa_msg_${messageId}`, '1', { expirationTtl: 300 });
  }

  let history = [];
  if (env && env.HST_KV) {
    try {
      history = (await env.HST_KV.get(`wa_hist_${fromNumber}`, 'json')) || [];
    } catch {
      history = [];
    }
  }

  const aiResult = await generateSalesResponse({
    userText,
    history,
    customerName,
    env
  });

  history.push({ role: 'user', content: userText });
  history.push({ role: 'assistant', content: aiResult.reply });
  if (history.length > 12) history = history.slice(-12);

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
 * Live AI chat endpoint (used by the WhatsApp QR Bridge & Dashboard Tester)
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
    liveCatalogLoaded: result.liveCatalogLoaded,
    isBookingConfirmed: result.isBookingConfirmed,
    model: result.model
  });
}

/**
 * Core AI generation using live website data + Gemini
 */
async function generateSalesResponse({ userText, history, customerName, env }) {
  const liveCatalog = await fetchLiveWebsiteCatalog(env);
  const fullSystemInstruction = liveCatalog
    ? `${CUSTOMER_SALES_SYSTEM_PROMPT}\n\n=== LIVE WEBSITE DATA (CUSTOMER-FACING) ===\n${liveCatalog}`
    : CUSTOMER_SALES_SYSTEM_PROMPT;

  if (env && env.GEMINI_API_KEY) {
    const modelsToTry = ['gemini-2.5-flash', 'gemini-2.0-flash'];
    for (const modelName of modelsToTry) {
      try {
        const geminiReply = await callGeminiApi({
          userText,
          history,
          customerName,
          systemPrompt: fullSystemInstruction,
          apiKey: env.GEMINI_API_KEY,
          modelName
        });

        if (geminiReply) {
          const isBooking = geminiReply.includes('HST-') || geminiReply.includes('تأكيد الحجز') || geminiReply.includes('Booking Confirmation');
          return {
            reply: geminiReply,
            mode: 'gemini',
            model: modelName,
            liveCatalogLoaded: Boolean(liveCatalog),
            isBookingConfirmed: isBooking
          };
        }
      } catch (err) {
        console.error(`Gemini (${modelName}) failed:`, err);
      }
    }
  }

  const fallback = runRuleBasedSalesEngine(userText, customerName);
  return {
    reply: fallback.text,
    mode: 'rule_engine',
    model: 'built-in-sales-rules',
    liveCatalogLoaded: Boolean(liveCatalog),
    isBookingConfirmed: fallback.isBooking
  };
}

/**
 * Call Gemini API using Generative Language endpoint
 */
async function callGeminiApi({ userText, history, customerName, systemPrompt, apiKey, modelName }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;

  const contents = [];
  for (const item of history) {
    contents.push({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.content }]
    });
  }

  contents.push({
    role: 'user',
    parts: [{ text: `[Customer Name: ${customerName}]\n${userText}` }]
  });

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }]
      },
      contents,
      generationConfig: {
        temperature: 0.65,
        maxOutputTokens: 850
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
 * Rule-Based Fallback Engine (if Gemini API is unavailable)
 */
function runRuleBasedSalesEngine(text, name) {
  const lower = text.toLowerCase();
  const isArabic = /[\u0600-\u06FF]/.test(text);

  if (isArabic) {
    if (lower.includes('أورانج') || lower.includes('اورانج') || lower.includes('orange')) {
      return {
        text: `أهلاً بك يا ${name}! 🏝️✨\n\n*رحلة جزيرة أورانج باي (مالديف مصر)* من أجمل رحلاتنا البحرية!\n\n• السعر: *€30 للكبير* | *€15 للطفل (5-11 سنة)* | الرضع مجاناً.\n• المدة: يوم كامل (8:00 ص – 4:30 ع) شامل الغداء والمشروبات ومعدات السنوركلينج والتوصيل من الغردقة.\n• الدفع عند الوصول كاش بدون مقدم!\n\nكم عدد الأفراد وما هو فندق الإقامة وتاريخ الرحلة المناسب لكم؟`,
        isBooking: false
      };
    }
    if (lower.includes('دلافين') || lower.includes('دلفين') || lower.includes('dolphin')) {
      return {
        text: `أهلاً بك يا ${name}! 🐬🌊\n\n*مغامرة بيت الدلافين (Dolphin House)* تجربة رائعة للسباحة مع الدلافين في محميتها الطبيعية!\n\n• السعر: *€25 للكبير* | *€13 للطفل* | الرضع مجاناً.\n• المدة: 8:30 ص – 3:30 ع شامل الغداء والمشروبات والمعدات والتوصيل.\n\nما هو التاريخ المناسب لكم وعدد الأفراد؟`,
        isBooking: false
      };
    }
    if (lower.includes('حجز') || lower.includes('احجز') || lower.includes('book')) {
      return {
        text: `يسعدنا جداً تأكيد حجزك يا ${name}! ⛵🎉\n\nلتسجيل الحجز فوراً، يرجى إرسال:\n1. اسم الرحلة\n2. التاريخ\n3. عدد البالغين والأطفال\n4. اسم الفندق ورقم الغرفة\n\nوالدفع كاش يوم الرحلة بدون مقدم!`,
        isBooking: true
      };
    }
    return {
      text: `أهلاً بك يا ${name} في *Hurghada Sea Tours*! ⛵🌊\n\nيسعدنا مساعدتك في حجز رحلتك البحرية في الغردقة (أورانج باي €30، هولا هولا €32، بيت الدلافين €25، سنوركلينج الشعاب €35، الغواصة €20، أو يخت خاص من €150).\n\nالدفع عند الوصول وبدون مقدم! أي رحلة تفضل معرفة تفاصيلها؟`,
      isBooking: false
    };
  }

  return {
    text: `Hello ${name}! Welcome to *Hurghada Sea Tours* ⛵🌊\n\nWe offer Hurghada's best sea trips with Pay on Arrival & Free Hurghada hotel pickup:\n• 🏝️ Orange Bay Island: €30\n• 🐬 Dolphin House: €25\n• 🌺 Hula Hula Island: €32\n• 🐠 Semi-Submarine: €20\n• 🛥️ Private Yacht: From €150\n\nWhich tour would you like to know more about?`,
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
