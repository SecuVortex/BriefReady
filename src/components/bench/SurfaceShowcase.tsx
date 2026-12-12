"use client";

import { ArrowRight, Check, Copy, FileDown, KeyRound, Merge, ShieldCheck, TerminalSquare, WifiOff } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

const FEATURES = [
  { icon: ShieldCheck, title: "No sign-up, no upload", text: "The studio opens in a tab. Your client text stays in the browser." },
  { icon: WifiOff, title: "Offline rule engine", text: "Every quote check runs locally, even with the network off." },
  { icon: KeyRound, title: "Optional BYOK", text: "Add a Gemini or OpenRouter key for the AI pass. Rules still decide." },
  { icon: Merge, title: "Client reply merge", text: "Paste the client’s answers and watch unclear items turn confirmed." },
  { icon: FileDown, title: "PDF & Markdown export", text: "Take the verified brief, coding spec and sign-off pack with you." },
];

const TABS = [
  {
    id: "scan",
    label: "scan_smells.py",
    body: `$ briefready scan "Build a modern bakery shop like Amazon for $2k"
{
  "smells": [
    { "phrase": "like Amazon", "type": "analogy",     "risk": "high"   },
    { "phrase": "modern",      "type": "vague_style", "risk": "medium" },
    { "phrase": "for $2k",     "type": "no_scope",    "risk": "high"   }
  ],
  "blocking": 3
}`,
  },
  {
    id: "verify",
    label: "verify_quotes.py",
    body: `$ briefready verify --strict
{
  "all_verified": true,
  "quotes": 6,
  "invented_facts": 0,
  "readiness": { "score": 5, "status": "Not Ready" },
  "next": "ask the 4 questions before quoting"
}`,
  },
  {
    id: "skill",
    label: "SKILL.md",
    body: `# briefready
name: briefready
description: Verify every client word before you quote.
entry: npx briefready scan ./client-thread.txt

## Rules
- Never state a fact the client did not write.
- Every confirmed line must carry its exact quote and offset.
- Unclear items stay unclear until the client answers.`,
  },
];

const AGENT_PROMPT =
  "Use the briefready skill before quoting. Run scan_smells on the client message, ask every flagged question, then run verify_quotes --strict. Never add a fact the client did not write. Return the readiness score and the exact quotes.";

export function SurfaceShowcase() {
  const [tab, setTab] = useState(0);
  const [copied, setCopied] = useState(false);
  const active = TABS[tab];

  const copyPrompt = () => {
    const done = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(AGENT_PROMPT).then(done).catch(done);
      return;
    }
    const area = document.createElement("textarea");
    area.value = AGENT_PROMPT;
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
    } catch {}
    document.body.removeChild(area);
    done();
  };

  return (
    <section className="sf" id="surfaces" aria-labelledby="sf-title">
      <div className="sf__inner">
        <div className="sf__head" data-reveal>
          <p className="sf__eyebrow">One engine, two surfaces</p>
          <h2 id="sf-title">Use it as a studio. Or call it from your agent.</h2>
        </div>

        <div className="sf-grid">
          <article className="sf-card" data-reveal>
            <div className="sf-card__top">
              <span className="sf-badge">Web Studio</span>
              <span className="sf-card__meta">Light · browser · no account</span>
            </div>
            <h3>Your client text never leaves the tab.</h3>
            <ul className="sf-list">
              {FEATURES.map((f) => (
                <li key={f.title}>
                  <f.icon size={15} aria-hidden="true" />
                  <div>
                    <strong>{f.title}</strong>
                    <span>{f.text}</span>
                  </div>
                </li>
              ))}
            </ul>
            <Link className="bench-cta sf-cta" href="/studio">
              <span className="bench-cta__inner">
                Launch BriefReady Studio
                <ArrowRight size={16} aria-hidden="true" />
              </span>
            </Link>
          </article>

          <article className="sf-card sf-card--ink" data-reveal style={{ ["--reveal-i" as string]: 1 }}>
            <div className="sf-card__top">
              <span className="sf-badge sf-badge--ink">Agensi AI Agent Skill</span>
              <span className="sf-card__meta">Claude Code · Cursor · CLI</span>
            </div>
            <h3>
              <TerminalSquare size={17} aria-hidden="true" /> briefready, inside your agent
            </h3>

            <div className="sf-term">
              <div className="sf-term__bar">
                <span className="sf-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <div className="sf-term__tabs" role="tablist" aria-label="Agent files">
                  {TABS.map((t, i) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={i === tab}
                      aria-controls={`sf-panel-${t.id}`}
                      id={`sf-tab-${t.id}`}
                      onClick={() => setTab(i)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              <pre
                className="sf-term__body"
                id={`sf-panel-${active.id}`}
                role="tabpanel"
                aria-labelledby={`sf-tab-${active.id}`}
              >
                {active.body}
              </pre>
            </div>

            <button type="button" className="sf-copy" onClick={copyPrompt}>
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copied ? "Prompt copied" : "Copy Agent Prompt"}
            </button>
          </article>
        </div>
      </div>
    </section>
  );
}
