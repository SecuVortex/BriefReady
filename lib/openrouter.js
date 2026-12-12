// Minimal OpenRouter (OpenAI-compatible) chat client: JSON mode, model fallbacks, retries, timeouts, usage.
// Works with any OpenAI-compatible base URL (set ORCH_BASE_URL, e.g. a local Ollama server).
'use strict';
const env = (k, d) => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : d);

function config() {
  const base = env('ORCH_BASE_URL', 'https://openrouter.ai/api/v1');
  const key = env('OPENROUTER_API_KEY', env('ORCH_API_KEY'));
  const isOpenRouter = /openrouter\.ai/.test(base);
  return {
    base, key, isOpenRouter,
    enabled: !!key || (!isOpenRouter && !!env('ORCH_BASE_URL')),
    // Free model offered by the studio that also supports JSON mode (required below).
    // nvidia/nemotron-3.5-lightning:free does not list response_format, so JSON mode 404s.
    model: env('OPENROUTER_MODEL', isOpenRouter ? 'google/gemma-4-31b-it:free' : 'qwen2.5:7b'),
    fallbacks: env('OPENROUTER_FALLBACK_MODELS', isOpenRouter ? 'openrouter/free' : '').split(',').map(s => s.trim()).filter(Boolean),
    timeoutMs: +env('ORCH_TIMEOUT_MS', 30000),
    retries: +env('ORCH_RETRIES', 2),
    referer: env('APP_URL', 'https://github.com/briefready'),
  };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Returns { json, raw, model, usage, ms, attempts }. Throws Error with .code on failure.
async function chatJSON({ system, user, temperature = 0, maxTokens = 2500, stage = 'chat', model, timeoutMs }) {
  const c = config();
  if (model) c.model = model;
  if (timeoutMs) c.timeoutMs = Math.max(3000, Math.min(c.timeoutMs, timeoutMs));
  if (!c.enabled) throw Object.assign(new Error('OpenRouter is not configured'), { code: 'not_configured' });
  const body = {
    model: c.model,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    temperature, max_tokens: maxTokens,
    response_format: { type: 'json_object' },
  };
  if (c.isOpenRouter) {
    if (c.fallbacks.length) body.models = [c.model, ...c.fallbacks]; // OpenRouter tries these in order
    body.provider = { require_parameters: true };                    // only providers that honour JSON mode
    body.usage = { include: true };                                   // token + cost accounting
  }
  const headers = { 'content-type': 'application/json' };
  if (c.key) headers.authorization = `Bearer ${c.key}`;
  if (c.isOpenRouter) { headers['HTTP-Referer'] = c.referer; headers['X-Title'] = 'BriefReady'; }

  const t0 = Date.now(); let lastErr;
  for (let attempt = 1; attempt <= c.retries + 1; attempt++) {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), c.timeoutMs);
    try {
      const r = await fetch(c.base.replace(/\/$/, '') + '/chat/completions', { method: 'POST', headers, body: JSON.stringify(body), signal: ctl.signal });
      const text = await r.text();
      let j = {}; try { j = JSON.parse(text); } catch { /* not JSON */ }
      if (!r.ok || j.error) {
        const err = Object.assign(new Error((j.error && (j.error.message || j.error)) || `HTTP ${r.status}`), { code: 'upstream', status: r.status || (j.error && j.error.code) });
        if ((r.status === 429 || r.status >= 500) && attempt <= c.retries) { lastErr = err; await sleep(Math.min(+(r.headers.get('retry-after') || 0) * 1000 || 600 * 2 ** (attempt - 1), 5000)); continue; }
        throw err;
      }
      const raw = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
      const json = extractJSON(raw);
      if (!json) {
        lastErr = Object.assign(new Error('Model did not return valid JSON'), { code: 'bad_json' });
        if (attempt <= c.retries) continue;
        throw lastErr;
      }
      return { json, raw, model: j.model || c.model, usage: j.usage || null, ms: Date.now() - t0, attempts: attempt, stage };
    } catch (e) {
      if (e.name === 'AbortError') { lastErr = Object.assign(new Error(`Timed out after ${c.timeoutMs} ms`), { code: 'timeout' }); if (attempt <= c.retries) continue; throw lastErr; }
      if (e.code === 'upstream' || e.code === 'bad_json') throw e;
      lastErr = Object.assign(new Error(String(e.message || e)), { code: 'network' });
      if (attempt <= c.retries) { await sleep(500 * attempt); continue; }
      throw lastErr;
    } finally { clearTimeout(timer); }
  }
  throw lastErr;
}

function extractJSON(raw) {
  if (!raw) return null;
  const s = raw.replace(/^```(?:json)?\s*|\s*```$/g, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

module.exports = { chatJSON, config, extractJSON };
