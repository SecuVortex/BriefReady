#!/usr/bin/env node
// Scores the 12 weak-area prompts: rules-only baseline vs the full AI orchestration.
// Usage: OPENROUTER_API_KEY=... npm run eval:ai      (without a key only the rules baseline runs)
'use strict';
const fs = require('fs'), path = require('path');
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) for (const l of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*(?:#.*)?$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); }
const B = require('../engine.js');
const V = require('../lib/validate.js');
const orch = require('../lib/orchestrator.js');
const FIX = require('../test/fixtures/weak-areas.js');
const DATE = '2026-12-08';

function rulesOnly(text) {
  const r = B.analyze(text, { messageDate: DATE });
  return { items: r.items, contradictions: V.crossChecks(text), questions: B.questions(r).map(q => ({ whatsapp: q, email: q })), missing: r.missing.map(m => m.slot) };
}
function score(r, fx) { return Object.entries(fx.checks).map(([name, fn]) => { let ok = false; try { ok = !!fn(r); } catch { ok = false; } return { name, ok }; }); }

(async () => {
  const useAI = orch.info().enabled;
  let tr = 0, ta = 0, n = 0, cost = 0;
  const failures = [], dumps = [];
  const DUMP = new Set((process.argv.find(a => a.startsWith('--dump')) || '').replace(/^--dump=?/, '').split(',').filter(Boolean).map(x => (/^\d+$/.test(x) ? +x : x)));
  if (process.argv.includes('--dump')) DUMP.add('fail');
  console.log(`model: ${useAI ? orch.info().model : '(no key — rules only)'}\n`);
  console.log('Test'.padEnd(46) + 'Rules'.padEnd(10) + (useAI ? 'AI pipeline' : ''));
  for (const fx of FIX) {
    const rr = score(rulesOnly(fx.text), fx);
    let ar = null;
    if (useAI) {
      try {
        const res = await orch.orchestrate({ text: fx.text, messageDate: DATE }); ar = score(res, fx); cost += res.audit.cost || 0;
        if (DUMP.has(fx.id) || (DUMP.has('fail') && ar.some(x => !x.ok))) dumps.push(`\n--- #${fx.id} ${fx.title}\nitems:\n${res.items.map(i => `  ${i.label.padEnd(9)} ${i.slot.padEnd(16)} ${i.source.padEnd(14)} "${i.quote}"${i.value ? ' → ' + i.value : ''}${i.note ? '  [' + i.note + ']' : ''}`).join('\n')}\ncontradictions: ${JSON.stringify(res.contradictions.map(c => [c.quote_a, c.quote_b]))}\nquestions:\n${res.questions.map(q => '  - ' + q.whatsapp).join('\n')}\nstages: ${JSON.stringify(res.audit.stages)}\nblocked:\n${res.audit.dropped.map(d => '  ' + d.stage + ': ' + d.reason).join('\n')}`);
      }
      catch (e) { ar = Object.keys(fx.checks).map(name => ({ name, ok: false, err: e.message })); }
    }
    n += rr.length; tr += rr.filter(x => x.ok).length; if (ar) ta += ar.filter(x => x.ok).length;
    const fmt = s => `${s.filter(x => x.ok).length}/${s.length}`;
    console.log(`${String(fx.id).padStart(2)}. ${fx.title}`.padEnd(46) + fmt(rr).padEnd(10) + (ar ? fmt(ar) : ''));
    for (const x of ar || rr) if (!x.ok) failures.push(`   #${fx.id} ✗ ${x.name}${x.err ? ` (${x.err})` : ''}`);
  }
  console.log(`\nTotal checks: rules ${tr}/${n}` + (useAI ? ` · AI pipeline ${ta}/${n} · cost $${cost.toFixed(4)}` : ''));
  if (dumps.length) console.log(dumps.join('\n'));
  if (failures.length) console.log(`\nFailing checks (${useAI ? 'AI pipeline' : 'rules'}):\n` + failures.join('\n'));
  if (useAI && ta < n) {
    console.log(`\nFAIL: AI pipeline passed ${ta}/${n} checks.`);
    process.exitCode = 1;
  }
})();
