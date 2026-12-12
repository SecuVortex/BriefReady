// BriefReady orchestration pipeline (OpenRouter or any OpenAI-compatible endpoint).
//
//   rules engine ─▶ EXTRACT (LLM) ─▶ validate ─▶ REPAIR ×N ─▶ merge with rules
//        ─▶ CRITIC (LLM patches) ─▶ validate ─▶ apply ─▶ cross-checks
//        ─▶ QUESTIONS (LLM) ─▶ lint (anti-slop, no invented numbers) ─▶ REPAIR ×1 ─▶ template fallback
//
// The model only proposes. Deterministic code verifies every quote, label, date and question.
'use strict';
const crypto = require('crypto');
const B = require('../engine.js');
const { compose, load } = require('./skills.js');
const { chatJSON, config } = require('./openrouter.js');
const V = require('./validate.js');

const env = (k, d) => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : d);
const MAX_CHARS = () => +env('ORCH_MAX_CHARS', 8000);
const MAX_REPAIRS = () => +env('ORCH_MAX_REPAIRS', 2);
const CRITIC = () => env('ORCH_CRITIC', 'true') === 'true';
const BUDGET_MS = () => +env('ORCH_BUDGET_MS', 45000); // whole review must fit in one serverless request
const EXPLAIN = () => env('ORCH_EXPLAIN_MISSING', 'true') === 'true';

const SCHEMA_ITEMS = `{"items":[{"slot":"<slot id>","label":"confirmed|unclear|excluded","quote":"<exact client words>","value":"<short summary, confirmed/excluded only>","cat":"<unclear only: style|quality|urgency|flexible|simple|quantity|budget|revisions|likeref|reldate|future|choice|uncertain|delegated|approxdate|other>","reason":"<unclear only, ≤15 words>","date_kind":"start|milestone|deadline|feedback_sla|event (time items only)","role":"client_supplies|provider_does (content/responsibilities only)","qualifier":"exact|target|max|min|range|per_unit (budget only)"}],"contradictions":[{"slot":"<slot id>","quote_a":"<exact>","quote_b":"<exact>","explanation":"<≤20 words>"}]}`;
const HEADERS = {
  extract: `STAGE: extract\nYou are BriefReady's evidence extractor. Follow every skill below. Output ONLY JSON in this schema:\n${SCHEMA_ITEMS}`,
  repair: `STAGE: repair\nYou are BriefReady's evidence extractor fixing your previous answer. Follow every skill below. Output ONLY JSON in this schema:\n${SCHEMA_ITEMS}`,
  critic: `STAGE: critic\nYou are BriefReady's reviewer. Follow every skill below. Output ONLY JSON:\n{"patches":[{"op":"add","item":<item in the extract schema>,"reason":"≤20 words"},{"op":"relabel","id":"<item id>","label":"confirmed|unclear|excluded|dismissed","cat":"<if unclear>","evidence_quote":"<exact client words>","reason":"≤20 words"},{"op":"remove","id":"<item id>","evidence_quote":"<exact>","reason":"≤20 words"},{"op":"contradiction","slot":"<slot id>","quote_a":"<exact>","quote_b":"<exact>","explanation":"≤20 words"}]}`,
  questions: `STAGE: questions\nYou are BriefReady's clarification writer. Follow every skill below. Output ONLY JSON:\n{"questions":[{"priority":"high|medium|low","target":{"slot":"<slot id>","quote":"<the client's exact words this asks about, or null for a missing slot>"},"why":"≤14 words","whatsapp":"…","email":"…","hinglish":"…"}]}`,
  missing: `STAGE: missing\nYou are BriefReady's gap explainer. Follow every skill below. Output ONLY JSON:\n{"missing":[{"slot":"<slot id from the list>","why":"≤40 words, no question","refers_to":["<exact client words>"]}]}`,
  missing_repair: `STAGE: missing_repair\nYou are BriefReady's gap explainer fixing your previous answer. Follow every skill below. Output ONLY JSON in the same schema:\n{"missing":[{"slot":"…","why":"…","refers_to":["…"]}]}`,
  questions_repair: `STAGE: questions_repair\nYou are BriefReady's clarification writer fixing your previous answer. Follow every skill below. Output ONLY JSON in the same schema as before:\n{"questions":[{"priority":"high|medium|low","target":{"slot":"…","quote":"… or null"},"why":"…","whatsapp":"…","email":"…","hinglish":"…"}]}`,
};

// ---- small in-memory cache: identical request + same skills + same model → no new LLM calls ----
const CACHE = new Map(); const CACHE_MAX = 200, CACHE_TTL = 60 * 60 * 1000;
const skillsFingerprint = () => load().map(s => `${s.name}@${s.version}#${s.hash}`).join('|');
function cacheKey(input) { return crypto.createHash('sha256').update(JSON.stringify([input.text, input.messageDate || '', input.model || config().model, skillsFingerprint(), env('ORCH_CRITIC', 'true')])).digest('hex'); }

const compact = items => items.map(it => ({ id: it.id, slot: it.slot, label: it.label, quote: it.quote, ...(it.cat ? { cat: it.cat } : {}), ...(it.value && it.value !== it.quote ? { value: it.value } : {}) }));
const digits = s => (String(s).match(/\d[\d,]*/g) || []).map(d => d.replace(/,/g, ''));
const overlaps = (a, b) => a.start < b.end && b.start < a.end;

async function orchestrate(input, log = () => {}) {
  const text = typeof input.text === 'string' ? input.text.replace(/\r\n?/g, '\n') : '';
  if (!text.trim()) throw Object.assign(new Error('"text" must be a non-empty string.'), { status: 400 });
  if (text.length > MAX_CHARS()) throw Object.assign(new Error(`"text" is too long for AI review (max ${MAX_CHARS()} characters).`), { status: 413 });
  const messageDate = /^\d{4}-\d{2}-\d{2}$/.test(input.messageDate || '') ? input.messageDate : undefined;
  if (!config().enabled) throw Object.assign(new Error('AI orchestration is not configured on this deployment.'), { status: 503 });

  const model = typeof input.model === 'string' && /^[\w.-]+\/[\w.:-]+$/.test(input.model) ? input.model : undefined;
  const key = cacheKey({ text: text + JSON.stringify(input.parts || []), messageDate, model });
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.t < CACHE_TTL) { log('info', 'orch.cache_hit', {}); return { ...hit.v, audit: { ...hit.v.audit, cached: true } }; }

  const audit = { model: model || config().model, stages: [], skills: new Set(), dropped: [], calls: 0, tokens: 0, cost: 0, cached: false };
  const t0 = Date.now();
  const left = () => BUDGET_MS() - (Date.now() - t0);
  const call = async (stage, user, maxTokens) => {
    if (left() < 4000) throw Object.assign(new Error('time budget used up'), { code: 'budget' });
    const { prompt, skills } = compose(stage, HEADERS[stage]);
    skills.forEach(s => audit.skills.add(s));
    const r = await chatJSON({ system: prompt, user, stage, maxTokens, model, timeoutMs: left() - 1500 });
    audit.calls++; audit.model = r.model;
    if (r.usage) { audit.tokens += r.usage.total_tokens || 0; audit.cost += +r.usage.cost || 0; }
    return r;
  };
  const stageLog = (name, extra) => { audit.stages.push({ name, ...extra }); log('info', 'orch.stage', { stage: name, ...extra }); };

  // ---- 0. rules engine (baseline, deterministic) ----
  const parts = Array.isArray(input.parts) ? input.parts : undefined;
  const base = B.analyze(text, { messageDate, parts });
  const context = `Message received on: ${messageDate || 'unknown'}\nText format: ${base.thread.isThread ? `chat transcript; the client is "${base.thread.client || 'Client'}"; only the client's lines are evidence` : 'single message from the client'}`;

  // ---- 1. extract + validate + repair ----
  let ex, extracted, round = 0, prev;
  {
    const user = `${context}\n\nThe rules engine already found these items. Re-check them, add what is missing, and give correct labels; do not copy blindly:\n${JSON.stringify(compact(base.items))}\n\nCLIENT TEXT:\n<<<\n${text}\n>>>`;
    const s0 = Date.now(); ex = await call('extract', user); prev = ex.json;
    let iv = V.validateItems(text, prev.items, { messageDate }), cv = V.validateContradictions(text, prev.contradictions);
    stageLog('extract', { ms: Date.now() - s0, items: (prev.items || []).length, violations: iv.violations.length + cv.violations.length });
    while (iv.violations.length + cv.violations.length > 0 && round < MAX_REPAIRS() && left() > 12000) {
      round++;
      const s1 = Date.now();
      const violations = iv.violations.concat(cv.violations).map(v => '- ' + v.message).join('\n');
      const r = await call('repair', `${context}\n\nCLIENT TEXT:\n<<<\n${text}\n>>>\n\nYOUR PREVIOUS JSON:\n${JSON.stringify(prev)}\n\nVIOLATIONS FOUND BY THE CHECKER:\n${violations}`);
      prev = r.json;
      iv = V.validateItems(text, prev.items, { messageDate }); cv = V.validateContradictions(text, prev.contradictions);
      stageLog(`repair_${round}`, { ms: Date.now() - s1, violations_left: iv.violations.length + cv.violations.length });
    }
    for (const v of iv.violations.concat(cv.violations)) audit.dropped.push({ stage: 'extract', quote: v.quote || null, reason: v.message });
    extracted = { items: iv.items, contradictions: cv.contradictions };
  }

  // ---- 2. merge with rules: conservative label wins; confirmed vs excluded → review ----
  let uid = 0;
  const items = base.items.filter(it => ['confirmed', 'unclear', 'excluded'].includes(it.label))
    .map(it => ({ id: 'r' + (++uid), source: 'rules', slot: it.slot, label: it.label, quote: it.quote, start: it.start, end: it.end, value: it.value, cat: it.cat, note: it.note, approx: it.approx, relative: it.relative, resolved: it.resolved, others: it.others, ref: it.ref }));
  for (const a of extracted.items) {
    const twin = items.find(r => r.slot === a.slot && overlaps(r, a));
    if (!twin) { items.push({ id: 'a' + (++uid), source: 'ai', ...a, note: a.reason }); continue; }
    twin.source = 'rules+ai';
    if (a.quote.length > twin.quote.length && a.label === twin.label) Object.assign(twin, { quote: a.quote, start: a.start, end: a.end, value: a.value || twin.value }); // AI kept a qualifier ("Admin login")
    if (twin.label === a.label) { if (a.qualifier) twin.qualifier = a.qualifier; if (a.date_kind) twin.date_kind = a.date_kind; if (a.role) twin.role = a.role; continue; }
    if (twin.label === 'unclear' || a.label === 'unclear') {
      if (twin.label !== 'unclear') Object.assign(twin, { label: 'unclear', cat: a.cat || 'review', note: a.reason || 'AI review: this needs confirmation.' });
    } else Object.assign(twin, { label: 'unclear', cat: 'review', note: `Rules read this as ${twin.label}, AI as ${a.label} — please confirm.` });
  }
  stageLog('merge', { items: items.length, from_ai: items.filter(i => i.source === 'ai').length, agreed: items.filter(i => i.source === 'rules+ai').length });

  // ---- 3. critic: second reading, evidence-backed patches only ----
  const contradictions = extracted.contradictions.map(c => ({ ...c, source: 'ai' }));
  if (CRITIC() && left() > 15000) {
    const s2 = Date.now();
    try {
      const r = await call('critic', `${context}\n\nCURRENT ITEMS:\n${JSON.stringify(compact(items))}\n\nCURRENT CONTRADICTIONS:\n${JSON.stringify(contradictions.map(c => ({ quote_a: c.quote_a, quote_b: c.quote_b })))}\n\nCLIENT TEXT:\n<<<\n${text}\n>>>`);
      let applied = 0, rejected = 0;
      const view = B.clientView(text);
      for (const p of Array.isArray(r.json.patches) ? r.json.patches.slice(0, 30) : []) {
        const reject = why => { rejected++; audit.dropped.push({ stage: 'critic', quote: (p && (p.evidence_quote || (p.item && p.item.quote))) || null, reason: why }); };
        if (!p || typeof p !== 'object') { reject('malformed patch'); continue; }
        if (p.op === 'add') {
          const v = V.validateItems(text, [p.item], { messageDate });
          if (v.violations.length) { reject(v.violations[0].message); continue; }
          const n = v.items[0];
          if (items.some(o => o.slot === n.slot && overlaps(o, n))) { reject('duplicate of an existing item'); continue; }
          items.push({ id: 'c' + (++uid), source: 'critic', ...n, note: p.reason }); applied++;
        } else if (p.op === 'relabel' || p.op === 'remove') {
          const it = items.find(o => o.id === p.id);
          if (!it) { reject(`no item with id ${p.id}`); continue; }
          if (typeof p.evidence_quote !== 'string' || V.locate(text, view, p.evidence_quote) < 0) { reject('evidence quote is not in the client\'s words'); continue; }
          if (it.source.startsWith('rules') && it.label === 'excluded' && !V.validateItems(text, [{ slot: it.slot, label: 'excluded', quote: it.quote }]).violations.length) { reject('negation is verified by code; the reviewer cannot overturn it'); continue; }
          if (p.op === 'remove') { if (it.source === 'rules') { it.label = 'unclear'; it.cat = 'review'; it.note = `AI reviewer: ${p.reason || 'may be wrong'}`; } else items.splice(items.indexOf(it), 1); applied++; continue; }
          if (!['confirmed', 'unclear', 'excluded', 'dismissed'].includes(p.label)) { reject(`bad label ${p.label}`); continue; }
          if (p.label === 'excluded') { const chk = V.validateItems(text, [{ slot: it.slot, label: 'excluded', quote: it.quote }]); if (chk.violations.length) { reject(chk.violations[0].message); continue; } }
          if (p.label === 'confirmed' && it.label === 'unclear' && it.source !== 'ai') { reject('the reviewer may not upgrade a rules-flagged ambiguity to confirmed'); continue; }
          Object.assign(it, { label: p.label, cat: p.label === 'unclear' ? (p.cat || 'review') : it.cat, note: `AI reviewer: ${p.reason || ''}`.trim(), source: it.source + '+critic' }); applied++;
        } else if (p.op === 'contradiction') {
          const v = V.validateContradictions(text, [p]);
          if (v.violations.length) { reject(v.violations[0].message); continue; }
          contradictions.push({ ...v.contradictions[0], source: 'critic' }); applied++;
        } else reject(`unknown op ${p.op}`);
      }
      stageLog('critic', { ms: Date.now() - s2, applied, rejected });
    } catch (e) { stageLog('critic', { ms: Date.now() - s2, error: e.code || 'error' }); } // critic is optional — keep going
  }
  for (const c of V.crossChecks(text)) if (!contradictions.some(o => o.a === c.a || o.quote_a === c.quote_a)) contradictions.push(c);

  // ---- 4. missing slots for the job type (deliverable may come from AI) ----
  const kindProbe = B.analyze(text, { messageDate, parts });
  B.mergeAI(kindProbe, items.filter(i => i.slot === 'deliverable' && i.label === 'confirmed' && i.source !== 'rules').map(i => ({ slot: i.slot, label: i.label, quote: i.quote, value: i.value })));
  const slots = kindProbe.slots;
  const live = items.filter(i => i.label !== 'dismissed' && slots.some(s => s.id === i.slot));
  const missing = slots.filter(s => !live.some(i => i.slot === s.id && i.label === 'confirmed')).map(s => s.id);

  // ---- 4b. explain each gap for THIS job: engine text first, then an AI rewrite that code must accept ----
  const gapResult = { kind: kindProbe.kind, missing: missing.map(id => ({ id: 'm-' + id, slot: id })), items: live };
  const gaps = B.explainMissing(gapResult).map(g => ({ ...g, source: 'rules' }));
  if (EXPLAIN() && gaps.length && left() > 12000) {
    const s4 = Date.now();
    const facts = live.filter(i => i.label === 'confirmed' || i.label === 'excluded').map(i => ({ slot: i.slot, label: i.label, value: i.value || i.quote, quote: i.quote }));
    const allowed = facts.flatMap(f => digits(f.value));
    const payload = `${context}\nJob type: ${kindProbe.kind}\n\nCONFIRMED FACTS:\n${JSON.stringify(facts)}\n\nNOT SETTLED:\n${JSON.stringify(gaps.map(g => ({ slot: g.slot, name: g.name, status: g.status, evidence: g.evidence && { quote: g.evidence.quote }, engine_why: g.why })))}\n\nCLIENT TEXT:\n<<<\n${text}\n>>>`;
    try {
      let r = await call('missing', payload);
      let lint = V.lintMissing(r.json.missing, { text, missing: gaps, allowedNumbers: allowed });
      if (lint.violations.length) {
        const r2 = await call('missing_repair', `${payload}\n\nYOUR PREVIOUS JSON:\n${JSON.stringify(r.json)}\n\nVIOLATIONS FOUND BY THE CHECKER:\n${lint.violations.map(v => '- ' + v.message).join('\n')}`);
        const lint2 = V.lintMissing(r2.json.missing, { text, missing: gaps, allowedNumbers: allowed });
        for (const v of lint2.violations) audit.dropped.push({ stage: 'missing', reason: v.message });
        for (const [k, v] of lint2.explained) if (!lint.explained.has(k)) lint.explained.set(k, v);
      }
      for (const g of gaps) { const e = lint.explained.get(g.slot); if (e) Object.assign(g, { why: e.why, refersTo: e.refersTo, source: 'ai' }); }
      stageLog('missing', { ms: Date.now() - s4, ai: gaps.filter(g => g.source === 'ai').length, rules: gaps.filter(g => g.source === 'rules').length });
    } catch (e) { stageLog('missing', { ms: Date.now() - s4, error: e.code || 'error' }); } // optional — engine text stays
  }

  // ---- 5. questions: LLM, then lint, then one repair, then template fallback ----
  const unclear = live.filter(i => i.label === 'unclear').map(i => ({ slot: i.slot, quote: i.quote, cat: i.cat, why: i.note || null, ...(i.resolved ? { computed_dates: i.resolved } : {}), ...(i.others ? { alternatives: i.others } : {}) }));
  const allowedNumbers = live.flatMap(i => (String(i.value || '') + ' ' + (i.resolved || []).join(' ')).match(/\d[\d,]*/g) || []).map(d => d.replace(/,/g, ''))
    .concat(contradictions.flatMap(c => (String(c.explanation || '').match(/\d+/g) || [])));
  let questions = [], qSource = 'ai';
  {
    const s3 = Date.now();
    const payload = `${context}\nJob type: ${kindProbe.kind}\n\nUNCLEAR ITEMS:\n${JSON.stringify(unclear)}\n\nCONTRADICTIONS:\n${JSON.stringify(contradictions.map(c => ({ slot: c.slot, quote_a: c.quote_a, quote_b: c.quote_b, explanation: c.explanation })))}\n\nMISSING SLOTS (with why each matters):\n${JSON.stringify(gaps.map(g => ({ slot: g.slot, status: g.status, why: g.why })))}`;
    try {
      let r = await call('questions', payload);
      let lint = V.lintQuestions(r.json.questions, { text, allowedNumbers });
      if (lint.violations.length) {
        const r2 = await call('questions_repair', `${payload}\n\nYOUR PREVIOUS JSON:\n${JSON.stringify(r.json)}\n\nVIOLATIONS FOUND BY THE CHECKER:\n${lint.violations.map(v => '- ' + v.message).join('\n')}`);
        const lint2 = V.lintQuestions(r2.json.questions, { text, allowedNumbers });
        for (const v of lint2.violations) audit.dropped.push({ stage: 'questions', reason: v.message });
        lint = lint2.questions.length >= lint.questions.length ? lint2 : lint;
      }
      questions = lint.questions;
      stageLog('questions', { ms: Date.now() - s3, kept: questions.length });
    } catch (e) { stageLog('questions', { ms: Date.now() - s3, error: e.code || 'error' }); }
    // every contradiction must be asked about; if the model skipped one, add a plain deterministic question first
    for (const c of contradictions.slice().reverse()) {
      if (questions.some(q => q.whatsapp.includes(c.quote_a) || q.email.includes(c.quote_a))) continue;
      const n = (String(c.explanation).match(/names (\d+)/) || [])[1];
      const ask = n ? `You wrote "${c.quote_a}" but listed ${n}: "${c.quote_b}". Which is right?` : `You wrote "${c.quote_a}" and also "${c.quote_b}". Which one should I follow?`;
      const hi = n ? `Aapne "${c.quote_a}" likha, lekin ${n} naam diye: "${c.quote_b}". Kaunsa sahi hai?` : `Aapne "${c.quote_a}" aur "${c.quote_b}" dono likha. Kaunsa follow karun?`;
      questions.unshift({ priority: 'high', target: { slot: c.slot, quote: c.quote_a }, why: 'Conflicting statements change scope and price.', whatsapp: ask, email: ask, hinglish: hi, source: 'rules' });
    }
    questions = questions.slice(0, 6);
    if (!questions.length) { // never leave the user without questions: deterministic templates
      qSource = 'templates';
      const en = B.questions(kindProbe, {}, 'en'), hi = B.questions(kindProbe, {}, 'hi');
      questions = en.slice(0, 6).map((q, i) => ({ priority: i < 3 ? 'high' : 'medium', target: null, why: '', whatsapp: q, email: q, hinglish: hi[i] || q }));
    }
  }

  const result = {
    kind: kindProbe.kind, slots: slots.map(s => s.id), missing, gaps,
    items: items.sort((a, b) => a.start - b.start),
    contradictions, questions, questionSource: qSource,
    audit: { ...audit, skills: [...audit.skills], cost: Math.round(audit.cost * 1e6) / 1e6, ms: Date.now() - t0, rulesVersion: B.VERSION },
  };
  CACHE.set(key, { t: Date.now(), v: result });
  if (CACHE.size > CACHE_MAX) CACHE.delete(CACHE.keys().next().value);
  log('info', 'orch.done', { ms: result.audit.ms, calls: audit.calls, tokens: audit.tokens, dropped: audit.dropped.length, questions: questions.length });
  return result;
}

function info() {
  const c = config();
  return { enabled: c.enabled, model: c.model, fallbacks: c.fallbacks, critic: CRITIC(), maxRepairs: MAX_REPAIRS(), skills: load().map(s => `${s.name}@${s.version}`) };
}

module.exports = { orchestrate, info, _cache: CACHE };
