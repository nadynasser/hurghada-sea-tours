# Hurghada Sea Tours — WhatsApp Sales AI Agent Integration Guide

دليل الربط الشامل والتنفيذي لعميل مبيعات الواتساب الذكي الخاص بموقع Hurghada Sea Tours (`hurghadaseatours.com`).

---

## 🏗️ 1. المكونات المعمارية للحل (Architecture Overview)

```mermaid
flowchart LR
    A["العميل في واتساب<br/>(WhatsApp User)"] <-->|رسائل فورية| B["Meta WhatsApp Cloud API<br/>(Business Account)"]
    B <-->|Webhook POST/GET| C["Cloudflare Worker<br/>(/api/whatsapp-webhook)"]
    C <-->|سجل المحادثات والحجوزات| D["Cloudflare KV<br/>(HST_KV)"]
    C <-->|توليد الردود الذكية وإغلاق الحجز| E["Gemini 2.5 / Flash AI<br/>(Google AI Studio)"]
```

---

## ⚙️ 2. المتغيرات البيئية المطلوبة (Environment Variables)

في لوحة تحكم Cloudflare Workers (أو ملف `.env` المحلي / `wrangler.jsonc`):

| المتغير (Variable) | الوصف (Description) | مثال / القيمة الافتراضية |
|:---|:---|:---|
| `GEMINI_API_KEY` | مفتاح Google Gemini API لتشغيل الذكاء الاصطناعي التوليدي ومحادثة البيع | `AIzaSy...` |
| `GEMINI_MODEL` | إصدار الموديل المعتمد | `gemini-2.5-flash` أو `gemini-1.5-flash` |
| `WHATSAPP_PHONE_NUMBER_ID` | معرف رقم الهاتف من Meta Developer App | `1029384756...` |
| `WHATSAPP_ACCESS_TOKEN` | توكن الوصول الدائم (System User Permanent Token) من Meta | `EAAG...` |
| `WHATSAPP_VERIFY_TOKEN` | رمز التحقق السري الخاص بالـ Webhook | `hst_secret_token_2026` |
| `HST_KV` | مخزن KV المربوط بالفعل في المشروع | `002cb5c7134e4919afd10b333f83e646` |

> **ملاحظة أمان:** في حال عدم توفر `GEMINI_API_KEY` مؤقتاً، يعمل النظام تلقائياً بـ **محرك المبيعات الذكي الداخلي (Rule Engine)** بدون أي توقف أو أخطاء.

---

## 🚀 3. خطوات ربط Meta WhatsApp Cloud API خطوة بخطوة

### أ. إنشاء حساب مطور وتطبيق واتساب:
1. اذهب إلى [Meta for Developers](https://developers.facebook.com/).
2. أنشئ تطبيقاً جديداً من نوع **Business**.
3. أضف منتج **WhatsApp** إلى التطبيق.
4. اربط رقم هاتف الواتساب المعتمد لشركة Hurghada Sea Tours (`+20 109 170 5805`).

### ب. ضبط الويب هوك (Configure Webhook):
1. داخل إعدادات **WhatsApp > Configuration** في لوحة Meta:
   - **Callback URL**:  
     `https://hurghadaseatours.com/api/whatsapp-webhook`
   - **Verify Token**:  
     `hst_secret_token_2026` (أو القيمة المحددة في `WHATSAPP_VERIFY_TOKEN`).
2. اضغط **Verify and Save**.
3. في جدول الـ Webhook Fields، فعّل خيار: **`messages`**.

---

## 🧪 4. فحص واختبار البوت محلياً أو عبر API

تم توفير مسار داخلي للاختبار الفوري `POST /api/whatsapp-chat`:

```bash
curl -X POST https://hurghadaseatours.com/api/whatsapp-chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "عايز اعرف اسعار رحلة اورانج باي ومعانا طفلين",
    "customerName": "أحمد سمير"
  }'
```

**الرد المتوقع (JSON):**
```json
{
  "ok": true,
  "reply": "أهلاً بك يا أحمد! 🏝️✨\n\nرحلة جزيرة أورانج باي (مالديف مصر)... التكلفة: €30 للفرد والطفل €15...",
  "mode": "gemini",
  "isBookingConfirmed": false
}
```

---

## 📊 5. مسار استلام الحجوزات وإشعارات العمليات

عندما يكمل العميل بيانات الحجز (الاسم، الفندق، عدد الأفراد، التاريخ، الغرفة):
1. يُنشئ البوت قسيمة الحجز الفورية بالصيغة المعتمدة.
2. يتم حفظ الحجز تلقائياً في KV تحت مفتاح:  
   `wa_lead_{phone}_{timestamp}`
3. تظهر الحجوزات فوراً لفريق العمليات وقسم الاستقبال والتنسيق لتجهيز باصات النقل والمارينا.
