'use strict';

/**
 * بوابة النشر — الملف الوحيد اللي بيوصل الموقع بالإنترنت.
 *
 *  - بتشغّل server.js جوه البوابة على بورت داخلي (127.0.0.1:4174) ومحدش بيوصله.
 *  - مفيش وصول من غير كود: أي طلب بيعدي على الكوكي، ولو مش موجود بياخد صفحة كود.
 *  - سقف يومي: عدد تشغيلات في اليوم لكل IP، وعدد إجمالي في اليوم.
 *  - لو ACCESS_CODE مش متظبط، البوابة بتقفل نفسها (مش بتفتح بالغلط).
 *
 * مفيش أي مكتبة خارجية. Node 18+.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const PUBLIC_PORT = Number(process.env.PORT || 8080);
const APP_PORT = Number(process.env.APP_PORT || 4174);
const ACCESS_CODE = (process.env.ACCESS_CODE || '').trim();
const DAILY_RUN_CAP = Number(process.env.DAILY_RUN_CAP || 20);
const PER_IP_RUN_CAP = Number(process.env.PER_IP_RUN_CAP || 5);
const COOKIE = 'majlis_pass';
const COUNTER_FILE = path.join(__dirname, 'data', 'gate-counters.json');

/* ---------- الجلسات: توكنات عشوائية في الذاكرة ---------- */

const sessions = new Set();

function newSession() {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.add(token);
  return token;
}

function hasSession(req) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, v] = part.trim().split('=');
    if (k === COOKIE && v && sessions.has(v)) return true;
  }
  return false;
}

/* ---------- السقف اليومي ---------- */

function today() {
  return new Date().toISOString().slice(0, 10);
}

function loadCounters() {
  try {
    const parsed = JSON.parse(fs.readFileSync(COUNTER_FILE, 'utf8'));
    if (parsed && parsed.date === today()) return parsed;
  } catch {
    /* أول تشغيل */
  }
  return { date: today(), total: 0, ips: {} };
}

let counters = loadCounters();

function saveCounters() {
  try {
    fs.mkdirSync(path.dirname(COUNTER_FILE), { recursive: true });
    fs.writeFileSync(COUNTER_FILE, JSON.stringify(counters), 'utf8');
  } catch {
    /* القرص للقراءة بس — العداد بيفضل في الذاكرة */
  }
}

function clientIp(req) {
  const fwd = (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || (req.socket.remoteAddress || 'unknown');
}

function rollover() {
  if (counters.date !== today()) counters = { date: today(), total: 0, ips: {} };
}

function capState(req) {
  rollover();
  const ip = clientIp(req);
  const used = counters.ips[ip] || 0;
  return {
    ip,
    ipUsed: used,
    ipLeft: Math.max(0, PER_IP_RUN_CAP - used),
    totalUsed: counters.total,
    totalLeft: Math.max(0, DAILY_RUN_CAP - counters.total),
  };
}

function takeRun(req) {
  const s = capState(req);
  if (s.totalLeft <= 0) return { ok: false, reason: 'cap' };
  if (s.ipLeft <= 0) return { ok: false, reason: 'ip' };
  counters.total += 1;
  counters.ips[s.ip] = (counters.ips[s.ip] || 0) + 1;
  saveCounters();
  return { ok: true, state: capState(req) };
}

/* ---------- صفحة الكود ---------- */

const page = (body, status = 200) => `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>مجلس</title>
<style>
  :root{color-scheme:dark}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070a0f;color:#e9f0f9;
       font-family:"IBM Plex Sans Arabic","Segoe UI",Tahoma,sans-serif}
  .card{width:min(92vw,380px);padding:28px 24px;border:1px solid #1b2534;border-radius:18px;
        background:linear-gradient(180deg,#0e151f,#0a1017)}
  h1{margin:0 0 6px;font-size:20px}
  p{margin:0 0 20px;font-size:13px;line-height:1.8;color:#a2b4c8}
  input{width:100%;padding:13px 14px;border-radius:11px;border:1px solid #1b2534;background:#080c12;
        color:#e9f0f9;font-size:16px;font-family:inherit;text-align:center;letter-spacing:.12em}
  button{margin-top:12px;width:100%;padding:13px;border:0;border-radius:11px;font-family:inherit;
         font-size:14px;font-weight:600;background:linear-gradient(180deg,#f7f1e2,#e6d6b4);color:#16120a}
  .err{color:#ff9aa4;font-size:12px;margin-top:12px}
</style></head><body><div class="card">${body}</div></body></html>`;

const loginPage = (message = '') => page(`
  <h1>مجلس</h1>
  <p>الصفحة دي محتاجة كود الدخول. اكتبه تحت وافتح.</p>
  <form method="POST" action="/__unlock">
    <input name="code" inputmode="text" autocomplete="off" autocapitalize="characters"
           placeholder="الكود" required>
    <button type="submit">افتح</button>
  </form>
  ${message ? `<p class="err">${message}</p>` : ''}`);

/* ---------- البوابة ---------- */

function readBody(req, limit = 4096) {
  return new Promise((resolve) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        resolve('');
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

function proxy(req, res) {
  const upstream = http.request(
    { host: '127.0.0.1', port: APP_PORT, method: req.method, path: req.url, headers: req.headers },
    (up) => {
      res.writeHead(up.statusCode || 502, up.headers);
      up.pipe(res);
    }
  );
  upstream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('التطبيق مش شغال دلوقتي');
    } else {
      res.end();
    }
  });
  req.pipe(upstream);
}

const server = http.createServer(async (req, res) => {
  if (!ACCESS_CODE) {
    res.writeHead(503, { 'content-type': 'text/html; charset=utf-8' });
    res.end(page('<h1>مقفول</h1><p>البوابة مش متظبطة: مفيش كود دخول. مش هتفتح بالغلط.</p>', 503));
    return;
  }

  if (req.method === 'POST' && req.url === '/__unlock') {
    const body = await readBody(req);
    const code = new URLSearchParams(body).get('code') || '';
    if (code.trim().toLowerCase() === ACCESS_CODE.toLowerCase()) {
      const token = newSession();
      res.writeHead(303, {
        location: '/',
        'set-cookie': `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000; Secure`,
      });
      res.end();
      return;
    }
    res.writeHead(401, { 'content-type': 'text/html; charset=utf-8' });
    res.end(loginPage('الكود غلط. جرّب تاني.'));
    return;
  }

  if (req.method === 'GET' && req.url === '/__gate') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ configured: Boolean(ACCESS_CODE), ...capState(req) }));
    return;
  }

  if (!hasSession(req)) {
    res.writeHead(401, { 'content-type': 'text/html; charset=utf-8' });
    res.end(loginPage());
    return;
  }

  if (req.method === 'POST' && req.url === '/api/run') {
    const taken = takeRun(req);
    if (!taken.ok) {
      res.writeHead(429, { 'content-type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          error:
            taken.reason === 'ip'
              ? `خلصت حصتك النهاردة (${PER_IP_RUN_CAP} تشغيلات). بكرة تفتح تاني.`
              : `الموقع وصل لسقفه اليومي (${DAILY_RUN_CAP} تشغيلات). بكرة تفتح تاني.`,
        })
      );
      return;
    }
  }

  proxy(req, res);
});

/* ---------- تشغيل التطبيق جوه البوابة ---------- */

const child = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
  env: { ...process.env, PORT: String(APP_PORT), HOST: '127.0.0.1' },
  stdio: 'inherit',
});

child.on('exit', (code) => {
  console.error(`التطبيق وقف (${code}). البوابة هتقفل.`);
  process.exit(1);
});

server.listen(PUBLIC_PORT, '0.0.0.0', () => {
  console.log(`البوابة شغالة على ${PUBLIC_PORT} → التطبيق على ${APP_PORT}`);
  console.log(`سقف يومي: ${DAILY_RUN_CAP} تشغيل، وللـ IP: ${PER_IP_RUN_CAP}`);
});
