#!/usr/bin/env node
// Measures BriefReady on real client requests (data/real-requests.json) and writes public/accuracy.json.
// An expected item is found when the output has the same slot and label and the quotes overlap.
'use strict';
const fs = require('fs');
const path = require('path');
const B = require('../engine.js');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'data', 'real-requests.json');
const BASELINE = path.join(ROOT, 'data', 'real-baseline.json');
const OUT = path.join(ROOT, 'public', 'accuracy.json');
const args = new Set(process.argv.slice(2));

const overlap = (text, a, b) => {
  const i = text.indexOf(b.quote);
  if (i < 0) return a.quote === b.quote;
  return a.start < i + b.quote.length && i < a.end;
};

function score(req, items, questions) {
  const live = items.filter(i => ['confirmed', 'unclear', 'excluded'].includes(i.label));
  const exp = Array.isArray(req.expected) ? req.expected : [];
  let found = 0, wrongLabel = 0;
  for (const e of exp) {
    const same = live.filter(i => i.slot === e.slot && overlap(req.text, i, e));
    if (same.some(i => i.label === e.label)) found++;
    else if (same.length) wrongLabel++;
  }
  const matched = live.filter(i => exp.some(e => e.slot === i.slot && e.label === i.label && overlap(req.text, i, e))).length;
  const verbatim = live.every(i => req.text.slice(i.start, i.end) === i.quote);
  return { expected: exp.length, found, wrongLabel, output: live.length, correctOutput: matched, verbatim, questions: questions.length };
}

function summarize(rows) {
  const sum = k => rows.reduce((a, r) => a + r[k], 0);
  const exp = sum('expected'), out = sum('output');
  return {
    messages: rows.length,
    recall: exp ? Math.round((sum('found') / exp) * 1000) / 10 : null,
    precision: out ? Math.round((sum('correctOutput') / out) * 1000) / 10 : null,
    wrongLabel: sum('wrongLabel'),
    allQuotesVerbatim: rows.every(r => r.verbatim),
    avgQuestions: rows.length ? Math.round((sum('questions') / rows.length) * 10) / 10 : null,
    maxQuestions: rows.length ? Math.max(...rows.map(r => r.questions)) : null,
  };
}

async function main() {
  const db = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const reqs = (db.requests || []).filter(r => r && typeof r.text === 'string' && r.text.trim());
  let orch = null;
  if (args.has('--ai')) {
    try { if (!process.env.OPENROUTER_API_KEY) process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* no .env: use the shell's variables */ }
    orch = require('../lib/orchestrator.js');
    if (!orch.info().enabled) { console.error('--ai needs OPENROUTER_API_KEY'); process.exit(1); }
  }
  const rows = [], aiRows = [];
  for (const r of reqs) {
    const res = B.analyze(r.text, { messageDate: r.messageDate });
    rows.push({ id: r.id, lang: r.lang, tuned: !!r.usedForTuning, ...score(r, res.items, B.questions(res)) });
    if (orch) {
      const o = await orch.orchestrate({ text: r.text, messageDate: r.messageDate });
      aiRows.push({ id: r.id, lang: r.lang, tuned: !!r.usedForTuning, ...score(r, o.items.filter(i => i.label !== 'dismissed'), o.questions) });
    }
  }
  const by = (list, f) => Object.fromEntries([...new Set(list.map(f))].map(k => [k, summarize(list.filter(x => f(x) === k))]));
  const report = {
    engineVersion: B.VERSION,
    measuredAt: new Date().toISOString(),
    target: db.target || 30,
    collected: reqs.length,
    byLanguage: Object.fromEntries(['en', 'hinglish', 'hi'].map(l => [l, reqs.filter(r => r.lang === l).length])),
    rules: { all: summarize(rows), untuned: summarize(rows.filter(r => !r.tuned)), byLanguage: by(rows, r => r.lang) },
    ...(orch ? { ai: { model: orch.info().model, all: summarize(aiRows), untuned: summarize(aiRows.filter(r => !r.tuned)) } } : {}),
    rows: rows.map(({ id, lang, tuned, expected, found, wrongLabel, output, questions }) => ({ id, lang, tuned, expected, found, wrongLabel, output, questions })),
  };
  if (args.has('--freeze')) {
    if (fs.existsSync(BASELINE) && !args.has('--force')) { console.error('Baseline already exists; it is never overwritten (use --force only if the set itself changed).'); process.exit(1); }
    if (!reqs.length) { console.error('No real requests yet; nothing to freeze.'); process.exit(1); }
    fs.writeFileSync(BASELINE, JSON.stringify({ ...report, note: 'First run on real messages, before any tuning.' }, null, 2) + '\n');
    console.log('Baseline stored in data/real-baseline.json');
  }
  if (fs.existsSync(BASELINE)) {
    const b = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
    report.baseline = { engineVersion: b.engineVersion, measuredAt: b.measuredAt, collected: b.collected, rules: b.rules && b.rules.all, ai: b.ai && b.ai.all };
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n');
  const a = report.rules.all;
  console.log(`Real messages: ${reqs.length}/${report.target} (en ${report.byLanguage.en}, hinglish ${report.byLanguage.hinglish}, hi ${report.byLanguage.hi})`);
  if (reqs.length) console.log(`Rules: recall ${a.recall}%  precision ${a.precision}%  wrong label ${a.wrongLabel}  quotes verbatim ${a.allQuotesVerbatim}  questions avg ${a.avgQuestions} max ${a.maxQuestions}`);
  if (report.ai) console.log(`AI (${report.ai.model}): recall ${report.ai.all.recall}%  precision ${report.ai.all.precision}%`);
  console.log('Wrote public/accuracy.json');
}
main().catch(e => { console.error(e); process.exit(1); });
