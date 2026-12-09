#!/usr/bin/env node
// BriefReady production server — zero dependencies (Node >= 18).
// Serves the static frontend, the optional AI fallback (/api/analyze) and health checks.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

// ---- .env loader (no dotenv dependency). Real environment variables always win. ----
(function loadEnv(file = path.join(__dirname, '.env')) {
  if (process.env.BRIEFREADY_NO_DOTENV === '1' || !fs.existsSync(file)) return; // tests must not depend on a developer's .env
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    const q = m[2].match(/^(['"])(.*)\1$/);
    const v = q ? q[2] : m[2].replace(/\s+#.*$/, ''); // allow inline comments on unquoted values
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
})();

const { analyzeWithAI, provider } = require('./lib/ai.js');
const orch = require('./lib/orchestrator.js');
const VERSION = require('./package.json').version;
const cfg = {
  port: +(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  env: process.env.NODE_ENV || 'development',
  logLevel: process.env.LOG_LEVEL || 'info',
  rateLimit: +(process.env.RATE_LIMIT_PER_MIN || 20),
  maxBody: +(process.env.MAX_BODY_BYTES || 65536),
  trustProxy: (process.env.TRUST_PROXY || 'true') === 'true',
};

// ---- structured JSON logs (one line per event; never logs the client's text) ----
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
function log(level, msg, fields = {}) {
  if ((LEVELS[level] || 20) < (LEVELS[cfg.logLevel] || 20)) return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg, ...fields });
  (level === 'error' || level === 'warn' ? process.stderr : process.stdout).write(line + '\n');
}

// ---- static files: explicit allow-list so server.js, .env etc. are never served ----
const ROOT = __dirname;
const STATIC = { '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js', '/engine.js': 'engine.js', '/evalset.js': 'evalset.js', '/style.css': 'style.css', '/tokens.css': 'tokens.css', '/base.css': 'base.css' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const cache = new Map(); // file -> { raw, gz, etag, type }
function loadStatic() {
  for (const f of new Set(Object.values(STATIC))) {
    const raw = fs.readFileSync(path.join(ROOT, f));
    cache.set(f, { raw, gz: zlib.gzipSync(raw, { level: 9 }), etag: '"' + crypto.createHash('sha1').update(raw).digest('base64url').slice(0, 20) + '"', type: TYPES[path.extname(f)] });
  }
}
loadStatic();

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

// ---- per-IP rate limit for the AI endpoint (sliding 60 s window, in memory) ----
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now(), arr = (hits.get(ip) || []).filter(t => now - t < 60000);
  arr.push(now); hits.set(ip, arr);
  return arr.length > cfg.rateLimit;
}
setInterval(() => { const now = Date.now(); for (const [ip, arr] of hits) if (!arr.some(t => now - t < 60000)) hits.delete(ip); }, 60000).unref();

function send(res, status, body, headers = {}) {
  const isJson = typeof body === 'object' && !Buffer.isBuffer(body);
  const payload = isJson ? JSON.stringify(body) : body;
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': isJson ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(payload);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const type = (req.headers['content-type'] || '').toLowerCase();
    if (!type.includes('application/json')) return reject(Object.assign(new Error('Content-Type must be application/json.'), { status: 415 }));
    let size = 0; const chunks = [];
    let tooBig = false;
    req.on('data', c => { // keep draining an oversized body (don't reset the socket) so the client still receives the 413
      size += c.length;
      if (size > cfg.maxBody) { if (!tooBig) { tooBig = true; chunks.length = 0; reject(Object.assign(new Error(`Body too large (max ${cfg.maxBody} bytes).`), { status: 413 })); } }
      else chunks.push(c);
    });
    req.on('end', () => { if (tooBig) return; try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(Object.assign(new Error('Invalid JSON body.'), { status: 400 })); } });
    req.on('error', reject);
  });
}

const started = Date.now();
async function handle(req, res, reqId) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (p === '/healthz') return send(res, 200, { status: 'ok' }); // liveness (used by Render)
  if (p === '/api/health') { // readiness + diagnostics
    const prov = provider();
    const o = orch.info();
    return send(res, 200, { status: 'ok', version: VERSION, env: cfg.env, uptime_s: Math.round((Date.now() - started) / 1000), node: process.version, ai: { enabled: !!prov, provider: prov ? prov.id : null }, orchestrator: { enabled: o.enabled, model: o.enabled ? o.model : null, critic: o.critic, skills: o.skills } });
  }
  if (p === '/api/analyze') {
    if (req.method === 'GET') return send(res, 200, { enabled: !!provider() || orch.info().enabled, orchestrate: orch.info().enabled });
    if (req.method !== 'POST') return send(res, 405, { error: 'Use GET or POST.' }, { Allow: 'GET, POST' });
    const ip = (cfg.trustProxy && (req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || 'unknown';
    if (rateLimited(ip)) { log('warn', 'rate_limited', { reqId }); return send(res, 429, { error: `Too many AI requests — limit is ${cfg.rateLimit} per minute.` }, { 'Retry-After': '60' }); }
    let body;
    try { body = await readJson(req); } catch (e) { return send(res, e.status || 400, { error: e.message }, e.status === 413 ? { Connection: 'close' } : {}); }
    const out = await analyzeWithAI(body, (lvl, msg, f) => log(lvl, msg, { reqId, ...f }));
    return send(res, out.status, out.body);
  }
  if (p === '/api/orchestrate') {
    if (req.method === 'GET') return send(res, 200, orch.info());
    if (req.method !== 'POST') return send(res, 405, { error: 'Use GET or POST.' }, { Allow: 'GET, POST' });
    const ip = (cfg.trustProxy && (req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || 'unknown';
    if (rateLimited(ip)) { log('warn', 'rate_limited', { reqId }); return send(res, 429, { error: `Too many AI requests — limit is ${cfg.rateLimit} per minute.` }, { 'Retry-After': '60' }); }
    let body;
    try { body = await readJson(req); } catch (e) { return send(res, e.status || 400, { error: e.message }, e.status === 413 ? { Connection: 'close' } : {}); }
    try { return send(res, 200, await orch.orchestrate(body || {}, (lvl, msg, f) => log(lvl, msg, { reqId, ...f }))); }
    catch (e) {
      const status = e.status || (e.code === 'timeout' ? 504 : e.code === 'upstream' && e.status === 429 ? 429 : 502);
      log(status >= 500 ? 'warn' : 'info', 'orch.fail', { reqId, status, code: e.code, error: String(e.message).slice(0, 200) });
      return send(res, status, { error: status === 502 ? 'AI provider error: ' + String(e.message).slice(0, 160) : e.message });
    }
  }
  if (p.startsWith('/api/')) return send(res, 404, { error: 'Not found.' });

  const file = STATIC[p];
  if (!file) return send(res, 404, 'Not found');
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
  const f = cache.get(file);
  const headers = { ...SECURITY_HEADERS, 'Content-Type': f.type, ETag: f.etag, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding' };
  if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, headers); return res.end(); }
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const bodyBuf = gz ? f.gz : f.raw;
  res.writeHead(200, { ...headers, 'Content-Length': bodyBuf.length, ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
  res.end(req.method === 'HEAD' ? undefined : bodyBuf);
}

const server = http.createServer(async (req, res) => {
  const reqId = (req.headers['x-request-id'] || crypto.randomUUID()).toString().slice(0, 64);
  const t0 = process.hrtime.bigint();
  res.setHeader('X-Request-Id', reqId);
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    if (req.url !== '/healthz') log(res.statusCode >= 500 ? 'error' : 'info', 'http', { reqId, method: req.method, path: req.url.split('?')[0], status: res.statusCode, ms: Math.round(ms * 10) / 10 });
  });
  try { await handle(req, res, reqId); }
  catch (e) { log('error', 'unhandled', { reqId, error: String(e && e.stack || e).slice(0, 500) }); if (!res.headersSent) send(res, 500, { error: 'Internal error.', reqId }); else res.end(); }
});
server.requestTimeout = 150000; // multi-stage AI review can take ~1–2 min on slow free models
server.headersTimeout = 15000;
server.keepAliveTimeout = 65000; // longer than typical load-balancer idle timeouts

if (require.main === module) {
  server.listen(cfg.port, cfg.host, () => { const prov = provider(); log('info', 'listening', { port: cfg.port, env: cfg.env, version: VERSION, ai: prov ? prov.id : 'off' }); });
  const shutdown = sig => { log('info', 'shutdown', { sig }); server.close(() => process.exit(0)); setTimeout(() => process.exit(1), 10000).unref(); };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', e => log('error', 'unhandledRejection', { error: String(e && e.stack || e).slice(0, 500) }));
}
module.exports = { server, cfg };
