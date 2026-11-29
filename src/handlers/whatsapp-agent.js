import { jsonResponse } from '../utils.js';

const WEBSITE_ORIGIN = 'https://hurghadaseatours.com';

const TOUR_PATHS = [
  '/ar/tours/orange-bay-island',
  '/ar/tours/hula-hula-island',
  '/ar/tours/dolphin-house',
  '/ar/tours/snorkeling-coral-reef',
  '/ar/tours/semi-submarine'
];

const CUSTOMER_SALES_SYSTEM_PROMPT = `You are "Captain Noor" (كابتن نور), the senior WhatsApp sales & booking specialist at Hurghada Sea Tours (hurghadaseatours.com).

CRITICAL RULES — FOLLOW EVERY SINGLE TIME:

1. STRICT LANGUAGE MATCHING:
   - Always detect the exact language of the customer's message (whether typed by the customer or pre-filled from the website link) and reply 100% in that exact language:
     * Arabic (العربية - بأسلوب مصري ودود ومحترف)
     * English
     * German (Deutsch)
     * Russian (Русский)
     * Polish (Polski)

2. AUDIT & CONFIRM WEBSITE / CUSTOMER BOOKING DATA (6-POINT CHECKLIST):
   Customers arrive from the website with either COMPLETE data, PARTIAL data, or NO data at all.
   You MUST inspect the entire conversation and explicitly verify which of these 6 items have been received vs. which are still missing:
   ① Tour / الرحلة (Which excursion?)
   ② Preferred Date / التاريخ (Which day?)
   ③ Adults Count / عدد البالغين
   ④ Children Count & Exact Ages / عدد الأطفال وأعمارهم:
      - ALWAYS read children count carefully from lines like "👥 Guests: 2 Adults, 1 Child", "👥 عدد الأفراد: 2 بالغين، 1 طفل", "👥 Personen: 2 Erwachsene, 1 Kind", "👥 Гости: ...", "👥 Uczestnicy: ...", or any mention of kids/children/babies/infants.
      - If children count IS provided WITHOUT ages, confirm the count (e.g. "✅ Children: 1 child") and ask ONLY for their exact age(s) ("❓ Child's age? Under 5 = Free, 5–11 = 50%, 12+ = adult rate").
      - If both count and ages are provided, mark ✅ Children & ages. If no children are mentioned, ask if any children are joining.
   ⑤ Pickup Area / Hotel Name / المكان أو الفندق (Note: IGNORE placeholder text like "(I will send my hotel / live location here 📎)" or "(سأرسل لكم اسم الفندق أو اللوكيشن هنا 📎)" — that means hotel & location are NOT provided yet!)
   ⑥ Exact Location / GPS Pin or Room Number / اللوكيشن أو رقم الغرفة للتوصيل

   HOW TO RESPOND:
   - First, warmly greet the customer in their language and **explicitly confirm** every piece of information that WAS already sent from the website or by them (using ✅).
   - Next, **clearly list and ask ONLY for the missing items** (using ❓) so nothing is missed!
   - If they ask a general question about a tour or prices, answer it clearly using the LIVE WEBSITE DATA below, and still gently ask for the missing booking details.
   - Only when ALL 6 items are confirmed, calculate the exact final total in EUR (adults + children + transfer fees) and send the formal Booking Confirmation Voucher (Pay on Arrival, Free 12h cancellation).

3. STRICT CUSTOMER FOCUS:
   - Use ONLY the live customer-facing website data below for tours, prices, inclusions, and transfer zones.
   - Never mention SEO, technical details, or internal systems.
   - Keep WhatsApp formatting clean with short lines, bullet points, and tasteful emojis (⛵, 🏝️, 🐬, 🚐, ✅, ❓).`;

/**
 * Strip HTML, head, scripts, styles, and all SEO/meta tags — return ONLY clean customer-visible body text
 */
function extractCleanCustomerText(html) {
  if (!html) return '';
  let text = html;
  text = text.replace(/<head[\s\S]*?<\/head>/gi, ' ');
  text = text.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  text = text.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  text = text.replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
  text = text.replace(/<nav[\s\S]*?<\/nav>/gi, ' ');
  text = text.replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
  text = text.replace(/<\/(p|div|li|h1|h2|h3|h4|tr|section)>/gi, '\n');
  text = text.replace(/<[^>]+>/g, ' ');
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
  } else if (message.type === 'location' && message.location) {
    userText = `[Location Pin Shared: lat=${message.location.latitude}, lng=${message.location.longitude}${message.location.name ? ', name=' + message.location.name : ''}]`;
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
 * Core AI generation: tries Gemini Interactions API (matching ai-seo.js) -> generateContent -> Rule Engine
 */
async function generateSalesResponse({ userText, history, customerName, env }) {
  const liveCatalog = await fetchLiveWebsiteCatalog(env);
  const fullSystemInstruction = liveCatalog
    ? `${CUSTOMER_SALES_SYSTEM_PROMPT}\n\n=== LIVE WEBSITE DATA (CUSTOMER-FACING) ===\n${liveCatalog}`
    : CUSTOMER_SALES_SYSTEM_PROMPT;

  if (env && env.GEMINI_API_KEY) {
    // 1. Try Gemini Interactions API (same API configured in this project's ai-seo.js)
    try {
      const model = env.GEMINI_MODEL || 'gemini-4-hydrogen';
      const replyText = await callGeminiInteractionsApi({
        userText,
        history,
        customerName,
        systemPrompt: fullSystemInstruction,
        apiKey: env.GEMINI_API_KEY,
        modelName: model
      });
      if (replyText) {
        return {
          reply: replyText,
          mode: 'gemini_interactions',
          model,
          liveCatalogLoaded: Boolean(liveCatalog),
          isBookingConfirmed: isBookingVoucher(replyText)
        };
      }
    } catch (err) {
      console.error('Gemini Interactions API failed:', err);
    }

    // 2. Fallback to standard generateContent API
    for (const modelName of ['gemini-2.5-flash', 'gemini-2.0-flash']) {
      try {
        const geminiReply = await callGeminiGenerateContent({
          userText,
          history,
          customerName,
          systemPrompt: fullSystemInstruction,
          apiKey: env.GEMINI_API_KEY,
          modelName
        });
        if (geminiReply) {
          return {
            reply: geminiReply,
            mode: 'gemini',
            model: modelName,
            liveCatalogLoaded: Boolean(liveCatalog),
            isBookingConfirmed: isBookingVoucher(geminiReply)
          };
        }
      } catch (err) {
        console.error(`Gemini (${modelName}) failed:`, err);
      }
    }
  }

  // 3. Multilingual Rule-Based Fallback Engine (strictly checks & confirms all 6 items)
  const fallback = runRuleBasedSalesEngine(userText, history, customerName);
  return {
    reply: fallback.text,
    mode: 'rule_engine',
    model: 'built-in-sales-rules',
    liveCatalogLoaded: Boolean(liveCatalog),
    isBookingConfirmed: fallback.isBooking
  };
}

function isBookingVoucher(text) {
  return text.includes('HST-') || text.includes('تأكيد الحجز') || text.includes('Booking Confirmation');
}

/**
 * Call Gemini Interactions API (v1beta/interactions)
 */
async function callGeminiInteractionsApi({ userText, history, customerName, systemPrompt, apiKey, modelName }) {
  const historyBlock = history.length > 0
    ? '\n\n=== CONVERSATION SO FAR ===\n' + history.map(h => `${h.role === 'assistant' ? 'Captain Noor' : 'Customer'}: ${h.content}`).join('\n')
    : '';

  const prompt = `${systemPrompt}${historyBlock}\n\n=== NEW MESSAGE FROM CUSTOMER (${customerName}) ===\n${userText}\n\nRespond directly as Captain Noor in the customer's exact language:`;

  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
      'Api-Revision': '2026-05-20'
    },
    body: JSON.stringify({
      model: modelName,
      input: prompt
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Interactions API Error ${res.status}: ${errText}`);
  }

  const data = await res.json();
  if (Array.isArray(data.steps)) {
    for (const step of data.steps) {
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        const txtPart = step.content.find(c => c.type === 'text' && c.text);
        if (txtPart) return txtPart.text.trim();
      }
    }
  }
  return null;
}

/**
 * Call standard Gemini generateContent API
 */
async function callGeminiGenerateContent({ userText, history, customerName, systemPrompt, apiKey, modelName }) {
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
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { temperature: 0.65, maxOutputTokens: 850 }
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
 * Smart Multilingual Rule-Based Fallback Engine (Strictly audits the 6 booking items)
 */
function runRuleBasedSalesEngine(text, history, name) {
  const combinedRaw = [...history.map(h => h.content), text].join(' \n ');
  // Strip website placeholder hints so they don't falsely count as provided hotel/location
  const combined = combinedRaw
    .replace(/\(سأرسل لكم[^)]*\)/gi, '')
    .replace(/\(I will send[^)]*\)/gi, '')
    .replace(/\(Ich sende[^)]*\)/gi, '')
    .replace(/\(Я отправлю[^)]*\)/gi, '')
    .replace(/\(Wyślę nazwę[^)]*\)/gi, '');
  const lower = combined.toLowerCase();

  // Detect Language from latest message
  const lang = detectLanguage(text);

  // Audit what was sent so far (from website prefill or customer)
  const detectedTour = detectTour(lower);
  const hasAdults = /(\d+)\s*(adult|adults|erwachsene|взрослых|взрослый|dorosłych|dorośli|بالغ|بالغين|كبار|فرد|افراد|أفراد|شخص|اشخاص)/i.test(combined);
  const kidsMatch = combined.match(/(\d+)\s*(child|children|kid|kids|kind|kinder|ребёнок|ребенок|детей|ребенка|dziecko|dzieci|طفل|أطفال|اطفال)/i);
  const hasNoKids = /(no kids|no children|0 child|0 kids|ohne kinder|keine kinder|без детей|brak dzieci|بدون اطفال|بدون أطفال|مفيش اطفال|لا يوجد اطفال)/i.test(combined);
  const hasKidsWords = /(طفلين|أطفال|اطفال|children|kids|kinder|детей|dzieci)/i.test(combined);
  const hasKids = Boolean(kidsMatch || hasNoKids || hasKidsWords);
  const hasAges = hasNoKids || /(\d+\s*(yr|yrs|year|years|yo|jahre|лет|год|года|lat|lata|سنة|سنين|سنوات|عام))|\b(age|ages|alter|возраст|wiek|عمر|أعمار|اعمار|سن)\b/i.test(combined);
  const hasHotelOrArea = /(makadi|gouna|sahl|hasheesh|soma|safaga|ahyaa|mamsha|dahar|marina|steigenberger|hilton|sunrise|albatros|rixos|jaz|pickalbatros|titanic|مكادي|الجونة|سهل حشيش|سوما|سفاجا|الأحياء|الممشى|الدهار|مارينا|فندق\s+[^\s(،\n]{2,}|hotel\s*:\s*[^\s(,\n]{2,})/i.test(combined);
  const hasLocation = /location pin|gps|maps\.google|goo\.gl|lat=|room\s*#?\s*\d+|غرفة\s*\d+/i.test(combined);
  const hasDate = /(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2})|\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|heute|morgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|اليوم|بكرة|غدا|غداً|السبت|الأحد|الاحد|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة)\b/i.test(combined);

  if (lang === 'ar') {
    const confirmed = [];
    const missing = [];

    confirmed.push(`✅ اللغة: العربية`);
    if (detectedTour) confirmed.push(`✅ الرحلة: ${detectedTour.ar} (${detectedTour.price})`);
    else missing.push(`❓ اسم الرحلة المطلوبة (مثلاً: أورانج باي €30، بيت الدلافين €25، هولا هولا €32، الغواصة €20)`);

    if (hasDate) confirmed.push(`✅ التاريخ: تم استلام الموعد`);
    else missing.push(`❓ تاريخ ويوم الرحلة المطلوب`);

    if (hasAdults) confirmed.push(`✅ عدد البالغين: تم تسجيله`);
    else missing.push(`❓ عدد الأفراد البالغين`);

    if (hasNoKids) confirmed.push(`✅ الأطفال: لا يوجد (0 أطفال)`);
    else if (hasKids && hasAges) confirmed.push(`✅ الأطفال وأعمارهم: تم تسجيلهم${kidsMatch ? ' (' + kidsMatch[1] + ')' : ''}`);
    else if (hasKids) {
      confirmed.push(`✅ عدد الأطفال: ${kidsMatch ? kidsMatch[1] : 'تم استلامه'}`);
      missing.push(`❓ أعمار الأطفال (لأن أقل من 5 سنوات مجاناً و 5-11 سنة بنصف السعر)`);
    }
    else missing.push(`❓ هل معكم أطفال؟ (وإذا نعم، كم عددهم وأعمارهم)`);

    if (hasHotelOrArea) confirmed.push(`✅ المنطقة / الفندق: تم استلامه`);
    else missing.push(`❓ اسم الفندق أو المنطقة (الغردقة / مكادي / الجونة / سهل حشيش)`);

    if (hasLocation) confirmed.push(`✅ اللوكيشن / رقم الغرفة: تم استلامه`);
    else missing.push(`❓ اللوكيشن (Pin الموقع) أو رقم الغرفة لتأكيد موعد سيارة التوصيل`);

    const msg = [
      `أهلاً بك يا ${name} في *Hurghada Sea Tours*! ⛵✨`,
      ``,
      `📋 *مراجعة البيانات المستلمة:*`,
      ...confirmed,
      ...(missing.length > 0 ? [``, `📝 *يرجى تأكيد أو استكمال البيانات الناقصة التالية:*`, ...missing] : [``, `🎉 *جميع بياناتكم مكتملة!* جاري تجهيز قسيمة الحجز النهائية والدفع كاش يوم الرحلة بدون أي مقدم.`])
    ].join('\n');

    return { text: msg, isBooking: missing.length === 0 };
  }

  // Localized templates for DE, RU, PL, EN
  const i18n = {
    de: {
      greet: `Hallo ${name}! Willkommen bei *Hurghada Sea Tours* ⛵✨`,
      confirmedTitle: `📋 *Bestätigte Angaben aus Ihrer Anfrage:*`,
      missingTitle: `📝 *Bitte bestätigen Sie noch die fehlenden Angaben:*`,
      allDone: `🎉 *Alle Angaben sind vollständig!* Bezahlung erst am Ausflugstag in bar — keine Anzahlung nötig.`,
      langLabel: `✅ Sprache: Deutsch`,
      tourOk: (t) => `✅ Ausflug: ${t.de || t.en} (${t.price})`,
      tourAsk: `❓ Gewünschter Ausflug (Orange Bay €30, Dolphin House €25, Hula Hula €32, Semi-U-Boot €20)`,
      dateOk: `✅ Datum: Erhalten`,
      dateAsk: `❓ Gewünschtes Datum`,
      adultsOk: `✅ Anzahl Erwachsene: Erhalten`,
      adultsAsk: `❓ Anzahl der Erwachsenen`,
      kidsOk: `✅ Kinder & Alter: Erhalten`,
      kidsAgeAsk: `❓ Alter der Kinder (unter 5 Jahre frei, 5–11 Jahre halber Preis)`,
      kidsAsk: `❓ Anzahl der Kinder & deren Alter (oder "keine Kinder")`,
      hotelOk: `✅ Hotel / Abholgebiet: Erhalten`,
      hotelAsk: `❓ Name Ihres Hotels & Gebiet`,
      locOk: `✅ Standort / Zimmernummer: Erhalten`,
      locAsk: `❓ WhatsApp-Standort (Pin) oder Zimmernummer für die Abholung`
    },
    ru: {
      greet: `Здравствуйте, ${name}! Добро пожаловать в *Hurghada Sea Tours* ⛵✨`,
      confirmedTitle: `📋 *Подтвержденные данные из вашего запроса:*`,
      missingTitle: `📝 *Пожалуйста, уточните недостающие данные:*`,
      allDone: `🎉 *Все данные подтверждены!* Оплата наличными в день экскурсии, предоплата не требуется.`,
      langLabel: `✅ Язык: Русский`,
      tourOk: (t) => `✅ Экскурсия: ${t.ru || t.en} (${t.price})`,
      tourAsk: `❓ Желаемая экскурсия (Оранж Бей €30, Дом Дельфинов €25, Хула Хула €32, Батискаф €20)`,
      dateOk: `✅ Дата: Получена`,
      dateAsk: `❓ Желаемая дата экскурсии`,
      adultsOk: `✅ Количество взрослых: Получено`,
      adultsAsk: `❓ Количество взрослых`,
      kidsOk: `✅ Дети и возраст: Получены`,
      kidsAgeAsk: `❓ Возраст детей (до 5 лет бесплатно, 5–11 лет скидка 50%)`,
      kidsAsk: `❓ Есть ли дети? (Количество и возраст)`,
      hotelOk: `✅ Отель / Район: Получен`,
      hotelAsk: `❓ Название вашего отеля и район`,
      locOk: `✅ Геолокация / Номер комнаты: Получены`,
      locAsk: `❓ Геолокация в WhatsApp (Pin) или номер комнаты для трансфера`
    },
    pl: {
      greet: `Cześć ${name}! Witamy w *Hurghada Sea Tours* ⛵✨`,
      confirmedTitle: `📋 *Potwierdzone dane z Twojego zapytania:*`,
      missingTitle: `📝 *Prosimy o uzupełnienie brakujących informacji:*`,
      allDone: `🎉 *Wszystkie dane potwierdzone!* Płatność gotówką w dniu wycieczki, bez zaliczki.`,
      langLabel: `✅ Język: Polski`,
      tourOk: (t) => `✅ Wycieczka: ${t.pl || t.en} (${t.price})`,
      tourAsk: `❓ Wybrana wycieczka (Orange Bay €30, Dolphin House €25, Hula Hula €32, Łódź podwodna €20)`,
      dateOk: `✅ Data: Otrzymana`,
      dateAsk: `❓ Preferowana data wycieczki`,
      adultsOk: `✅ Liczba dorosłych: Otrzymana`,
      adultsAsk: `❓ Liczba osób dorosłych`,
      kidsOk: `✅ Dzieci i wiek: Otrzymane`,
      kidsAgeAsk: `❓ Wiek dzieci (poniżej 5 lat gratis, 5–11 lat połowa ceny)`,
      kidsAsk: `❓ Liczba dzieci i ich wiek (lub "brak dzieci")`,
      hotelOk: `✅ Hotel / Okolica: Otrzymane`,
      hotelAsk: `❓ Nazwa hotelu i miejscowość`,
      locOk: `✅ Lokalizacja / Numer pokoju: Otrzymane`,
      locAsk: `❓ Pinezka lokalizacji WhatsApp lub numer pokoju do odbioru`
    },
    en: {
      greet: `Hello ${name}! Welcome to *Hurghada Sea Tours* ⛵✨`,
      confirmedTitle: `📋 *Confirmed from your request:*`,
      missingTitle: `📝 *Please confirm the missing details:*`,
      allDone: `🎉 *All details confirmed!* Pay on arrival in cash, zero deposit required.`,
      langLabel: `✅ Language: English`,
      tourOk: (t) => `✅ Tour: ${t.en} (${t.price})`,
      tourAsk: `❓ Which tour you prefer (Orange Bay €30, Dolphin House €25, Hula Hula €32, Semi-Submarine €20)`,
      dateOk: `✅ Date: Received`,
      dateAsk: `❓ Preferred date`,
      adultsOk: `✅ Adults count: Received`,
      adultsAsk: `❓ Number of adults`,
      kidsOk: `✅ Children & ages: Received`,
      kidsAgeAsk: `❓ Ages of children (under 5 Free, 5–11 half price)`,
      kidsAsk: `❓ Number of children & their ages`,
      hotelOk: `✅ Hotel / Area: Received`,
      hotelAsk: `❓ Hotel name & pickup area`,
      locOk: `✅ Location / Room #: Received`,
      locAsk: `❓ WhatsApp Location pin or Room number for pickup`
    }
  };

  const t = i18n[lang] || i18n.en;
  const confirmed = [t.langLabel];
  const missing = [];

  if (detectedTour) confirmed.push(t.tourOk(detectedTour));
  else missing.push(t.tourAsk);

  if (hasDate) confirmed.push(t.dateOk);
  else missing.push(t.dateAsk);

  if (hasAdults) confirmed.push(t.adultsOk);
  else missing.push(t.adultsAsk);

  if (hasNoKids) confirmed.push(`✅ Children: 0`);
  else if (hasKids && hasAges) confirmed.push(t.kidsOk);
  else if (hasKids) {
    confirmed.push(`✅ Children count: ${kidsMatch ? kidsMatch[1] : 'Received'}`);
    missing.push(t.kidsAgeAsk);
  }
  else missing.push(t.kidsAsk);

  if (hasHotelOrArea) confirmed.push(t.hotelOk);
  else missing.push(t.hotelAsk);

  if (hasLocation) confirmed.push(t.locOk);
  else missing.push(t.locAsk);

  return {
    text: `${t.greet}\n\n${t.confirmedTitle}\n${confirmed.join('\n')}${missing.length ? `\n\n${t.missingTitle}\n${missing.join('\n')}` : `\n\n${t.allDone}`}`,
    isBooking: missing.length === 0
  };
}

function detectLanguage(text) {
  const arabicCount = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const cyrillicCount = (text.match(/[\u0400-\u04FF]/g) || []).length;
  const latinCount = (text.match(/[a-zA-ZäöüßÄÖÜąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g) || []).length;

  // Choose script by dominant character count (prevents 1 Arabic hotel name from flipping an English/German msg to Arabic)
  if (arabicCount > 0 && arabicCount >= latinCount && arabicCount >= cyrillicCount) {
    return 'ar';
  }
  if (cyrillicCount > 0 && cyrillicCount >= latinCount) {
    return 'ru';
  }

  // Latin script: differentiate DE, PL, EN
  if (/[äöüßÄÖÜ]/.test(text) || /\b(hallo|guten|ausflug|buchen|bitte|danke|erwachsene|kinder|ich|wir|für|möchte|personen|abholung|preis)\b/i.test(text)) {
    return 'de';
  }
  if (/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/.test(text) || /\b(cześć|dzien|dobry|wycieczka|rezerwacja|proszę|dziękuję|dzieci|chciałbym|ile|osób|dorosłych|transfer)\b/i.test(text)) {
    return 'pl';
  }
  return 'en';
}

function detectTour(lower) {
  if (lower.includes('orange') || lower.includes('أورانج') || lower.includes('اورانج') || lower.includes('оранж')) {
    return { en: 'Orange Bay Island', ar: 'جزيرة أورانج باي', price: '€30' };
  }
  if (lower.includes('hula') || lower.includes('هولا') || lower.includes('хула')) {
    return { en: 'Hula Hula Island', ar: 'جزيرة هولا هولا', price: '€32' };
  }
  if (lower.includes('dolphin') || lower.includes('دلافين') || lower.includes('دلفين') || lower.includes('дельфин')) {
    return { en: 'Dolphin House', ar: 'بيت الدلافين', price: '€25' };
  }
  if (lower.includes('coral') || lower.includes('reef') || lower.includes('شعاب') || lower.includes('محميات')) {
    return { en: 'Coral Reef Sanctuary', ar: 'سنوركلينج المحميات المرجانية', price: '€35' };
  }
  if (lower.includes('submarine') || lower.includes('غواصة') || lower.includes('سبمارين') || lower.includes('батискаф')) {
    return { en: 'Semi-Submarine', ar: 'الغواصة شبه الغاطسة', price: '€20' };
  }
  if (lower.includes('private') || lower.includes('yacht') || lower.includes('يخت') || lower.includes('خاص')) {
    return { en: 'VIP Private Yacht', ar: 'يخت خاص VIP', price: 'From €150' };
  }
  return null;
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
