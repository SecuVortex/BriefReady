// BriefReady test suite — `npm test`. Uses only Node's built-in test runner (no dependencies).
'use strict';
process.env.BRIEFREADY_NO_DOTENV = '1'; // isolate tests from any local .env
for (const k of ['OPENROUTER_API_KEY', 'OPENROUTER_MODEL', 'OPENROUTER_FALLBACK_MODELS', 'ORCH_BASE_URL', 'GEMINI_API_KEY', 'GROQ_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_BASE_URL']) delete process.env[k];
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const zlib = require('zlib');
const B = require('../engine.js');
const E = require('../evalset.js');

const D = '2026-12-08';
const run = (t, o = {}) => B.analyze(t, { messageDate: D, ...o });
const find = (r, quote, label) => r.items.find(i => i.quote === quote && (!label || i.label === label));
const labelOf = (r, quote) => (r.items.find(i => i.quote === quote) || {}).label;

// ---------------- Engine: real client conversations ----------------
test('known gaps: freelancer tasks, payment methods, exceptions', () => {
  const lab = (r, q) => (r.items.find(i => i.quote === q) || {}).label;
  const t1 = B.analyze('Need a 5 page website. You will handle the hosting and domain setup.');
  const task = t1.items.find(i => i.slot === 'responsibilities');
  assert.ok(task && task.role === 'provider_does' && /hosting and domain setup/.test(task.value), 'freelancer task is a responsibility');
  const t2 = B.analyze('App chahiye. Aap Play Store pe upload kar dena.');
  assert.ok(t2.items.some(i => i.slot === 'responsibilities' && i.role === 'provider_does'), 'Hinglish freelancer task');
  const p = B.analyze('Website for my clinic. Payment via UPI, 50% advance and rest on delivery. Budget 30k.');
  assert.ok(!p.items.some(i => i.slot === 'features'), 'paying the freelancer is not a payment feature');
  for (const v of ['Payment method: UPI', 'Payment terms: 50% advance', 'Payment terms: rest on delivery']) assert.ok(p.items.some(i => i.value === v), v);
  const shop = B.analyze('Online store. Customers should pay via UPI at checkout.');
  assert.ok(!shop.items.some(i => /Payment method/.test(i.value || '')), 'UPI at checkout is a product feature, not how the client pays');
  const e1 = B.analyze('No login needed except for the admin.');
  assert.equal(lab(e1, 'login'), 'excluded');
  assert.equal(lab(e1, 'except for the admin'), 'confirmed');
  const e2 = B.analyze('No app features except login and push notifications.');
  assert.equal(lab(e2, 'login'), 'confirmed'); assert.equal(lab(e2, 'app'), 'confirmed');
  const e3 = B.analyze('Online store with all pages except the blog.');
  assert.equal(lab(e3, 'blog'), 'excluded');
  const e4 = B.analyze('Logo design. Everything is fine except the colours, those must be blue and gold.');
  assert.equal(lab(e4, 'colours, those must be blue and gold'), 'confirmed');
  for (const r of [t1, t2, p, shop, e1, e2, e3, e4]) for (const it of r.items) assert.equal(r.text.slice(it.start, it.end), it.quote);
});

test('questions: at most 6, conflicts and choices first', () => {
  const r = B.analyze('Website or app, not sure. Something modern. Budget around 20k. Need it soon. Maybe a blog later.');
  const q = B.questions(r);
  assert.ok(q.length <= 6);
  assert.match(q[0], /which one should I go with/);
  assert.ok(B.questions(r, {}, 'hi').length <= 6);
  assert.ok(B.questions(r, {}, 'en', 20).length > 6, 'callers can ask for more');
});

test('client reply loop: versions, replaced values, answered items, completeness', () => {
  const orig = 'Need a website for my bakery, something modern. Around 5 pages. Budget 20k. Need it soon. Login for customers.';
  const reply = '6 pages. By 20 January. Actually budget 25k, UPI payment, half advance. No login needed. Colours should be brown and cream.';
  const out = B.applyReply([orig, reply]);
  assert.equal(out.versions.length, 2);
  const ch = out.changes;
  assert.ok(ch.completeness.after > ch.completeness.before);
  assert.ok(ch.replaced.some(r => r.name === 'Budget & payment' && r.from === '20k' && r.to === '25k'));
  assert.ok(ch.replaced.some(r => r.name === 'Features' && /Not needed/.test(r.to)), 'login flipped to not needed');
  assert.ok(ch.resolved.some(r => r.name === 'Deadline' && r.was === 'soon'));
  assert.ok(ch.resolved.some(r => r.name === 'Design direction' && r.was === 'modern'));
  assert.ok(ch.added.some(a => a.value === 'Payment method: UPI'));
  assert.ok(!out.latest.result.items.some(i => i.quote === '20k' && i.label === 'confirmed'), 'old budget is no longer confirmed');
  for (const v of out.versions) for (const it of v.result.items) assert.equal(v.text.slice(it.start, it.end), it.quote);
  const three = B.applyReply([orig, reply, 'You will handle the hosting. 2 rounds of revisions.']);
  assert.equal(three.changes.toVersion, 3);
  assert.ok(three.changes.added.some(a => /revisions/.test(a.value)));
});

test('withItems re-verifies quotes and recomputes what is missing', () => {
  const r = B.analyze('Need a website. Budget 20k.');
  const w = B.withItems(r, [...r.items, { slot: 'deadline', label: 'confirmed', quote: '20 Jan', start: 0, end: 6 }, { slot: 'scope', label: 'confirmed', quote: 'website', start: r.text.indexOf('website'), end: r.text.indexOf('website') + 7 }]);
  assert.ok(!w.items.some(i => i.quote === '20 Jan'), 'invented quote dropped');
  assert.ok(!w.missing.some(m => m.slot === 'scope'));
  assert.ok(w.missing.some(m => m.slot === 'deadline'));
});

test('missing parts are explained per job type, vague vs not mentioned', () => {
  const web = B.analyze('Need a website for my bakery, something modern. Budget around 20k.');
  const g = B.explainMissing(web);
  const design = g.find(x => x.slot === 'design');
  assert.equal(design.status, 'vague');
  assert.equal(design.evidence.quote, 'modern');
  assert.match(design.why, /"modern"/);
  assert.match(design.question, /modern/);
  assert.equal(g.find(x => x.slot === 'scope').status, 'not_mentioned');
  assert.match(g.find(x => x.slot === 'scope').why, /page list/);
  assert.ok(!g.some(x => x.slot === 'budget'), 'a confirmed budget is not missing');
  const pr = g.map(x => x.priority); assert.deepEqual(pr, pr.slice().sort((a, b) => ['high', 'medium', 'low'].indexOf(a) - ['high', 'medium', 'low'].indexOf(b)), 'high first');
  const logo = B.explainMissing(B.analyze('Logo chahiye, 3 options dikhana.'));
  assert.match(logo.find(x => x.slot === 'done').why, /file formats/, 'design jobs explain handover as file formats');
  for (const x of g.concat(logo)) assert.ok(!/\d+\s*%|#1|most common/i.test(x.why), 'no unsupported statistics');
});

test('negation — English, Hinglish, Hindi: "not needed" is never Confirmed', () => {
  const en = run("Need a simple website for my bakery. No login needed and we don't want online payments. Just a contact form.");
  assert.equal(labelOf(en, 'login'), 'excluded');
  assert.equal(labelOf(en, 'online payments'), 'excluded');
  assert.equal(labelOf(en, 'contact form'), 'confirmed');
  const hi = run('Website chahiye, login nahi chahiye, payment gateway ki zarurat nahi.');
  assert.equal(labelOf(hi, 'login'), 'excluded');
  assert.equal(labelOf(hi, 'payment gateway'), 'excluded');
  const dev = run('मुझे वेबसाइट चाहिए। लॉगिन नहीं चाहिए।');
  assert.equal(labelOf(dev, 'लॉगिन'), 'excluded');
  const brief = B.brief(en);
  assert.match(brief, /## Out of scope/);
  assert.doesNotMatch(brief.split('## Out of scope')[0], /“login”/);
});

test('future / optional items are not treated as in-scope', () => {
  const r = run('Build an e-commerce site. Maybe later we can add a mobile app. Payment gateway in phase 2. Cart needed now.');
  assert.equal(find(r, 'mobile app').cat, 'future');
  assert.equal(find(r, 'Payment gateway').cat, 'future');
  assert.equal(labelOf(r, 'Cart'), 'confirmed');
  assert.equal(r.kind, 'web');
  assert.match(B.brief(r), /## Later \/ optional/);
});

test('approximate and capped budgets keep their qualifier', () => {
  const r = run('Website for my CA firm, around 30k. Deadline mid-January.');
  const b = find(r, 'around 30k', 'confirmed');
  assert.ok(b && b.approx, 'around 30k should be an approximate confirmed budget');
  assert.equal(find(r, 'mid-January').cat, 'approxdate');
  assert.ok(B.questions(r).some(q => q.includes('around 30k') && q.includes('maximum')));
  const cap = run('Logo design, budget under 5k.');
  assert.ok(find(cap, 'under 5k'));
  const hz = run('Budget 15 hazaar hai, logo chahiye');
  assert.ok(find(hz, '15 hazaar', 'confirmed'));
});

test('deadlines — exact, relative, festival, Hindi; feedback dates are not deadlines', () => {
  assert.equal(labelOf(run('Need it live by 20 January 2027.'), '20 January 2027'), 'confirmed');
  const nf = run('Logo by next Friday');
  assert.ok(nf.items.some(i => i.cat === 'reldate' && i.resolved && i.resolved.length === 2), 'next Friday is ambiguous → two dates');
  assert.equal(find(run('Posters needed before Diwali'), 'before Diwali').cat, 'approxdate');
  assert.equal(labelOf(run('वेबसाइट 15 जनवरी तक चाहिए।'), '15 जनवरी'), 'confirmed');
  assert.equal(run('We can provide feedback within a day.').items.filter(i => i.slot === 'deadline').length, 0);
  assert.equal(run('Design a poster for our college fest on 22 Feb.').items.filter(i => i.slot === 'deadline').length, 0);
});

test('ambiguity — either/or choices, client questions, delegation, uncertainty', () => {
  const r = run('Need a website or maybe an app for my gym, not sure. Android or iOS?');
  for (const q of ['website', 'app for my gym', 'Android', 'iOS']) assert.equal(find(r, q).cat, 'choice', q);
  assert.equal(B.questions(r).filter(q => q.includes('Android')).length, 1, 'one question per choice');
  const d = run('Need a logo. Colours and theme is up to you.');
  assert.ok(!d.items.some(i => i.slot === 'design' && i.label === 'confirmed'), 'delegation is not a confirmed design');
  assert.equal(find(d, 'up to you').cat, 'delegated');
});

test('Hindi (Devanagari) extraction with exact quotes', () => {
  const t = 'नमस्ते, मुझे अपनी दुकान के लिए 5 पेज की वेबसाइट चाहिए। डिज़ाइन अच्छा और आधुनिक होना चाहिए। फोटो मैं भेज दूंगा। बजट 20 हज़ार है।';
  const r = run(t);
  assert.equal(r.kind, 'web');
  for (const [q, l] of [['वेबसाइट', 'confirmed'], ['5 पेज', 'confirmed'], ['अच्छा और आधुनिक', 'unclear'], ['फोटो मैं भेज दूंगा', 'confirmed'], ['20 हज़ार', 'confirmed']]) assert.equal(labelOf(r, q), l, q);
  for (const i of r.items) assert.equal(t.slice(i.start, i.end), i.quote);
});

test('chats — WhatsApp Android/iOS exports, named transcripts, US dates; only client words count', () => {
  const wa = '08/12/2026, 10:15 pm - Rohit: Need a website for my cafe\n08/12/2026, 10:16 pm - Aman: Budget 50k ok?\n08/12/2026, 10:20 pm - Rohit: Budget 20k. Actually budget 25k max.';
  const r = run(wa);
  assert.equal(r.thread.client, 'Rohit');
  assert.ok(!r.items.some(i => i.quote.includes('50k')), 'freelancer words are never evidence');
  assert.equal(labelOf(r, '25k max'), 'confirmed');
  const ios = run('[08/12/26, 10:15:02 PM] Neha: Need a logo by 15 Jan\n[08/12/26, 10:16:10 PM] Me: sure');
  assert.equal(ios.thread.client, 'Neha'); assert.equal(ios.messageDate, '2026-12-08');
  const us = B.analyze('12/25/2026, 10:15 PM - John: Need an app\n12/25/2026, 10:16 PM - Me: ok', {});
  assert.equal(us.messageDate, '2026-12-25');
  const named = run('Rahul: Need a landing page\nAman: Sure, what budget?\nRahul: 10k. Need it soon');
  assert.equal(labelOf(named, '10k'), 'confirmed');
  const labels = run('Budget: 20k\nDeadline: 20 January\nNeed a website');
  assert.equal(labels.thread.isThread, false, '"Budget:" lines are fields, not speakers');
});

test('later message overrides an earlier one; same-message conflict is flagged', () => {
  const r = run('Client: Budget 20k for the website\nMe: ok\nClient: Sorry, budget 30k');
  assert.equal(find(r, '20k').label, 'superseded');
  assert.equal(labelOf(r, '30k'), 'confirmed');
  const c = run('Need a website by 10 January. Deadline 15 January.');
  assert.ok(c.items.some(i => i.cat === 'conflict'));
});

test('typos and sign-offs', () => {
  const r = run('Need a moderen and atractive website, very urjent');
  assert.ok(r.items.some(i => i.quote.includes('moderen') && i.label === 'unclear'));
  assert.ok(r.items.some(i => i.quote === 'urjent' && i.cat === 'urgency'));
  const s = run('Need a portfolio site.\nThanks & warm regards,\nBest,\nNeha');
  assert.equal(s.items.filter(i => i.label === 'unclear').length, 0);
});

test('INVARIANT: every quote is verbatim at its position, on all 42 eval cases and fuzzed inputs', () => {
  const words = ['website', 'app', 'logo', 'no', 'login', 'maybe', 'later', 'around', '20k', 'by', 'next', 'Friday', 'जल्दी', 'वेबसाइट', 'नहीं', 'Client:', 'Me:', '\n', ',', '.', 'or', 'ASAP', 'modern', '₹5,000', 'kal tak', '3 pages', 'up to you', 'phase 2'];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const texts = E.CASES.concat(E.HELDOUT, E.SETC).map(c => c.t);
  for (let n = 0; n < 300; n++) texts.push(Array.from({ length: 5 + Math.floor(rnd() * 30) }, () => words[Math.floor(rnd() * words.length)]).join(' '));
  for (const t of texts) {
    const r = run(t);
    for (const i of r.items) assert.equal(t.slice(i.start, i.end), i.quote);
    for (const m of B.brief(r).matchAll(/“([^”]+)”/g)) assert.ok(t.includes(m[1]), `brief quote not in source: ${m[1]}`);
    B.questions(r, {}, 'en'); B.questions(r, {}, 'hi');
  }
});

test('AI merge: fabricated quotes are blocked, real ones accepted, freelancer words rejected', () => {
  const t = 'Client: I want something for my shop, classy look.\nMe: budget 10k?\nClient: ok';
  const r = run(t);
  B.mergeAI(r, [
    { slot: 'deliverable', label: 'confirmed', quote: 'something for my shop', value: 'Website' },
    { slot: 'budget', label: 'confirmed', quote: 'budget 10k' },          // freelancer's line
    { slot: 'budget', label: 'confirmed', quote: '₹10,000' },              // invented
    { slot: 'nonsense', label: 'confirmed', quote: 'shop' },               // bad slot
    { slot: 'features', label: 'excluded', quote: 'classy look' },
  ]);
  assert.equal(r.ai.added, 2); assert.equal(r.ai.blocked, 3);
  assert.ok(find(r, 'something for my shop').ai);
});

test('edge inputs never throw', () => {
  for (const t of ['', '   ', '🙂🙂', 'a', '\r\n\r\n', 'x'.repeat(20000), 'Client:', 'Me: only freelancer text here', '₹', '12/40/2026, 10:15 pm - A: hi']) {
    const r = run(t); B.brief(r); B.questions(r); B.confidence(r);
  }
});

test('performance: 42 cases < 400 ms, 20k-character chat < 1.5 s', () => {
  let t0 = performance.now(); for (const c of E.CASES.concat(E.HELDOUT, E.SETC)) run(c.t); const a = performance.now() - t0;
  assert.ok(a < 400, `42 cases took ${a.toFixed(0)} ms`);
  const long = Array.from({ length: 300 }, (_, i) => `08/12/2026, 10:${String(i % 60).padStart(2, '0')} pm - ${i % 2 ? 'Aman' : 'Rohit'}: Need login, maybe later payments, budget around 30k, by next Friday`).join('\n').slice(0, 20000);
  t0 = performance.now(); run(long); const b = performance.now() - t0;
  assert.ok(b < 1500, `long chat took ${b.toFixed(0)} ms`);
});

test('evaluation targets hold on every set', () => {
  for (const set of [E.CASES, E.HELDOUT, E.SETC]) for (const m of E.evaluate(B, D, set).metrics)
    assert.ok(m.lower ? m.value <= m.target : m.value >= m.target, `${m.name}: ${m.value}`);
});

// ---------------- Server + AI fallback (fake OpenAI-compatible provider) ----------------
test('server: health, static, security, validation, rate limit, AI fallback', async () => {
  let mode = 'ok';
  const fake = http.createServer((req, res) => {
    let b = ''; req.on('data', c => (b += c)); req.on('end', () => {
      if (mode === 'slow') return setTimeout(() => res.end('{}'), 1500);
      if (mode === 'fail') { res.writeHead(500, { 'content-type': 'application/json' }); return res.end('{"error":{"message":"boom"}}'); }
      const sent = JSON.parse(b);
      assert.ok(!sent.messages[1].content.includes('9876543210'), 'phone numbers are masked before leaving the server');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ items: [{ slot: 'budget', label: 'confirmed', quote: '20 हज़ार', value: '₹20,000' }, { slot: 'zzz', label: 'confirmed', quote: 'x' }] }) } }] }));
    });
  });
  await new Promise(r => fake.listen(0, '127.0.0.1', r));
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${fake.address().port}/v1`;
  process.env.AI_TIMEOUT_MS = '500';
  process.env.RATE_LIMIT_PER_MIN = '7';
  process.env.LOG_LEVEL = 'error';
  delete require.cache[require.resolve('../server.js')];
  const { server } = require('../server.js');
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const req = (p, o = {}) => fetch(base + p, o);
  const post = (body, type = 'application/json') => req('/api/analyze', { method: 'POST', headers: { 'content-type': type }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  try {
    assert.deepEqual(await (await req('/healthz')).json(), { status: 'ok' });
    const h = await (await req('/api/health')).json();
    assert.equal(h.status, 'ok'); assert.equal(h.ai.provider, 'openai-compatible');

    const idx = await req('/', { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(idx.status, 200); assert.match(idx.headers.get('content-type'), /text\/html/);
    assert.ok(idx.headers.get('content-security-policy')); assert.equal(idx.headers.get('x-content-type-options'), 'nosniff');
    const etag = idx.headers.get('etag');
    assert.equal((await req('/', { headers: { 'if-none-match': etag } })).status, 304);
    for (const f of ['/engine.js', '/app.js', '/style.css', '/evalset.js']) assert.equal((await req(f)).status, 200, f);
    for (const f of ['/server.js', '/.env', '/package.json', '/lib/ai.js', '/../etc/passwd', '/%2e%2e/server.js', '/api/nope']) assert.equal((await req(f)).status, 404, f);

    assert.equal((await (await req('/api/analyze')).json()).enabled, true);
    assert.equal((await req('/api/analyze', { method: 'PUT' })).status, 405);
    assert.equal((await post('hello', 'text/plain')).status, 415);
    assert.equal((await post('{bad json')).status, 400);
    assert.equal((await post({ text: '' })).status, 400);

    const ok = await post({ text: 'बजट 20 हज़ार है, call 9876543210', known: [] });
    assert.equal(ok.status, 200);
    const j = await ok.json();
    assert.equal(j.items.length, 1, 'invalid slots are filtered on the server');

    mode = 'slow'; assert.equal((await post({ text: 'need a logo' })).status, 504);
    mode = 'fail'; assert.equal((await post({ text: 'need a logo' })).status, 502);
    assert.equal((await post({ text: 'x'.repeat(70000) })).status, 413);
    const statuses = [];
    for (let i = 0; i < 3; i++) statuses.push((await post({ text: 'x' })).status);
    assert.ok(statuses.includes(429), 'rate limit kicks in: ' + statuses);
  } finally { server.close(); fake.close(); }
});

test('vercel wrapper uses the same validation', async () => {
  delete process.env.OPENAI_BASE_URL;
  const fn = require('../api/analyze.js');
  const call = req => new Promise(resolve => { const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code, body: b }); } }; fn(req, res); });
  assert.equal((await call({ method: 'GET' })).body.enabled, false);
  assert.equal((await call({ method: 'POST', body: { text: 'x' } })).code, 503);
  assert.equal((await call({ method: 'DELETE' })).code, 405);
});

test('regressions from the first real OpenRouter run', () => {
  const F = require('./fixtures/weak-areas.js');
  const r6 = run(F.find(f => f.id === 6).text);
  assert.ok(!r6.items.some(i => i.slot === 'deliverable' && i.quote === 'logo'), 'a logo the client sends is not the deliverable');
  const r11 = run(F.find(f => f.id === 11).text);
  assert.equal(labelOf(r11, 'Home, Services and Contact'), 'confirmed', 'page list answering "What pages?"');
  const V = require('../lib/validate.js');
  assert.equal(V.validateItems(F.find(f => f.id === 11).text, [{ slot: 'scope', label: 'confirmed', quote: 'Home, Services and Contact', value: '3 pages' }]).violations.length, 0, 'counting a listed set is allowed');
  assert.equal(V.validateItems(F.find(f => f.id === 11).text, [{ slot: 'scope', label: 'confirmed', quote: 'Home, Services and Contact', value: '4 pages' }]).violations.length, 1, 'a wrong count is still rejected');
});
