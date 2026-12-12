"use client";

import { estimateIndiaPricing, formatInr, refineIndiaPricingEstimate } from "@/lib/india-pricing";
import { ArrowRight, CheckCircle2, Code2, IndianRupee, Layers, RotateCcw, ShieldAlert, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { type KeyboardEvent, useMemo, useState } from "react";
import BriefReady from "../../../engine.js";
import { WORKBENCH_PRESETS } from "./workbench-presets";

type TabId = "evidence" | "flows" | "pricing" | "signoff";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "evidence", label: "Verbatim Evidence" },
  { id: "flows", label: "Flows, Roles & DB" },
  { id: "pricing", label: "₹ INR & Milestones" },
  { id: "signoff", label: "Sign-Off & Coding Spec" },
];

export function LiveWorkbench() {
  const [presetIdx, setPresetIdx] = useState(0);
  const [customMode, setCustomMode] = useState(false);
  const [customText, setCustomText] = useState(WORKBENCH_PRESETS[0].text);
  const [activeTab, setActiveTab] = useState<TabId>("evidence");
  const [selectedQuoteIdx, setSelectedQuoteIdx] = useState<number | null>(0);

  const [gstPercent, setGstPercent] = useState<number>(18);
  const [timelineChoice, setTimelineChoice] = useState<string>("Auto");
  const [budgetOverride, setBudgetOverride] = useState<number | null>(null);
  const [payRail, setPayRail] = useState<"UPI / Razorpay" | "Instamojo" | "Stripe">("UPI / Razorpay");
  const [showUsd, setShowUsd] = useState(false);

  const preset = WORKBENCH_PRESETS[presetIdx] || WORKBENCH_PRESETS[0];
  const sourceText = customMode ? customText : preset.text;

  const { analysis, pricing, autoDetectedMode } = useMemo(() => {
    const trimmed = sourceText.trim() || "Need a product plan.";
    const res = BriefReady.analyze(trimmed, { messageDate: "2026-12-10" });
    const completeness = BriefReady.completeness(res);
    const baseEst = estimateIndiaPricing({
      categoryOrKind: customMode ? res.kind : preset.category,
      title: customMode ? `${res.kind} project` : preset.label,
      featureHints: trimmed,
      clientBudgetText: res.items.find((i) => i.slot === "budget")?.quote || trimmed,
      featureCount: Math.max(2, res.items.filter((i) => i.label === "confirmed").length),
      hasPhase2: res.items.some((i) => i.label === "later"),
      gstPercent,
    });
    const finalEst = refineIndiaPricingEstimate(baseEst, {
      budgetInr: budgetOverride,
      timelineLabel: timelineChoice === "Auto" ? null : timelineChoice,
      gstPercent,
    });
    const isClientTranscript = /^(client|customer|me|freelancer):/im.test(trimmed);
    return {
      analysis: { ...res, completeness },
      pricing: finalEst,
      autoDetectedMode: isClientTranscript ? "Agency Scope Audit (Chat Detected)" : "Founder Blueprint (Idea Detected)",
    };
  }, [sourceText, customMode, preset.category, preset.label, gstPercent, budgetOverride, timelineChoice]);

  const activeItem =
    selectedQuoteIdx !== null && analysis.items[selectedQuoteIdx] ? analysis.items[selectedQuoteIdx] : analysis.items[0] || null;

  const selectPreset = (idx: number) => {
    setCustomMode(false);
    setPresetIdx(idx);
    setCustomText(WORKBENCH_PRESETS[idx].text);
    setBudgetOverride(null);
    setTimelineChoice("Auto");
    setSelectedQuoteIdx(0);
  };

  const onTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveTab(TABS[(idx + 1) % TABS.length].id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
    }
  };

  const renderHighlightedSource = () => {
    if (!activeItem || !activeItem.quote || activeItem.start < 0 || activeItem.end <= activeItem.start) {
      return <span>{sourceText}</span>;
    }
    const before = sourceText.slice(0, activeItem.start);
    const match = sourceText.slice(activeItem.start, activeItem.end);
    const after = sourceText.slice(activeItem.end);
    return (
      <>
        <span>{before}</span>
        <mark className={`wb-mark is-${activeItem.label}`}>{match}</mark>
        <span>{after}</span>
      </>
    );
  };

  return (
    <div className="workbench-shell">
      <div className="workbench-top">
        <div className="workbench-presets" role="group" aria-label="Choose a sample project or type custom">
          {WORKBENCH_PRESETS.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              className={`wb-preset-btn${!customMode && presetIdx === idx ? " is-active" : ""}`}
              onClick={() => selectPreset(idx)}
            >
              <span>{p.label}</span>
            </button>
          ))}
          <button
            type="button"
            className={`wb-preset-btn${customMode ? " is-active" : ""}`}
            onClick={() => setCustomMode(true)}
          >
            <span>Paste / Edit Custom</span>
          </button>
        </div>

        <div className="workbench-telemetry" aria-live="polite">
          <span className="wb-pill is-mode">{autoDetectedMode}</span>
          <span className="wb-pill">{analysis.items.length} verified items</span>
          <span className="wb-pill is-ok">{analysis.completeness}% clear</span>
        </div>
      </div>

      <div className="workbench-grid">
        {/* Left column: Source input & live offset highlight */}
        <div className="workbench-source">
          <div className="workbench-panel-head">
            <div>
              <strong>Client Input &amp; Offsets</strong>
              <small>Only client lines count</small>
            </div>
            {!customMode && (
              <button
                type="button"
                className="wb-mini-link"
                onClick={() => setCustomMode(true)}
              >
                Edit text
              </button>
            )}
          </div>

          {customMode ? (
            <label className="wb-textarea-wrap">
              <span className="sr-only">Client prompt or WhatsApp chat</span>
              <textarea
                value={customText}
                onChange={(e) => {
                  setCustomText(e.target.value);
                  setSelectedQuoteIdx(0);
                }}
                rows={7}
                placeholder="Paste a WhatsApp chat, client email, or your own startup idea..."
              />
            </label>
          ) : (
            <pre className="wb-source-preview" aria-label="Highlighted client transcript">
              {renderHighlightedSource()}
            </pre>
          )}

          {activeItem && (
            <div className="wb-offset-readout">
              <code>
                slice({activeItem.start}, {activeItem.end}) === &ldquo;{activeItem.quote}&rdquo;
              </code>
              <span className={`wb-label-tag is-${activeItem.label}`}>{activeItem.label}</span>
            </div>
          )}

          <div className="wb-controls-card">
            <div className="wb-control-row">
              <label htmlFor="wb-budget-slider">
                <span>Phase 1 Budget Target</span>
                <strong>{formatInr(pricing.recommendedInr)}</strong>
              </label>
              <input
                id="wb-budget-slider"
                type="range"
                min={15000}
                max={350000}
                step={5000}
                value={pricing.recommendedInr}
                onChange={(e) => setBudgetOverride(Number(e.target.value))}
              />
            </div>

            <div className="wb-control-pills">
              <button
                type="button"
                className={`wb-chip${gstPercent === 18 ? " is-active" : ""}`}
                onClick={() => setGstPercent((g) => (g === 18 ? 0 : 18))}
                aria-pressed={gstPercent === 18}
              >
                {gstPercent === 18 ? "18% GST Included" : "0% Export (No GST)"}
              </button>

              {(["Auto", "1–2 weeks", "4–6 weeks"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`wb-chip${timelineChoice === t ? " is-active" : ""}`}
                  onClick={() => setTimelineChoice(t)}
                >
                  {t}
                </button>
              ))}

              <button
                type="button"
                className={`wb-chip${showUsd ? " is-active" : ""}`}
                onClick={() => setShowUsd((u) => !u)}
                aria-pressed={showUsd}
              >
                {showUsd ? `≈ $${pricing.usdApprox} USD` : "Show USD"}
              </button>

              {(budgetOverride !== null || timelineChoice !== "Auto") && (
                <button
                  type="button"
                  className="wb-chip"
                  onClick={() => {
                    setBudgetOverride(null);
                    setTimelineChoice("Auto");
                  }}
                  aria-label="Reset estimator overrides"
                >
                  <RotateCcw size={12} aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right column: Multi-tab dynamic UX inspector */}
        <div className="workbench-inspector">
          <div className="wb-tablist" role="tablist" aria-label="Live output views">
            {TABS.map((t, idx) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`wb-tab-${t.id}`}
                  aria-selected={active}
                  aria-controls={`wb-panel-${t.id}`}
                  tabIndex={active ? 0 : -1}
                  className={`wb-tab${active ? " is-active" : ""}`}
                  onClick={() => setActiveTab(t.id)}
                  onKeyDown={(e) => onTabKeyDown(e, idx)}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`wb-panel-${activeTab}`}
            aria-labelledby={`wb-tab-${activeTab}`}
            className="wb-tabpanel"
          >
            {activeTab === "evidence" && (
              <div className="wb-evidence-list">
                {analysis.items.length === 0 ? (
                  <p className="wb-empty">Type at least one concrete requirement, budget, or timeline to trace verbatim offsets.</p>
                ) : (
                  analysis.items.slice(0, 4).map((item, idx) => (
                    <button
                      key={`${item.slot}-${idx}`}
                      type="button"
                      className={`wb-evidence-row${selectedQuoteIdx === idx ? " is-selected" : ""}`}
                      onClick={() => setSelectedQuoteIdx(idx)}
                    >
                      <span className={`wb-label-tag is-${item.label}`}>{item.label}</span>
                      <span className="wb-evidence-main">
                        <strong>{BriefReady.SLOT_NAME[item.slot] || item.slot}</strong>
                        <small>&ldquo;{item.quote}&rdquo; · [{item.start}..{item.end}]</small>
                      </span>
                    </button>
                  ))
                )}

                {analysis.missing.length > 0 && (
                  <div className="wb-missing-strip">
                    <ShieldAlert size={14} aria-hidden="true" />
                    <span>
                      Missing before kickoff ({analysis.missing.length}):{" "}
                      {analysis.missing.slice(0, 4).map((m) => BriefReady.SLOT_NAME[m.slot] || m.label || m.slot).join(", ")}
                    </span>
                  </div>
                )}
              </div>
            )}

            {activeTab === "flows" && (
              <div className="wb-flows-panel">
                <div className="wb-subblock">
                  <h4><Layers size={14} aria-hidden="true" /> Core User Flows</h4>
                  <ol>
                    {preset.userFlows.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ol>
                </div>
                <div className="wb-subblock">
                  <h4><Users size={14} aria-hidden="true" /> Multi-Role Access Matrix</h4>
                  <ul className="wb-kv-list">
                    {preset.roles.map((r) => (
                      <li key={r.role}>
                        <strong>{r.role}</strong>
                        <span>{r.scope}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="wb-subblock">
                  <h4><Code2 size={14} aria-hidden="true" /> PostgreSQL Schema</h4>
                  <ul className="wb-kv-list">
                    {preset.tables.map((t) => (
                      <li key={t.name}>
                        <code>{t.name}</code>
                        <span>{t.cols}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {activeTab === "pricing" && (
              <div className="wb-pricing-panel">
                <div className="wb-kpi-strip">
                  <div>
                    <small>Recommended Quote</small>
                    <strong>{formatInr(pricing.recommendedInr)}</strong>
                  </div>
                  <div>
                    <small>With {pricing.gstPercent}% GST</small>
                    <strong>{formatInr(pricing.totalWithGstInr)}</strong>
                  </div>
                  <div>
                    <small>Estimated Effort</small>
                    <strong>{pricing.estimatedWeeks} ({pricing.estimatedHours}h)</strong>
                  </div>
                </div>

                <div className="wb-rail-row" role="group" aria-label="Preferred payment gateway">
                  {(["UPI / Razorpay", "Instamojo", "Stripe"] as const).map((rail) => (
                    <button
                      key={rail}
                      type="button"
                      className={`wb-chip${payRail === rail ? " is-active" : ""}`}
                      onClick={() => setPayRail(rail)}
                    >
                      <IndianRupee size={12} aria-hidden="true" />
                      <span>{rail}</span>
                    </button>
                  ))}
                </div>

                <table className="wb-table">
                  <thead>
                    <tr>
                      <th>Milestone</th>
                      <th>Share</th>
                      <th>Amount</th>
                      <th>Trigger</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pricing.milestones.map((m) => (
                      <tr key={m.stage}>
                        <td>{m.stage}</td>
                        <td>{m.percent}%</td>
                        <td>{formatInr(m.amountInr)}</td>
                        <td>{m.trigger}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === "signoff" && (
              <div className="wb-signoff-panel">
                <div className="wb-subblock">
                  <h4><ShieldCheck size={14} aria-hidden="true" /> Client Sign-Off Link Preview (`/share/[id]`)</h4>
                  <p>
                    Clients receive an isolated <strong>Client Reviewer</strong> HMAC link showing confirmed scope,
                    INR milestones via <strong>{payRail}</strong>, and open questions — never internal agency drafts.
                  </p>
                  <div className="wb-signoff-mock">
                    <div>
                      <strong>{customMode ? "Custom Scope Sign-Off" : preset.label}</strong>
                      <span>
                        Phase 1 Total: {formatInr(pricing.totalWithGstInr)} ·{" "}
                        {showUsd ? `~$${pricing.usdApprox} USD` : `${pricing.estimatedWeeks}`}
                      </span>
                    </div>
                    <span className="wb-pill is-ok">
                      <CheckCircle2 size={12} aria-hidden="true" /> Ready for Sign-Off
                    </span>
                  </div>
                </div>

                <div className="wb-subblock">
                  <h4><Code2 size={14} aria-hidden="true" /> Generated Coding Spec &amp; ZIP Pack</h4>
                  <pre className="wb-code-snippet">
{`# Deliverables bundled in 1-click ZIP Pack:
1. project-brief.md        (${analysis.completeness}% verified clarity)
2. architecture-and-flows.md (${preset.roles.length} RBAC roles, ${preset.tables.length} tables)
3. delivery-roadmap.md     (${pricing.estimatedWeeks} milestone gates)
4. clarifying-questions.md (English + Hinglish ready)
5. coding-starter-prompt.md + branded client-report.html`}
                  </pre>
                </div>
              </div>
            )}
          </div>

          <div className="workbench-footer">
            <span>Offline ~2 ms · zero AI guesses</span>
            <Link className="btn btn--primary btn--sm" href={`/studio?starter=${preset.starterIdx}`}>
              <span>Open in BriefReady Studio</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
