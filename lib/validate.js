// Deterministic checks for every AI stage. The model proposes; this file decides.
'use strict';
const B = require('../engine.js');

const SLOTS = B.SLOTS.map(s => s.id);
const LABELS = ['confirmed', 'unclear', 'excluded'];
const CATS = ['style', 'quality', 'urgency', 'flexible', 'simple', 'quantity', 'budget', 'revisions', 'likeref', 'reldate', 'future', 'choice', 'uncertain', 'delegated', 'approxdate', 'conflict', 'review', 'other'];
const DATE_KINDS = ['start', 'milestone', 'deadline', 'feedback_sla', 'event'];
const ROLES = ['client_supplies', 'provider_does'];
const QUALIFIERS = ['exact', 'target', 'max', 'min', 'range', 'per_unit'];
const REL = /\b(today|tomorrow|tonight|yesterday|next|this|coming|within|in \d+|after \d+|kal|parso|agle|is hafte|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b|कल|परसों|अगले/i;
const WD = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const MO = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const NEG_BEFORE = /\b(no|not|don'?t|do not|doesn'?t|without|never|nahi|nahin|mat|bina)\b[^.,;!?\n]{0,30}$|(नहीं|मत|बिना)[^।,;!?\n]{0,30}$/i;

// Find the quote inside the client's own words. Returns start offset or -1.
function locate(text, view, quote) {
  let from = 0, i;
  while ((i = view.indexOf(quote, from)) >= 0) { if (text.slice(i, i + quote.length) === quote) return i; from = i + 1; }
  return -1;
}
const digits = s => (String(s).match(/\d[\d,]*/g) || []).map(d => d.replace(/,/g, ''));

// Checks weekday/date agreement for every "Tue 15 Dec 2026"-style mention in a value.
function dateAgreement(value) {
  const out = [];
  for (const m of String(value).matchAll(/\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s+(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+(\d{4})/gi)) {
    const d = new Date(Date.UTC(+m[4], MO[m[3].toLowerCase()], +m[2]));
    if (d.getUTCDate() !== +m[2]) out.push(`"${m[0]}" is not a real date`);
    else if (d.getUTCDay() !== WD[m[1].toLowerCase()]) out.push(`"${m[0]}": ${+m[2]} ${m[3]} ${m[4]} is a ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getUTCDay()]}`);
  }
  return out;
}

// Validates extraction items. Returns { items: [...valid with start/end], violations: [...] }
function validateItems(text, rawItems, opts = {}) {
  const view = B.clientView(text);
  const violations = [], items = [];
  const list = Array.isArray(rawItems) ? rawItems : [];
  list.forEach((it, i) => {
    const v = msg => violations.push({ index: i, quote: it && it.quote, rule: msg.split(':')[0], message: msg });
    if (!it || typeof it !== 'object') return v('schema: item is not an object');
    if (!SLOTS.includes(it.slot)) return v(`schema: slot "${it.slot}" is not one of ${SLOTS.join(', ')}`);
    if (!LABELS.includes(it.label)) return v(`schema: label "${it.label}" must be confirmed, unclear or excluded`);
    if (typeof it.quote !== 'string' || it.quote.trim().length < 2) return v('schema: quote is missing');
    if (it.quote.length > 160) return v('quote: longer than 160 characters — use the shortest span');
    const start = locate(text, view, it.quote);
    if (start < 0) return v(text.includes(it.quote) ? `attribution: "${it.quote}" was written by the freelancer, not the client` : `quote: "${it.quote}" is not an exact substring of the client's words`);
    const clean = { slot: it.slot, label: it.label, quote: it.quote, start, end: start + it.quote.length };
    if (typeof it.value === 'string' && it.value.trim()) clean.value = it.value.trim().slice(0, 160);
    if (it.label === 'unclear') clean.cat = CATS.includes(it.cat) ? it.cat : 'other';
    if (typeof it.reason === 'string') clean.reason = it.reason.trim().split(/\s+/).slice(0, 25).join(' ');
    if (DATE_KINDS.includes(it.date_kind)) clean.date_kind = it.date_kind;
    if (ROLES.includes(it.role)) clean.role = it.role;
    if (QUALIFIERS.includes(it.qualifier)) clean.qualifier = it.qualifier;

    // values must not smuggle in numbers the client never wrote (computed dates must show their working)
    if (clean.value) {
      const listCount = it.quote.split(/\s*(?:,|\band\b|&|\bor\b|\+|\/)\s*/i).filter(x => x.trim()).length; // "Home, Services and Contact" → 3
      const allowed = new Set(digits(it.quote).concat(digits(opts.messageDate || ''), listCount > 1 ? [String(listCount)] : []));
      const computed = /counted from|from .*\d{4}|days? (?:after|from)/i.test(clean.value);
      const extra = digits(clean.value).filter(d => !allowed.has(d) && !(computed && /^\d{1,4}$/.test(d)));
      if (extra.length && !computed) return v(`value: "${clean.value}" contains ${extra.join(', ')} which the client did not write`);
      const bad = dateAgreement(clean.value);
      if (bad.length) return v(`date: weekday and date disagree — ${bad.join('; ')}`);
    }
    if (clean.slot === 'deadline' && clean.label === 'confirmed' && REL.test(clean.quote) && !/\d{4}/.test(clean.value || '') && !/\d{1,2}\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(clean.quote))
      return v(`date: relative date "${clean.quote}" cannot be confirmed without computing it from a stated reference date (show the working in value) — otherwise label it unclear`);
    if (clean.date_kind === 'feedback_sla' && clean.slot === 'deadline')
      return v(`date: "${clean.quote}" is the client's feedback time, not the delivery deadline — use slot responsibilities`);
    if (clean.label === 'excluded') {
      const before = view.slice(Math.max(0, start - 40), start).split(/[.;!?\n।]|\bbut\b|\blekin\b/i).pop();
      const after = view.slice(start + clean.quote.length, start + clean.quote.length + 40).split(/[.;!?\n।,]|\bbut\b/i)[0];
      const negInside = /^(?:no|not|without|don'?t|do not|never)\b|\b(?:nahi|nahin|not needed|not required)\b|नहीं|मत|बिना/i.test(clean.quote);
      if (!negInside && !NEG_BEFORE.test(before) && !/\b(not needed|not required|not necessary|nahi|nahin|is not|are not|isn'?t|aren'?t)\b|नहीं/i.test(after))
        return v(`scope: "${clean.quote}" is marked excluded, but the client's sentence there is not negative`);
      const core = clean.quote.replace(/^(?:no|not|without|don'?t (?:need|want)|do not (?:need|want))\s+/i, '').replace(/\s+(?:nahi|nahin|not needed|is not required|not required)$/i, '').trim().toLowerCase();
      // the same word required elsewhere in a non-negated clause → the exclusion is too broad
      for (const m of view.toLowerCase().matchAll(new RegExp(`(?<![\\p{L}])${core.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'giu'))) {
        if (m.index >= start && m.index < start + clean.quote.length) continue;
        const before = view.slice(Math.max(0, m.index - 40), m.index);
        if (!NEG_BEFORE.test(before)) return v(`scope: excluding "${clean.quote}" also removes the required "${view.slice(Math.max(0, m.index - 12), m.index + core.length).trim()}" — quote the specific thing that is excluded`);
      }
    }
    items.push(clean);
  });
  // duplicates and conflicting labels on the same span
  const seen = new Map();
  for (const it of items) {
    const k = `${it.slot}|${it.start}|${it.end}`;
    if (seen.has(k)) { if (seen.get(k).label !== it.label) violations.push({ quote: it.quote, rule: 'conflict', message: `conflict: "${it.quote}" is labelled both ${seen.get(k).label} and ${it.label}` }); it.dup = true; }
    else seen.set(k, it);
  }
  const budgets = items.filter(it => !it.dup && it.slot === 'budget' && it.label === 'confirmed' && digits(it.quote).length && (!it.qualifier || it.qualifier === 'exact'));
  if (new Set(budgets.map(b => digits(b.quote).join('/'))).size > 1)
    violations.push({ rule: 'budget', message: `budget: ${budgets.map(b => `"${b.quote}"`).join(' and ')} are both marked exact — set qualifier target/max/min/range, or mark them as a contradiction` });
  return { items: items.filter(it => !it.dup), violations };
}

// Contradictions must quote two different client spans.
function validateContradictions(text, list) {
  const view = B.clientView(text); const ok = [], violations = [];
  for (const c of Array.isArray(list) ? list : []) {
    if (!c || typeof c.quote_a !== 'string' || typeof c.quote_b !== 'string') { violations.push({ rule: 'schema', message: 'schema: contradiction needs quote_a and quote_b' }); continue; }
    const a = locate(text, view, c.quote_a), b = locate(text, view, c.quote_b);
    if (a < 0 || b < 0) { violations.push({ rule: 'quote', message: `quote: contradiction quote "${a < 0 ? c.quote_a : c.quote_b}" is not in the client's words` }); continue; }
    if (a === b) { violations.push({ rule: 'quote', message: 'quote: a contradiction needs two different statements' }); continue; }
    ok.push({ quote_a: c.quote_a, quote_b: c.quote_b, a, b, slot: SLOTS.includes(c.slot) ? c.slot : 'scope', explanation: String(c.explanation || '').split(/\s+/).slice(0, 30).join(' ') });
  }
  return { contradictions: ok, violations };
}

// Deterministic cross-checks the rules can prove on their own.
const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const PAGE = /\b(home|about(?: us)?|services|gallery|contact(?: us)?|pricing|blog|portfolio|team|faq|shop|menu|careers|testimonials|products|work|events|courses|booking)\b/gi;
function crossChecks(text) {
  const view = B.clientView(text), out = [];
  for (const m of view.matchAll(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)[\s-]*pages?\b/gi)) {
    const n = NUMW[m[1].toLowerCase()] || +m[1];
    const rest = view.slice(m.index + m[0].length).split(/[.\n!?]/)[0];
    const names = [...rest.matchAll(PAGE)];
    if (names.length >= 2 && names.length !== n) {
      const a = names[0].index, b = names[names.length - 1].index + names[names.length - 1][0].length;
      const off = m.index + m[0].length;
      out.push({ quote_a: m[0], quote_b: view.slice(off + a, off + b), a: m.index, b: off + a, slot: 'scope', explanation: `Says ${n} pages but names ${names.length}.`, source: 'rules' });
    }
  }
  return out;
}

// ---------- question linter (anti-slop + no-invention) ----------
const SLOP = ['hope this finds you', 'hope you are doing well', 'hope you\'re doing well', 'great question', 'feel free', 'don\'t hesitate', 'do not hesitate', 'rest assured', 'kindly', 'same page', 'just wanted to', 'quick question',
  'seamless', 'robust', 'leverage', 'cutting-edge', 'cutting edge', 'elevate', 'delve', 'tailored', 'holistic', 'synergy', 'game-changer', 'game changer', 'unlock', 'empower', 'journey', 'streamline', 'state-of-the-art', 'world-class', 'next-level', 'best-in-class', 'as an ai', 'i\'d be happy to', 'absolutely', 'certainly', 'in today\'s'];
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/u;
const LIMITS = { whatsapp: 25, email: 40, hinglish: 25 };
function lintQuestions(qs, { text, allowedNumbers = [] }) {
  const violations = [], ok = [];
  const allowed = new Set(digits(text).concat(allowedNumbers.map(String)));
  (Array.isArray(qs) ? qs : []).slice(0, 12).forEach((q, i) => {
    const bad = [];
    if (!q || typeof q !== 'object') return violations.push({ index: i, message: 'schema: question is not an object' });
    for (const k of Object.keys(LIMITS)) {
      const s = typeof q[k] === 'string' ? q[k].trim() : '';
      if (!s) { bad.push(`${k}: missing`); continue; }
      const words = s.split(/\s+/).length;
      if (words > LIMITS[k]) bad.push(`${k}: ${words} words (max ${LIMITS[k]})`);
      if ((s.match(/\?/g) || []).length !== 1) bad.push(`${k}: needs exactly one question mark`);
      if (/!/.test(s)) bad.push(`${k}: no exclamation marks`);
      if (EMOJI.test(s)) bad.push(`${k}: no emoji`);
      const hit = SLOP.find(p => s.toLowerCase().includes(p)); if (hit) bad.push(`${k}: banned phrase "${hit}"`);
      const extra = digits(s).filter(d => !allowed.has(d)); if (extra.length) bad.push(`${k}: mentions ${extra.join(', ')} which the client never wrote`);
      if (q.target && q.target.quote && k !== 'hinglish' && !s.includes(q.target.quote)) bad.push(`${k}: must include the client's words "${q.target.quote}"`);
    }
    if (!['high', 'medium', 'low'].includes(q.priority)) bad.push('priority: must be high, medium or low');
    if (bad.length) violations.push({ index: i, message: `question ${i + 1}: ${bad.join('; ')}` });
    else ok.push({ priority: q.priority, target: q.target || null, why: String(q.why || '').split(/\s+/).slice(0, 14).join(' '), whatsapp: q.whatsapp.trim(), email: q.email.trim(), hinglish: q.hinglish.trim() });
  });
  if ((qs || []).length > 6) violations.push({ message: `too many questions (${qs.length}); max 6` });
  return { questions: ok.slice(0, 6), violations };
}

// Checks the AI's explanations of missing slots. Anything that fails falls back to the engine's own text.
const MISSING_MAX_WORDS = 40;
const CLAIMS_STATED = /\b(the client (?:said|confirmed|stated|wants|asked for)|they (?:said|confirmed|want))\b/i;
function lintMissing(list, { text, missing, allowedNumbers = [] }) {
  const violations = [], ok = new Map();
  const allowed = new Set(digits(text).concat(allowedNumbers.map(String)));
  const bySlot = new Map(missing.map(m => [m.slot, m]));
  (Array.isArray(list) ? list : []).slice(0, 16).forEach((e, i) => {
    const bad = [];
    if (!e || typeof e !== 'object') return violations.push({ message: `entry ${i + 1}: not an object` });
    const m = bySlot.get(e.slot);
    if (!m) return violations.push({ message: `entry ${i + 1}: slot "${e.slot}" is not in the missing list` });
    if (ok.has(e.slot)) return violations.push({ message: `entry ${i + 1}: slot "${e.slot}" explained twice` });
    const why = typeof e.why === 'string' ? e.why.trim() : '';
    if (!why) bad.push('why: missing');
    const words = why.split(/\s+/).filter(Boolean).length;
    if (words > MISSING_MAX_WORDS) bad.push(`why: ${words} words (max ${MISSING_MAX_WORDS})`);
    if (/[!?]/.test(why)) bad.push('why: no questions or exclamation marks; it explains, it does not ask');
    if (EMOJI.test(why)) bad.push('why: no emoji');
    const hit = SLOP.find(p => why.toLowerCase().includes(p)); if (hit) bad.push(`why: banned phrase "${hit}"`);
    const extra = digits(why).filter(d => !allowed.has(d)); if (extra.length) bad.push(`why: mentions ${extra.join(', ')} which the client never wrote`);
    for (const q of why.matchAll(/"([^"]+)"/g)) if (!text.includes(q[1])) bad.push(`why: "${q[1]}" is not the client's exact words`);
    if (m.status === 'not_mentioned' && CLAIMS_STATED.test(why) && !/"[^"]+"/.test(why)) bad.push('why: refers to what the client said without quoting their exact words in double quotes');
    if (m.status === 'vague' && m.evidence && !why.includes(m.evidence.quote)) bad.push(`why: must quote the client's vague words "${m.evidence.quote}"`);
    const refs = Array.isArray(e.refers_to) ? e.refers_to.filter(r => typeof r === 'string' && r) : [];
    for (const r of refs) if (!text.includes(r)) bad.push(`refers_to: "${r}" is not the client's exact words`);
    if (bad.length) violations.push({ message: `${e.slot}: ${bad.join('; ')}` });
    else ok.set(e.slot, { why, refersTo: refs });
  });
  return { explained: ok, violations };
}

module.exports = { lintMissing, validateItems, validateContradictions, crossChecks, lintQuestions, dateAgreement, locate, SLOTS };
