// Vercel serverless function for the orchestration pipeline. Logic lives in ../lib/orchestrator.js.
const orch = require('../lib/orchestrator.js');
const log = (level, msg, fields) => console[level === 'warn' ? 'warn' : 'log'](JSON.stringify({ level, msg, ...fields }));

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json(orch.info());
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Use GET or POST.' }); }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'Invalid JSON body.' }); } }
  try { return res.status(200).json(await orch.orchestrate(body || {}, log)); }
  catch (e) {
    const status = e.status || (e.code === 'timeout' ? 504 : 502);
    log('warn', 'orch.fail', { status, code: e.code, error: String(e.message).slice(0, 200) });
    return res.status(status).json({ error: e.message });
  }
};
