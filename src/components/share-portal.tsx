"use client";

import type { AnalysisToolPayload, BlueprintDashboardPayload } from "@/components/brief-artifacts";
import type { AgencyBranding } from "@/lib/engine-bridge";
import { formatInr } from "@/lib/india-pricing";
import { AlertCircle, CheckCircle2, Printer, ShieldCheck } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

interface ShareRecord {
  id: string;
  title: string;
  version?: number;
  approvalStatus: "pending" | "approved" | "changes_requested";
  clientName?: string;
  clientNote?: string;
  clientAnswers?: Array<{ question: string; answer: string }>;
  branding?: Partial<AgencyBranding>;
  snapshot?: {
    analysisPayload?: AnalysisToolPayload | null;
    blueprintPayload?: BlueprintDashboardPayload | null;
  };
}

export function SharePortal({ shareId }: { shareId: string }) {
  const searchParams = useSearchParams();
  const urlToken = searchParams.get("token") || "";
  // Kept in a ref so a re-signed token can be used without another page load.
  const tokenRef = useRef(urlToken);
  const [token, setToken] = useState(urlToken);
  const [share, setShare] = useState<ShareRecord | null>(null);
  const [viewerRole, setViewerRole] = useState<string>("client");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [clientName, setClientName] = useState("");
  const [clientNote, setClientNote] = useState("");
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const signatoryRef = useRef<HTMLInputElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);

  // Move the message into view so a failed submit is never silent.
  useEffect(() => {
    if (validationMsg) alertRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [validationMsg]);
  useEffect(() => {
    if (submitError) alertRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [submitError]);
  useEffect(() => {
    if (justSaved) bannerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [justSaved]);

  useEffect(() => {
    if (!urlToken) return;
    tokenRef.current = urlToken;
    fetch(`/api/share/${encodeURIComponent(shareId)}`, {
      headers: { authorization: `Bearer ${urlToken}` },
    })
      .then(async (r) => {
        const j = (await r.json()) as { share?: ShareRecord; viewerRole?: string; error?: string };
        if (!r.ok || !j.share) throw new Error(j.error || "Unable to load shared scope");
        setShare(j.share);
        setViewerRole(j.viewerRole || "client");
        if (j.share.clientName) setClientName(j.share.clientName);
        if (j.share.clientNote) setClientNote(j.share.clientNote);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load sign-off view"))
      .finally(() => setLoading(false));
  }, [shareId, urlToken]);

  if (!token) {
    return (
      <main className="share-shell">
        <div className="share-card share-error">
          <AlertCircle size={20} />
          <div>
            <h1>Access Unavailable</h1>
            <p>Missing access token in sign-off link.</p>
          </div>
        </div>
      </main>
    );
  }

  const submitDecision = async (approvalStatus: "approved" | "changes_requested") => {
    if (!share) return;
    if (approvalStatus === "approved" && !clientName.trim()) {
      setValidationMsg("Please enter your full name as Client Signatory before approving this scope.");
      signatoryRef.current?.focus();
      signatoryRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setValidationMsg(null);
    setSubmitError(null);
    setJustSaved(false);
    setSubmitting(true);
    try {
      const bp = share.snapshot?.blueprintPayload;
      const ap = share.snapshot?.analysisPayload;
      const qList = bp
        ? bp.clarifyingQuestions.map((q) => q.question)
        : (ap?.questionsEnglish || "")
            .split("\n")
            .filter((l) => /^\d+\./.test(l.trim()))
            .map((l) => l.trim());
      const answerList = qList.map((q, idx) => ({ question: q, answer: answers[idx] || "" })).filter((a) => a.answer.trim());

      const r = await fetch(`/api/share/${encodeURIComponent(shareId)}?token=${encodeURIComponent(tokenRef.current)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          approvalStatus,
          clientName,
          clientNote,
          answers: answerList,
        }),
      });
      const j = (await r.json().catch(() => ({}))) as { share?: ShareRecord; clientToken?: string; error?: string };
      if (!r.ok || !j.share) {
        throw new Error(j.error || `Could not save your decision (error ${r.status}). Please try again.`);
      }
      // Signed-token mode hands back the updated link, so a reload keeps the answer.
      if (j.clientToken) {
        tokenRef.current = j.clientToken;
        setToken(j.clientToken);
        try {
          window.history.replaceState(
            null,
            "",
            `/share/${encodeURIComponent(shareId)}?token=${encodeURIComponent(j.clientToken)}`,
          );
        } catch {}
      }
      setShare(j.share);
      setJustSaved(true);
    } catch (e: unknown) {
      // Keep the typed answers on screen so the client can retry.
      setSubmitError(
        e instanceof Error && e.message
          ? `${e.message} Your answers are still here — press the button again.`
          : "Submission failed. Your answers are still here — press the button again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="share-shell">
        <div className="share-card">Loading verified scope sign-off…</div>
      </main>
    );
  }

  if (error || !share) {
    return (
      <main className="share-shell">
        <div className="share-card share-error">
          <AlertCircle size={20} />
          <div>
            <h1>Access Unavailable</h1>
            <p>{error || "This sign-off link is invalid or expired."}</p>
          </div>
        </div>
      </main>
    );
  }

  const brand = {
    agencyName: share.branding?.agencyName || "BriefReady Studio",
    tagline: share.branding?.tagline || "Verified Scope & Product Blueprint",
    accentColor: share.branding?.accentColor || "#e5b869",
    logoMark: share.branding?.logoMark || "B",
    upiNote: share.branding?.upiNote || "",
    footerText: share.branding?.footerText || "Verified with BriefReady",
  };

  const bp = share.snapshot?.blueprintPayload;
  const ap = share.snapshot?.analysisPayload;
  const pricing = bp?.pricingEstimate ?? ap?.pricingEstimate;
  const confirmedItems = ap ? ap.items.filter((i) => i.label === "confirmed") : [];
  const excludedItems = ap ? ap.items.filter((i) => i.label === "excluded") : [];
  const questionsList = bp
    ? bp.clarifyingQuestions.map((q) => ({ q: q.question, why: q.whyItMatters }))
    : (ap?.questionsEnglish || "")
        .split("\n")
        .filter((l) => /^\d+\./.test(l.trim()))
        .map((l) => ({ q: l.replace(/^\d+\.\s*/, ""), why: "Helps finalize quote & delivery date." }));

  return (
    <main className="share-shell">
      <div className="share-wrap">
        <header className="share-header" style={{ borderColor: brand.accentColor }}>
          <div className="share-brand">
            <span className="share-logo" style={{ background: brand.accentColor }}>
              {brand.logoMark}
            </span>
            <div>
              <strong>{brand.agencyName}</strong>
              <p>{brand.tagline}</p>
            </div>
          </div>
          <div className="share-meta-pills">
            <span className="share-role-badge">
              <ShieldCheck size={14} />
              <span>Role: {viewerRole === "owner" ? "Owner Preview" : "Client Reviewer"}</span>
            </span>
            <span className={`share-status-pill is-${share.approvalStatus}`}>
              {share.approvalStatus === "approved"
                ? "Approved for Kickoff"
                : share.approvalStatus === "changes_requested"
                  ? "Changes Requested"
                  : "Pending Sign-Off"}
            </span>
            <button type="button" className="share-print-btn no-print" onClick={() => window.print()}>
              <Printer size={14} />
              <span>Print / PDF</span>
            </button>
          </div>
        </header>

        <section className="share-card">
          <h1>{share.title}</h1>
          {bp?.directionSummary && <p className="share-lead">{bp.directionSummary}</p>}
          {ap && (
            <p className="share-lead">
              Verified scope completeness: <strong>{ap.completeness}%</strong> — {ap.verifiedCount}/{ap.totalItems} quotes verified from client source words.
            </p>
          )}
        </section>

        {confirmedItems.length > 0 && (
          <section className="share-card">
            <h2>Confirmed Scope (Quoted Verbatim)</h2>
            <table className="share-table">
              <thead>
                <tr>
                  <th>Area</th>
                  <th>Confirmed Requirement</th>
                  <th>Client Exact Words</th>
                </tr>
              </thead>
              <tbody>
                {confirmedItems.map((it, idx) => (
                  <tr key={idx}>
                    <td>{it.slotName}</td>
                    <td>{it.value || it.quote}</td>
                    <td>
                      <code>“{it.quote}”</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {bp?.userFlows && bp.userFlows.length > 0 && (
          <section className="share-card">
            <h2>Core User Flows</h2>
            <ol className="share-list">
              {bp.userFlows.map((f, i) => (
                <li key={i}>{f.replace(/^\d+\.\s*/, "")}</li>
              ))}
            </ol>
          </section>
        )}

        {excludedItems.length > 0 && (
          <section className="share-card">
            <h2>Out of Scope (Excluded from Phase 1)</h2>
            <ul className="share-list">
              {excludedItems.map((x, i) => (
                <li key={i}>
                  <strong>{x.value || x.quote}</strong> — client stated “{x.quote}”
                </li>
              ))}
            </ul>
          </section>
        )}

        {pricing && (
          <section className="share-card">
            <h2>Estimate &amp; Milestone Schedule ({pricing.currency})</h2>
            <p className="share-note">
              Phase 1 Estimate: <strong>{formatInr(pricing.recommendedInr)}</strong> ({formatInr(pricing.minInr)} – {formatInr(pricing.maxInr)} + {pricing.gstPercent}% GST ={" "}
              <strong>{formatInr(pricing.totalWithGstInr)}</strong>) · Timeline: <strong>{pricing.estimatedWeeks}</strong>
            </p>
            {brand.upiNote && (
              <p className="share-note">
                <strong>Payment Instructions:</strong> {brand.upiNote}
              </p>
            )}
            <table className="share-table">
              <thead>
                <tr>
                  <th>Milestone</th>
                  <th>Share</th>
                  <th>Amount (Excl. GST)</th>
                  <th>Trigger</th>
                </tr>
              </thead>
              <tbody>
                {pricing.milestones.map((m, i) => (
                  <tr key={i}>
                    <td>{m.stage}</td>
                    <td>{m.percent}%</td>
                    <td>{formatInr(m.amountInr)}</td>
                    <td>{m.trigger}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <section className="share-card no-print">
          <h2>Confirm Details &amp; Submit Sign-Off</h2>
          {share.approvalStatus === "approved" && (
            <div className="share-approved-banner" ref={bannerRef}>
              <CheckCircle2 size={18} />
              <span>
                Approved by <strong>{share.clientName || "Client"}</strong>
                {share.clientNote ? ` — “${share.clientNote}”` : ""}
              </span>
            </div>
          )}

          {questionsList.length > 0 && (
            <div className="share-questions">
              {questionsList.map((item, idx) => (
                <label key={idx} className="share-q-field">
                  <span>
                    {idx + 1}. {item.q}
                  </span>
                  <small>{item.why}</small>
                  <input
                    placeholder="Type your answer…"
                    value={answers[idx] || ""}
                    onChange={(e) => setAnswers((a) => ({ ...a, [idx]: e.target.value }))}
                  />
                </label>
              ))}
            </div>
          )}

          <div className="share-sign-grid">
            <label>
              <span>Your Name (Client Signatory)</span>
              <input
                ref={signatoryRef}
                placeholder="e.g. Rohit Sharma"
                value={clientName}
                aria-invalid={Boolean(validationMsg && !clientName.trim())}
                onChange={(e) => {
                  setClientName(e.target.value);
                  if (validationMsg) setValidationMsg(null);
                }}
              />
            </label>
            <label>
              <span>Notes / Revision Feedback (Optional)</span>
              <input
                placeholder="Any notes before kickoff…"
                value={clientNote}
                onChange={(e) => setClientNote(e.target.value)}
              />
            </label>
          </div>

          {(validationMsg || submitError) && (
            <div role="alert" ref={alertRef} className="share-validation-msg">
              <AlertCircle size={15} aria-hidden="true" />
              <span>{validationMsg || submitError}</span>
            </div>
          )}

          {justSaved && share.approvalStatus !== "approved" && (
            <div className="share-validation-msg share-saved-msg" role="status">
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>Changes requested and saved. The agency can see them now.</span>
            </div>
          )}

          <div className="share-actions">
            <button
              type="button"
              className="share-btn share-btn--secondary"
              disabled={submitting}
              onClick={() => submitDecision("changes_requested")}
            >
              Request Changes
            </button>
            <button
              type="button"
              className="share-btn share-btn--primary"
              style={{ background: brand.accentColor }}
              disabled={submitting}
              onClick={() => submitDecision("approved")}
            >
              {submitting ? "Submitting…" : "Approve Confirmed Scope"}
            </button>
          </div>
        </section>

        <footer className="share-footer">
          <span>{brand.footerText}</span>
          <span>Powered by BriefReady Scope Verifier</span>
        </footer>
      </div>
    </main>
  );
}
