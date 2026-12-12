// BriefReady AI fallback — shared by the Render/Node server (server.js) and the Vercel function (api/analyze.js).
// The AI only PROPOSES items. The browser re-verifies every quote against the client's own words,
// so a hallucinated or paraphrased "fact" can never reach the brief.
//
// Free options (no paid dependency required):
//   • Local model via Ollama / LM Studio: OPENAI_BASE_URL=http://localhost:11434/v1, AI_MODEL=qwen2.5:3b
//   • GEMINI_API_KEY (Google AI Studio free tier) • GROQ_API_KEY (free tier)
//   • OPENROUTER_API_KEY (OpenRouter)
// Optional paid: OPENAI_API_KEY, ANTHROPIC_API_KEY.
'use strict';

const SLOTS = ['deliverable', 'scope', 'features', 'content', 'design', 'responsibilities', 'deadline', 'budget', 'revisions', 'done', 'platform', 'ownership'];
const CATS = ['style', 'quality', 'urgency', 'flexible', 'simple', 'quantity', 'budget', 'revisions', 'likeref', 'reldate', 'future', 'choice', 'uncertain', 'delegated', 'approxdate', 'other'];
const env = (k, d) => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : d);
const AI_MAX_CHARS = () => +env('AI_MAX_CHARS', 8000);
const AI_TIMEOUT_MS = () => +env('AI_TIMEOUT_MS', 20000);

const SYSTEM = `You help freelancers review a client's project request. Extract requirement evidence.
Return ONLY JSON: {"items":[{"slot":"...","label":"confirmed|unclear|excluded","quote":"...","value":"...","cat":"..."}]}
Rules:
- slot is one of: ${SLOTS.join(', ')}.
- "confirmed" = stated explicitly, clear enough to act on without guessing.
- "unclear" = the topic is touched but the wording is vague, subjective, approximate, relative, optional/later, or offers alternatives.
- "excluded" = the client explicitly said it is NOT needed ("no login", "payment nahi chahiye").
- quote MUST be copied character-for-character from the CLIENT's text (shortest span that proves the point, max 80 chars). Never paraphrase, translate, fix spelling or change case.
- value: a short normalised English summary (e.g. "5 pages", "₹25,000", "Android + iOS").
- cat (only for unclear): one of ${CATS.join(', ')}.
- Never infer anything that is not written. Missing information is NOT an item.
- If it is a chat, ignore lines written by the freelancer; only the client's words count.
- Text may be English, Hindi (Devanagari) or Hinglish.`;

const maskPII = t => t.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, '[phone]');

function provider() {
  if (env('OPENAI_BASE_URL')) return { id: 'openai-compatible', label: `OpenAI-compatible (${env('OPENAI_BASE_URL')})` };
  if (env('OPENROUTER_API_KEY')) return { id: 'openrouter', label: 'OpenRouter' };
  if (env('GEMINI_API_KEY')) return { id: 'gemini', label: 'Google Gemini' };
  if (env('GROQ_API_KEY')) return { id: 'groq', label: 'Groq' };
  if (env('OPENAI_API_KEY')) return { id: 'openai', label: 'OpenAI' };
  if (env('ANTHROPIC_API_KEY')) return { id: 'anthropic', label: 'Anthropic' };
  return null;
}

async function post(url, headers, body, signal) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal });
  const txt = await r.text();
  let j = {}; try { j = JSON.parse(txt); } catch { /* non-JSON error page */ }
  if (!r.ok) { const e = new Error((j.error && (j.error.message || j.error)) || `HTTP ${r.status}`); e.upstreamStatus = r.status; throw e; }
  return j;
}

async function callProvider(p, user, signal) {
  const model = env('AI_MODEL');
  const openaiLike = async (base, key, defModel) => {
    const j = await post(base.replace(/\/$/, '') + '/chat/completions', key ? { authorization: `Bearer ${key}` } : {},
      { model: model || defModel, temperature: 0, max_tokens: 1500, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] }, signal);
    return j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  };
  switch (p.id) {
    case 'openai-compatible': return openaiLike(env('OPENAI_BASE_URL'), env('OPENAI_API_KEY'), 'qwen2.5:3b');
    case 'openrouter': return openaiLike('https://openrouter.ai/api/v1', env('OPENROUTER_API_KEY'), 'nvidia/nemotron-3.5-lightning:free');
    case 'groq': return openaiLike('https://api.groq.com/openai/v1', env('GROQ_API_KEY'), 'llama-3.3-70b-versatile');
    case 'openai': return openaiLike('https://api.openai.com/v1', env('OPENAI_API_KEY'), 'gpt-4o-mini');
    case 'gemini': {
      const m = model || 'gemini-2.5-flash';
      const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { 'x-goog-api-key': env('GEMINI_API_KEY') },
        { systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } }, signal);
      return ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map(x => x.text || '').join('');
    }
    case 'anthropic': {
      const j = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': env('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01' },
        { model: model || 'claude-haiku-5-5', max_tokens: 1500, temperature: 0, system: SYSTEM, messages: [{ role: 'user', content: user }] }, signal);
      return (j.content || []).map(c => c.text || '').join('');
    }
  }
  return '';
}

function parseItems(raw) {
  if (!raw || typeof raw !== 'string') return [];
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
  if (a < 0 || b <= a) return [];
  let j; try { j = JSON.parse(raw.slice(a, b + 1)); } catch { return []; }
  return (Array.isArray(j.items) ? j.items : []).slice(0, 60)
    .filter(i => i && SLOTS.includes(i.slot) && ['confirmed', 'unclear', 'excluded'].includes(i.label) && typeof i.quote === 'string' && i.quote.trim().length >= 2)
    .map(i => ({ slot: i.slot, label: i.label, quote: String(i.quote).slice(0, 160), value: typeof i.value === 'string' ? i.value.slice(0, 120) : undefined, cat: CATS.includes(i.cat) ? i.cat : undefined }));
}

// Validates input and returns { status, body } — transport-agnostic so both hosts can use it.
async function analyzeWithAI(body, log = () => {}) {
  const p = provider();
  if (!p) return { status: 503, body: { error: 'AI fallback is not configured on this deployment.' } };
  if (!body || typeof body !== 'object') return { status: 400, body: { error: 'Expected a JSON object.' } };
  const { text, known } = body;
  if (typeof text !== 'string' || !text.trim()) return { status: 400, body: { error: '"text" must be a non-empty string.' } };
  if (text.length > AI_MAX_CHARS()) return { status: 413, body: { error: `"text" is too long for the AI fallback (max ${AI_MAX_CHARS()} characters).` } };
  if (known !== undefined && !Array.isArray(known)) return { status: 400, body: { error: '"known" must be an array.' } };
  const k = (known || []).slice(0, 80).filter(x => x && typeof x.quote === 'string').map(x => ({ slot: String(x.slot || ''), label: String(x.label || ''), quote: x.quote.slice(0, 160) }));
  const user = `Client text:\n"""\n${maskPII(text)}\n"""\nAlready found by rules (skip these): ${JSON.stringify(k).slice(0, 3000)}`;
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), AI_TIMEOUT_MS());
  const t0 = Date.now();
  try {
    const raw = await callProvider(p, user, ctl.signal);
    const items = parseItems(raw);
    log('info', 'ai.ok', { provider: p.id, ms: Date.now() - t0, chars: text.length, items: items.length });
    return { status: 200, body: { provider: p.id, items } };
  } catch (e) {
    const timeout = e.name === 'AbortError';
    log('warn', 'ai.fail', { provider: p.id, ms: Date.now() - t0, timeout, upstreamStatus: e.upstreamStatus, error: String(e.message || e).slice(0, 200) });
    if (timeout) return { status: 504, body: { error: `AI provider did not answer within ${AI_TIMEOUT_MS()} ms.` } };
    if (e.upstreamStatus === 429) return { status: 429, body: { error: 'AI provider rate limit reached — try again in a minute.' } };
    return { status: 502, body: { error: 'AI provider error: ' + String(e.message || e).slice(0, 160) } };
  } finally { clearTimeout(timer); }
}

module.exports = { analyzeWithAI, provider, parseItems, maskPII, SLOTS };
