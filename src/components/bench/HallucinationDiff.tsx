"use client";

import { ArrowLeftRight, AlertTriangle, CheckCircle2, Quote, Sparkles } from "lucide-react";
import { type KeyboardEvent, useRef, useState } from "react";

const GENERIC = [
  {
    stamp: "Invented feature",
    title: "User accounts & reviews",
    detail: "Never mentioned by the client. Now priced into the build.",
  },
  {
    stamp: "Assumed timeline",
    title: "2-week delivery schedule",
    detail: "No date was given anywhere in the message.",
  },
  {
    stamp: "Paraphrased",
    title: "“Modern, Amazon-style storefront”",
    detail: "The client’s own words were replaced with a summary.",
  },
];

const BRIEFREADY = [
  {
    pill: "✓ Verbatim quote",
    title: "“website like Amazon for my cakes”",
    detail: "Exact words, exact offset. Nothing added.",
    tone: "ok" as const,
  },
  {
    pill: "High-risk analogy",
    title: "“like Amazon”",
    detail: "Flagged for a question: which features, not which guesses?",
    tone: "warn" as const,
  },
  {
    pill: "To be confirmed",
    title: "Budget split · deadline · reviews",
    detail: "Missing slots stay unresolved until the client answers.",
    tone: "open" as const,
  },
];

const clamp = (n: number) => Math.max(0, Math.min(100, n));

export function HallucinationDiff() {
  const [x, setX] = useState(50);
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const fromClientX = (clientX: number) => {
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setX(clamp(((clientX - r.left) / r.width) * 100));
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowLeft") setX((v) => clamp(v - 5));
    else if (e.key === "ArrowRight") setX((v) => clamp(v + 5));
    else if (e.key === "Home") setX(0);
    else if (e.key === "End") setX(100);
    else if (e.key === "PageUp") setX((v) => clamp(v + 20));
    else if (e.key === "PageDown") setX((v) => clamp(v - 20));
    else return;
    e.preventDefault();
  };

  const snap = (value: number) => setX(value);
  const active = x <= 8 ? "brief" : x >= 92 ? "generic" : null;

  return (
    <section className="hd" id="hallucination-diff" aria-labelledby="hd-title">
      <div className="hd__inner">
        <div className="hd__head" data-reveal>
          <div>
            <p className="hd__eyebrow">The hallucination diff · same message, two outputs</p>
            <h2 id="hd-title">Paste it into a chatbot and the guesswork comes back priced.</h2>
          </div>
          <p className="hd__request">
            Client wrote: <q>Build a modern bakery shop like Amazon for $2k</q>
          </p>
        </div>

        <div className="hd-snap" role="group" aria-label="Compare outputs">
          <button type="button" aria-pressed={active === "generic"} onClick={() => snap(100)}>
            Generic AI
          </button>
          <button type="button" aria-pressed={x > 8 && x < 92} onClick={() => snap(50)}>
            50 / 50
          </button>
          <button type="button" aria-pressed={active === "brief"} onClick={() => snap(0)}>
            BriefReady
          </button>
        </div>

        <div
          ref={wrapRef}
          className="hd-stage"
          data-reveal
          onPointerDown={(e) => {
            dragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            fromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (dragging.current) fromClientX(e.clientX);
          }}
          onPointerUp={() => {
            dragging.current = false;
          }}
          onPointerCancel={() => {
            dragging.current = false;
          }}
        >
          <div className="hd-layer hd-layer--generic">
            <div className="hd-layer__head">
              <span className="hd-badge hd-badge--bad">
                <Sparkles size={13} aria-hidden="true" />
                Generic AI draft
              </span>
              <span className="hd-layer__note">Confident, untraceable</span>
            </div>
            <ul className="hd-rows">
              {GENERIC.map((row) => (
                <li key={row.stamp} className="hd-row hd-row--bad">
                  <span className="hd-stamp">{row.stamp}</span>
                  <strong>{row.title}</strong>
                  <span>{row.detail}</span>
                </li>
              ))}
            </ul>
            <p className="hd-foot hd-foot--bad">
              <AlertTriangle size={14} aria-hidden="true" /> 3 assumptions priced into the quote.
            </p>
          </div>

          <div className="hd-layer hd-layer--brief" style={{ marginLeft: `${x}%` }} hidden={x >= 99}>
            <div className="hd-layer__head">
              <span className="hd-badge hd-badge--good">
                <CheckCircle2 size={13} aria-hidden="true" />
                BriefReady output
              </span>
              <span className="hd-layer__note">0 invented facts</span>
            </div>
            <ul className="hd-rows">
              {BRIEFREADY.map((row) => (
                <li key={row.pill} className="hd-row" data-tone={row.tone}>
                  <span className="hd-pill" data-tone={row.tone}>
                    {row.tone === "ok" ? <Quote size={11} aria-hidden="true" /> : null}
                    {row.pill}
                  </span>
                  <strong>{row.title}</strong>
                  <span>{row.detail}</span>
                </li>
              ))}
            </ul>
            <p className="hd-foot hd-foot--good">
              <CheckCircle2 size={14} aria-hidden="true" /> Every line opens the client’s exact quote.
            </p>
          </div>

          <button
            type="button"
            className="hd-handle"
            style={{ left: `clamp(21px, ${x}%, calc(100% - 21px))` }}
            role="slider"
            aria-label="Compare generic AI output with BriefReady output"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(x)}
            aria-valuetext={`${Math.round(100 - x)}% BriefReady visible`}
            onKeyDown={onKey}
            onPointerDown={(e) => {
              e.stopPropagation();
              dragging.current = true;
            }}
          >
            <ArrowLeftRight size={16} aria-hidden="true" />
          </button>
        </div>

        <p className="hd-hint">Drag the handle, use the arrow keys, or snap to a view.</p>
      </div>
    </section>
  );
}
