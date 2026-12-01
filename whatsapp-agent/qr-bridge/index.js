const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const qrcode = require('qrcode-terminal');
const QRCodeImage = require('qrcode');
const http = require('http');
const fs = require('fs');
const path = require('path');

const API_ENDPOINT = process.env.HST_CHAT_API || 'https://hurghadaseatours.com/api/whatsapp-chat';
const PORT = process.env.PORT || 3000;
const AUTH_DIR = path.join(__dirname, 'auth_info');
const QR_IMG_PATH = path.join(__dirname, 'whatsapp_qr_code.png');

// Simple in-memory caches
const chatHistories = new Map();
const sentMessagesStore = new Map();
const retryCacheMap = new Map();

// Baileys-compatible msgRetryCounterCache (prevents Bad MAC / decryption loops)
const msgRetryCounterCache = {
  get: (key) => retryCacheMap.get(key),
  set: (key, val) => {
    retryCacheMap.set(key, val);
    if (retryCacheMap.size > 500) {
      const firstKey = retryCacheMap.keys().next().value;
      retryCacheMap.delete(firstKey);
    }
  },
  del: (key) => retryCacheMap.delete(key),
  flushAll: () => retryCacheMap.clear()
};

let currentQrDataUrl = null;
let connectionStatus = 'starting';
let activeSock = null;

// Built-in HTTP server for Cloud Hosting health checks & /qr scanning page
const server = http.createServer(async (req, res) => {
  if (req.url === '/reset') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h2>Resetting WhatsApp session... Refresh <a href="/qr">/qr</a> in 5 seconds.</h2>');
    try {
      if (activeSock) activeSock.end(undefined);
    } catch {}
    fs.rmSync(AUTH_DIR, { recursive: true, force: true });
    setTimeout(() => process.exit(0), 500);
    return;
  }

  if (req.url === '/qr') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (connectionStatus === 'connected') {
      res.end(`
        <!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>Hurghada WhatsApp Bot</title>
        <style>body{font-family:sans-serif;text-align:center;padding:50px;background:#f0fdf4;color:#166534;}</style></head>
        <body><h1>✅ متصل بنجاح!</h1><p>عميل مبيعات الواتساب (كابتن نور) يعمل الآن لايف على رقمكم.</p>
        <p style="margin-top:30px;font-size:13px;"><a href="/reset" style="color:#dc2626;">إعادة ربط الحساب (Reset QR)</a></p></body></html>
      `);
    } else if (currentQrDataUrl) {
      res.end(`
        <!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta http-equiv="refresh" content="10"><title>Scan WhatsApp QR</title>
        <style>body{font-family:sans-serif;text-align:center;padding:40px;background:#f8fafc;} img{border:8px solid #fff;border-radius:16px;box-shadow:0 4px 20px rgba(0,0,0,0.1);}</style></head>
        <body><h2>امسح كود الواتساب للربط</h2><p>افتح واتساب > الأجهزة المرتبطة > ربط جهاز</p>
        <img src="${currentQrDataUrl}" alt="WhatsApp QR"/><p style="color:#64748b;font-size:13px;">تتحدث الصفحة تلقائياً كل 10 ثوانٍ</p></body></html>
      `);
    } else {
      res.end(`
        <!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta http-equiv="refresh" content="3"><title>Loading QR...</title>
        <style>body{font-family:sans-serif;text-align:center;padding:50px;}</style></head>
        <body><h2>جاري توليد كود الـ QR...</h2><p>يتم التحديث تلقائياً خلال ثوانٍ.</p></body></html>
      `);
    }
    return;
  }

  // Health check endpoint (/)
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    ok: true,
    service: 'Hurghada Sea Tours WhatsApp Bridge',
    status: connectionStatus
  }));
});

server.listen(PORT, () => {
  console.log(`[HTTP] Cloud Health & QR Server listening on port ${PORT} (/ and /qr)`);
});

function unwrapMessageContent(rawMsg) {
  let m = rawMsg;
  if (!m) return null;
  if (m.ephemeralMessage?.message) m = m.ephemeralMessage.message;
  if (m.viewOnceMessage?.message) m = m.viewOnceMessage.message;
  if (m.viewOnceMessageV2?.message) m = m.viewOnceMessageV2.message;
  if (m.documentWithCaptionMessage?.message) m = m.documentWithCaptionMessage.message;
  return m;
}

async function startWhatsAppBot() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger: pino({ level: 'silent' }),
    auth: state,
    printQRInTerminal: false,
    browser: ['Hurghada Sea Tours', 'Chrome', '122.0.0'],
    msgRetryCounterCache,
    retryRequestDelayMs: 500,
    keepAliveIntervalMs: 25000,
    connectTimeoutMs: 60000,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    getMessage: async (key) => {
      return sentMessagesStore.get(key.id) || undefined;
    }
  });

  activeSock = sock;
  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      connectionStatus = 'waiting_for_qr_scan';
      console.log(`\n[i] New QR generated. Open /qr to scan.`);
      qrcode.generate(qr, { small: true });

      try {
        currentQrDataUrl = await QRCodeImage.toDataURL(qr, { width: 400, margin: 2 });
        await QRCodeImage.toFile(QR_IMG_PATH, qr, { width: 400, margin: 2 }).catch(() => {});
      } catch {}
    }

    if (connection === 'close') {
      connectionStatus = 'reconnecting';
      currentQrDataUrl = null;
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      console.log(`[!] Connection closed (code=${statusCode}). Reconnecting=${shouldReconnect}`);
      if (shouldReconnect) {
        setTimeout(startWhatsAppBot, 3000);
      } else {
        connectionStatus = 'logged_out';
        console.log('[X] Logged out. Clearing auth_info and restarting for fresh QR...');
        fs.rmSync(AUTH_DIR, { recursive: true, force: true });
        setTimeout(startWhatsAppBot, 2000);
      }
    } else if (connection === 'open') {
      connectionStatus = 'connected';
      currentQrDataUrl = null;
      console.log('==========================================================');
      console.log('  CONNECTED! Hurghada Sea Tours Sales Agent is LIVE!');
      console.log('  Listening for incoming customer messages...');
      console.log('==========================================================');
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify' && type !== 'append') return;

    for (const msg of messages) {
      if (!msg.message) continue;
      if (msg.key.fromMe) continue;

      const remoteJid = msg.key.remoteJid;
      if (!remoteJid || remoteJid.endsWith('@g.us') || remoteJid === 'status@broadcast') {
        continue;
      }

      const unwrapped = unwrapMessageContent(msg.message);
      if (!unwrapped) continue;

      const locationMsg = unwrapped.locationMessage || unwrapped.liveLocationMessage;
      const text =
        unwrapped.conversation ||
        unwrapped.extendedTextMessage?.text ||
        unwrapped.imageMessage?.caption ||
        unwrapped.videoMessage?.caption ||
        (locationMsg ? `[Location Pin Shared: lat=${locationMsg.degreesLatitude}, lng=${locationMsg.degreesLongitude}${locationMsg.name ? ', name=' + locationMsg.name : ''}]` : '');

      if (!text || !text.trim()) continue;

      const customerName = msg.pushName || 'Guest';
      const phone = remoteJid.split('@')[0];

      console.log(`[IN] ${customerName} (${phone}): ${text}`);

      try {
        await sock.sendPresenceUpdate('composing', remoteJid).catch(() => {});
        const history = chatHistories.get(remoteJid) || [];

        const res = await fetch(API_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            customerName,
            history
          })
        });

        const data = await res.json();

        if (data && data.ok && data.reply) {
          const sent = await sock.sendMessage(remoteJid, { text: data.reply });
          if (sent && sent.key && sent.key.id) {
            sentMessagesStore.set(sent.key.id, sent.message);
            if (sentMessagesStore.size > 200) {
              const oldest = sentMessagesStore.keys().next().value;
              sentMessagesStore.delete(oldest);
            }
          }
          console.log(`[OUT] Captain Noor -> ${phone} (${data.mode || 'ai'}): Replied!`);

          history.push({ role: 'user', content: text });
          history.push({ role: 'assistant', content: data.reply });
          chatHistories.set(remoteJid, history.slice(-10));
        } else {
          console.error('[!] API error:', data);
        }
      } catch (err) {
        console.error('[!] Failed to process message:', err.message);
      } finally {
        await sock.sendPresenceUpdate('paused', remoteJid).catch(() => {});
      }
    }
  });
}

startWhatsAppBot().catch((err) => {
  console.error('Fatal startup error:', err);
});
