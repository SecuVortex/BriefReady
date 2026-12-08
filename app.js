{
  const $ = id => document.getElementById(id);
  const B = window.BriefReady;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const MAX_CHARS = 20000;
  const log = (level, msg, extra) => { try { console[level === 'error' ? 'error' : 'info'](`[BriefReady] ${msg}`, extra || ''); } catch {} };
  const toast = msg => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 1800); };

  const EX = [
    'Build a modern website quickly',
    "Need a logo for my bakery, clean and simple, by next Friday. I'll send the name.",
    'Make an app like Zomato for my city ASAP',
    "Hi! Hope you're good. We need a 5 page website for our dental clinic — Home, About, Services, Gallery and Contact pages. Should have online booking and a WhatsApp button. Budget is ₹25,000, 50% advance. Need it live by 20 January 2027. I'll send the photos and text. Colours should be blue and white. 2 rounds of revisions. Best regards",
    'Bhai ek website chahiye apne gym ke liye, accha sa modern type, jaldi chahiye. Photos main bhej dunga. Budget 15 hazaar hai.',
    '08/12/2026, 10:15 pm - Rohit Sharma: Hey, I need a website for my restaurant, something modern\n08/12/2026, 10:16 pm - Aman: Sure! How many pages, and what budget?\n08/12/2026, 10:20 pm - Rohit Sharma: 4 pages - home, menu, gallery, contact. Online ordering bhi chahiye. Budget 20k\n08/12/2026, 10:24 pm - Rohit Sharma: Actually budget 25k max. kal tak ho jayega?',
    'Need SEO services for my dental clinic in Pune for 3 months. Want more leads and better Google ranking. Budget around 15k per month. Instagram ads also if possible.',
    'नमस्ते, मुझे अपनी कपड़ों की दुकान के लिए एक वेबसाइट चाहिए। डिज़ाइन अच्छा और आधुनिक होना चाहिए। जल्दी चाहिए। बजट 20 हज़ार है।',
  ];

  let result = null, state = {}, dirty = false, lang = 'en', aiAvailable = null, aiUsed = null;
  const now = new Date(); $('msgDate').value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  $('aiToggle').checked = store.get('br-ai', false);
  const dict = () => store.get('br-dict', []);
  const showDict = () => { const d = dict(); $('dictInfo').textContent = d.length ? `Your learned dictionary (${d.length}): ${d.map(x => x.term).join(', ')}` : ''; };
  showDict();

  // Is the AI fallback deployed? (Static hosts and the Claude preview return no API.)
  fetch('api/analyze', { method: 'GET' }).then(r => r.ok ? r.json() : { enabled: false }).catch(() => ({ enabled: false })).then(j => {
    aiAvailable = !!j.enabled;
    $('aiNote').textContent = aiAvailable ? 'AI fallback is available. With the switch on, the AI is called only when the rules are unsure, and every AI answer still has to pass the quote verifier.'
      : 'AI fallback is off on this host. Rules handle English and Hinglish fully offline. Deploy with an API key to enable the fallback for Hindi or unusual requests.';
    if (!aiAvailable) { $('aiToggle').checked = false; $('aiToggle').disabled = true; }
    if (result) render(false);
  });
  $('aiToggle').onchange = () => store.set('br-ai', $('aiToggle').checked);

  document.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => { $('req').value = EX[+b.dataset.ex]; run(); });
  $('go').onclick = run;
  $('req').addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') run(); });

  // small stable hash for the cache key
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length; };

  function run() {
    const t = $('req').value.replace(/\r\n?/g, '\n');
    if (!t.trim()) { toast('Paste the client’s message first'); $('req').focus(); return; }
    if (t.length > MAX_CHARS) { toast(`That’s ${t.length.toLocaleString()} characters — please paste under ${MAX_CHARS.toLocaleString()} (the relevant part of the chat).`); return; }
    if (t !== $('req').value) $('req').value = t;
    try { result = B.analyze(t, { messageDate: $('msgDate').value || undefined, extraVague: dict() }); }
    catch (e) { log('error', 'analyze failed', e); toast('Something went wrong reading this text. Please report it with the message you pasted.'); return; }
    state = {}; dirty = false; aiUsed = null;
    const cached = store.get('br-cache:' + hash(t), null);
    if (cached) { B.mergeAI(result, cached.items); aiUsed = { source: 'cache', provider: cached.provider, ...result.ai }; }
    $('out').hidden = false; render(true);
    $('out').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!cached && aiAvailable && $('aiToggle').checked && B.confidence(result).low) askAI();
  }

  async function askAI() {
    if (!result || !aiAvailable) return;
    const t = result.text; $('aiBtn').disabled = true; $('aiBtn').textContent = 'Asking AI…';
    try {
      const known = result.items.map(i => ({ slot: i.slot, label: i.label, quote: i.quote }));
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 30000);
      const r = await fetch('api/analyze', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: t, known }), signal: ctl.signal }).finally(() => clearTimeout(timer));
      const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
      if (!r.ok) throw new Error(j.error || r.status);
      if (result.text !== t) return;
      store.set('br-cache:' + hash(t), { provider: j.provider, items: j.items });
      B.mergeAI(result, j.items); aiUsed = { source: 'live', provider: j.provider, ...result.ai };
      toast(`AI proposed ${j.items.length} · ${result.ai.added} added · ${result.ai.blocked} blocked by verifier`);
      render(true);
    } catch (e) { log('error', 'AI fallback failed', e); toast(e.name === 'AbortError' ? 'AI took too long — rules result kept.' : 'AI fallback failed: ' + String(e.message || e).slice(0, 80) + ' — rules result kept.'); }
    finally { $('aiBtn').disabled = false; $('aiBtn').textContent = 'Deep check with AI'; }
  }
  $('aiBtn').onclick = askAI;

  const lab = it => B.labelOf(it, state);

  function render(regen) {
    const items = result.items.filter(it => lab(it) !== 'dismissed');
    const C = items.filter(it => lab(it) === 'confirmed'), U = items.filter(it => lab(it) === 'unclear');
    const S = items.filter(it => lab(it) === 'superseded'), Rs = items.filter(it => lab(it) === 'resolved'), X = items.filter(it => lab(it) === 'excluded');
    const M = result.missing.filter(m => state[m.id] !== 'dismissed' && !C.some(c => c.slot === m.slot));
    const score = B.completeness(result, state);
    $('ringN').textContent = score + '%'; $('ringFg').style.strokeDasharray = `${score} 100`;
    $('ring').className = 'ring ' + (score >= 75 ? 'hi' : score >= 40 ? 'mid' : 'lo');
    const ver = result.items.filter(i => i.verified).length;
    $('stats').innerHTML = `<b>${C.length}</b> confirmed · <b>${U.length}</b> unclear · <b>${M.length}</b> missing · <span class="ok">✓ ${ver}/${result.items.length} quotes verified verbatim</span>${result.dropped ? ` · <span class="warn">${result.dropped} unverifiable blocked</span>` : ''} · job type: <b>${esc(result.kind)}</b>`;

    const conf = B.confidence(result);
    const chips = [`<span class="chip on">Rules · ${result.items.filter(i => !i.ai).length} items</span>`];
    if (aiUsed) chips.push(`<span class="chip on ai">${aiUsed.source === 'cache' ? 'Cache hit' : 'AI · ' + esc(aiUsed.provider)} · +${aiUsed.added} verified${aiUsed.blocked ? ` · ${aiUsed.blocked} blocked` : ''}</span>`);
    else if (conf.low) chips.push(`<span class="chip">Rules unsure: ${esc(conf.reasons.join('; '))}</span>`);
    else chips.push('<span class="chip">Rules confident — no AI needed</span>');
    $('engine').innerHTML = chips.join('');
    $('aiBtn').hidden = !aiAvailable || !!aiUsed;

    const th = result.thread;
    $('thread').innerHTML = th.isThread ? `Chat detected — client: <b>${esc(th.client || 'Client')}</b>, ${th.messages} client message${th.messages > 1 ? 's' : ''}. Only the client’s words count as evidence${result.messageDate ? `; dates read from the chat (${esc(result.messageDate)})` : ''}.` : '';

    // highlighted source text
    const t = result.text; let html = '', pos = 0;
    for (const it of items.slice().sort((a, b) => a.start - b.start || b.end - a.end)) {
      if (it.start < pos) continue;
      html += esc(t.slice(pos, it.start)) + `<mark class="${lab(it)}" data-id="${it.id}" title="${esc(lab(it) + ' · ' + B.SLOT_NAME[it.slot])}">${esc(t.slice(it.start, it.end))}</mark>`;
      pos = it.end;
    }
    $('highlight').innerHTML = html + esc(t.slice(pos));

    const card = (it, acts) => `<div class="item ${lab(it)}" data-id="${it.id}"><div class="slot">${B.SLOT_NAME[it.slot]}${it.ai ? '<span class="tag">AI-suggested · verified</span>' : ''}</div>
      ${lab(it) === 'excluded' ? `<div class="val"><span class="no">Not needed</span> ${esc(it.value || it.quote)}</div>` : it.value && lab(it) !== 'unclear' ? `<div class="val">${esc(it.value)}</div>` : ''}
      <div class="quote">“${esc(it.quote)}” <span class="v" title="Found verbatim at character ${it.start}">✓ verified</span></div>
      ${it.note ? `<div class="note">${esc(it.note)}</div>` : ''}${acts ? `<div class="acts">${acts}</div>` : ''}</div>`;
    const learnBtn = it => it.ai && !dict().some(d => d.term.toLowerCase() === it.quote.toLowerCase()) && it.quote.length <= 30 ? `<button data-learn="${it.id}">Learn this word</button>` : '';
    $('colC').innerHTML = (C.map(it => card(it, `<button data-act="unclear" data-id="${it.id}">Mark unclear</button><button data-act="dismissed" data-id="${it.id}">Remove</button>`)).join('') || '<p class="empty">Nothing confirmed yet.</p>') + X.map(it => card(it, `<button data-act="confirmed" data-id="${it.id}">Actually needed</button>`)).join('') + S.map(it => card(it, ''))
      .join('');
    $('colU').innerHTML = (U.map(it => card(it, `<button data-act="confirmed" data-id="${it.id}">Accept as confirmed</button><button data-act="dismissed" data-id="${it.id}">False alarm</button>${learnBtn(it)}`)).join('') || '<p class="empty">No vague wording found.</p>') + Rs.map(it => card(it, '')).join('');
    $('colM').innerHTML = M.map(m => `<div class="item missing"><div class="slot">${B.SLOT_NAME[m.slot]}</div><div class="note">Not addressed in the request.</div><div class="acts"><button data-act="dismissed" data-id="${m.id}">Not needed</button></div></div>`).join('') || '<p class="empty">All decision slots covered.</p>';
    $('nC').textContent = C.length; $('nU').textContent = U.length; $('nM').textContent = M.length;

    if (regen || !dirty) { $('questions').value = qText(); $('brief').value = B.brief(result, state); dirty = false; $('regen').hidden = true; }
    else $('regen').hidden = false;
    $('waQ').href = 'https://wa.me/?text=' + encodeURIComponent($('questions').value);
  }

  function qText() {
    const qs = B.questions(result, state, lang);
    if (!qs.length) return lang === 'hi' ? 'Thanks! Mere paas start karne ke liye sab details hain.' : 'Thanks! I have everything I need to get started.';
    const intro = lang === 'hi' ? 'Details ke liye thanks! Shuru karne se pehle kuch quick sawaal, taaki kaam ekdum sahi bane:' : 'Thanks for the details! Before I start, a few quick questions so I get it right:';
    return intro + '\n\n' + qs.map((q, i) => `${i + 1}. ${q}`).join('\n');
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b) { state[b.dataset.id] = b.dataset.act; render(false); return; }
    const l = e.target.closest('[data-learn]');
    if (l) {
      const it = result.items.find(i => i.id === l.dataset.learn); if (!it) return;
      const d = dict(); d.push({ term: it.quote, cat: it.cat && it.cat !== 'other' ? it.cat : 'quality', slot: it.slot }); store.set('br-dict', d.slice(-200));
      showDict(); toast(`Learned “${it.quote}” — the rules will catch it next time, without AI`); render(false);
    }
  });
  document.addEventListener('mouseover', e => {
    document.querySelectorAll('.hot').forEach(x => x.classList.remove('hot'));
    const el = e.target.closest('mark[data-id], .item[data-id]');
    if (el) document.querySelectorAll(`mark[data-id="${el.dataset.id}"], .item[data-id="${el.dataset.id}"]`).forEach(x => x.classList.add('hot'));
  });
  window.addEventListener('error', e => log('error', 'uncaught', e.error || e.message));
  window.addEventListener('unhandledrejection', e => log('error', 'unhandled promise', e.reason));
  ['questions', 'brief'].forEach(id => $(id).addEventListener('input', () => { dirty = true; $('regen').hidden = false; $('waQ').href = 'https://wa.me/?text=' + encodeURIComponent($('questions').value); }));
  $('regen').onclick = () => render(true);
  const setLang = l => { lang = l; $('lEn').classList.toggle('on', l === 'en'); $('lHi').classList.toggle('on', l === 'hi'); if (result) { $('questions').value = qText(); $('waQ').href = 'https://wa.me/?text=' + encodeURIComponent($('questions').value); } };
  $('lEn').onclick = () => setLang('en'); $('lHi').onclick = () => setLang('hi');
  const copy = id => navigator.clipboard.writeText($(id).value).then(() => toast('Copied'), () => { $(id).select(); toast('Press Ctrl+C to copy'); });
  $('copyQ').onclick = () => copy('questions'); $('copyB').onclick = () => copy('brief');
  $('dlB').onclick = () => {
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([$('brief').value], { type: 'text/markdown' })); a.download = 'project-brief.md'; document.body.appendChild(a); a.click(); a.remove(); }
    catch { copy('brief'); }
  };

  // ---- Proof: live evaluation ----
  $('runEval').onclick = () => {
    const E = window.BriefEval, t0 = performance.now();
    const A = E.evaluate(B, '2026-12-08', E.CASES), Bs = E.evaluate(B, '2026-12-08', E.HELDOUT), Cs = E.evaluate(B, '2026-12-08', E.SETC);
    const ms = Math.round(performance.now() - t0);
    const pass = (m, v) => (m.lower ? v <= m.target : v >= m.target);
    const cell = (m, v) => v === '—' || v === undefined ? '<td class="num">—</td>' : `<td class="num ${pass(m, v) ? 'pass' : 'fail'}">${v}${m.unit}</td>`;
    $('evalOut').innerHTML = `<div class="scroll"><table class="ev"><thead><tr><th>Metric</th><th class="num">Target</th><th class="num">Set A (20)</th><th class="num">Set B blind run</th><th class="num">Set B now</th><th class="num">Set C (12)</th></tr></thead><tbody>` +
      A.metrics.map((m, i) => `<tr><td>${m.name}</td><td class="num">${m.lower ? '≤' : '≥'} ${m.target}${m.unit}</td>${cell(m, m.value)}${cell(m, E.FROZEN_B[m.name])}${cell(m, Bs.metrics[i].value)}${cell(m, Cs.metrics[i].value)}</tr>`).join('') +
      `</tbody></table></div><p class="hint">42 requests analysed in ${ms} ms on this device, rules only, fully offline. Vague-word baseline from the literature: 59% precision at 82% recall (Femmer et al.). These are small team-written sets: indicative, not statistically representative.</p>` +
      `<p class="hint">Set C covers negation (“no login needed”), later/optional items, approximate budgets and dates, Hindi, either-or choices, delegation and chats. It was written together with these rules, so treat it as a regression suite, not a blind test.</p><details><summary>See every test request and any misses</summary><ol class="cases">${A.rows.concat(Bs.rows, Cs.rows).map(r => { const miss = [...r.missedConfirmed.map(x => 'missed confirmed: ' + x), ...r.extraConfirmed.map(x => 'extra confirmed: ' + x), ...r.missedVague.map(x => 'missed vague: “' + x + '”'), ...r.extraVague.map(x => 'extra flag: “' + x + '”')]; return `<li><span class="${miss.length ? 'fail' : 'pass'}">${miss.length ? '✗' : '✓'}</span> ${esc(r.text.length > 140 ? r.text.slice(0, 140) + '…' : r.text)}${miss.length ? `<div class="note">${esc(miss.join(' · '))}</div>` : ''}</li>`; }).join('')}</ol></details>`;
  };
  $('tamper').onclick = () => {
    const text = "Need a logo for my bakery, clean and simple, by next Friday. I'll send the name.";
    const r = B.analyze(text, { messageDate: '2026-12-08' });
    const at = q => { const i = text.indexOf(q); return { quote: q, start: i, end: i + q.length }; };
    const chat = 'Client: Need a logo.\nMe: Budget 10k ok?\nClient: Let me think.';
    const rc = B.analyze(chat, {}), qi = chat.indexOf('Budget 10k');
    const attacks = [
      { why: 'Invented budget (a typical AI guess)', item: { quote: 'budget ₹5,000', start: 0, end: 13 } },
      { why: 'Invented count placed at a real position', item: { quote: '3 concepts', start: 7, end: 17 } },
      { why: 'Paraphrase instead of the client’s words', item: { quote: 'deadline is Friday', start: 46, end: 64 } },
      { why: 'Freelancer’s own words passed off as the client’s', item: { quote: 'Budget 10k', start: qi, end: qi + 10 }, r: rc },
      { why: 'Real quote at its real position', item: at('by next Friday') },
    ];
    const aiTest = B.analyze(text, { messageDate: '2026-12-08' });
    B.mergeAI(aiTest, [{ slot: 'budget', label: 'confirmed', quote: '₹5,000' }, { slot: 'scope', label: 'confirmed', quote: 'three logo concepts' }, { slot: 'revisions', label: 'confirmed', quote: '2 revisions' }]);
    $('tamperOut').innerHTML = `<div class="scroll"><table class="ev"><thead><tr><th>Injected item</th><th>Attack</th><th>Verifier</th></tr></thead><tbody>${attacks.map(a => { const ok = B.verify(a.r || r, a.item); return `<tr><td>“${esc(a.item.quote)}”</td><td>${a.why}</td><td class="${ok ? 'pass' : 'fail'}">${ok ? '✓ accepted (real)' : '✗ blocked'}</td></tr>`; }).join('')}
      <tr><td>3 hallucinated AI items</td><td>A fake AI response sent through the real AI merge path</td><td class="${aiTest.ai.added ? 'pass' : 'fail'}">✗ ${aiTest.ai.blocked} of 3 blocked</td></tr></tbody></table></div>`;
  };
}
