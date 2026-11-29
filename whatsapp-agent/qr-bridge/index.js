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
const path = require('path');

const API_ENDPOINT = process.env.HST_CHAT_API || 'https://hurghadaseatours.com/api/whatsapp-chat';
const PORT = process.env.PORT || 3000;
const AUTH_DIR = path.join(__dirname, 'auth_info');
const QR_IMG_PATH = path.join(__dirname, 'whatsapp_qr_code.png');
const ARTIFACT_QR_PATH = 'C:\\Users\\hp\\.gemini\\antigravity\\brain\\f0fc1ad0-e9c0-439d-9d89-ee1b0d3110a1\\whatsapp_qr_code.png';

// In-memory conversation history & live QR state
const chatHistories = new Map();
let currentQrDataUrl = null;
let connectionStatus = 'starting';

// Built-in HTTP server for Cloud Hosting health checks & /qr scanning page
const server = http.createServer((req, res) => {
  if (req.url === '/qr') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (connectionStatus === 'connected') {
      res.end(`
        <!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>Hurghada WhatsApp Bot</title>
        <style>body{font-family:sans-serif;text-align:center;padding:50px;background:#f0fdf4;color:#166534;}</style></head>
        <body><h1>✅ متصل بنجاح!</h1><p>عميل مبيعات الواتساب (كابتن نور) يعمل الآن لايف على رقمكم.</p></body></html>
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

async function startWhatsAppBot() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger: pino({ level: 'silent' }),
    auth: state,
    printQRInTerminal: false,
    browser: ['Hurghada Sea Tours', 'Chrome', '120.0.0']
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      connectionStatus = 'waiting_for_qr_scan';
      console.clear();
      console.log('==========================================================');
      console.log('  Hurghada Sea Tours - WhatsApp Sales Agent (QR Connect)');
      console.log('==========================================================');
      console.log(`\n[i] Open http://localhost:${PORT}/qr or scan below:\n`);
      qrcode.generate(qr, { small: true });

      try {
        currentQrDataUrl = await QRCodeImage.toDataURL(qr, { width: 400, margin: 2 });
        await QRCodeImage.toFile(QR_IMG_PATH, qr, { width: 400, margin: 2 }).catch(() => {});
        await QRCodeImage.toFile(ARTIFACT_QR_PATH, qr, { width: 400, margin: 2 }).catch(() => {});
      } catch {}
    }

    if (connection === 'close') {
      connectionStatus = 'reconnecting';
      currentQrDataUrl = null;
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      console.log('\n[!] Connection closed. Reconnecting:', shouldReconnect);
      if (shouldReconnect) {
        setTimeout(startWhatsAppBot, 3000);
      } else {
        connectionStatus = 'logged_out';
        console.log('[X] Logged out. Delete auth_info folder and restart to scan QR again.');
      }
    } else if (connection === 'open') {
      connectionStatus = 'connected';
      currentQrDataUrl = null;
      console.clear();
      console.log('==========================================================');
      console.log('  CONNECTED! Hurghada Sea Tours Sales Agent is LIVE!');
      console.log('  Listening for incoming customer messages...');
      console.log('==========================================================\n');
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;

    for (const msg of messages) {
      if (!msg.message) continue;
      if (msg.key.fromMe) continue;

      const remoteJid = msg.key.remoteJid;
      if (!remoteJid || remoteJid.endsWith('@g.us') || remoteJid === 'status@broadcast') {
        continue;
      }

      const locationMsg = msg.message.locationMessage;
      const text =
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        msg.message.imageMessage?.caption ||
        (locationMsg ? `[Location Pin Shared: lat=${locationMsg.degreesLatitude}, lng=${locationMsg.degreesLongitude}${locationMsg.name ? ', name=' + locationMsg.name : ''}]` : '');

      if (!text.trim()) continue;

      const customerName = msg.pushName || 'Guest';
      const phone = remoteJid.split('@')[0];

      console.log(`[IN] ${customerName} (${phone}): ${text}`);

      try {
        await sock.sendPresenceUpdate('composing', remoteJid);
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
          await sock.sendMessage(remoteJid, { text: data.reply });
          console.log(`[OUT] Captain Noor -> ${phone} (${data.mode || 'ai'}): Replied!\n`);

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
