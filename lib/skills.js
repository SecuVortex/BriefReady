// Loads runtime skills (skills/*.md) and composes the system prompt for a pipeline stage.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Next.js bundles this file, so __dirname may not point at the repo; fall back to the working directory.
const DIR = [path.join(__dirname, '..', 'skills'), path.join(process.cwd(), 'skills')].find(d => { try { return fs.statSync(d).isDirectory(); } catch { return false; } }) || path.join(process.cwd(), 'skills');
let cache = null;

function parse(file) {
  const raw = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`Skill ${path.basename(file)} has no front matter`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^(\w+):\s*(.*)$/); if (!kv) continue;
    const v = kv[2].trim();
    meta[kv[1]] = v.startsWith('[') ? v.slice(1, -1).split(',').map(s => s.trim()).filter(Boolean) : v;
  }
  for (const k of ['name', 'version', 'stages']) if (!meta[k]) throw new Error(`Skill ${path.basename(file)} is missing "${k}"`);
  return { ...meta, file: path.basename(file), body: m[2].trim(), hash: crypto.createHash('sha1').update(raw).digest('hex').slice(0, 8) };
}

function load(force = false) {
  if (cache && !force) return cache;
  cache = fs.readdirSync(DIR).filter(f => /^\d+.*\.md$/.test(f)).sort().map(f => parse(path.join(DIR, f)));
  return cache;
}

// Returns { prompt, skills: ["name@version"] } for a stage.
function compose(stage, header) {
  const used = load().filter(s => s.stages.includes(stage));
  const prompt = [header.trim(), ...used.map(s => `<skill name="${s.name}" version="${s.version}">\n${s.body}\n</skill>`)].join('\n\n');
  return { prompt, skills: used.map(s => `${s.name}@${s.version}`) };
}

module.exports = { load, compose };
