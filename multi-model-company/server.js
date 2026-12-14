'use strict';

/**
 * مجلس — server
 *
 * Zero dependencies. Node 18+. Everything the browser needs is served from
 * here; the API key is read from the environment (or .env) and never sent
 * to the client.
 *
 *   GET  /                 الصفحة
 *   GET  /api/config       الوضع، النماذج، الأدوار
 *   GET  /api/models       قائمة الموديلات من المزوّد (أو قائمة مبدئية)
 *   GET  /api/runs         الجلسات المحفوظة
 *   POST /api/run          تشغيل المجلس (SSE)
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const orchestrator = require('./orchestrator');
const store = require('./store');
const demo = require('./demo-runs');

loadEnvFile();

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const BASE_URL = (process.env.AI_BASE_URL || '').trim().replace(/\/+$/, '');
const API_KEY = (process.env.AI_API_KEY || '').trim();
const FORCED_DEMO = /^(1|true|yes)$/i.test(process.env.DEMO_MODE || '');
const LIVE = Boolean(BASE_URL && API_KEY) && !FORCED_DEMO;

const PUBLIC_FILES = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/index.html': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/styles.css': { file: 'styles.css', type: 'text/css; charset=utf-8' },
  '/app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' },
};

function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  let raw;
  try {
    raw = fs.readFileSync(envPath, 'utf8');
  } catch {
    return;
  }
  for (const line of raw.split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    let value = m[2];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}

function providerHost() {
  try {
    return new URL(BASE_URL).host;
  } catch {
    return '';
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

function sendFile(res, entry) {
  const full = path.join(__dirname, entry.file);
  fs.readFile(full, (err, buf) => {
    if (err) {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('مش لاقي الملف');
      return;
    }
    res.writeHead(200, {
      'content-type': entry.type,
      'cache-control': 'no-store',
      'content-length': buf.length,
    });
    res.end(buf);
  });
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('الطلب كبير أوي'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(new Error('JSON غير صالح'));
      }
    });
    req.on('error', reject);
  });
}

/** Model list: ask the provider, fall back to a local list. */
let modelsCache = { at: 0, models: [] };

async function listModels() {
  if (!LIVE) return { models: demo.MODELS, source: 'demo' };
  if (Date.now() - modelsCache.at < 60000 && modelsCache.models.length) {
    return { models: modelsCache.models, source: 'provider' };
  }
  try {
    const res = await fetch(`${BASE_URL}/models`, {
      headers: { authorization: `Bearer ${API_KEY}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(String(res.status));
    const json = await res.json();
    const ids = (json.data || json.models || [])
      .map((m) => (typeof m === 'string' ? m : m.id || m.name))
      .filter(Boolean)
      .sort();
    if (!ids.length) throw new Error('فاضية');
    modelsCache = { at: Date.now(), models: ids };
    return { models: ids, source: 'provider' };
  } catch {
    return { models: orchestrator.FALLBACK_MODELS, source: 'fallback' };
  }

}

function publicConfig() {
  const panels = orchestrator.PANELS.map((p) => ({
    id: p.id,
    label: p.label,
    tag: p.tag,
    accent: p.accent,
    defaultModel: p.defaultModel,
  }));
  return {
    mode: LIVE ? 'live' : 'demo',
    provider: LIVE ? providerHost() : null,
    manager: {
      id: orchestrator.MANAGER.id,
      label: orchestrator.MANAGER.label,
      tag: orchestrator.MANAGER.tag,
      accent: orchestrator.MANAGER.accent,
      defaultModel: orchestrator.MANAGER.defaultModel,
    },
    panels,
  };
}

/** POST /api/run — Server-Sent Events, one connection per run. */
async function handleRun(req, res) {
  let body;
  try {
    body = await readBody(req);
  } catch (err) {
    sendJson(res, 400, { error: err.message });
    return;
  }

  const task = String(body.task || '').trim();
  if (!task) {
    sendJson(res, 400, { error: 'اكتب المهمة الأول' });
    return;
  }
  if (task.length > 4000) {
    sendJson(res, 400, { error: 'المهمة طويلة أوي' });
    return;
  }

  const chosen = body.panels && typeof body.panels === 'object' ? body.panels : {};
  const panelSpecs = orchestrator.PANELS.map((p) => ({
    ...p,
    model: String(chosen[p.id] || p.defaultModel).slice(0, 120),
  }));
  const managerSpec = {
    ...orchestrator.MANAGER,
    model: String(body.managerModel || orchestrator.MANAGER.defaultModel).slice(0, 120),
  };

  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });

  const emit = (event, payload) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  const runId = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const keepAlive = setInterval(() => {
    if (!res.writableEnded) res.write(': ping\n\n');
  }, 15000);

  let closed = false;
  req.on('close', () => {
    closed = true;
    clearInterval(keepAlive);
  });

  try {
    await orchestrator.runCouncil({
      runId,
      task,
      panelSpecs,
      managerSpec,
      mode: LIVE ? 'live' : 'demo',
      provider: { baseUrl: BASE_URL, apiKey: API_KEY, host: providerHost() },
      emit: (event, payload) => {
        if (!closed) emit(event, payload);
      },
    });
  } catch (err) {
    emit('fatal', { message: String(err.message || err) });
  } finally {
    clearInterval(keepAlive);
    if (!res.writableEnded) res.end();
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'GET' && PUBLIC_FILES[url.pathname]) {
    sendFile(res, PUBLIC_FILES[url.pathname]);
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/config') {
    sendJson(res, 200, publicConfig());
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/models') {
    const result = await listModels();
    sendJson(res, 200, result);
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/runs') {
    const limit = Math.min(Number(url.searchParams.get('limit') || 12), 40);
    sendJson(res, 200, { runs: store.list(limit) });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/run') {
    await handleRun(req, res);
    return;
  }

  if (url.pathname === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }

  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('مش موجود');
});

store.ensureSeeded();

server.listen(PORT, HOST, () => {
  const mode = LIVE ? `متصل بـ ${providerHost()}` : 'وضع العرض (مفيش مفتاح)';
  console.log(`مجلس شغال على http://${HOST}:${PORT} — ${mode}`);
  if (!LIVE && BASE_URL && !API_KEY) {
    console.log('AI_BASE_URL متظبط بس AI_API_KEY فاضي — حطه في .env أو environment.');
  }
});
