// Orchestration pipeline tests against a scripted fake OpenRouter server (no network, no key).
// The fake makes the mistakes real models make; the pipeline must catch and repair them.
'use strict';
process.env.BRIEFREADY_NO_DOTENV = '1'; // isolate tests from any local .env
for (const k of ['OPENROUTER_API_KEY', 'OPENROUTER_MODEL', 'OPENROUTER_FALLBACK_MODELS', 'ORCH_BASE_URL', 'GEMINI_API_KEY', 'GROQ_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_BASE_URL']) delete process.env[k];
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const FIX = require('./fixtures/weak-areas.js');

const T12 = FIX.find(f => f.id === 12).text;
const T11 = FIX.find(f => f.id === 11).text;
const T9 = FIX.find(f => f.id === 9).text;
let script = {}, seen = [], fail = {};
const stageOf = sys => (sys.match(/STAGE: (\w+)/) || [])[1];

const fake = http.createServer((req, res) => {
  let b = ''; req.on('data', c => (b += c)); req.on('end', () => {
    const body = JSON.parse(b), stage = stageOf(body.messages[0].content);
    seen.push({ stage, headers: req.headers, body });
    if (fail[stage] && fail[stage]-- > 0) { res.writeHead(429, { 'retry-after': '0', 'content-type': 'application/json' }); return res.end('{"error":{"message":"rate limited"}}'); }
    const user = body.messages[1].content;
    const out = typeof script[stage] === 'function' ? script[stage](user) : script[stage];
    if (out === undefined) { res.writeHead(500); return res.end('{"error":{"message":"no script"}}'); }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ model: body.model, choices: [{ message: { content: typeof out === 'string' ? out : JSON.stringify(out) } }], usage: { total_tokens: 1000, cost: 0.0002 } }));
  });
});

let orch;
test.before(async () => {
  await new Promise(r => fake.listen(0, '127.0.0.1', r));
  process.env.ORCH_BASE_URL = `http://127.0.0.1:${fake.address().port}/v1`;
  process.env.OPENROUTER_API_KEY = 'test-key';
  process.env.OPENROUTER_MODEL = 'test/model-a';
  process.env.ORCH_RETRIES = '1';
  orch = require('../lib/orchestrator.js');
});
test.after(() => fake.close());
test.beforeEach(() => { seen = []; fail = {}; orch._cache.clear(); });

const goodQuestions = { questions: [
  { priority: 'high', target: { slot: 'deliverable', quote: null }, why: 'Scope and price depend on it.', whatsapp: 'What should I build for you: a website, an app, or both?', email: 'Could you confirm what you would like me to build: a website, a mobile app, or both?', hinglish: 'Aapko website chahiye, app chahiye, ya dono?' },
] };

test('negation scope: too-broad exclusion and invented budget are repaired; questions are de-slopped', async () => {
  script = {
    extract: { items: [
      { slot: 'features', label: 'excluded', quote: 'login', value: 'Login' },                  // too broad: "Admin login" is required
      { slot: 'budget', label: 'confirmed', quote: '₹10,000', value: '₹10,000' },               // invented
      { slot: 'features', label: 'excluded', quote: 'online payment', value: 'Online payment' },
    ], contradictions: [] },
    repair: user => {
      assert.match(user, /login.*not negative|excluding "login"/s, 'checker message reaches the model');
      assert.match(user, /₹10,000.*not an exact substring/);
      return { items: [
        { slot: 'features', label: 'excluded', quote: 'customer accounts', value: 'Customer accounts' },
        { slot: 'features', label: 'confirmed', quote: 'Admin login', value: 'Admin login for staff' },
        { slot: 'features', label: 'excluded', quote: 'online payment', value: 'Online payment' },
        { slot: 'features', label: 'confirmed', quote: 'WhatsApp enquiry button', value: 'WhatsApp enquiry button' },
      ], contradictions: [] };
    },
    critic: { patches: [
      { op: 'relabel', id: 'r1', label: 'excluded', evidence_quote: 'login is not needed', reason: 'fabricated evidence' },   // evidence not in text → rejected
      { op: 'contradiction', slot: 'features', quote_a: 'Admin login', quote_b: 'nonexistent text', explanation: 'x' },     // rejected
    ] },
    questions: { questions: [
      { priority: 'high', target: { slot: 'deliverable', quote: null }, why: 'x', whatsapp: 'Hope you are doing well! What are we building?', email: 'Hi there, hope this finds you well. Could you tell me what we are building?', hinglish: 'Kya banana hai?' },
    ] },
    questions_repair: goodQuestions,
  };
  script.missing = { missing: [] }; // engine explanations stay
  const r = await orch.orchestrate({ text: T12, messageDate: '2026-12-08' });
  const lab = q => (r.items.find(i => i.quote === q) || {}).label;
  assert.equal(lab('customer accounts'), 'excluded');
  assert.equal(lab('Admin login'), 'confirmed');
  assert.equal(lab('online payment'), 'excluded');
  assert.equal(lab('WhatsApp enquiry button'), 'confirmed');
  assert.ok(!r.items.some(i => i.quote === 'login' && i.label === 'excluded'), 'no global "login" exclusion');
  assert.ok(!r.items.some(i => /10,000/.test(i.quote)), 'invented amount never reaches the result');
  for (const i of r.items) assert.equal(T12.slice(i.start, i.end), i.quote, 'every quote verbatim at its offsets');
  assert.deepEqual(seen.map(s => s.stage), ['extract', 'repair', 'critic', 'missing', 'questions', 'questions_repair']);
  assert.equal(r.audit.stages.find(s => s.name === 'critic').rejected, 2);
  assert.equal(r.questions.length, 1);
  assert.ok(!/hope|!/i.test(r.questions[0].whatsapp), 'slop removed');
  assert.ok(r.audit.skills.includes('negation-scope@1.1.0'));
  assert.equal(r.audit.calls, 6); assert.equal(r.audit.cost, 0.0012); // +1 call: gap explainer
});

test('attribution: a deadline proposed by the freelancer in a one-line transcript is blocked', async () => {
  script = {
    extract: { items: [{ slot: 'deadline', label: 'confirmed', quote: 'in 10 days', value: '10 days' }, { slot: 'budget', label: 'confirmed', quote: '₹18,000', value: '₹18,000', qualifier: 'exact' }], contradictions: [] },
    repair: { items: [{ slot: 'budget', label: 'confirmed', quote: '₹18,000', value: '₹18,000', qualifier: 'exact' }, { slot: 'scope', label: 'confirmed', quote: 'Home, Services and Contact', value: 'Pages: Home, Services, Contact' }], contradictions: [] },
    critic: { patches: [] }, questions: goodQuestions,
  };
  const r = await orch.orchestrate({ text: T11 });
  assert.ok(!r.items.some(i => /10 days/.test(i.quote)));
  assert.match(seen[1].body.messages[1].content, /written by the freelancer/);
  assert.equal((r.items.find(i => i.quote === 'Home, Services and Contact') || {}).label, 'confirmed');
});

test('count mismatch is caught by deterministic cross-check even if the model misses it', async () => {
  script = { extract: { items: [{ slot: 'deliverable', label: 'confirmed', quote: 'website', value: 'Website' }], contradictions: [] }, critic: { patches: [] }, questions: goodQuestions };
  const r = await orch.orchestrate({ text: T9 });
  assert.ok(r.contradictions.some(c => c.quote_a === '5-page' && c.source === 'rules'));
});

test('headers, JSON mode, model fallbacks; 429 is retried', async () => {
  process.env.OPENROUTER_FALLBACK_MODELS = 'test/model-b, test/model-c';
  fail.extract = 1;
  script = { extract: { items: [], contradictions: [] }, critic: { patches: [] }, questions: goodQuestions };
  await orch.orchestrate({ text: 'Need a logo for my bakery by 20 January 2027.' });
  delete process.env.OPENROUTER_FALLBACK_MODELS;
  const first = seen[0];
  assert.equal(first.headers.authorization, 'Bearer test-key');
  assert.equal(first.body.response_format.type, 'json_object');
  assert.equal(seen.filter(s => s.stage === 'extract').length, 2, 'one retry after 429');
});

test('critic failure does not break the run; empty questions fall back to templates; cache avoids repeat calls', async () => {
  script = { extract: { items: [{ slot: 'deliverable', label: 'confirmed', quote: 'logo', value: 'Logo' }], contradictions: [] }, critic: undefined, questions: { questions: [] } };
  const text = 'Need a logo for my cafe.';
  const r = await orch.orchestrate({ text });
  assert.equal(r.audit.stages.find(s => s.name === 'critic').error, 'upstream');
  assert.equal(r.questionSource, 'templates');
  assert.ok(r.questions.length > 0);
  const calls = seen.length;
  const again = await orch.orchestrate({ text });
  assert.equal(seen.length, calls, 'second identical request served from cache');
  assert.equal(again.audit.cached, true);
});

test('input validation and model output that is not JSON', async () => {
  await assert.rejects(orch.orchestrate({ text: '' }), e => e.status === 400);
  await assert.rejects(orch.orchestrate({ text: 'x'.repeat(9000) }), e => e.status === 413);
  script = { extract: 'Sure! Here are the items you asked for.' };
  await assert.rejects(orch.orchestrate({ text: 'Need a website' }), e => e.code === 'bad_json');
});

test('weekday/date disagreement in a computed deadline is rejected and repaired', async () => {
  const t = FIX.find(f => f.id === 1).text;
  script = {
    extract: { items: [{ slot: 'deadline', label: 'confirmed', quote: 'within 7 days from today', value: 'Mon 15 Dec 2026 (7 calendar days counted from 8 Dec 2026)', date_kind: 'deadline' }], contradictions: [] },
    repair: user => { assert.match(user, /15 Dec 2026 is a Tuesday/); return { items: [{ slot: 'deadline', label: 'confirmed', quote: 'within 7 days from today', value: 'Tue 15 Dec 2026 (7 calendar days counted from Tue 8 Dec 2026)', date_kind: 'deadline' }], contradictions: [] }; },
    critic: { patches: [] }, questions: goodQuestions,
  };
  const r = await orch.orchestrate({ text: t });
  assert.match(r.items.find(i => i.quote === 'within 7 days from today').value, /^Tue 15 Dec 2026/);
});

test('a count mismatch always gets a question, even when the model writes none about it', async () => {
  script = { extract: { items: [{ slot: 'deliverable', label: 'confirmed', quote: 'website', value: 'Website' }], contradictions: [] }, critic: { patches: [] }, questions: goodQuestions };
  const r = await orch.orchestrate({ text: T9 });
  assert.match(r.questions[0].whatsapp, /"5-page" but listed 6/);
});

test('the critic cannot overturn a negation that code has verified', async () => {
  script = {
    extract: { items: [], contradictions: [] },
    critic: user => { const id = (user.match(/"id":"(r\d+)","slot":"features","label":"excluded","quote":"online payment"/) || [])[1]; return { patches: [{ op: 'remove', id, evidence_quote: 'No online payment', reason: 'payment may be needed' }] }; },
    questions: goodQuestions,
  };
  const r = await orch.orchestrate({ text: T12 });
  assert.equal((r.items.find(i => i.quote === 'online payment') || {}).label, 'excluded');
  assert.ok(r.audit.dropped.some(d => /verified by code/.test(d.reason)));
});

test('gap explanations: AI text is kept only when it passes checks; bad entries fall back to engine text', async () => {
  const text = 'Need a website for my bakery, something modern. Budget around 20k.';
  script = {
    extract: { items: [{ slot: 'deliverable', label: 'confirmed', quote: 'website', value: 'Website' }], contradictions: [] },
    critic: { patches: [] },
    missing: { missing: [
      { slot: 'deadline', why: 'You have a "Budget around 20k" but no date, so you cannot tell whether 20k must also cover rush work.', refers_to: ['Budget around 20k'] },
      { slot: 'scope', why: 'The client wants 8 pages, which is a lot!', refers_to: [] },
    ] },
    missing_repair: user => { assert.match(user, /never wrote/); return { missing: [{ slot: 'scope', why: 'Still 8 pages.' }] }; },
    questions: goodQuestions,
  };
  const r = await orch.orchestrate({ text });
  const d = r.gaps.find(g => g.slot === 'deadline'), sc = r.gaps.find(g => g.slot === 'scope');
  assert.equal(d.source, 'ai'); assert.match(d.why, /rush work/);
  assert.equal(sc.source, 'rules', 'invented number → engine text'); assert.match(sc.why, /page list/);
  assert.ok(r.audit.skills.includes('missing-explainer@1.0.0'));
  const q = seen.find(x => x.stage === 'questions');
  assert.match(q.body.messages[1].content, /rush work/, 'question writer receives the why');
});

test('the chosen model is used for every stage; reply parts reach the rules engine', async () => {
  const text = 'Need a website, budget 20k.\n\nActually 25k.';
  script = { extract: { items: [], contradictions: [] }, critic: { patches: [] }, missing: { missing: [] }, questions: goodQuestions };
  const r = await orch.orchestrate({ text, model: 'openai/gpt-4o-mini', parts: [text.indexOf('Actually')] });
  assert.ok(seen.length > 0 && seen.every(x => x.body.model === 'openai/gpt-4o-mini'));
  assert.ok(!r.items.some(i => i.quote === '20k' && i.label === 'confirmed'), 'reply replaces the old budget');
  await assert.rejects(orch.orchestrate({ text: '', model: 'x' }), /non-empty/);
});

test('time budget: optional stages are skipped instead of running past the limit', async () => {
  process.env.ORCH_BUDGET_MS = '9000';
  try {
    script = { extract: { items: [], contradictions: [] }, critic: { patches: [] }, missing: { missing: [] }, questions: goodQuestions };
    const r = await orch.orchestrate({ text: 'Need a logo, 3 options.' });
    assert.ok(!seen.some(x => x.stage === 'critic'), 'critic skipped when < 15 s left');
    assert.ok(r.questions.length > 0);
  } finally { delete process.env.ORCH_BUDGET_MS; }
});
