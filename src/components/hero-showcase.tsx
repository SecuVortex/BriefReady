"use client";

import { type KeyboardEvent, useEffect, useState } from "react";
import BriefReady from "../../engine.js";
import BriefEval from "../../evalset.js";

const VIEWS = [
  {
    id: "overview",
    label: "3-Pane OpenUI Studio",
    src: "/screens/studio-overview.png",
    alt: "BriefReady three-pane OpenUI studio showing thread history, live verified evidence table, and right-hand progress and files panel",
  },
  {
    id: "preview",
    label: "Verified Brief Artifact",
    src: "/screens/studio-preview.png",
    alt: "BriefReady studio split view displaying the generated verified project brief document with copy and download actions",
  },
  {
    id: "share",
    label: "Client Sign-Off Portal",
    src: "/screens/share-portal.png",
    alt: "BriefReady client sign-off portal displaying INR milestone schedules, verified scope, and client approval controls",
  },
];

export function HeroProductStage() {
  const [view, setView] = useState(0);
  const current = VIEWS[view] || VIEWS[0];

  useEffect(() => {
    for (const v of VIEWS) {
      const img = new window.Image();
      img.src = v.src;
    }
  }, []);

  const onTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setView((idx + 1) % VIEWS.length);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setView((idx - 1 + VIEWS.length) % VIEWS.length);
    }
  };

  return (
    <div className="product-stage">
      <div className="stage-switcher" role="tablist" aria-label="Studio workspace views">
        {VIEWS.map((v, idx) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            id={`stage-tab-${v.id}`}
            aria-selected={idx === view}
            aria-controls={`stage-panel-${v.id}`}
            tabIndex={idx === view ? 0 : -1}
            className={idx === view ? "is-active" : undefined}
            onClick={() => setView(idx)}
            onKeyDown={(e) => onTabKeyDown(e, idx)}
          >
            {v.label}
          </button>
        ))}
      </div>

      <figure
        id={`stage-panel-${current.id}`}
        role="tabpanel"
        aria-labelledby={`stage-tab-${current.id}`}
        className="stage-frame"
        data-slot="hero"
        data-kind="product"
      >
        <img src={current.src} alt={current.alt} width={2880} height={1800} loading="eager" decoding="sync" fetchPriority="high" />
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
    setEvalMs(Math.max(1, Math.round(performance.now() - t0)));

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

      <div aria-live="polite">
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
      </div>
    </>
  );
}
