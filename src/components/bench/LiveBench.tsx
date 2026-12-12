"use client";

import BriefReady from "../../../engine.js";
import { ArrowRight, Check, Copy, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

type Item = {
  id: string;
  label: string;
  slot: string;
  quote: string;
  start: number;
  end: number;
  value?: string;
  cat?: string;
  resumed?: string[];
};

type Analysis = {
  text: string;
  kind: string;
  items: Item[];
  slots: Array<{ id: string; name: string }>;
  missing: Array<{ id: string; slot: string }>;
};

const PRESETS = [
  {
    id: "uk",
    label: "UK Clothing Store",
    hint: "£3.5k conflict",
    text:
      "We need a Shopify store for our clothing brand. Budget is £3,500 but we can only pay £1,200. We need 8 pages. Launch by 15 March. We want unlimited revisions until we are happy. We will send the photos. Make it look like ASOS.",
  },
  {
    id: "us",
    label: "US Bakery",
    hint: "$2k “Like Amazon”",
    text:
      "Hi, I run a small bakery in Austin. I need a website like Amazon for my cakes. Budget is $2,000. We need 4 pages. Need it by next Friday. I will send the logo later.",
  },
  {
    id: "de",
    label: "Berlin Clinic",
    hint: "€6k GDPR + SEPA",
    text:
      "We are a clinic in Berlin. Need a new website with online appointment booking. Budget is €6,000. Must be GDPR compliant and accept SEPA payments. Please make it clean and modern. 6 pages.",
  },
  { id: "custom", label: "Paste Your Own", hint: "Any message", text: "" },
] as const;

type PresetId = (typeof PRESETS)[number]["id"];

const RISK: Record<string, string> = {
  budget: "Price erosion",
  deadline: "Timeline slip",
  revisions: "Revision loop",
  scope: "Scope creep",
  features: "Scope creep",
  design: "Revision loop",
};

const GAUGE_LEN = Math.PI * 80;

function dedupe(list: string[]) {
  const seen = new Set<string>();
  return list.filter((q) => {
    const quotes = (q.match(/"[^"]+"/g) || []).slice().sort().join("|");
    const key = quotes || q;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function LabelChip({ label }: { label: string }) {
  return <span className="wb-chip" data-label={label}>{label}</span>;
}

export function LiveBench() {
  const [presetId, setPresetId] = useState<PresetId>("uk");
  const [customText, setCustomText] = useState("");
  const [tab, setTab] = useState<"evidence" | "brief" | "questions">("evidence");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [copied, setCopied] = useState<"wa" | "email" | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const wantFocus = useRef(false);

  const preset = PRESETS.find((p) => p.id === presetId) || PRESETS[0];
  const text = presetId === "custom" ? customText : preset.text;
  const hasText = text.trim().length > 0;

  const analysis = useMemo<Analysis>(() => {
    const res = BriefReady.analyze(text, { messageDate: "2026-12-10" });
    return res as Analysis;
  }, [text]);

  const readiness = useMemo(() => BriefReady.completeness(analysis) as number, [analysis]);
  const questions = useMemo(() => dedupe(BriefReady.questions(analysis) as string[]), [analysis]);

  const confirmed = analysis.items.filter((i) => i.label === "confirmed");
  const excluded = analysis.items.filter((i) => i.label === "excluded");
  const unclear = analysis.items.filter((i) => i.label === "unclear" && i.cat !== "conflict");
  const conflictItems = analysis.items.filter((i) => i.cat === "conflict");
  const conflicts = useMemo(() => {
    const bySlot = new Map<string, Item[]>();
    for (const it of conflictItems) {
      const list = bySlot.get(it.slot) || [];
      list.push(it);
      bySlot.set(it.slot, list);
    }
    return [...bySlot.entries()].map(([slot, list]) => ({
      slot,
      id: list[0].id,
      quotes: [...new Set(list.map((i) => i.quote))],
    }));
  }, [conflictItems]);

  const verified = analysis.items.filter((it) => analysis.text.slice(it.start, it.end) === it.quote).length;
  const verifiedPct = analysis.items.length ? Math.round((100 * verified) / analysis.items.length) : 100;
  const invented = analysis.items.length - verified;

  const tone = readiness < 50 ? "crimson" : readiness < 80 ? "amber" : "emerald";
  const status = readiness < 50 ? "Not ready" : readiness < 80 ? "Needs clarification" : "Ready for review";

  // segments for the source pane: non-overlapping, in reading order
  const segments = useMemo(() => {
    const sorted = [...analysis.items].filter((i) => i.start >= 0 && i.end > i.start).sort((a, b) => a.start - b.start);
    const parts: Array<{ text: string; item?: Item }> = [];
    let cursor = 0;
    for (const it of sorted) {
      if (it.start < cursor) continue;
      if (it.start > cursor) parts.push({ text: analysis.text.slice(cursor, it.start) });
      parts.push({ text: analysis.text.slice(it.start, it.end), item: it });
      cursor = it.end;
    }
    parts.push({ text: analysis.text.slice(cursor) });
    return parts;
  }, [analysis]);

  useEffect(() => {
    if (presetId === "custom" && wantFocus.current) {
      wantFocus.current = false;
      textareaRef.current?.focus();
    }
  }, [presetId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key === "Escape") {
        setActiveId(null);
        return;
      }
      if (el && /input|textarea|select/i.test(el.tagName)) return;
      if (e.key !== "/") return;
      e.preventDefault();
      document.getElementById("workbench")?.scrollIntoView({ behavior: "smooth", block: "start" });
      wantFocus.current = true;
      setPresetId("custom");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const showCard = (id: string) => {
    setActiveId(id);
    window.requestAnimationFrame(() => {
      document.getElementById(`wb-card-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

  const showSource = (id: string) => {
    setActiveId(id);
    window.requestAnimationFrame(() => {
      document.getElementById(`wb-src-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

  const waMessage = `Hi! Before I send the quote, can you confirm a few points?\n\n${questions
    .map((q, i) => `${i + 1}. ${q}`)
    .join("\n")}\n\nThanks!`;
  const emailMessage = `Subject: A few questions before your quote\n\nHi,\n\nBefore I finalise the quote, could you confirm these points?\n\n${questions
    .map((q, i) => `${i + 1}. ${q}`)
    .join("\n")}\n\nThanks,`;

  const copy = (value: string, which: "wa" | "email") => {
    const done = () => {
      setCopied(which);
      window.setTimeout(() => setCopied(null), 1800);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(value).then(done).catch(done);
      return;
    }
    const area = document.createElement("textarea");
    area.value = value;
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
    } catch {}
    document.body.removeChild(area);
    done();
  };

  const toBeConfirmed = analysis.slots
    .filter((s) => !confirmed.some((c) => c.slot === s.id))
    .map((s) => s.name);

  return (
    <section className="wb" id="workbench" aria-labelledby="wb-title">
      <div className="wb__inner">
        <div className="wb__head" data-reveal>
          <div>
            <p className="wb__eyebrow">Live forensic workbench · rule engine, no network</p>
            <h2 id="wb-title">One message. Every gap, priced before you quote.</h2>
          </div>
          <span className="wb__engine">
            <i aria-hidden="true" />
            Engine: Local · 0 ms
          </span>
        </div>

        <div className="wb-pills" role="group" aria-label="Sample client messages">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="wb-pill"
              aria-pressed={presetId === p.id}
              onClick={() => setPresetId(p.id)}
            >
              <span className="wb-pill__label">{p.label}</span>
              <span className="wb-pill__hint">{p.hint}</span>
            </button>
          ))}
        </div>

        <div className="wb-telemetry" data-reveal>
          <div className="wb-gauge-wrap">
            <svg viewBox="0 0 200 116" className="wb-gauge" role="img" aria-label={`Readiness ${readiness}%`}>
              <path d="M20 105 A80 80 0 0 1 180 105" className="wb-gauge__track" />
              <path
                d="M20 105 A80 80 0 0 1 180 105"
                className="wb-gauge__fill"
                data-tone={tone}
                style={{ strokeDasharray: GAUGE_LEN, strokeDashoffset: GAUGE_LEN * (1 - readiness / 100) }}
              />
            </svg>
            <div className="wb-gauge__read">
              <strong>{readiness}%</strong>
              <span data-tone={tone}>{status}</span>
            </div>
          </div>

          <div className="wb-shield" data-ok={invented === 0}>
            <ShieldCheck size={18} aria-hidden="true" />
            <div>
              <strong>{verifiedPct}% Quotes Verified · {invented} Invented Facts</strong>
              <span>
                {analysis.items.length} spans checked against the client&apos;s own words ·{" "}
                {confirmed.length} confirmed · {unclear.length + conflictItems.length} unclear
              </span>
            </div>
          </div>
        </div>

        <div className="wb-canvas" data-reveal>
          <div className="wb-left">
            <div className="wb-pane-head">
              <h3>Client message</h3>
              <span>Immutable source · hover or tap any highlight</span>
            </div>

            {presetId === "custom" && (
              <textarea
                ref={textareaRef}
                className="wb-editor"
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="Paste a client message here — WhatsApp export, email, or a founder pitch."
                aria-label="Paste your own client message"
                spellCheck={false}
              />
            )}

            <div className="wb-source" aria-live="polite">
              {!hasText && <p className="wb-note">Paste a client message above. The audit updates as you type.</p>}
              {segments.map((part, i) =>
                part.item ? (
                  <button
                    key={i}
                    type="button"
                    id={`wb-src-${part.item.id}`}
                    className="wb-mark"
                    data-label={part.item.label}
                    data-active={activeId === part.item.id}
                    onClick={() => showCard(part.item!.id)}
                    onMouseEnter={() => setActiveId(part.item!.id)}
                    onFocus={() => setActiveId(part.item!.id)}
                    aria-label={`${part.item.label} ${part.item.slot}: ${part.item.quote}`}
                  >
                    {part.text}
                  </button>
                ) : (
                  <span key={i}>{part.text}</span>
                ),
              )}
            </div>

            <div className="wb-legend" aria-hidden="true">
              <span data-label="confirmed">Confirmed</span>
              <span data-label="unclear">Unclear</span>
              <span data-label="excluded">Excluded</span>
              <span data-label="conflict">Contradiction</span>
            </div>

            <Link className="bench-cta wb-continue" href={`/studio?draft=${encodeURIComponent(text)}`}>
              <span className="bench-cta__inner">
                Continue this in Full Studio
                <ArrowRight size={16} aria-hidden="true" />
              </span>
            </Link>
          </div>

          <div className="wb-right">
            <div className="wb-tabs" role="tablist" aria-label="Workbench views">
              {([["evidence", "Evidence Audit"], ["brief", "Confirmed-Only Brief"], ["questions", "Client Questions"]] as const).map(
                ([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    aria-controls={`wb-panel-${id}`}
                    id={`wb-tab-${id}`}
                    className="wb-tab"
                    onClick={() => setTab(id)}
                  >
                    {label}
                  </button>
                ),
              )}
            </div>

            <div className="wb-tabpanel" id="wb-panel-evidence" role="tabpanel" aria-labelledby="wb-tab-evidence" hidden={tab !== "evidence"}>
              {conflicts.length > 0 && (
                <>
                  <p className="wb-group">Contradictions · answer before quoting</p>
                  {conflicts.map((c) => (
                    <button
                      key={c.slot}
                      type="button"
                      id={`wb-card-${c.id}`}
                      className="wb-card"
                      data-label="conflict"
                      data-active={activeId === c.id}
                      onClick={() => showSource(c.id)}
                    >
                      <span className="wb-card__top">
                        <LabelChip label="Contradiction" />
                        <span className="wb-risk">Price erosion</span>
                      </span>
                      <strong className="wb-card__slot">{analysis.slots.find((s) => s.id === c.slot)?.name || c.slot}</strong>
                      <span className="wb-card__quote">{c.quotes.map((q) => `“${q}”`).join(" vs ")}</span>
                    </button>
                  ))}
                </>
              )}

              <p className="wb-group">Confirmed · the client said it</p>
              {confirmed.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  id={`wb-card-${it.id}`}
                  className="wb-card"
                  data-label="confirmed"
                  data-active={activeId === it.id}
                  onClick={() => showSource(it.id)}
                  onMouseEnter={() => setActiveId(it.id)}
                >
                  <span className="wb-card__top">
                    <LabelChip label="Confirmed" />
                    <span className="wb-card__slot">{analysis.slots.find((s) => s.id === it.slot)?.name || it.slot}</span>
                  </span>
                  <span className="wb-card__quote">“{it.quote}”</span>
                  <span className="wb-card__off">@{it.start}–@{it.end}</span>
                </button>
              ))}

              {excluded.length > 0 && (
                <>
                  <p className="wb-group">Excluded · the client said no</p>
                  {excluded.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      id={`wb-card-${it.id}`}
                      className="wb-card"
                      data-label="excluded"
                      data-active={activeId === it.id}
                      onClick={() => showSource(it.id)}
                    >
                      <span className="wb-card__top">
                        <LabelChip label="Excluded" />
                        <span className="wb-card__slot">{it.slot}</span>
                      </span>
                      <span className="wb-card__quote">“{it.quote}”</span>
                    </button>
                  ))}
                </>
              )}

              <p className="wb-group">Unclear · ask, do not assume</p>
              {unclear.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  id={`wb-card-${it.id}`}
                  className="wb-card"
                  data-label="unclear"
                  data-active={activeId === it.id}
                  onClick={() => showSource(it.id)}
                  onMouseEnter={() => setActiveId(it.id)}
                >
                  <span className="wb-card__top">
                    <LabelChip label="Unclear" />
                    {RISK[it.slot] && <span className="wb-risk">{RISK[it.slot]}</span>}
                    <span className="wb-card__slot">{analysis.slots.find((s) => s.id === it.slot)?.name || it.slot}</span>
                  </span>
                  <span className="wb-card__quote">“{it.quote}”</span>
                  <span className="wb-card__off">@{it.start}–@{it.end}</span>
                </button>
              ))}

              <p className="wb-group">Missing · not stated at all</p>
              {analysis.missing.length === 0 ? (
                <p className="wb-note">No gaps left. Every slot has a confirmed quote.</p>
              ) : (
                <ul className="wb-missing">
                  {analysis.missing.map((m) => (
                    <li key={m.id}>
                      <span className="wb-chip" data-label="missing">Missing</span>
                      {analysis.slots.find((s) => s.id === m.slot)?.name || m.slot}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="wb-tabpanel" id="wb-panel-brief" role="tabpanel" aria-labelledby="wb-tab-brief" hidden={tab !== "brief"}>
              <p className="wb-group">[Confirmed Scope]</p>
              {confirmed.length === 0 ? (
                <p className="wb-note">Nothing is confirmed yet. Send the questions first.</p>
              ) : (
                <ul className="wb-brief">
                  {confirmed.map((it) => (
                    <li key={it.id}>
                      <strong>{analysis.slots.find((s) => s.id === it.slot)?.name || it.slot}</strong>
                      <span>{it.value || it.quote}</span>
                      <em>“{it.quote}”</em>
                    </li>
                  ))}
                </ul>
              )}

              <p className="wb-group">[To Be Confirmed / Suggested]</p>
              <ul className="wb-brief wb-brief--open">
                {toBeConfirmed.map((name) => (
                  <li key={name}>
                    <strong>{name}</strong>
                    <span>To be confirmed</span>
                  </li>
                ))}
                {analysis.missing.map((m) => (
                  <li key={`m-${m.id}`}>
                    <strong>{analysis.slots.find((s) => s.id === m.slot)?.name || m.slot}</strong>
                    <span>To be confirmed</span>
                  </li>
                ))}
              </ul>
              <p className="wb-note">Built only from what the client said. Nothing here is assumed.</p>
            </div>

            <div className="wb-tabpanel" id="wb-panel-questions" role="tabpanel" aria-labelledby="wb-tab-questions" hidden={tab !== "questions"}>
              <p className="wb-group">Send these before you price</p>
              <ol className="wb-questions">
                {questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ol>

              <div className="wb-send">
                <div className="wb-send__head">
                  <strong>Ready-to-send message</strong>
                  <span>WhatsApp &amp; Email</span>
                </div>
                <pre className="wb-send__body">{waMessage}</pre>
                <div className="wb-send__actions">
                  <button type="button" className="wb-copy" onClick={() => copy(waMessage, "wa")}>
                    {copied === "wa" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                    {copied === "wa" ? "Copied" : "Copy for WhatsApp"}
                  </button>
                  <button type="button" className="wb-copy wb-copy--quiet" onClick={() => copy(emailMessage, "email")}>
                    {copied === "email" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                    {copied === "email" ? "Copied" : "Copy for Email"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
