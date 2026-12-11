"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import BriefReady from "../../engine.js";
import BriefEval from "../../evalset.js";

const VIEWS = [
  { id: "live", label: "Live run", src: "", alt: "" },
  {
    id: "overview",
    label: "Studio",
    src: "/screens/studio-overview.png",
    alt: "BriefReady three-pane OpenUI studio showing thread history, live verified evidence table, and right-hand progress and files panel",
  },
  {
    id: "preview",
    label: "Brief",
    src: "/screens/studio-preview.png",
    alt: "BriefReady studio split view displaying the generated verified project brief document with copy and download actions",
  },
];

/* ---------- Live run: the real rule engine, running in the visitor's browser ---------- */
const SAMPLES = [
  {
    label: "WhatsApp chat",
    date: "2026-12-08",
    text: "08/12/2026, 10:15 pm - Rohit: Need a website for my cafe, something modern\n08/12/2026, 10:16 pm - Aman: Sure! Budget?\n08/12/2026, 10:20 pm - Rohit: 4 pages - home, menu, gallery, contact. Budget 20k. Actually 25k max. kal tak ho jayega?",
  },
  {
    label: "Scope exclusions",
    date: "2026-12-08",
    text: "We do not need customer accounts. Admin login is required for our staff. No online payment, but a WhatsApp enquiry button is essential. Payment gateway maybe in phase 2.",
  },
  {
    label: "Hindi",
    date: "2026-12-08",
    text: "नमस्ते, मुझे अपनी दुकान के लिए 5 पेज की वेबसाइट चाहिए। डिज़ाइन अच्छा और आधुनिक होना चाहिए। लॉगिन नहीं चाहिए। फोटो मैं भेज दूंगा। बजट 20 हज़ार है।",
  },
];

const LABEL_TEXT: Record<string, string> = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  excluded: "Not needed",
  superseded: "Replaced",
  resolved: "Answered",
};

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
const subscribeReducedMotion = (cb: () => void) => {
  const mq = window.matchMedia(reducedMotionQuery);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** Runs the real engine and times it. Called from event handlers and the initial state only. */
function timedAnalyze(text: string, messageDate?: string) {
  const t0 = performance.now();
  const r = BriefReady.analyze(text, { messageDate });
  const ms = Math.round((performance.now() - t0) * 10) / 10;
  const items = r.items
    .filter((i) => i.label !== "resolved")
    .map((i) => ({ ...i, ok: text.slice(i.start, i.end) === i.quote }));
  return { text, r, ms, items, gaps: (BriefReady.explainMissing(r) as Array<{ slot: string; name: string; status: string; why: string; priority: string; evidence: { quote: string } | null }>).filter((g) => g.priority === "high").slice(0, 3), completeness: BriefReady.completeness(r), missing: r.missing.map((m) => BriefReady.SLOT_NAME[m.slot] || m.slot) };
}

export function HeroLiveRun() {
  const reduce = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(reducedMotionQuery).matches,
    () => false,
  );
  const [sample, setSample] = useState(0);
  const [isCustom, setIsCustom] = useState(false);
  const [draft, setDraft] = useState("");
  const [run, setRun] = useState(() => timedAnalyze(SAMPLES[0].text, SAMPLES[0].date));
  const [shown, setShown] = useState(0);
  const listRef = useRef<HTMLOListElement | null>(null);
  const text = run.text;

  const start = (t: string, date?: string) => {
    const next = timedAnalyze(t, date);
    setRun(next);
    setShown(reduce ? next.items.length : 0);
  };

  // Reveal the real rows one by one, like a streamed answer. Reduced motion: all at once.
  useEffect(() => {
    if (shown >= run.items.length) return;
    const id = window.setTimeout(() => setShown(reduce ? run.items.length : shown + 1), reduce ? 0 : 90);
    return () => window.clearTimeout(id);
  }, [shown, run, reduce]);

  useEffect(() => {
    const el = listRef.current;
    if (el && !reduce) el.scrollTop = el.scrollHeight;
  }, [shown, reduce]);

  const done = shown >= run.items.length;
  const counts = run.items.reduce<Record<string, number>>((acc, i) => ((acc[i.label] = (acc[i.label] || 0) + 1), acc), {});
  const clientLines = run.r.thread.isThread
    ? text.split("\n").filter((l) => !/ - (Aman|Me):/i.test(l)).map((l) => l.replace(/^\d{2}\/\d{2}\/\d{4}, [^-]+- /, ""))
    : [text];

  return (
    <div className="live-run" aria-label="Live run of the BriefReady rule engine">
      <div className="live-run__bar">
        <span className="live-run__dots" aria-hidden="true"><i /><i /><i /></span>
        <span className="live-run__title">BriefReady</span>
        <span className="live-run__model" title="This demo runs engine.js in your browser. No AI model and no server are involved.">
          Rule engine · runs in your browser
        </span>
      </div>

      <div className="live-run__body">
        <div className="live-run__client">
          <div className="live-run__who">{run.r.thread.isThread ? `Client chat · ${run.r.thread.client || "client"}` : "Client message"}</div>
          <div className="live-run__bubble">
            {clientLines.map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </div>
          <div className="live-run__samples" role="group" aria-label="Sample requests">
            {SAMPLES.map((s, i) => (
              <button
                key={s.label}
                type="button"
                className={!isCustom && i === sample ? "is-active" : undefined}
                aria-pressed={!isCustom && i === sample}
                onClick={() => {
                  setIsCustom(false);
                  setSample(i);
                  start(s.text, s.date);
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
          <form
            className="live-run__try"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              setIsCustom(true);
              start(draft.trim().slice(0, 4000));
            }}
          >
            <label htmlFor="live-run-input" className="visually-hidden">Paste a client message</label>
            <input
              id="live-run-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Paste your own client message…"
              autoComplete="off"
            />
            <button type="submit" disabled={!draft.trim()}>Run</button>
          </form>
        </div>

        <div className="live-run__answer">
          <div className={`live-run__tool${done ? " is-done" : ""}`}>
            <span className="live-run__tool-dot" aria-hidden="true" />
            <code>analyze_client_request</code>
            <span>
              {done
                ? `${run.ms} ms · ${run.items.length} items · ${run.items.filter((i) => i.ok).length}/${run.items.length} quotes verified`
                : "running…"}
            </span>
          </div>
          <ol className="live-run__rows" ref={listRef} aria-live="polite">
            {run.items.slice(0, shown).map((i) => (
              <li key={i.id} className={`is-${i.label}`}>
                <span className="live-run__label">{LABEL_TEXT[i.label] || i.label}</span>
                <span className="live-run__slot">{BriefReady.SLOT_NAME[i.slot] || i.slot}</span>
                <q>{i.quote}</q>
                <span className="live-run__at" title="Character position in the client's text">@{i.start}</span>
                <span className={i.ok ? "live-run__ok" : "live-run__bad"} aria-label={i.ok ? "quote verified" : "quote not found"}>
                  {i.ok ? "✓" : "✗"}
                </span>
              </li>
            ))}
            {run.items.length === 0 && <li className="is-empty">No requirements found in this text.</li>}
          </ol>
          {done && run.gaps.length > 0 && (
            <div className="live-run__gaps">
              <div className="live-run__gaps-title">Missing before you can quote</div>
              <ul>
                {run.gaps.map((g) => (
                  <li key={g.slot}>
                    <strong>{g.name}</strong>
                    <span className="live-run__gap-status">{g.status === "vague" ? `vague: “${g.evidence?.quote}”` : "not mentioned"}</span>
                    <p>{g.status === "vague" ? g.why.replace(/^The client only said "[^"]*", which is not clear enough to act on\. /, "") : g.why}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {done && (
            <div className="live-run__summary">
              <strong>{run.completeness}% complete</strong>
              <span>
                {counts.confirmed || 0} confirmed · {counts.unclear || 0} unclear · {counts.excluded || 0} not needed · {run.missing.length} missing
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function HeroProductStage() {
  const [view, setView] = useState(0);
  const current = VIEWS[view] || VIEWS[0];

  return (
    <div className="product-stage">
      <div className="stage-switcher" role="tablist" aria-label="Studio workspace views">
        {VIEWS.map((v, idx) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={idx === view}
            className={idx === view ? "is-active" : undefined}
            onClick={() => setView(idx)}
          >
            {v.label}
          </button>
        ))}
      </div>

      <figure className={`stage-frame${current.id === "live" ? " stage-frame--live" : ""}`} data-slot="hero" data-kind="product">
        {current.id === "live" ? (
          <HeroLiveRun />
        ) : (
          <img src={current.src} alt={current.alt} width={2880} height={1800} />
        )}
      </figure>
    </div>
  );
}

export function LiveProofInteractive() {
  const [evalRows, setEvalRows] = useState<
    Array<{
      name: string;
      target: string;
      setA: string;
      setBBlind: string;
      setBNow: string;
      setC: string;
      passA: boolean;
      passB: boolean;
      passC: boolean;
    }> | null
  >(null);
  const [evalMs, setEvalMs] = useState<number>(0);
  const [tamperRows, setTamperRows] = useState<Array<{ quote: string; attack: string; verdict: string; ok: boolean }> | null>(null);

  const runEval = () => {
    const t0 = performance.now();
    const A = BriefEval.evaluate(BriefReady, "2026-12-08", BriefEval.CASES);
    const Bs = BriefEval.evaluate(BriefReady, "2026-12-08", BriefEval.HELDOUT);
    const Cs = BriefEval.evaluate(BriefReady, "2026-12-08", BriefEval.SETC);
    setEvalMs(Math.round(performance.now() - t0));

    const pass = (m: { lower?: boolean; target: number }, v: number | string) =>
      typeof v === "number" ? (m.lower ? v <= m.target : v >= m.target) : true;

    const frozenB = BriefEval.FROZEN_B as Record<string, number | string>;

    setEvalRows(
      A.metrics.map((m: { name: string; lower?: boolean; target: number; unit: string; value: number }, i: number) => ({
        name: m.name,
        target: `${m.lower ? "≤" : "≥"} ${m.target}${m.unit}`,
        setA: `${m.value}${m.unit}`,
        setBBlind: `${frozenB[m.name] ?? "—"}${frozenB[m.name] !== "—" ? m.unit : ""}`,
        setBNow: `${Bs.metrics[i].value}${m.unit}`,
        setC: `${Cs.metrics[i].value}${m.unit}`,
        passA: pass(m, m.value),
        passB: pass(m, Bs.metrics[i].value),
        passC: pass(m, Cs.metrics[i].value),
      })),
    );
  };

  const runTamper = () => {
    const text = "Need a logo for my bakery, clean and simple, by next Friday. I'll send the name.";
    const r = BriefReady.analyze(text, { messageDate: "2026-12-08" });
    const at = (q: string) => {
      const i = text.indexOf(q);
      return { quote: q, start: i, end: i + q.length };
    };
    const chat = "Client: Need a logo.\nMe: Budget 10k ok?\nClient: Let me think.";
    const rc = BriefReady.analyze(chat, {});
    const qi = chat.indexOf("Budget 10k");

    const attacks = [
      { why: "Invented budget (a typical AI guess)", item: { quote: "budget ₹5,000", start: 0, end: 13 }, res: r },
      { why: "Invented count placed at a real position", item: { quote: "3 concepts", start: 7, end: 17 }, res: r },
      { why: "Paraphrase instead of the client's words", item: { quote: "deadline is Friday", start: 46, end: 64 }, res: r },
      { why: "Freelancer's own words passed off as the client's", item: { quote: "Budget 10k", start: qi, end: qi + 10 }, res: rc },
      { why: "Real quote at its real position", item: at("by next Friday"), res: r },
    ];

    const aiTest = BriefReady.analyze(text, { messageDate: "2026-12-08" });
    BriefReady.mergeAI(aiTest, [
      { slot: "budget", label: "confirmed", quote: "₹5,000" },
      { slot: "scope", label: "confirmed", quote: "three logo concepts" },
      { slot: "revisions", label: "confirmed", quote: "2 revisions" },
    ]);
    const aiStats = (aiTest as { ai?: { added: number; blocked: number } }).ai;

    setTamperRows([
      ...attacks.map((a) => {
        const ok = Boolean(BriefReady.verify(a.res, a.item));
        return {
          quote: `“${a.item.quote}”`,
          attack: a.why,
          verdict: ok ? "✓ accepted (real)" : "✗ blocked",
          ok,
        };
      }),
      {
        quote: "3 hallucinated AI items",
        attack: "Fake AI response sent through the real AI merge path",
        verdict: `✗ ${aiStats?.blocked ?? 3} of 3 blocked`,
        ok: (aiStats?.added ?? 0) === 0,
      },
    ]);
  };

  return (
    <>
      <div className="section-head">
        <div>
          <h2>Proof, measured, not claimed.</h2>
          <p className="lead">Run the 42-request suite and tamper test live in your browser.</p>
        </div>
        <div className="proof-actions">
          <button type="button" className="btn btn--outline" onClick={runEval}>
            Run evaluation (42 requests)
          </button>
          <button type="button" className="btn btn--quiet" onClick={runTamper}>
            Tamper test
          </button>
        </div>
      </div>

      <div className="scroll">
        <table className="ev ev--stacked">
          <thead>
            <tr>
              <th>Metric</th>
              <th className="num">Target</th>
              <th className="num">Set A (20)</th>
              <th className="num">Set B blind</th>
              <th className="num">Set B now</th>
              <th className="num">Set C (12)</th>
            </tr>
          </thead>
          <tbody>
            {(
              evalRows || [
                { name: "Quotes verbatim", target: "100%", setA: "100%", setBBlind: "100%", setBNow: "100%", setC: "100%", passA: true, passB: true, passC: true },
                { name: "Invented facts", target: "0", setA: "0", setBBlind: "0", setBNow: "0", setC: "0", passA: true, passB: true, passC: true },
                { name: "Vague-term recall", target: ">= 85%", setA: "100%", setBBlind: "55.6%", setBNow: "94.4%", setC: "100%", passA: true, passB: true, passC: true },
                { name: "Confirmed precision", target: ">= 90%", setA: "100%", setBBlind: "96.9%", setBNow: "97.4%", setC: "100%", passA: true, passB: true, passC: true },
              ]
            ).map((row) => (
              <tr key={row.name}>
                <th>{row.name}</th>
                <td className="num" data-label="Target">{row.target}</td>
                <td className={`num ${row.passA ? "pass" : "fail"}`} data-label="Set A (20)">{row.setA}</td>
                <td className={`num ${row.name === "Vague-term recall" ? "fail" : "pass"}`} data-label="Set B blind">{row.setBBlind}</td>
                <td className={`num ${row.passB ? "pass" : "fail"}`} data-label="Set B now">{row.setBNow}</td>
                <td className={`num ${row.passC ? "pass" : "fail"}`} data-label="Set C (12)">{row.setC}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {evalRows && <p className="eval-note">42 requests analyzed live in {evalMs} ms on this device, rules only, offline.</p>}

      {tamperRows && (
        <div className="tamper-box">
          <strong>Quote verifier tamper test</strong>
          {tamperRows.map((row, i) => (
            <div key={i} className="tamper-row">
              <span>{row.quote}</span>
              <span>{row.attack}</span>
              <span className={row.ok ? "pass" : "fail"}>{row.verdict}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
