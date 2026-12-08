{
  document.documentElement.classList.add('js');

  const $ = id => document.getElementById(id);
  const B = window.BriefReady;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const MAX_CHARS = 20000;
  const MAX_SESSIONS = 40;
  const log = (level, msg, extra) => { try { console[level === 'error' ? 'error' : 'info'](`[BriefReady] ${msg}`, extra || ''); } catch {} };
  const toast = msg => {
    document.querySelectorAll('.toast').forEach(el => el.remove());
    const t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  };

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

  // ---- Hero Ambient Horizon Light Canvas & Generated Grain (Ribbon theme) ----
  (function initHeroAtmosphere() {
    try {
      const grainCanvas = document.createElement('canvas');
      grainCanvas.width = 160;
      grainCanvas.height = 160;
      const gctx = grainCanvas.getContext('2d');
      if (gctx) {
        const img = gctx.createImageData(160, 160);
        for (let i = 0; i < img.data.length; i += 4) {
          const v = 110 + ((i * 2654435761) & 63) - 32;
          img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 36;
        }
        gctx.putImageData(img, 0, 0);
        document.documentElement.style.setProperty('--grain', `url(${grainCanvas.toDataURL('image/png')})`);
      }
    } catch {}

    const canvas = $('heroLightCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, active = true, t = 0;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(r.width * dpr));
      canvas.height = Math.max(1, Math.floor(r.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const draw = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);
      const isLight = document.documentElement.dataset.mode === 'light';
      const horizonY = h * 0.84;

      // Subtle light streaks descending toward the horizon
      for (let i = 0; i < 18; i++) {
        const x = ((i + 0.5) / 18) * w + Math.sin(t * 0.22 + i) * 14;
        const len = h * (0.28 + (i % 3) * 0.14);
        const y0 = horizonY - len;
        const g = ctx.createLinearGradient(x, y0, x + 28, horizonY);
        g.addColorStop(0, isLight ? 'rgba(32, 108, 118, 0)' : 'rgba(229, 184, 105, 0)');
        g.addColorStop(0.65, isLight ? 'rgba(32, 108, 118, 0.08)' : 'rgba(229, 184, 105, 0.08)');
        g.addColorStop(1, isLight ? 'rgba(32, 108, 118, 0.02)' : 'rgba(229, 184, 105, 0.02)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x + 28, horizonY);
        ctx.stroke();
      }

      // Low horizon line & distant signal points
      ctx.strokeStyle = isLight ? 'rgba(32, 108, 118, 0.16)' : 'rgba(229, 184, 105, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(w, horizonY);
      ctx.stroke();

      for (let i = 0; i < 12; i++) {
        const px = w * 0.52 + (i - 5.5) * 26;
        const pulse = 0.35 + 0.45 * Math.abs(Math.sin(t * 0.5 + i * 0.7));
        ctx.fillStyle = isLight ? `rgba(32, 108, 118, ${pulse * 0.55})` : `rgba(229, 184, 105, ${pulse * 0.7})`;
        ctx.fillRect(px, horizonY - 1, 3, 2);
      }

      if (!reduced && active) {
        t += 0.014;
        raf = requestAnimationFrame(draw);
      }
    };
    draw();

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        active = entries[0] && entries[0].isIntersecting;
        if (active && !reduced && !raf) raf = requestAnimationFrame(draw);
        if (!active && raf) { cancelAnimationFrame(raf); raf = 0; }
      }).observe(canvas);
    }
  })();

  // ---- Hero Live Verification Showcase Switcher ----
  const SHOWCASE_DATA = [
    {
      exIdx: 5,
      text: EX[5],
      badge: '100% verbatim',
      meta: 'Only client lines verified. Paraphrases and freelancer text blocked.',
      lines: [
        { speaker: 'Rohit Sharma', html: 'Hey, I need a <mark class="confirmed">website for my restaurant</mark>, something <mark class="unclear">modern</mark>' },
        { speaker: 'Aman (freelancer)', ignored: true, html: 'Sure! How many pages, and what budget?' },
        { speaker: 'Rohit Sharma', html: '<mark class="confirmed">4 pages</mark> - <mark class="confirmed">home, menu, gallery, contact</mark>. <mark class="confirmed">Online ordering</mark> bhi chahiye. Budget <mark class="excluded">20k</mark>' },
        { speaker: 'Rohit Sharma', html: 'Actually budget <mark class="confirmed">25k max</mark>. <mark class="unclear">kal tak</mark> ho jayega?' }
      ],
      offsets: ['[34..58] confirmed', '[162..169] 25k max', '[171..178] unclear'],
      roadmap: [
        { tag: '01 Clarify', text: 'Confirm “modern” references and “kal tak” target date' },
        { tag: '02 Build', text: '4-page restaurant website with online ordering within ₹25k max' },
        { tag: '03 Export', text: 'project-brief.md, clarifying-questions.txt, client-report.html' }
      ],
      files: ['project-brief.md', 'roadmap', 'client-report.html']
    },
    {
      exIdx: null,
      text: "Need a simple website for my bakery. No login needed and we don't want online payments. Maybe later we can add a mobile app. Just a contact form.",
      badge: 'negations guarded',
      meta: 'Excluded items never enter Confirmed scope; optional future features stay separated.',
      lines: [
        { speaker: 'Client request', html: 'Need a <mark class="unclear">simple</mark> <mark class="confirmed">website for my bakery</mark>.' },
        { speaker: 'Exclusions', html: '<mark class="excluded">No login needed</mark> and we <mark class="excluded">don\'t want online payments</mark>.' },
        { speaker: 'Future / Confirmed', html: '<mark class="unclear">Maybe later we can add a mobile app</mark>. Just a <mark class="confirmed">contact form</mark>.' }
      ],
      offsets: ['[14..32] website', '[38..53] excluded', '[122..134] contact form'],
      roadmap: [
        { tag: '01 Clarify', text: 'Ask for bakery domain, copy/photos, budget, and launch date' },
        { tag: '02 Build', text: 'Bakery website with contact form (login & payments excluded)' },
        { tag: '03 Later', text: 'Park “mobile app” in optional future phase' }
      ],
      files: ['project-brief.md', 'brief-analysis.json', 'roadmap']
    },
    {
      exIdx: 7,
      text: EX[7],
      badge: 'Devanagari rules',
      meta: 'Offline Devanagari rules capture exact Hindi offsets and generate Hinglish questions.',
      lines: [
        { speaker: 'Client (हिंदी)', html: 'नमस्ते, मुझे अपनी <mark class="confirmed">कपड़ों की दुकान</mark> के लिए एक <mark class="confirmed">वेबसाइट</mark> चाहिए।' },
        { speaker: 'Subjective', html: 'डिज़ाइन <mark class="unclear">अच्छा और आधुनिक</mark> होना चाहिए। <mark class="unclear">जल्दी</mark> चाहिए।' },
        { speaker: 'Budget', html: 'बजट <mark class="confirmed">20 हज़ार</mark> है।' }
      ],
      offsets: ['[42..49] वेबसाइट', '[58..73] अच्छा और आधुनिक', '[96..103] 20 हज़ार'],
      roadmap: [
        { tag: '01 Clarify', text: 'Ask for style examples (“अच्छा और आधुनिक”) and target date (“जल्दी”)' },
        { tag: '02 Build', text: 'Clothing store website scoped around ₹20,000 budget' },
        { tag: '03 Export', text: 'Switch clarifying questions to Hinglish or English in 1 click' }
      ],
      files: ['clarifying-questions.txt', 'project-brief.md', 'client-report.html']
    }
  ];

  let activeShowcaseIdx = 0;
  const renderShowcase = idx => {
    activeShowcaseIdx = idx;
    const d = SHOWCASE_DATA[idx] || SHOWCASE_DATA[0];
    document.querySelectorAll('[data-showcase]').forEach((b, i) => {
      const on = i === idx;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    if ($('showcaseStatus')) $('showcaseStatus').textContent = d.badge;
    if ($('showcaseMeta')) $('showcaseMeta').textContent = d.meta;
    if ($('showcaseStream')) {
      $('showcaseStream').innerHTML = d.lines.map(l =>
        `<p class="showcase__line${l.ignored ? ' showcase__line--ignored' : ''}"><span class="showcase__speaker">${esc(l.speaker)}</span> ${l.html}</p>`
      ).join('');
    }
    if ($('showcaseOffsets')) $('showcaseOffsets').innerHTML = d.offsets.map(o => `<span>${esc(o)}</span>`).join('');
    if ($('showcaseRoadmap')) $('showcaseRoadmap').innerHTML = d.roadmap.map(r => `<li><strong>${esc(r.tag)}</strong><span>${esc(r.text)}</span></li>`).join('');
    if ($('showcaseFiles')) $('showcaseFiles').innerHTML = d.files.map(f => `<span>${esc(f)}</span>`).join('');
    if ($('showcaseOpenBtn')) $('showcaseOpenBtn').dataset.loadShowcase = String(idx);
  };
  document.querySelectorAll('[data-showcase]').forEach(btn => {
    btn.onclick = () => renderShowcase(+btn.dataset.showcase);
  });

  let result = null, state = {}, dirty = false, lang = 'en', aiAvailable = null, aiUsed = null, activeSessionId = null;
  let chatTurns = []; // [{ role: 'user', text, date }]

  // ---- Theme mode (Ribbon two-in-the-morning default + dawn light mode) ----
  const applyMode = mode => {
    const isLight = mode === 'light';
    if (isLight) document.documentElement.dataset.mode = 'light';
    else delete document.documentElement.dataset.mode;
    const btn = $('modeToggle');
    if (btn) {
      btn.textContent = isLight ? 'night mode' : 'light mode';
      btn.setAttribute('aria-pressed', String(isLight));
    }
    store.set('br-mode', isLight ? 'light' : 'dark');
  };
  applyMode(store.get('br-mode', 'dark'));
  $('modeToggle').onclick = () => applyMode(document.documentElement.dataset.mode === 'light' ? 'dark' : 'light');

  // ---- Date & AI toggle initialization ----
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  $('msgDate').value = todayStr;
  $('aiToggle').checked = store.get('br-ai', false);

  const dict = () => store.get('br-dict', []);
  const showDict = () => {
    const d = dict();
    $('dictInfo').textContent = d.length ? `Your learned dictionary (${d.length}): ${d.map(x => x.term).join(', ')}` : 'No custom client terms learned yet.';
    $('clearDictBtn').hidden = !d.length;
  };
  showDict();
  $('clearDictBtn').onclick = () => {
    store.set('br-dict', []);
    showDict();
    toast('Cleared learned dictionary');
  };

  const updateCharCount = () => {
    const len = $('req').value.length;
    $('charCount').textContent = `${len.toLocaleString()} / ${MAX_CHARS.toLocaleString()} chars`;
  };
  updateCharCount();
  $('req').addEventListener('input', updateCharCount);

  fetch('api/analyze', { method: 'GET' }).then(r => r.ok ? r.json() : { enabled: false }).catch(() => ({ enabled: false })).then(j => {
    aiAvailable = !!j.enabled;
    $('aiNote').textContent = aiAvailable
      ? 'AI fallback is ready. When rules are unsure, AI proposals still pass the verbatim quote verifier.'
      : 'Offline rule engine active. Deploy with an OpenRouter, Gemini, Groq, or Ollama key to enable AI fallback.';
    if (!aiAvailable) { $('aiToggle').checked = false; $('aiToggle').disabled = true; }
    if (result) render(false);
  });
  $('aiToggle').onchange = () => store.set('br-ai', $('aiToggle').checked);

  // ---- Mobile studio pane switcher (chat vs artifacts) ----
  const setMobilePane = pane => {
    if ($('studioShell')) $('studioShell').dataset.mobilePane = pane;
    document.querySelectorAll('[data-mobile-pane]').forEach(b => b.classList.toggle('on', b.dataset.mobilePane === pane));
  };
  document.querySelectorAll('[data-mobile-pane]').forEach(b => {
    b.onclick = () => setMobilePane(b.dataset.mobilePane);
  });

  // ---- Hash & Local Session History ----
  const hash = s => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36) + s.length;
  };

  const getSessions = () => store.get('br-sessions', []);
  const saveSessions = list => {
    store.set('br-sessions', list.slice(0, MAX_SESSIONS));
    renderSessionList();
  };

  const sessionTitleFor = (res, rawText) => {
    const d = res.items.find(i => i.slot === 'deliverable' && B.labelOf(i, state) === 'confirmed');
    if (d && (d.value || d.quote)) return (d.value || d.quote).slice(0, 48);
    const firstLine = rawText.trim().split('\n').find(Boolean) || 'Untitled brief';
    return firstLine.slice(0, 48);
  };

  const upsertSession = (res, rawText) => {
    const msgDate = $('msgDate').value || res.messageDate || '';
    const id = activeSessionId || hash(rawText + '|' + msgDate);
    activeSessionId = id;
    const list = getSessions().filter(s => s.id !== id);
    list.unshift({
      id,
      title: sessionTitleFor(res, rawText),
      text: rawText,
      turns: chatTurns.slice(),
      messageDate: msgDate,
      kind: res.kind,
      score: B.completeness(res, state),
      state: { ...state },
      updatedAt: new Date().toISOString()
    });
    saveSessions(list);
  };

  const renderSessionList = () => {
    const all = getSessions();
    $('sessionCount').textContent = String(all.length);
    const q = ($('sessionFilter').value || '').trim().toLowerCase();
    const list = q ? all.filter(s => s.title.toLowerCase().includes(q) || s.text.toLowerCase().includes(q) || s.kind.toLowerCase().includes(q)) : all;
    if (!list.length) {
      $('sessionList').innerHTML = `<li class="drawer__empty">${all.length ? 'No matching sessions.' : 'No saved briefs yet. Analyze a request to save it here.'}</li>`;
      return;
    }
    $('sessionList').innerHTML = list.map(s => {
      const active = s.id === activeSessionId ? ' is-active' : '';
      return `<li class="drawer__item${active}">
        <button type="button" class="drawer__select" data-load-session="${esc(s.id)}">
          <span class="drawer__item-title">${esc(s.title)}</span>
          <span class="drawer__item-meta">${esc(s.kind)} / ${s.score}% / ${esc((s.updatedAt || '').slice(0, 10))}</span>
        </button>
        <button type="button" class="drawer__del" data-del-session="${esc(s.id)}" aria-label="Delete session ${esc(s.title)}">×</button>
      </li>`;
    }).join('');
  };
  renderSessionList();

  // ---- Responsive Sessions Sidebar / Mobile Drawer ----
  const isMobileDrawer = () => window.matchMedia('(max-width: 64rem)').matches;
  let lastFocusBeforeDrawer = null;
  const setDrawerOpen = open => {
    const drawer = $('sessionDrawer');
    if (!isMobileDrawer()) {
      drawer.classList.remove('is-open');
      drawer.removeAttribute('aria-hidden');
      $('drawerBackdrop').hidden = true;
      $('sessionsBtn').setAttribute('aria-expanded', 'false');
      if (open) {
        $('app').scrollIntoView({ behavior: 'smooth', block: 'start' });
        $('sessionFilter').focus();
      }
      return;
    }
    const wasOpen = drawer.classList.contains('is-open');
    if (open && !wasOpen) lastFocusBeforeDrawer = document.activeElement;
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    $('drawerBackdrop').hidden = !open;
    $('sessionsBtn').setAttribute('aria-expanded', String(open));
    if (open) {
      $('sessionFilter').focus();
    } else if (wasOpen && lastFocusBeforeDrawer && document.contains(lastFocusBeforeDrawer)) {
      lastFocusBeforeDrawer.focus();
      lastFocusBeforeDrawer = null;
    }
  };
  $('sessionsBtn').onclick = () => setDrawerOpen(!$('sessionDrawer').classList.contains('is-open'));
  $('composerHistBtn').onclick = () => setDrawerOpen(true);
  $('closeDrawerBtn').onclick = () => setDrawerOpen(false);
  $('drawerBackdrop').onclick = () => setDrawerOpen(false);
  document.addEventListener('keydown', e => {
    const drawer = $('sessionDrawer');
    if (!drawer.classList.contains('is-open')) return;
    if (e.key === 'Escape') { setDrawerOpen(false); return; }
    if (e.key === 'Tab') {
      const focusables = Array.from(drawer.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter(el => el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  $('sessionFilter').addEventListener('input', renderSessionList);

  const startNewBrief = () => {
    setDrawerOpen(false);
    result = null; state = {}; dirty = false; aiUsed = null; activeSessionId = null; chatTurns = [];
    $('req').value = '';
    $('out').hidden = true;
    $('artifactsEmpty').hidden = false;
    $('chatWelcome').hidden = false;
    $('chatTurns').hidden = true;
    $('chatTurns').innerHTML = '';
    $('chatEvidenceCard').hidden = true;
    setMobilePane('chat');
    updateCharCount();
    renderSessionList();
    $('app').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('req').focus();
  };
  $('newSessionBtn').onclick = startNewBrief;
  $('drawerNewBtn').onclick = startNewBrief;

  // ---- Examples, Showcase, Tour, & File Upload / Drop ----
  const loadIntoFreshSession = text => {
    chatTurns = [];
    activeSessionId = null;
    $('req').value = text;
    updateCharCount();
    setDrawerOpen(false);
    setMobilePane('chat');
    run(null, { fresh: true, scrollToStudio: true });
  };

  document.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => loadIntoFreshSession(EX[+b.dataset.ex]));
  if ($('heroDemoBtn')) $('heroDemoBtn').onclick = () => loadIntoFreshSession(EX[5]);
  if ($('showcaseOpenBtn')) $('showcaseOpenBtn').onclick = () => {
    const d = SHOWCASE_DATA[activeShowcaseIdx] || SHOWCASE_DATA[0];
    loadIntoFreshSession(d.text);
  };
  document.querySelectorAll('[data-load-tour]').forEach(b => b.onclick = () => {
    const pre = b.closest('.tour-raw') && b.closest('.tour-raw').querySelector('pre');
    loadIntoFreshSession(pre ? pre.textContent.trim() : (EX[+b.dataset.loadTour] || ''));
  });
  document.querySelectorAll('[data-load-ex]').forEach(b => b.onclick = () => loadIntoFreshSession(EX[+b.dataset.loadEx]));

  const handleFile = file => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast('File is over 2 MB — please export chat without media.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      if (raw.includes('\u0000')) { toast('Please upload a plain-text .txt or WhatsApp chat export.'); return; }
      let text = raw.replace(/\r\n?/g, '\n');
      if (!text.trim()) { toast('That file has no readable text.'); return; }
      if (text.length > MAX_CHARS) {
        text = text.slice(-MAX_CHARS);
        toast(`Loaded the latest ${MAX_CHARS.toLocaleString()} characters from ${file.name}.`);
      } else {
        toast(`Loaded ${file.name}`);
      }
      loadIntoFreshSession(text);
    };
    reader.onerror = () => toast('Could not read that file.');
    reader.readAsText(file);
  };
  $('fileInput').addEventListener('change', e => { handleFile(e.target.files[0]); e.target.value = ''; });
  $('drawerFileInput').addEventListener('change', e => { handleFile(e.target.files[0]); e.target.value = ''; });

  const dz = $('dropZone');
  ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('is-drag'); }));
  ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('is-drag'); }));
  dz.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); });

  $('go').onclick = () => run();
  $('req').addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') run(); });

  // ---- Core Analysis Runner (supports multi-turn chat follow-ups) ----
  function run(savedState = null, opts = {}) {
    const input = $('req').value.replace(/\r\n?/g, '\n');
    if (!input.trim()) { toast('Paste a client message or follow-up update first'); $('req').focus(); return; }

    let fullText = input;
    if (opts.fresh || !chatTurns.length) {
      chatTurns = [{ text: input, date: $('msgDate').value || '' }];
    } else if (chatTurns[chatTurns.length - 1].text !== input) {
      const candidate = chatTurns.map(x => x.text).join('\n') + '\n' + input;
      if (candidate.length > MAX_CHARS) {
        toast(`Combined thread exceeds ${MAX_CHARS.toLocaleString()} characters — start a new brief for a separate request.`);
        return;
      }
      chatTurns.push({ text: input, date: $('msgDate').value || '' });
      fullText = candidate;
    } else {
      fullText = chatTurns.map(x => x.text).join('\n');
    }

    if (fullText.length > MAX_CHARS) { toast(`That’s ${fullText.length.toLocaleString()} characters — please paste under ${MAX_CHARS.toLocaleString()} (the relevant part of the chat).`); return; }

    try { result = B.analyze(fullText, { messageDate: $('msgDate').value || undefined, extraVague: dict() }); }
    catch (e) { log('error', 'analyze failed', e); toast('Something went wrong reading this text.'); return; }

    state = savedState ? { ...savedState } : {};
    dirty = false;
    aiUsed = null;
    const cached = store.get('br-cache:' + hash(fullText), null);
    if (cached) { B.mergeAI(result, cached.items); aiUsed = { source: 'cache', provider: cached.provider, ...result.ai }; }

    $('chatWelcome').hidden = true;
    $('chatTurns').hidden = false;
    $('chatEvidenceCard').hidden = false;
    $('artifactsEmpty').hidden = true;
    $('out').hidden = false;

    // Clear composer dock after sending a follow-up or fresh chat so it feels like a live chat dock
    $('req').value = '';
    updateCharCount();

    render(true);
    upsertSession(result, fullText);
    if (opts.scrollToStudio) $('app').scrollIntoView({ behavior: 'smooth', block: 'start' });
    const stream = $('chatStream');
    if (stream) stream.scrollTop = stream.scrollHeight;
    if (!cached && aiAvailable && $('aiToggle').checked && B.confidence(result).low) askAI();
  }

  async function askAI() {
    if (!result || !aiAvailable) return;
    const t = result.text;
    $('aiBtn').disabled = true;
    $('aiBtn').setAttribute('aria-busy', 'true');
    $('aiBtn').textContent = 'Asking AI…';
    try {
      const known = result.items.map(i => ({ slot: i.slot, label: i.label, quote: i.quote }));
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 30000);
      const r = await fetch('api/analyze', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: t, known }),
        signal: ctl.signal
      }).finally(() => clearTimeout(timer));
      const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
      if (!r.ok) throw new Error(j.error || r.status);
      if (result.text !== t) return;
      store.set('br-cache:' + hash(t), { provider: j.provider, items: j.items });
      B.mergeAI(result, j.items);
      aiUsed = { source: 'live', provider: j.provider, ...result.ai };
      toast(`AI proposed ${j.items.length}: ${result.ai.added} added, ${result.ai.blocked} blocked by verifier`);
      render(true);
      upsertSession(result, t);
    } catch (e) {
      log('error', 'AI fallback failed', e);
      toast(e.name === 'AbortError' ? 'AI took too long — rules result kept.' : 'AI fallback failed — rules result kept.');
    } finally {
      $('aiBtn').disabled = false;
      $('aiBtn').removeAttribute('aria-busy');
      $('aiBtn').textContent = 'deep check with AI';
    }
  }
  $('aiBtn').onclick = askAI;

  const lab = it => B.labelOf(it, state);

  function renderRoadmap(C, U, M, X) {
    const el = $('roadmapList');
    if (!el) return;
    const phase1Items = [
      ...U.map(it => `Clarify “${it.quote}” (${B.SLOT_NAME[it.slot]})`),
      ...M.slice(0, 5).map(m => `Confirm missing ${B.SLOT_NAME[m.slot]}`)
    ];
    const phase2Items = C.map(it => `${B.SLOT_NAME[it.slot]}: ${it.value || it.quote}`);
    const phase3Items = [
      ...X.map(it => `Exclude from build: ${it.value || it.quote}`),
      'Send clarifying questions & lock verified brief before starting'
    ];
    el.innerHTML = [
      `<div class="roadmap-phase ${phase1Items.length ? 'roadmap-phase--warn' : 'roadmap-phase--ok'}">
        <span class="roadmap-phase__tag">Phase 01 · Align &amp; clarify</span>
        <div class="roadmap-phase__title">${phase1Items.length ? `${phase1Items.length} open point${phase1Items.length > 1 ? 's' : ''} before build` : 'All decision slots locked'}</div>
        <ul class="roadmap-phase__items">${(phase1Items.length ? phase1Items : ['No blockers remaining — ready to quote and build']).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>`,
      `<div class="roadmap-phase roadmap-phase--ok">
        <span class="roadmap-phase__tag">Phase 02 · Verified scope</span>
        <div class="roadmap-phase__title">${C.length} confirmed item${C.length === 1 ? '' : 's'}</div>
        <ul class="roadmap-phase__items">${(phase2Items.length ? phase2Items : ['No confirmed deliverables yet']).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>`,
      `<div class="roadmap-phase">
        <span class="roadmap-phase__tag">Phase 03 · Guardrails &amp; handoff</span>
        <div class="roadmap-phase__title">Scope boundaries &amp; export</div>
        <ul class="roadmap-phase__items">${phase3Items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>`
    ].join('');
  }

  function renderChatTurns(C, U, M, score) {
    const turnsEl = $('chatTurns');
    if (!turnsEl) return;
    turnsEl.innerHTML = chatTurns.map((turn, idx) => `
      <div class="chat-msg chat-msg--user">
        <div class="chat-msg__meta">Turn ${idx + 1}${turn.date ? ` · ${esc(turn.date)}` : ''}</div>
        <div class="chat-bubble">${esc(turn.text)}</div>
      </div>
    `).join('') + `
      <div class="chat-msg chat-msg--assistant">
        <div class="chat-msg__meta">BriefReady · ${esc(result.kind)} · ${score}% complete</div>
        <div class="chat-bubble">Extracted <strong>${C.length} confirmed</strong>, <strong>${U.length} unclear</strong>, and <strong>${M.length} missing</strong> decision slots. Every quote below is matched verbatim against client lines; send a client reply below to update this brief and roadmap.</div>
      </div>
    `;
  }

  function render(regen) {
    const items = result.items.filter(it => lab(it) !== 'dismissed');
    const C = items.filter(it => lab(it) === 'confirmed'), U = items.filter(it => lab(it) === 'unclear');
    const S = items.filter(it => lab(it) === 'superseded'), Rs = items.filter(it => lab(it) === 'resolved'), X = items.filter(it => lab(it) === 'excluded');
    const M = result.missing.filter(m => state[m.id] !== 'dismissed' && !C.some(c => c.slot === m.slot));
    const score = B.completeness(result, state);
    $('ringN').textContent = score + '%';
    $('ringFg').style.strokeDasharray = `${score} 100`;
    $('ring').className = 'ring ' + (score >= 75 ? 'hi' : score >= 40 ? 'mid' : 'lo');
    const ver = result.items.filter(i => i.verified).length;
    $('stats').innerHTML = `<b>${C.length}</b> confirmed, <b>${U.length}</b> unclear, <b>${M.length}</b> missing <span class="ok">(✓ ${ver}/${result.items.length} quotes verified)</span>${result.dropped ? ` <span class="warn">(${result.dropped} unverifiable blocked)</span>` : ''} — job type: <b>${esc(result.kind)}</b>`;

    const conf = B.confidence(result);
    const chips = [`<span class="chip on">Rules: ${result.items.filter(i => !i.ai).length} items</span>`];
    if (aiUsed) chips.push(`<span class="chip on ai">${aiUsed.source === 'cache' ? 'Cache hit' : 'AI: ' + esc(aiUsed.provider)} (+${aiUsed.added} verified${aiUsed.blocked ? `, ${aiUsed.blocked} blocked` : ''})</span>`);
    else if (conf.low) chips.push(`<span class="chip">Rules unsure: ${esc(conf.reasons.join('; '))}</span>`);
    else chips.push('<span class="chip">Rules confident (no AI needed)</span>');
    $('engine').innerHTML = chips.join('');
    $('aiBtn').hidden = !aiAvailable || !!aiUsed;

    const th = result.thread;
    $('thread').innerHTML = th.isThread ? `Chat detected: client <b>${esc(th.client || 'Client')}</b> (${th.messages} client message${th.messages > 1 ? 's' : ''}). Only client lines count as evidence${result.messageDate ? `; dates resolved from ${esc(result.messageDate)}` : ''}.` : '';

    renderChatTurns(C, U, M, score);
    renderRoadmap(C, U, M, X);

    const t = result.text; let html = '', pos = 0;
    for (const it of items.slice().sort((a, b) => a.start - b.start || b.end - a.end)) {
      if (it.start < pos) continue;
      html += esc(t.slice(pos, it.start)) + `<mark class="${lab(it)}" data-id="${it.id}" title="${esc(lab(it) + ' — ' + B.SLOT_NAME[it.slot])}">${esc(t.slice(it.start, it.end))}</mark>`;
      pos = it.end;
    }
    $('highlight').innerHTML = html + esc(t.slice(pos));

    const card = (it, acts) => `<div class="item ${lab(it)}" data-id="${it.id}"><div class="slot">${B.SLOT_NAME[it.slot]}${it.ai ? ' · AI verified' : ''}</div>
      ${lab(it) === 'excluded' ? `<div class="val"><span class="warn">Not needed:</span> ${esc(it.value || it.quote)}</div>` : it.value && lab(it) !== 'unclear' ? `<div class="val">${esc(it.value)}</div>` : ''}
      <div class="qt">“${esc(it.quote)}” <span class="vbadge" title="Found verbatim at character ${it.start}">✓ @${it.start}</span></div>
      ${it.note ? `<div class="why">${esc(it.note)}</div>` : ''}${acts ? `<div class="acts">${acts}</div>` : ''}</div>`;
    const learnBtn = it => it.ai && !dict().some(d => d.term.toLowerCase() === it.quote.toLowerCase()) && it.quote.length <= 30 ? `<button type="button" data-learn="${it.id}">Learn word</button>` : '';

    $('colC').innerHTML = (C.map(it => card(it, `<button type="button" data-act="unclear" data-id="${it.id}">Mark unclear</button><button type="button" data-act="dismissed" data-id="${it.id}">Remove</button>`)).join('') || '<p class="empty">Nothing confirmed yet.</p>')
      + X.map(it => card(it, `<button type="button" data-act="confirmed" data-id="${it.id}">Actually needed</button>`)).join('')
      + S.map(it => card(it, '')).join('');
    $('colU').innerHTML = (U.map(it => card(it, `<button type="button" data-act="confirmed" data-id="${it.id}">Accept</button><button type="button" data-act="dismissed" data-id="${it.id}">False alarm</button>${learnBtn(it)}`)).join('') || '<p class="empty">No vague wording found.</p>')
      + Rs.map(it => card(it, '')).join('');
    $('colM').innerHTML = M.map(m => `<div class="item missing"><div class="slot">${B.SLOT_NAME[m.slot]}</div><div class="why">Not addressed in the request.</div><div class="acts"><button type="button" data-act="dismissed" data-id="${m.id}">Not needed</button></div></div>`).join('') || '<p class="empty">All decision slots covered.</p>';

    $('nC').textContent = C.length; $('nU').textContent = U.length; $('nM').textContent = M.length;

    if (regen || !dirty) {
      $('questions').value = qText();
      $('brief').value = B.brief(result, state);
      dirty = false;
      $('regen').hidden = true;
    } else $('regen').hidden = false;
    $('waQ').href = 'https://wa.me/?text=' + encodeURIComponent($('questions').value);
  }

  function qText() {
    const qs = B.questions(result, state, lang);
    if (!qs.length) return lang === 'hi' ? 'Thanks! Mere paas start karne ke liye sab details hain.' : 'Thanks! I have everything I need to get started.';
    const intro = lang === 'hi' ? 'Details ke liye thanks! Shuru karne se pehle kuch quick sawaal, taaki kaam ekdum sahi bane:' : 'Thanks for the details! Before I start, a few quick questions so I get it right:';
    return intro + '\n\n' + qs.map((q, i) => `${i + 1}. ${q}`).join('\n');
  }

  // ---- Delegated Clicks & Hover Linking ----
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b) {
      state[b.dataset.id] = b.dataset.act;
      render(false);
      if (result) upsertSession(result, result.text);
      return;
    }
    const l = e.target.closest('[data-learn]');
    if (l) {
      const it = result.items.find(i => i.id === l.dataset.learn);
      if (!it) return;
      const d = dict();
      d.push({ term: it.quote, cat: it.cat && it.cat !== 'other' ? it.cat : 'quality', slot: it.slot });
      store.set('br-dict', d.slice(-200));
      showDict();
      toast(`Learned “${it.quote}” — offline rules will catch it next time`);
      render(false);
      return;
    }
    const ls = e.target.closest('[data-load-session]');
    if (ls) {
      const found = getSessions().find(s => s.id === ls.dataset.loadSession);
      if (!found) return;
      activeSessionId = found.id;
      chatTurns = Array.isArray(found.turns) && found.turns.length ? found.turns.slice() : [{ text: found.text, date: found.messageDate || '' }];
      $('req').value = found.text;
      $('msgDate').value = found.messageDate || '';
      updateCharCount();
      setDrawerOpen(false);
      run(found.state || {}, { fresh: false });
      return;
    }
    const ds = e.target.closest('[data-del-session]');
    if (ds) {
      const id = ds.dataset.delSession;
      if (activeSessionId === id) activeSessionId = null;
      saveSessions(getSessions().filter(s => s.id !== id));
      return;
    }
  });

  document.addEventListener('mouseover', e => {
    document.querySelectorAll('.hot').forEach(x => x.classList.remove('hot'));
    const el = e.target.closest('mark[data-id], .item[data-id]');
    if (el) document.querySelectorAll(`mark[data-id="${el.dataset.id}"], .item[data-id="${el.dataset.id}"]`).forEach(x => x.classList.add('hot'));
  });

  window.addEventListener('error', e => log('error', 'uncaught', e.error || e.message));
  window.addEventListener('unhandledrejection', e => log('error', 'unhandled promise', e.reason));

  ['questions', 'brief'].forEach(id => $(id).addEventListener('input', () => {
    dirty = true;
    $('regen').hidden = false;
    $('waQ').href = 'https://wa.me/?text=' + encodeURIComponent($('questions').value);
  }));
  $('regen').onclick = () => render(true);

  const setLang = l => {
    lang = l;
    $('lEn').classList.toggle('on', l === 'en');
    $('lHi').classList.toggle('on', l === 'hi');
    if (result) {
      $('questions').value = qText();
      $('waQ').href = 'https://wa.me/?text=' + encodeURIComponent($('questions').value);
    }
  };
  $('lEn').onclick = () => setLang('en');
  $('lHi').onclick = () => setLang('hi');

  // ---- Workspace View Tabs & Tour Switcher Tabs ----
  document.querySelectorAll('[data-view-tab]').forEach(btn => {
    btn.onclick = () => {
      const v = btn.dataset.viewTab;
      $('workspacePanes').dataset.view = v;
      document.querySelectorAll('[data-view-tab]').forEach(b => {
        const on = b === btn;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', String(on));
      });
    };
  });

  const tourTabs = Array.from(document.querySelectorAll('[data-tour-tab]'));
  const activateTourTab = idx => {
    tourTabs.forEach((t, i) => {
      const on = i === idx;
      t.classList.toggle('on', on);
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = $('tourPanel' + i);
      if (panel) panel.hidden = !on;
    });
  };
  tourTabs.forEach((btn, idx) => {
    btn.onclick = () => activateTourTab(idx);
    btn.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { const n = (idx + 1) % tourTabs.length; activateTourTab(n); tourTabs[n].focus(); }
      if (e.key === 'ArrowLeft') { const p = (idx - 1 + tourTabs.length) % tourTabs.length; activateTourTab(p); tourTabs[p].focus(); }
    });
  });

  // ---- Copy & Download Result Files (.md, .txt, .json, .html) ----
  const copy = id => navigator.clipboard.writeText($(id).value).then(() => toast('Copied'), () => { $(id).select(); toast('Press Ctrl+C to copy'); });
  $('copyQ').onclick = () => copy('questions');
  $('copyB').onclick = () => copy('brief');

  const downloadFile = (filename, content, mime) => {
    try {
      const url = URL.createObjectURL(new Blob([content], { type: mime }));
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(`Downloaded ${filename}`);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast('Download failed in this browser');
    }
  };

  $('dlB').onclick = () => downloadFile('project-brief.md', $('brief').value, 'text/markdown;charset=utf-8');
  $('dlMdQuick').onclick = () => downloadFile('project-brief.md', $('brief').value, 'text/markdown;charset=utf-8');
  $('dlQ').onclick = () => downloadFile('clarifying-questions.txt', $('questions').value, 'text/plain;charset=utf-8');
  $('dlJ').onclick = () => {
    if (!result) return;
    const payload = {
      generatedAt: new Date().toISOString(),
      jobType: result.kind,
      completeness: B.completeness(result, state),
      messageDate: result.messageDate || null,
      thread: result.thread,
      items: result.items.map(it => ({ slot: it.slot, slotName: B.SLOT_NAME[it.slot], label: B.labelOf(it, state), quote: it.quote, value: it.value || null, start: it.start, end: it.end, verified: !!it.verified, ai: !!it.ai })),
      missing: result.missing.filter(m => state[m.id] !== 'dismissed').map(m => ({ slot: m.slot, slotName: B.SLOT_NAME[m.slot] })),
      questions: B.questions(result, state, lang),
      briefMarkdown: $('brief').value
    };
    downloadFile('brief-analysis.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  };
  $('dlH').onclick = () => {
    if (!result) return;
    const score = B.completeness(result, state);
    const items = result.items.filter(it => lab(it) !== 'dismissed');
    const confirmedSlots = new Set(items.filter(it => lab(it) === 'confirmed').map(it => it.slot));
    const missing = result.missing.filter(m => state[m.id] !== 'dismissed' && !confirmedSlots.has(m.slot));
    const rows = items.map(it => `<tr><td>${esc(B.SLOT_NAME[it.slot])}</td><td>${esc(lab(it))}</td><td>${esc(it.value || '')}</td><td><code>${esc(it.quote)}</code></td></tr>`).join('');
    const missingHtml = missing.length ? `<h2>Missing Decision Slots (${missing.length})</h2><ul>${missing.map(m => `<li>${esc(B.SLOT_NAME[m.slot])}</li>`).join('')}</ul>` : '';
    const doc = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>BriefReady Report</title><style>body{font-family:system-ui,sans-serif;max-width:860px;margin:40px auto;padding:0 20px;line-height:1.55;color:#1b1824}h1,h2{line-height:1.15}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #ddd;vertical-align:top}pre{white-space:pre-wrap;background:#f5f4f8;padding:16px;border-radius:8px;font-family:monospace}</style></head><body><h1>BriefReady Verified Report</h1><p>Job type: <strong>${esc(result.kind)}</strong> | Completeness: <strong>${score}%</strong> | Verbatim quotes: <strong>${items.filter(i => i.verified).length}/${items.length}</strong></p><h2>Verified Project Brief</h2><pre>${esc($('brief').value)}</pre><h2>Clarifying Questions (${lang === 'hi' ? 'Hinglish' : 'English'})</h2><pre>${esc($('questions').value)}</pre><h2>Extracted Evidence</h2><table><thead><tr><th>Slot</th><th>Status</th><th>Value</th><th>Exact Quote</th></tr></thead><tbody>${rows}</tbody></table>${missingHtml}</body></html>`;
    downloadFile('client-report.html', doc, 'text/html;charset=utf-8');
  };

  // ---- Proof: Live Evaluation & Tamper Test ----
  $('runEval').onclick = () => {
    const E = window.BriefEval, t0 = performance.now();
    const A = E.evaluate(B, '2026-12-08', E.CASES), Bs = E.evaluate(B, '2026-12-08', E.HELDOUT), Cs = E.evaluate(B, '2026-12-08', E.SETC);
    const ms = Math.round(performance.now() - t0);
    const pass = (m, v) => (m.lower ? v <= m.target : v >= m.target);
    const cell = (m, v) => v === '—' || v === undefined ? '<td class="num">—</td>' : `<td class="num ${pass(m, v) ? 'pass' : 'fail'}">${v}${m.unit}</td>`;
    $('evalOut').innerHTML = `<div class="scroll"><table class="ev"><thead><tr><th>Metric</th><th class="num">Target</th><th class="num">Set A (20)</th><th class="num">Set B blind</th><th class="num">Set B now</th><th class="num">Set C (12)</th></tr></thead><tbody>` +
      A.metrics.map((m, i) => `<tr><td>${m.name}</td><td class="num">${m.lower ? '≤' : '≥'} ${m.target}${m.unit}</td>${cell(m, m.value)}${cell(m, E.FROZEN_B[m.name])}${cell(m, Bs.metrics[i].value)}${cell(m, Cs.metrics[i].value)}</tr>`).join('') +
      `</tbody></table></div><p class="hint">42 requests analysed in ${ms} ms on this device, rules only, fully offline. Vague-word baseline from the literature: 59% precision at 82% recall (Femmer et al.).</p>` +
      `<details><summary>See every test request and any misses</summary><ol class="cases">${A.rows.concat(Bs.rows, Cs.rows).map(r => { const miss = [...r.missedConfirmed.map(x => 'missed confirmed: ' + x), ...r.extraConfirmed.map(x => 'extra confirmed: ' + x), ...r.missedVague.map(x => 'missed vague: “' + x + '”'), ...r.extraVague.map(x => 'extra flag: “' + x + '”')]; return `<li><span class="${miss.length ? 'fail' : 'pass'}">${miss.length ? '✗' : '✓'}</span> ${esc(r.text.length > 140 ? r.text.slice(0, 140) + '…' : r.text)}${miss.length ? `<div class="note">${esc(miss.join(' | '))}</div>` : ''}</li>`; }).join('')}</ol></details>`;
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
      <tr><td>3 hallucinated AI items</td><td>Fake AI response sent through the real AI merge path</td><td class="${aiTest.ai.added ? 'pass' : 'fail'}">✗ ${aiTest.ai.blocked} of 3 blocked</td></tr></tbody></table></div>`;
  };
}
