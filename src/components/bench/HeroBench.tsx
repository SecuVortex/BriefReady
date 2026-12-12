"use client";

import { ArrowRight, CornerDownLeft, ScanSearch, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

const TRAPS = [
  { phrase: "make it modern", tag: "Revision loop", tone: "unclear" },
  { phrase: "like Uber Eats", tag: "Analogy trap", tone: "unclear" },
  { phrase: "by next Friday", tag: "Unanchored date", tone: "unclear" },
  { phrase: "around $2k", tag: "Unanchored budget", tone: "unclear" },
  { phrase: "one-page with 4 pages", tag: "Contradiction", tone: "contradiction" },
] as const;

const MESSAGE =
  "Hi! We need a food delivery app like Uber Eats. Make it modern. Budget is around $2k. One-page site with 4 pages. Launch by next Friday.";

type Tone = "confirmed" | "unclear" | "contradiction";

type Evidence = {
  phrase: string;
  tone: Tone;
  label: string;
  note: string;
};

const EVIDENCE: Evidence[] = [
  { phrase: "food delivery app", tone: "confirmed", label: "Confirmed", note: "Named deliverable" },
  { phrase: "like Uber Eats", tone: "unclear", label: "Unclear", note: "Analogy, not a spec" },
  { phrase: "modern", tone: "unclear", label: "Unclear", note: "No measurable trait" },
  { phrase: "around $2k", tone: "unclear", label: "Unclear", note: "No scope behind it" },
  { phrase: "One-page site with 4 pages", tone: "contradiction", label: "Contradiction", note: "Counts disagree" },
  { phrase: "by next Friday", tone: "unclear", label: "Unclear", note: "No anchor date" },
];

const PLACED = EVIDENCE.map((ev) => {
  const start = MESSAGE.indexOf(ev.phrase);
  return { ...ev, start, end: start + ev.phrase.length };
});

const SEGMENTS: Array<{ text: string; ev?: (typeof PLACED)[number] }> = [];
{
  let cursor = 0;
  for (const ev of PLACED) {
    if (ev.start < cursor) continue;
    if (ev.start > cursor) SEGMENTS.push({ text: MESSAGE.slice(cursor, ev.start) });
    SEGMENTS.push({ text: ev.phrase, ev });
    cursor = ev.end;
  }
  SEGMENTS.push({ text: MESSAGE.slice(cursor) });
}

const COUNTS = {
  confirmed: PLACED.filter((e) => e.tone === "confirmed").length,
  unclear: PLACED.filter((e) => e.tone === "unclear").length,
  excluded: 0,
  contradiction: PLACED.filter((e) => e.tone === "contradiction").length,
};

export function HeroBench() {
  const [tick, setTick] = useState(0);
  const [xray, setXray] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => (n + 1) % TRAPS.length), 2800);
    return () => window.clearInterval(id);
  }, []);

  const trap = TRAPS[tick];

  return (
    <section className="bench-hero" aria-labelledby="bench-title">
      <div className="bench-hero__grid">
        <div className="bench-pitch">
          <p className="bench-eyebrow">
            <ScanSearch size={13} aria-hidden="true" />
            Forensic scope bench
          </p>

          <h1 id="bench-title">
            Clients send vague messages.
            <span className="bench-h1__accent"> Stop quoting guesses.</span>
          </h1>

          <p className="bench-sub">
            BriefReady pins every promise to the client&rsquo;s exact words, shows the gaps before you price, and keeps
            the guesswork out of your quote.
          </p>

          <div className="bench-ticker" aria-live="polite">
            <span className="bench-ticker__label">Client said</span>
            <span className="bench-ticker__item" key={trap.phrase}>
              <span className="bench-ticker__phrase">&ldquo;{trap.phrase}&rdquo;</span>
              <span className="bench-tag" data-tone={trap.tone}>
                {trap.tag}
              </span>
            </span>
          </div>

          <div className="bench-actions">
            <Link className="bench-cta" href="/studio">
              <span className="bench-cta__inner">
                Open BriefReady Studio
                <ArrowRight size={16} aria-hidden="true" />
              </span>
            </Link>
            <a className="bench-ghost" href="#xray-demo">
              Try the X-Ray Bench
              <span aria-hidden="true">↓</span>
            </a>
            <span className="bench-kbd">
              <kbd>Press /</kbd>
              to paste a message
              <CornerDownLeft size={12} aria-hidden="true" />
            </span>
          </div>

          <dl className="bench-figures">
            <div>
              <dt>quotes verified at exact offsets</dt>
              <dd>100%</dd>
            </div>
            <div>
              <dt>invented facts in briefs</dt>
              <dd>0</dd>
            </div>
            <div>
              <dt>offline rule engine runtime</dt>
              <dd>17 ms</dd>
            </div>
          </dl>
        </div>

        <div className="bench-stage" id="xray-demo">
          <div className="bench-xray" data-mode={xray ? "xray" : "raw"}>
            <div className="bench-xray__head">
              <span className="bench-avatar" aria-hidden="true">
                C
              </span>
              <div className="bench-xray__who">
                <strong>Client</strong>
                <span>WhatsApp · 09:41</span>
              </div>
              <span className="bench-xray__mode">{xray ? "Forensic X-Ray" : "Raw message"}</span>
            </div>

            <div className="bench-bubble">
              <span className="sr-only">{MESSAGE}</span>
              <span aria-hidden="true">
                {SEGMENTS.map((seg, i) =>
                  seg.ev ? (
                    <mark key={i} className="bench-mark" data-tone={seg.ev.tone}>
                      {seg.text}
                    </mark>
                  ) : (
                    <span key={i}>{seg.text}</span>
                  ),
                )}
              </span>
            </div>

            <div className="bench-switch">
              <span>Raw Message</span>
              <input
                type="range"
                min={0}
                max={1}
                step={1}
                value={xray ? 1 : 0}
                onChange={(e) => setXray(e.target.value === "1")}
                aria-label="Forensic X-Ray"
                aria-valuetext={xray ? "Forensic X-Ray on" : "Raw message"}
                className="bench-range"
                style={{ ["--p" as string]: xray ? "100%" : "0%" }}
              />
              <span>Forensic X-Ray</span>
            </div>

            <div className="bench-lower">
              <div className="bench-layer bench-layer--raw" data-hidden={xray} aria-hidden={xray}>
                <p className="bench-hint">
                  An ordinary client chat. Nothing looks wrong — until you price it.
                </p>
                <div className="bench-ghostwall" aria-hidden="true">
                  <ScanSearch size={17} />
                  <strong>6 evidence spans hidden</strong>
                  <small>Drag the slider to reveal</small>
                </div>
              </div>

              <div className="bench-layer" data-hidden={!xray} aria-hidden={!xray}>
                <div className="bench-risk" data-tone="unclear">
                  <ShieldAlert size={15} aria-hidden="true" />
                  <div>
                    <strong>3 vague phrases + 1 conflict detected</strong>
                    <span>High unpaid-revision risk. Ask 4 questions before quoting.</span>
                  </div>
                </div>

                <ul className="bench-evidence">
                  {PLACED.map((ev) => (
                    <li key={ev.phrase} data-tone={ev.tone}>
                      <span className="bench-dot" aria-hidden="true" />
                      <span className="bench-evidence__label">{ev.label}</span>
                      <span className="bench-evidence__phrase">&ldquo;{ev.phrase}&rdquo;</span>
                      <span className="bench-evidence__note">{ev.note}</span>
                      <span className="bench-off">
                        @{ev.start}–@{ev.end}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="bench-legend" aria-hidden="true">
                  <span data-tone="confirmed">Confirmed {COUNTS.confirmed}</span>
                  <span data-tone="unclear">Unclear {COUNTS.unclear}</span>
                  <span data-tone="excluded">Excluded {COUNTS.excluded}</span>
                  <span data-tone="contradiction">Contradiction {COUNTS.contradiction}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
