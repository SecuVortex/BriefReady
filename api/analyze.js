// Vercel serverless function. All logic lives in ../lib/ai.js (shared with server.js for Render).
const { analyzeWithAI, provider } = require('../lib/ai.js');
const orch = require('../lib/orchestrator.js');
const log = (level, msg, fields) => console[level === 'warn' ? 'warn' : 'log'](JSON.stringify({ level, msg, ...fields }));

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ enabled: !!provider() || orch.info().enabled, orchestrate: orch.info().enabled });
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Use GET or POST.' }); }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'Invalid JSON body.' }); } }
  try { const out = await analyzeWithAI(body, log); return res.status(out.status).json(out.body); }
  catch (e) { log('error', 'unhandled', { error: String(e && e.message) }); return res.status(500).json({ error: 'Internal error.' }); }
};
