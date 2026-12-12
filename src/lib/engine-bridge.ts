import BriefReady from "../../engine.js";
import {
  buildCodingStarterPromptMarkdown,
  buildPricingMarkdownSection,
  estimateIndiaPricing,
  formatInr,
  type IndiaPricingEstimate,
} from "@/lib/india-pricing";

export interface AgencyBranding {
  agencyName: string;
  tagline: string;
  accentColor: string;
  logoMark: string;
  currency: string;
  gstPercent: number;
  upiNote: string;
  footerText: string;
}

export const DEFAULT_AGENCY_BRANDING: AgencyBranding = {
  agencyName: "BriefReady Studio",
  tagline: "Verified Scope & Product Blueprint",
  accentColor: "#e5b869",
  logoMark: "B",
  currency: "INR",
  gstPercent: 18,
  upiNote: "",
  footerText: "Generated with BriefReady Studio",
};

export interface BriefItem {
  id: string;
  slot: string;
  label: "confirmed" | "unclear" | "excluded" | "superseded" | "resolved";
  quote: string;
  value?: string;
  note?: string;
  start: number;
  end: number;
  verified: boolean;
  ai?: boolean;
  cat?: string;
  approx?: boolean;
  relative?: boolean;
  others?: string[];
}

export interface BriefMissing {
  id: string;
  slot: string;
}

export interface BriefAnalysisResult {
  text: string;
  kind: string;
  messageDate?: string;
  thread: { isThread: boolean; client?: string; messages: number };
  items: BriefItem[];
  missing: BriefMissing[];
  dropped?: number;
  ai?: { added: number; blocked: number };
}

export interface RoadmapPhase {
  phase: string;
  title: string;
  status: "attention" | "confirmed" | "boundary";
  goal: string;
  gate: string;
  points: string[];
}

export interface BlueprintFileEntry {
  path: string;
  purpose: string;
}

export interface BlueprintDashboardInput {
  projectTitle: string;
  mode?: "product_blueprint" | "client_scope" | "qa_guidance";
  category: string;
  directionSummary: string;
  answerToUser?: string;
  readinessPercent: number;
  confirmedCount: number;
  openQuestionsCount: number;
  missingCount: number;
  userFlows: string[];
  systemFlows: string[];
  requiredFiles: BlueprintFileEntry[];
  rememberChecklist: string[];
  missingDecisions: string[];
  clarifyingQuestions: Array<{ question: string; whyItMatters: string; suggestedOptions?: string[] }>;
  roadmap: Array<{ phase: string; title: string; status: string; goal?: string; gate?: string; points: string[] }>;
  rolesMatrix?: Array<{ role: string; permissions: string }>;
  dbTables?: Array<{ name: string; columns: string }>;
  apiRoutes?: Array<{ method: string; path: string; purpose: string }>;
  targetBudgetInr?: number;
  pricingEstimate?: IndiaPricingEstimate;
}

export function buildBlueprintHtmlReport(
  bp: BlueprintDashboardInput,
  pricing: IndiaPricingEstimate,
  branding: AgencyBranding = DEFAULT_AGENCY_BRANDING,
): string {
  const accent = branding.accentColor || "#e5b869";
  const escHtml = (s: string) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${escHtml(bp.projectTitle)} — ${escHtml(branding.agencyName)}</title><style>
    @page{size:A4;margin:16mm}
    body{font-family:system-ui,-apple-system,sans-serif;max-width:920px;margin:32px auto;padding:0 24px;line-height:1.58;color:#18181b;background:#fff}
    .brand{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid ${escHtml(accent)};padding-bottom:14px;margin-bottom:22px}
    .brand-left{display:flex;align-items:center;gap:12px}
    .mark{width:38px;height:38px;border-radius:10px;background:${escHtml(accent)};color:#18181b;display:inline-grid;place-items:center;font-weight:700;font-size:1.1rem}
    h1{font-size:1.6rem;margin:0 0 6px}
    h2{margin-top:26px;padding-bottom:6px;border-bottom:1px solid #e4e4e7;font-size:1.15rem}
    .box{padding:12px 16px;background:#f4f4f5;border-left:4px solid ${escHtml(accent)};border-radius:6px;margin:12px 0}
    table{width:100%;border-collapse:collapse;margin:12px 0;font-size:.9rem}
    th,td{text-align:left;padding:9px 10px;border-bottom:1px solid #e4e4e7;vertical-align:top}
    th{background:#fafafa;font-weight:600}
    .phase{padding:12px 14px;border:1px solid #e4e4e7;border-radius:10px;margin:10px 0}
    .foot{margin-top:32px;padding-top:12px;border-top:1px solid #e4e4e7;font-size:.82rem;color:#52525b;display:flex;justify-content:space-between}
    @media print{body{margin:0;padding:0}.no-print{display:none}}
  </style></head><body>
  <div class="brand">
    <div class="brand-left"><span class="mark">${escHtml(branding.logoMark)}</span><div><strong>${escHtml(branding.agencyName)}</strong><br><small>${escHtml(branding.tagline)}</small></div></div>
    <div><strong>Readiness:</strong> ${bp.readinessPercent}%<br><small>${escHtml(bp.category)}</small></div>
  </div>
  <h1>${escHtml(bp.projectTitle)}</h1>
  <div class="box"><strong>Product Direction:</strong> ${escHtml(bp.directionSummary)}</div>
  ${bp.answerToUser ? `<h2>Guidance &amp; Answers</h2><p>${escHtml(bp.answerToUser)}</p>` : ""}
  <h2>1. Indian Effort &amp; Pricing Estimator (${pricing.currency})</h2>
  <table><tbody>
    <tr><th>Scope Tier</th><td>${escHtml(pricing.tierLabel)}</td></tr>
    <tr><th>Estimated Timeline</th><td>~${pricing.estimatedHours} hrs (${escHtml(pricing.estimatedWeeks)})</td></tr>
    <tr><th>Phase 1 Estimate</th><td><strong>${formatInr(pricing.recommendedInr)}</strong> (${formatInr(pricing.minInr)} – ${formatInr(pricing.maxInr)} / ~$${pricing.usdApprox} USD)</td></tr>
    <tr><th>GST (${pricing.gstPercent}%)</th><td>${formatInr(pricing.gstAmountInr)} (Total: <strong>${formatInr(pricing.totalWithGstInr)}</strong>)</td></tr>
    <tr><th>Payment Rails</th><td>${escHtml(pricing.paymentRailsNote)}${branding.upiNote ? `<br><strong>UPI / Account:</strong> ${escHtml(branding.upiNote)}` : ""}</td></tr>
  </tbody></table>
  <table><thead><tr><th>Milestone</th><th>Share</th><th>Amount</th><th>Release Trigger</th></tr></thead><tbody>
    ${pricing.milestones.map((m) => `<tr><td>${escHtml(m.stage)}</td><td>${m.percent}%</td><td>${formatInr(m.amountInr)}</td><td>${escHtml(m.trigger)}</td></tr>`).join("")}
  </tbody></table>
  <h2>2. User &amp; System Flows</h2>
  <ol>${bp.userFlows.map((f) => `<li>${escHtml(f.replace(/^\d+\.\s*/, ""))}</li>`).join("")}</ol>
  <ul>${bp.systemFlows.map((s) => `<li>${escHtml(s)}</li>`).join("")}</ul>
  <h2>3. Files &amp; Modules Needed</h2>
  <table><thead><tr><th>File / Module</th><th>Purpose</th></tr></thead><tbody>
    ${bp.requiredFiles.map((f) => `<tr><td><code>${escHtml(f.path)}</code></td><td>${escHtml(f.purpose)}</td></tr>`).join("")}
  </tbody></table>
  <h2>4. Phased Build Roadmap</h2>
  ${bp.roadmap.map((p) => `<div class="phase"><strong>${escHtml(p.phase)} — ${escHtml(p.title)}</strong><ul>${p.points.map((pt) => `<li>${escHtml(pt)}</li>`).join("")}</ul></div>`).join("")}
  <h2>5. Remember While Building &amp; Missing Decisions</h2>
  <ul>${bp.rememberChecklist.map((r) => `<li>${escHtml(r)}</li>`).join("")}</ul>
  <ul>${bp.missingDecisions.map((m) => `<li><strong>Missing:</strong> ${escHtml(m)}</li>`).join("")}</ul>
  <div class="foot"><span>${escHtml(branding.footerText)}</span><span>Prepared with BriefReady</span></div>
  </body></html>`;
}

export function buildBlueprintMarkdownExports(
  bp: BlueprintDashboardInput,
  branding: AgencyBranding = DEFAULT_AGENCY_BRANDING,
  pricingOverride?: IndiaPricingEstimate,
) {
  const pricingEstimate =
    pricingOverride ??
    estimateIndiaPricing({
      categoryOrKind: bp.category,
      title: bp.projectTitle,
      featureHints: `${bp.directionSummary} ${bp.userFlows.join(" ")}`,
      clientBudgetText: bp.targetBudgetInr ? String(bp.targetBudgetInr) : undefined,
      featureCount: bp.requiredFiles.length,
      gstPercent: branding.gstPercent,
    });

  const briefLines = [
    `# Product Brief & Direction — ${bp.projectTitle}`,
    "",
    `> **Prepared by:** ${branding.agencyName} | **Direction:** ${bp.directionSummary}`,
    "",
    "| Attribute | Status |",
    "|---|---|",
    `| **Category / Stack** | \`${escMd(bp.category)}\` |`,
    `| **Readiness** | **${bp.readinessPercent}%** defined |`,
    `| **Core Requirements** | ${bp.confirmedCount} defined |`,
    `| **Missing Decisions** | ${bp.missingDecisions.length} open item(s) |`,
    `| **Clarifying Questions** | ${bp.clarifyingQuestions.length} question(s) |`,
    "",
    ...(bp.answerToUser ? ["## Answers to Your Questions & Guidance", "", bp.answerToUser, ""] : []),
    "## What Is Confirmed / Defined",
    "",
    `- **Core Vision:** ${bp.directionSummary}`,
    `- **User Journey Steps Mapped:** ${bp.userFlows.length} step(s)`,
    `- **Required Modules Identified:** ${bp.requiredFiles.length} file(s)`,
    "",
    "## What Is Still Missing",
    "",
    ...(bp.missingDecisions.length
      ? bp.missingDecisions.map((m) => `- ${m}`)
      : ["- All essential decisions for MVP are accounted for."]),
    "",
    buildPricingMarkdownSection(pricingEstimate),
  ];

  const archLines = [
    `# Architecture, Flows & Files — ${bp.projectTitle}`,
    "",
    `> **Category:** \`${bp.category}\` — ${bp.directionSummary}`,
    "",
    "## 1. End-to-End User Flows",
    "",
    ...bp.userFlows.map((f, idx) => `${idx + 1}. ${f.replace(/^\d+\.\s*/, "")}`),
    "",
    "## 2. System & Technical Data Flows",
    "",
    ...bp.systemFlows.map((s, idx) => `${idx + 1}. ${s.replace(/^\d+\.\s*/, "")}`),
    "",
    ...(bp.rolesMatrix && bp.rolesMatrix.length > 0
      ? [
          "## 3. Role-Based Access Rules",
          "",
          "| Role | Permissions |",
          "|---|---|",
          ...bp.rolesMatrix.map((r) => `| **${escMd(r.role)}** | ${escMd(r.permissions)} |`),
          "",
        ]
      : []),
    "## Files & Modules You Will Need",
    "",
    "| File / Module Path | Responsibility |",
    "|---|---|",
    ...bp.requiredFiles.map((f) => `| \`${escMd(f.path)}\` | ${escMd(f.purpose)} |`),
    "",
    "## Things to Remember While Building",
    "",
    ...bp.rememberChecklist.map((r) => `- [ ] ${r}`),
    "",
  ];

  const roadmapLines = [
    `# Phased Build Roadmap — ${bp.projectTitle}`,
    "",
    `> **Current Readiness:** ${bp.readinessPercent}% | **Core Defined:** ${bp.confirmedCount} | **Missing Decisions:** ${bp.missingDecisions.length} | **Target Estimate:** ${formatInr(pricingEstimate.recommendedInr)} (${pricingEstimate.estimatedWeeks})`,
    "",
    ...bp.roadmap.flatMap((p) => [
      `## ${p.phase} — ${p.title}`,
      ...(p.goal ? [`- **Goal:** ${p.goal}`] : []),
      ...(p.gate ? [`- **Sign-off / Exit Gate:** ${p.gate}`] : []),
      "",
      "**Checklist:**",
      ...(p.points.length ? p.points.map((pt) => `- [ ] ${pt}`) : ["- [ ] Finalize phase deliverables"]),
      "",
    ]),
  ];

  const questionLines = [
    `# Clarifying Questions & Quick Options — ${bp.projectTitle}`,
    "",
    "> Answer the questions below in your own words (no technical jargon required). Each point explains how your choice shapes cost, speed, and architecture.",
    "",
    ...bp.clarifyingQuestions.flatMap((q, idx) => [
      `## ${idx + 1}. ${q.question}`,
      "",
      `- **Why this matters:** ${q.whyItMatters}`,
      ...(q.suggestedOptions && q.suggestedOptions.length
        ? q.suggestedOptions.map((opt) => `  - Option: **${opt}**`)
        : []),
      "",
    ]),
  ];

  const codingStarterMarkdown = buildCodingStarterPromptMarkdown({
    projectTitle: bp.projectTitle,
    category: bp.category,
    directionSummary: bp.directionSummary,
    userFlows: bp.userFlows,
    systemFlows: bp.systemFlows,
    requiredFiles: bp.requiredFiles,
    rememberChecklist: bp.rememberChecklist,
    rolesMatrix: bp.rolesMatrix,
    dbTables: bp.dbTables,
    apiRoutes: bp.apiRoutes,
    pricing: pricingEstimate,
  });

  const reportHtml = buildBlueprintHtmlReport(bp, pricingEstimate, branding);

  return {
    pricingEstimate,
    briefMarkdown: briefLines.join("\n"),
    architectureMarkdown: archLines.join("\n"),
    roadmapMarkdown: roadmapLines.join("\n"),
    questionsMarkdown: questionLines.join("\n"),
    codingStarterMarkdown,
    reportHtml,
  };
}

export interface BriefArtifactBundle {
  analysis: BriefAnalysisResult;
  completeness: number;
  confidence: { low: boolean; reasons: string[] };
  pricingEstimate: IndiaPricingEstimate;
  roadmap: RoadmapPhase[];
  userFlows: string[];
  systemFlows: string[];
  requiredFiles: BlueprintFileEntry[];
  rememberChecklist: string[];
  briefMarkdown: string;
  architectureMarkdown: string;
  roadmapMarkdown: string;
  questionsMarkdown: string;
  codingStarterMarkdown: string;
  questionsEnglish: string;
  questionsHinglish: string;
  reportHtml: string;
  analysisJson: string;
}

interface SlotGuidance {
  priority: "P0 — Blocker" | "P1 — Commercial & Handoff";
  riskIfMissing: string;
  recommendedClause: string;
}

const SLOT_GUIDANCE: Record<string, SlotGuidance> = {
  deliverable: {
    priority: "P0 — Blocker",
    riskIfMissing: "Primary output type is undefined; architecture, estimate, and team stack cannot be locked.",
    recommendedClause: "Confirm the exact primary deliverable (e.g., marketing website, web app, mobile app, brand kit).",
  },
  scope: {
    priority: "P0 — Blocker",
    riskIfMissing: "Unbounded page count, screens, or deliverables easily cause silent scope creep.",
    recommendedClause: "Lock an exact list of pages, screens, or asset deliverables in Phase 1 before quoting.",
  },
  features: {
    priority: "P0 — Blocker",
    riskIfMissing: "Interactive features (forms, checkout, integrations, CMS) dominate engineering effort.",
    recommendedClause: "List every Phase 1 workflow explicitly and defer unconfirmed features to a change order.",
  },
  deadline: {
    priority: "P0 — Blocker",
    riskIfMissing: "Without a calendar go-live date, sprint cadence and rush pricing cannot be validated.",
    recommendedClause: "Lock a calendar launch date conditional on timely client asset and feedback turnaround.",
  },
  budget: {
    priority: "P0 — Blocker",
    riskIfMissing: "Effort and architectural trade-offs remain unaligned; risk of wasted proposal cycles.",
    recommendedClause: "Confirm fixed budget ceiling and payment schedule (e.g., 50% kickoff / 50% pre-launch).",
  },
  content: {
    priority: "P1 — Commercial & Handoff",
    riskIfMissing: "Missing copy, product photos, or media is the #1 cause of studio launch delays.",
    recommendedClause: "Specify whether the client provides final copy/media before build or commissions copywriting separately.",
  },
  design: {
    priority: "P1 — Commercial & Handoff",
    riskIfMissing: "Subjective adjectives ('modern', 'clean') lead to misaligned mockups and extra rework.",
    recommendedClause: "Collect 2–3 reference links plus brand colours/fonts before starting visual design.",
  },
  responsibilities: {
    priority: "P1 — Commercial & Handoff",
    riskIfMissing: "Undefined reviewer turnaround and setup duties stall staging approvals.",
    recommendedClause: "Assign a single client point of contact with a 48-hour feedback SLA per milestone.",
  },
  revisions: {
    priority: "P1 — Commercial & Handoff",
    riskIfMissing: "Unlimited open-ended revision loops erode margin and push delivery dates indefinitely.",
    recommendedClause: "Propose 2 consolidated revision rounds per milestone; additional rounds billed as a change request.",
  },
  done: {
    priority: "P1 — Commercial & Handoff",
    riskIfMissing: "Unclear acceptance criteria delay final sign-off and final invoice release.",
    recommendedClause: "Define completion as desktop/mobile responsiveness QA, staging approval, and production deployment.",
  },
  platform: {
    priority: "P1 — Commercial & Handoff",
    riskIfMissing: "Domain, hosting, SSL, CMS, or third-party subscriptions add unexpected cost/ops overhead.",
    recommendedClause: "Confirm target hosting/domain provider and ensure client pays third-party SaaS/API fees directly.",
  },
  ownership: {
    priority: "P1 — Commercial & Handoff",
    riskIfMissing: "Source repository, admin credentials, and IP handoff expectations remain ambiguous.",
    recommendedClause: "Transfer full code repository, admin access, and design assets upon settlement of final invoice.",
  },
};

const esc = (s: string) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);

const escMd = (s: string) => String(s).replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();

export const SLOT_NAMES: Record<string, string> = BriefReady.SLOT_NAME;

const PROMPT_PREFIX_RE =
  /^(?:analyze|separate|extract|generate|create|build|turn|review|scope|parse)\b[^\n]{0,180}:\s*\n\n+([\s\S]+)$/i;

export function stripPromptWrapper(raw: string): string {
  const trimmed = String(raw || "").trim();
  const match = trimmed.match(PROMPT_PREFIX_RE);
  return match && match[1].trim() ? match[1].trim() : raw;
}

export function formatItemDisplay(it: BriefItem): { value: string; statusNote: string } {
  if (it.label === "confirmed") {
    const flags: string[] = [];
    if (it.approx) flags.push("Approximate/capped budget — confirm exact ceiling & payment split");
    if (it.relative) flags.push("Relative phrase — lock exact calendar date before commitment");
    if (it.ai) flags.push("AI-assisted match (verified verbatim)");
    return {
      value: it.value || it.quote,
      statusNote: flags.length ? flags.join("; ") : "Explicitly confirmed in client message",
    };
  }

  if (it.label === "excluded") {
    return {
      value: it.value ? `Excluded: ${it.value}` : `Excluded: ${it.quote}`,
      statusNote: "Client stated not needed — keep outside Phase 1 scope & quote",
    };
  }

  if (it.label === "superseded") {
    return {
      value: it.value ? `${it.value} (overridden)` : `${it.quote} (overridden)`,
      statusNote: "Superseded by a later client update — retained for audit trail only",
    };
  }

  // unclear / future / conflict / choice / style / simple / reldate
  if (it.value) {
    return {
      value: it.value,
      statusNote: it.note || (it.cat === "future" ? "Phase 2 / optional request — quote separately" : "Needs client confirmation"),
    };
  }

  switch (it.cat) {
    case "style":
      return {
        value: `Clarify style "${it.quote}"`,
        statusNote: "Subjective design wording — ask client for 2–3 reference links & palette",
      };
    case "reldate":
      return {
        value: `Confirm date for "${it.quote}"`,
        statusNote: "Relative timeframe — lock exact calendar date and cutoff timezone",
      };
    case "simple":
      return {
        value: `Define scope of "${it.quote}"`,
        statusNote: "Vague complexity modifier — confirm exact page count and included workflows",
      };
    case "urgency":
      return {
        value: `Replace "${it.quote}" with target date`,
        statusNote: "Open urgency phrasing — align on exact go-live date and rush availability",
      };
    case "future":
      return {
        value: `Phase 2 option: "${it.quote}"`,
        statusNote: "Optional / later work — exclude from Phase 1 fixed price unless upgraded",
      };
    case "choice":
      return {
        value: `Option pending: "${it.quote}"`,
        statusNote: "Either/or branch — confirm single direction before architecture/quoting",
      };
    case "delegated":
      return {
        value: `Client delegated ("${it.quote}")`,
        statusNote: "Propose 2–3 concrete options and record client sign-off before building",
      };
    case "conflict":
      return {
        value: `Resolve conflict: "${it.quote}"`,
        statusNote: "Multiple conflicting figures/dates found — confirm authoritative requirement",
      };
    default:
      return {
        value: `Clarify "${it.quote}"`,
        statusNote: it.note || "Ambiguous statement — confirm intent before quoting",
      };
  }
}

export function analyzeRequest(text: string, opts?: { messageDate?: string }): BriefArtifactBundle {
  const cleanText = stripPromptWrapper(text);
  const analysis = BriefReady.analyze(cleanText, {
    messageDate: opts?.messageDate || undefined,
  }) as BriefAnalysisResult;

  const state: Record<string, string> = {};
  const completeness = BriefReady.completeness(analysis, state) as number;
  const confidence = BriefReady.confidence(analysis) as { low: boolean; reasons: string[] };

  const qEnList = BriefReady.questions(analysis, state, "en") as string[];
  const qHiList = BriefReady.questions(analysis, state, "hi") as string[];

  const questionsEnglish = qEnList.length
    ? "Thanks for sharing the details! Before locking the final quote and timeline, could you please confirm a few points?\n\n" +
      qEnList.map((q, i) => `${i + 1}. ${q}`).join("\n")
    : "Thanks! I have every confirmed detail needed to prepare the final quote and begin work.";

  const questionsHinglish = qHiList.length
    ? "Details share karne ke liye thanks! Final quote aur timeline lock karne se pehle bas kuch points confirm kar dijiye:\n\n" +
      qHiList.map((q, i) => `${i + 1}. ${q}`).join("\n")
    : "Thanks! Start karne aur final quote dene ke liye mere paas saari confirmed details aa gayi hain.";

  const confirmed = analysis.items.filter((i) => i.label === "confirmed");
  const unclear = analysis.items.filter((i) => i.label === "unclear" && i.cat !== "future");
  const futureItems = analysis.items.filter((i) => i.label === "unclear" && i.cat === "future");
  const excluded = analysis.items.filter((i) => i.label === "excluded");
  const superseded = analysis.items.filter((i) => i.label === "superseded");
  const verifiedCount = analysis.items.filter((i) => i.verified).length;

  const clientLabel = analysis.thread?.client || "Direct client inquiry";
  const deliverableItem = confirmed.find((i) => i.slot === "deliverable");
  const rawTitle = deliverableItem?.value || deliverableItem?.quote || `Scoped ${analysis.kind} project`;
  const lowerAll = cleanText.toLowerCase();
  const isNgo = /\b(ngo|non-?profit|charity|foundation|trust|social cause|donation)\b/i.test(lowerAll);
  const isCms = /\b(cms|content management|wordpress|strapi|blogging|publish articles|admin panel)\b/i.test(lowerAll);
  const cleanDeliverableTitle = rawTitle
    .replace(/\bngo\b/gi, "NGO")
    .replace(/\bcms\b/gi, "CMS")
    .replace(/\bsaas\b/gi, "SaaS")
    .replace(/\bcrm\b/gi, "CRM");
  const projectTitle =
    isNgo && isCms && !/cms/i.test(cleanDeliverableTitle)
      ? `${cleanDeliverableTitle} (CMS)`
      : cleanDeliverableTitle;
  const p0Missing = analysis.missing.filter((m) => (SLOT_GUIDANCE[m.slot]?.priority || "").startsWith("P0"));
  const blockersCount = unclear.length + p0Missing.length;
  const readinessVerdict =
    blockersCount > 0
      ? `Hold Fixed Quote — Resolve ${blockersCount} blocker(s) (${unclear.length} unclear phrase(s), ${p0Missing.length} missing P0 slot(s)) before locking price or go-live date.`
      : analysis.missing.length > 0
        ? `Ready for Conditional Proposal — Core scope is clear; attach standard terms for ${analysis.missing.length} remaining handoff/commercial slot(s).`
        : "Ready for Sign-Off & Kickoff — All tracked scope slots are verified verbatim.";

  // Deduplicate repeated quote+slot notices inside unclear vs confirmed when building clear rows
  const dedupConfirmed = (() => {
    const seen = new Set<string>();
    return confirmed.filter((it) => {
      const k = `${it.slot}::${(it.value || it.quote).toLowerCase()}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  })();

  const deliverableItems = dedupConfirmed.filter((i) => ["deliverable", "scope", "features"].includes(i.slot));
  const scheduleBudgetItems = dedupConfirmed.filter((i) => ["deadline", "budget", "content", "design", "revisions", "platform", "responsibilities", "done", "ownership"].includes(i.slot));

  // ---------- 1. Comprehensive project-brief.md ----------
  const briefLines: string[] = [
    `# Project Brief & Scope Specification — ${projectTitle}`,
    "",
    `> **Kickoff Readiness:** ${readinessVerdict}`,
    "",
    "| Attribute | Verified Value |",
    "|---|---|",
    `| **Client / Sender** | ${escMd(clientLabel)} |`,
    `| **Request Date** | ${escMd(analysis.messageDate || "Not stamped in message")} |`,
    `| **Project Type** | \`${escMd(analysis.kind)}\` |`,
    `| **Scope Completeness** | **${completeness}%** (${12 - analysis.missing.length}/12 decision slots addressed) |`,
    `| **Quote Verification** | **${verifiedCount}/${analysis.items.length}** citations verified at exact source offsets |`,
    `| **Thread Parsing** | ${analysis.thread?.isThread ? `Multi-speaker thread (${analysis.thread.messages} messages; freelancer turns ignored)` : "Single client message"} |`,
    "",
    "_Evidence integrity guarantee: Confirmed rows below reflect only what the client explicitly wrote. Unconfirmed gaps and studio recommendations are separated explicitly and require client approval._",
    "",
    "---",
    "",
    "## 1. Confirmed Scope & Requirements (Client-Verified)",
    "",
  ];

  if (dedupConfirmed.length === 0) {
    briefLines.push(
      "_No explicit requirements have been confirmed yet. Send the clarifying questions playbook before drafting an estimate._",
      "",
    );
  } else {
    briefLines.push(
      "| Decision Slot | Confirmed Specification | Exact Client Quote | Verification & Constraints |",
      "|---|---|---|---|",
    );
    for (const it of dedupConfirmed) {
      const disp = formatItemDisplay(it);
      briefLines.push(
        `| **${escMd(SLOT_NAMES[it.slot] || it.slot)}** | ${escMd(disp.value)} | “${escMd(it.quote)}” \`@${it.start}\` | ${escMd(disp.statusNote)} |`,
      );
    }
    briefLines.push("");
  }

  if (superseded.length > 0) {
    briefLines.push(
      "## 2. Client Revisions & Superseded Statements (Audit Trail)",
      "",
      "Earlier client messages below were **overridden by later client updates** and are excluded from the active scope/price:",
      "",
      "| Decision Slot | Superseded Statement | Exact Quote (Offset) | Resolution |",
      "|---|---|---|---|",
    );
    for (const s of superseded) {
      briefLines.push(
        `| ${escMd(SLOT_NAMES[s.slot] || s.slot)} | ~~${escMd(s.value || s.quote)}~~ | “${escMd(s.quote)}” \`@${s.start}\` | Overridden by newer client requirement in the same conversation |`,
      );
    }
    briefLines.push("");
  }

  if (excluded.length > 0 || futureItems.length > 0) {
    briefLines.push("## 3. Scope Boundaries (Excluded & Phase 2 Backlog)", "");
    if (excluded.length > 0) {
      briefLines.push("### Explicitly Excluded (Do Not Build or Price in Phase 1)");
      for (const x of excluded) {
        briefLines.push(`- **${SLOT_NAMES[x.slot] || x.slot}:** ${x.value || x.quote} — Client stated: “${x.quote}” \`@${x.start}\``);
      }
      briefLines.push("");
    }
    if (futureItems.length > 0) {
      briefLines.push("### Deferred / Optional (Phase 2 Backlog — Separate Estimate)");
      for (const f of futureItems) {
        briefLines.push(`- **${SLOT_NAMES[f.slot] || f.slot}:** ${f.value || f.quote} — Client stated: “${f.quote}” \`@${f.start}\``);
      }
      briefLines.push("");
    }
  }

  briefLines.push("## 4. Unresolved Ambiguities & Risk Register", "");
  if (unclear.length === 0) {
    briefLines.push("_No vague phrases, relative-date ambiguities, or conflicting statements detected._", "");
  } else {
    briefLines.push(
      "| Slot | Flagged Client Phrase | Why It Creates Delivery Risk | Required Action Before Sign-Off |",
      "|---|---|---|---|",
    );
    for (const u of unclear) {
      const disp = formatItemDisplay(u);
      briefLines.push(
        `| **${escMd(SLOT_NAMES[u.slot] || u.slot)}** | “${escMd(u.quote)}” \`@${u.start}\` | ${escMd(disp.statusNote)} | ${escMd(disp.value)} |`,
      );
    }
    briefLines.push("");
  }

  briefLines.push("## 5. Missing Commercial & Handoff Terms", "");
  if (analysis.missing.length === 0) {
    briefLines.push("_All 12 tracked scope slots are covered._", "");
  } else {
    briefLines.push(
      "> Items below were **not mentioned** by the client. Recommended terms are proposed studio guardrails and must be approved by the client before work begins.",
      "",
      "| Missing Slot | Priority | Risk If Left Unanswered | Recommended Studio Clause (Needs Sign-Off) |",
      "|---|---|---|---|",
    );
    for (const m of analysis.missing) {
      const g = SLOT_GUIDANCE[m.slot] || {
        priority: "P1 — Commercial & Handoff",
        riskIfMissing: "Left unaddressed in the client message.",
        recommendedClause: `Confirm ${SLOT_NAMES[m.slot] || m.slot} in writing before kickoff.`,
      };
      briefLines.push(
        `| **${escMd(SLOT_NAMES[m.slot] || m.slot)}** | ${g.priority} | ${escMd(g.riskIfMissing)} | ${escMd(g.recommendedClause)} |`,
      );
    }
    briefLines.push("");
  }

  if (confidence.low && confidence.reasons.length > 0) {
    briefLines.push("## 6. Engine Confidence Warnings", "");
    for (const reason of confidence.reasons) {
      briefLines.push(`- ${reason}`);
    }
    briefLines.push("");
  }

  const briefMarkdown = briefLines.join("\n");

  // ---------- 2. Phased Roadmap (Interactive Data + Comprehensive Markdown) ----------
  const roadmap: RoadmapPhase[] = [
    {
      phase: "Phase 01",
      title: "Clarifications, Pricing & Scope Lock",
      status: unclear.length + analysis.missing.length > 0 ? "attention" : "confirmed",
      goal: "Eliminate ambiguous phrases, lock commercial boundaries, and obtain written sign-off.",
      gate: "Written client reply confirming P0 clarifications and advance payment milestone.",
      points: [
        ...(unclear.length
          ? unclear.map((u) => {
              const disp = formatItemDisplay(u);
              return `Clarify ${SLOT_NAMES[u.slot] || u.slot}: “${u.quote}” — ${disp.value}`;
            })
          : ["All client-stated terms are unambiguous"]),
        ...p0Missing.map((m) => `Confirm missing P0 term: ${SLOT_NAMES[m.slot] || m.slot}`),
        ...(superseded.length
          ? superseded.map((s) => `Confirm superseded item audit: “${s.quote}” was overridden by newer client instruction`)
          : []),
      ],
    },
    {
      phase: "Phase 02",
      title: "Assets, Design Direction & Architecture Setup",
      status: analysis.missing.some((m) => ["content", "design", "platform"].includes(m.slot)) ? "attention" : "confirmed",
      goal: "Prepare brand direction, collect content/media inputs, and provision staging environment.",
      gate: "Client approves visual direction/wireframe and supplies required copy & media.",
      points: [
        ...(dedupConfirmed.filter((i) => ["design", "content", "platform"].includes(i.slot)).length
          ? dedupConfirmed
              .filter((i) => ["design", "content", "platform"].includes(i.slot))
              .map((i) => `${SLOT_NAMES[i.slot] || i.slot}: ${i.value || i.quote} (“${i.quote}” @${i.start})`)
          : []),
        ...analysis.missing
          .filter((m) => ["design", "content", "platform", "responsibilities"].includes(m.slot))
          .map((m) => `Collect / agree ${SLOT_NAMES[m.slot] || m.slot}: ${SLOT_GUIDANCE[m.slot]?.recommendedClause || ""}`),
      ],
    },
    {
      phase: "Phase 03",
      title: "Core Build & Deliverable Execution",
      status: deliverableItems.length > 0 ? "confirmed" : "attention",
      goal: `Build and integrate all verified deliverables for ${projectTitle}.`,
      gate: "Internal QA pass on desktop & mobile viewports plus verified staging URL preview.",
      points: deliverableItems.length
        ? [
            ...deliverableItems.map((c) => `Build ${SLOT_NAMES[c.slot] || c.slot}: ${c.value || c.quote} (“${c.quote}” @${c.start})`),
            ...scheduleBudgetItems
              .filter((s) => s.slot === "deadline" || s.slot === "budget")
              .map((s) => `Track ${SLOT_NAMES[s.slot] || s.slot} constraint: ${s.value || s.quote} (“${s.quote}” @${s.start})`),
          ]
        : ["Awaiting confirmed deliverable & page/feature list from client before build starts"],
    },
    {
      phase: "Phase 04",
      title: "Client Review, Revisions & Production Handoff",
      status: "boundary",
      goal: "Execute structured review rounds, verify acceptance criteria, and enforce scope boundaries.",
      gate: "Final staging sign-off, settlement of balance payment, and repository/credential transfer.",
      points: [
        ...(dedupConfirmed.some((i) => i.slot === "revisions")
          ? dedupConfirmed
              .filter((i) => i.slot === "revisions")
              .map((r) => `Honor client revision limit: ${r.value || r.quote} (“${r.quote}” @${r.start})`)
          : ["Enforce proposed revision cap (recommend 2 consolidated rounds before extra billing)"]),
        ...(excluded.length
          ? excluded.map((x) => `Hold out of scope: ${x.value || x.quote} (“${x.quote}” @${x.start})`)
          : []),
        ...(futureItems.length
          ? futureItems.map((f) => `Quote separately for Phase 2 backlog: ${f.value || f.quote} (“${f.quote}” @${f.start})`)
          : []),
        "Confirm production readiness, domain/SSL/DNS checks, and asset ownership handoff",
      ],
    },
  ];

  const roadmapLines: string[] = [
    `# Phased Delivery Roadmap & Sign-Off Plan — ${projectTitle}`,
    "",
    `> **Status:** ${completeness}% Scope Verified | **Blockers:** ${blockersCount} | **Quotes Verified:** ${verifiedCount}/${analysis.items.length}`,
    "",
    "| Metric | Detail |",
    "|---|---|",
    `| **Primary Target** | ${escMd(projectTitle)} (\`${escMd(analysis.kind)}\`) |`,
    `| **Timeline / Deadline** | ${escMd(scheduleBudgetItems.filter((i) => i.slot === "deadline").map((i) => `${i.value || i.quote} (“${i.quote}”)`).join("; ") || "Not specified — clarify before promising launch")} |`,
    `| **Budget & Payment** | ${escMd(scheduleBudgetItems.filter((i) => i.slot === "budget").map((i) => `${i.value || i.quote} (“${i.quote}”)`).join("; ") || "Not specified — confirm budget & advance terms")} |`,
    `| **Explicit Exclusions** | ${excluded.length ? escMd(excluded.map((e) => e.value || e.quote).join(", ")) : "None explicitly stated"} |`,
    "",
    "---",
    "",
  ];

  for (const phase of roadmap) {
    roadmapLines.push(
      `## ${phase.phase} — ${phase.title}`,
      "",
      `- **Objective:** ${phase.goal}`,
      `- **Completion / Sign-Off Gate:** ${phase.gate}`,
      "",
      "**Checklist:**",
      ...(phase.points.length ? phase.points.map((pt) => `- [ ] ${pt}`) : ["- [x] No open tasks in this phase"]),
      "",
    );
  }

  roadmapLines.push(
    "## Scope Boundary & Change-Control Matrix",
    "",
    "| Category | Items | Handling Rule |",
    "|---|---|---|",
    `| **Confirmed Phase 1 Scope** | ${escMd(deliverableItems.map((i) => i.value || i.quote).join("; ") || "Pending deliverable confirmation")} | Included in Phase 1 agreement |`,
    `| **Needs Clarification First** | ${escMd(unclear.map((u) => `“${u.quote}” (${SLOT_NAMES[u.slot] || u.slot})`).join("; ") || "None")} | Hold fixed estimate until answered |`,
    `| **Phase 2 / Optional** | ${escMd(futureItems.map((f) => `${f.value || f.quote} (“${f.quote}”)`).join("; ") || "None")} | Separate quote after Phase 1 launch |`,
    `| **Excluded by Client** | ${escMd(excluded.map((x) => `${x.value || x.quote} (“${x.quote}”)`).join("; ") || "None")} | Do not include unless written change order |`,
    "",
  );

  const roadmapMarkdown = roadmapLines.join("\n");

  // ---------- 3. Client Clarifying Questions Playbook (Markdown) ----------
  const questionDetails: Array<{ question: string; priority: string; reason: string }> = qEnList.map((q, idx) => ({
    question: q,
    priority: idx < Math.max(2, blockersCount) ? "P0 — Ask before quoting" : "P1 — Confirm before kickoff",
    reason: "Prevents scope drift, unpriced rework, or launch delays.",
  }));

  // ---------- 3b. Architecture, Flows, Required Files & Build Reminders ----------
  const featureText = `${dedupConfirmed.map((i) => (i.value || i.quote).toLowerCase()).join(" ")} ${lowerAll}`;
  const hasBooking = /\b(booking|appointment|schedule|slot|clinic|doctor|patient)\b/.test(featureText);
  const hasOrdering = /\b(order|cart|checkout|menu|shop|store|ecommerce|boutique|kurti)\b/.test(featureText);
  const hasDonation = /\b(donat|fundrais|volunteer|80g|receipt)\b/.test(featureText) || isNgo;
  const hasContact = /\b(contact|form|lead|inquiry|whatsapp)\b/.test(featureText);
  const hasAuth =
    (isCms || /\b(login|auth|account|dashboard|portal|admin|editor|role)\b/.test(featureText)) &&
    !excluded.some((x) => /login|auth/.test(x.quote.toLowerCase()));

  const userFlows: string[] = isCms || isNgo
    ? [
        `1. Entry & Mission Discovery: Supporter or visitor lands on ${projectTitle} homepage to see mission, active programs, and impact metrics.`,
        ...(hasDonation
          ? ["2. Programs, Donations & Volunteering: Visitor explores cause pages and submits a donation/UPI pledge or volunteer application."]
          : ["2. Dynamic Content Browsing: Visitor filters published articles, events, media galleries, and announcements cleanly."]),
        "3. CMS Content Publishing: Program Editor signs into the protected CMS dashboard to draft, preview, and publish pages/posts without developer help.",
        "4. Role-Based Governance: NGO Admin reviews pending inquiries, manages editor permissions, and exports donor/volunteer reports.",
      ]
    : [
        `1. Entry & Discovery: Visitor lands on the primary ${analysis.kind === "mobile" ? "mobile onboarding screen" : "home page"} and sees the core value proposition for ${projectTitle}.`,
        ...(hasOrdering
          ? [
              "2. Browse & Cart: User filters catalog items, reviews pricing/sizing, adds selections to cart, and enters delivery details.",
              "3. Order Confirmation: Checkout validates payment/COD and triggers WhatsApp/email confirmation without breaking offline resilience.",
            ]
          : hasBooking
            ? [
                "2. Service & Slot Selection: User picks a service/doctor, views real-time availability, and selects a date/time slot.",
                "3. Booking Confirmation: System locks slot atomically and dispatches instant WhatsApp/email confirmation.",
              ]
            : hasContact
              ? [
                  "2. Explore Services & Proof: Visitor reviews services, portfolio/work examples, and FAQs.",
                  "3. Lead Capture: Visitor submits validated contact/inquiry form or taps WhatsApp CTA with instant confirmation feedback.",
                ]
              : [
                  `2. Core Workflow: User completes the primary task inside ${projectTitle} with clear visual feedback and zero dead ends.`,
                  "3. Outcome & Follow-Up: User receives confirmation, summary, or exported deliverable.",
                ]),
        ...(hasAuth
          ? ["4. Authenticated Workspace: Returning users sign in via secure session/JWT to manage saved state or role-scoped admin actions."]
          : ["4. Admin & Lead Handoff: Project owner receives structured notifications cleanly via configured email/webhook channel."]),
      ];

  const systemFlows: string[] = isCms || isNgo
    ? [
        "Public SSR Pages (Next.js App Router) -> Fetches published CMS pages, causes, and events with fast SEO metadata.",
        "Protected CMS API (`/api/cms/*`) -> Enforces Editor/Admin role checks and Zod schema validation before DB writes.",
        "Media & Form Handlers -> Sanitizes volunteer/donation forms, rate-limits submissions, and triggers confirmation alerts.",
        "Audit & Readiness -> Exposes `/api/health` readiness check and logs content publish events cleanly without PII.",
      ]
    : [
        "UI Client (Next.js / React) -> Validates form & query payloads with strict schema validation (Zod).",
        "API Route / Server Layer -> Checks rate limits, sanitizes inputs, and runs business rules deterministically.",
        "Persistence / Notifications -> Stores confirmed state in database/storage and triggers transactional email or WhatsApp webhooks.",
        "Monitoring & Health -> Exposes `/api/health` readiness endpoint and structured error telemetry (never logging PII).",
      ];

  const requiredFiles: BlueprintFileEntry[] = isCms || isNgo
    ? [
        { path: "src/app/page.tsx", purpose: `Public homepage showcasing mission, active initiatives, and primary CTAs for ${projectTitle}` },
        { path: "src/app/causes/[slug]/page.tsx", purpose: "Dynamic CMS-driven program, story, and impact detail pages (SEO-ready)" },
        { path: "src/app/admin/cms/page.tsx", purpose: "Protected CMS workspace to create, edit, schedule, and publish pages & posts" },
        { path: "src/app/api/cms/posts/route.ts", purpose: "Role-authenticated CMS CRUD API with Zod validation and slug sanitization" },
        { path: "src/lib/cms-schema.ts", purpose: "Database schema for pages, posts, categories, media assets, and audit logs" },
        { path: "src/lib/auth.ts", purpose: "Session verification & RBAC roles (Admin vs Content Editor vs Public Viewer)" },
        { path: "src/app/api/health/route.ts", purpose: "Production healthcheck route for uptime & Render/Vercel monitoring" },
      ]
    : [
        { path: "src/app/page.tsx", purpose: `Primary landing experience & core CTA for ${projectTitle}` },
        ...(hasOrdering || hasBooking || hasContact
          ? [
              { path: "src/app/api/submit/route.ts", purpose: "Server endpoint validating submissions/orders with rate-limiting" },
              { path: "src/lib/validation.ts", purpose: "Strict Zod schemas blocking malformed payloads & XSS" },
            ]
          : []),
        ...(hasAuth
          ? [
              { path: "src/lib/auth.ts", purpose: "Session authentication, CSRF checks & role authorization" },
              { path: "src/app/dashboard/page.tsx", purpose: "Protected admin/user management workspace" },
            ]
          : []),
        { path: "src/lib/env.ts", purpose: "Centralized environment variable validation (keys stay server-only)" },
        { path: "src/app/api/health/route.ts", purpose: "Production healthcheck route for uptime & deploy readiness" },
        { path: "README.md + .env.example", purpose: "Setup instructions & required secret template (never commit .env)" },
      ];

  const rememberChecklist: string[] = [
    "Keep all API keys and webhook secrets strictly in server routes (never expose secrets in client components).",
    "Validate every form & API input on both client UX and server route handlers.",
    "Design loading, empty, validation-error, and offline fallback states for every user action.",
    ...(isCms
      ? ["Separate Public Reader access from Editor/Admin CMS write privileges with explicit role checks on every mutation."]
      : []),
    ...(excluded.length
      ? [`Enforce client exclusion boundaries: do NOT bundle ${excluded.map((x) => x.value || x.quote).join(", ")} into Phase 1.`]
      : []),
    ...(analysis.missing.length
      ? [`Confirm owner/handoff terms before deploy (${analysis.missing.slice(0, 4).map((m) => SLOT_NAMES[m.slot] || m.slot).join(", ")}).`]
      : []),
    "Verify mobile responsiveness (375px) and production build (`npm run build`) prior to public launch.",
  ];

  const budgetQuote = scheduleBudgetItems.find((i) => i.slot === "budget")?.quote || scheduleBudgetItems.find((i) => i.slot === "budget")?.value;
  const pricingEstimate = estimateIndiaPricing({
    categoryOrKind: analysis.kind,
    title: projectTitle,
    featureHints: featureText,
    clientBudgetText: budgetQuote,
    featureCount: deliverableItems.length,
    hasPhase2: futureItems.length > 0,
  });

  const codingStarterMarkdown = buildCodingStarterPromptMarkdown({
    projectTitle,
    category: analysis.kind,
    directionSummary: `Build verified ${projectTitle} deliverables (${analysis.kind}) strictly honoring client exclusions and confirmed requirements.`,
    userFlows,
    systemFlows,
    requiredFiles,
    rememberChecklist,
    pricing: pricingEstimate,
  });

  const architectureMarkdown = [
    `# Direction, Flows & Build Blueprint — ${projectTitle}`,
    "",
    `> **Recommended Product & Technical Direction:** Build ${projectTitle} (\`${analysis.kind}\`) using a modular, validation-first architecture that separates confirmed Phase 1 workflows from future Phase 2 expansions.`,
    "",
    "## 1. End-to-End User Flows",
    "",
    ...userFlows.map((f) => `- ${f}`),
    "",
    "## 2. System & Data Flow",
    "",
    ...systemFlows.map((s, idx) => `${idx + 1}. ${s}`),
    "",
    "## 3. Files & Modules You Will Need",
    "",
    "| File / Module Path | Purpose |",
    "|---|---|",
    ...requiredFiles.map((rf) => `| \`${escMd(rf.path)}\` | ${escMd(rf.purpose)} |`),
    "",
    "## 4. Things to Remember While Building",
    "",
    ...rememberChecklist.map((r) => `- [ ] ${r}`),
    "",
    "## 5. Decisions Still Missing Before Full Production",
    "",
    ...(analysis.missing.length
      ? analysis.missing.map((m) => `- **${SLOT_NAMES[m.slot] || m.slot}:** ${SLOT_GUIDANCE[m.slot]?.recommendedClause || "Needs confirmation"}`)
      : ["- [x] All core tracked decisions are covered."]),
    "",
    buildPricingMarkdownSection(pricingEstimate),
  ].join("\n");

  const questionsMarkdown = [
    `# Client Clarifying Questions Playbook — ${projectTitle}`,
    "",
    `> Send the numbered message below directly on WhatsApp or Email to resolve **${qEnList.length} open question(s)** before locking the final estimate.`,
    "",
    "## 1. Ready-to-Send Client Message (English)",
    "",
    ...questionsEnglish.split("\n").map((l) => (l.trim() ? `> ${l}` : ">")),
    "",
    "## 2. Ready-to-Send Client Message (Hinglish)",
    "",
    ...questionsHinglish.split("\n").map((l) => (l.trim() ? `> ${l}` : ">")),
    "",
    ...(questionDetails.length
      ? [
          "## 3. Question Priority & Risk Impact",
          "",
          "| # | Priority | Question | Why It Matters |",
          "|---|---|---|---|",
          ...questionDetails.map((d, i) => `| ${i + 1} | ${d.priority} | ${escMd(d.question)} | ${d.reason} |`),
          "",
        ]
      : []),
  ].join("\n");

  // ---------- 4. Standalone Printable HTML Report ----------
  const evidenceRowsHtml = analysis.items
    .map((it) => {
      const disp = formatItemDisplay(it);
      return `<tr><td><strong>${esc(SLOT_NAMES[it.slot] || it.slot)}</strong></td><td><span class="badge badge--${esc(it.label)}">${esc(it.label)}</span></td><td>${esc(disp.value)}<br><small>${esc(disp.statusNote)}</small></td><td><code>“${esc(it.quote)}”</code> <small>@${it.start}</small></td></tr>`;
    })
    .join("");

  const missingRowsHtml = analysis.missing
    .map((m) => {
      const g = SLOT_GUIDANCE[m.slot];
      return `<tr><td><strong>${esc(SLOT_NAMES[m.slot] || m.slot)}</strong></td><td>${esc(g?.priority || "P1")}</td><td>${esc(g?.riskIfMissing || "Not mentioned")}</td><td>${esc(g?.recommendedClause || "")}</td></tr>`;
    })
    .join("");

  const roadmapHtml = roadmap
    .map(
      (p) =>
        `<div class="phase"><h3>${esc(p.phase)} — ${esc(p.title)}</h3><p><strong>Objective:</strong> ${esc(p.goal)}<br><strong>Sign-off gate:</strong> ${esc(p.gate)}</p><ul>${p.points
          .map((pt) => `<li>${esc(pt)}</li>`)
          .join("")}</ul></div>`,
    )
    .join("");

  const reportHtml = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>BriefReady Report — ${esc(projectTitle)}</title><style>@page{size:A4;margin:16mm}body{font-family:system-ui,-apple-system,sans-serif;max-width:920px;margin:40px auto;padding:0 24px;line-height:1.58;color:#18181b;background:#fff}h1{font-size:1.75rem;margin-bottom:6px}h2{margin-top:32px;padding-bottom:6px;border-bottom:1px solid #e4e4e7;font-size:1.2rem}h3{font-size:1rem;margin-bottom:6px}.meta{display:flex;gap:18px;flex-wrap:wrap;padding:12px 16px;background:#f4f4f5;border-radius:10px;font-size:.9rem;margin:14px 0}.verdict{padding:12px 16px;background:#fef3c7;border-left:4px solid #d97706;border-radius:6px;margin:14px 0;font-size:.94rem}table{width:100%;border-collapse:collapse;margin:14px 0;font-size:.9rem}th,td{text-align:left;padding:10px;border-bottom:1px solid #e4e4e7;vertical-align:top}th{background:#fafafa;font-weight:600}.badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:.75rem;font-weight:600}.badge--confirmed{background:#dcfce7;color:#166534}.badge--unclear{background:#fef3c7;color:#92400e}.badge--excluded{background:#fee2e2;color:#991b1b}.badge--superseded{background:#e4e4e7;color:#3f3f46}.phase{padding:14px 16px;border:1px solid #e4e4e7;border-radius:10px;margin:12px 0}.qbox{white-space:pre-wrap;background:#f8fafc;border:1px solid #cbd5e1;padding:14px 16px;border-radius:8px;font-size:.92rem}small{color:#52525b}@media print{body{margin:0;padding:0}}</style></head><body><h1>BriefReady Scope &amp; Verification Report — ${esc(projectTitle)}</h1><div class="meta"><span><strong>Client:</strong> ${esc(clientLabel)}</span><span><strong>Job Type:</strong> ${esc(analysis.kind)}</span><span><strong>Completeness:</strong> ${completeness}%</span><span><strong>Verified Quotes:</strong> ${verifiedCount}/${analysis.items.length}</span><span><strong>Estimated Band:</strong> ${formatInr(pricingEstimate.recommendedInr)} (${esc(pricingEstimate.estimatedWeeks)})</span></div><div class="verdict"><strong>Readiness Verdict:</strong> ${esc(readinessVerdict)}</div><h2>1. Extracted Evidence &amp; Quote Verification</h2><table><thead><tr><th>Decision Slot</th><th>Status</th><th>Normalized Specification &amp; Notes</th><th>Exact Client Quote</th></tr></thead><tbody>${evidenceRowsHtml || '<tr><td colspan="4">No explicit items extracted yet.</td></tr>'}</tbody></table>${analysis.missing.length ? `<h2>2. Missing Terms &amp; Risk Register (${analysis.missing.length})</h2><table><thead><tr><th>Slot</th><th>Priority</th><th>Delivery Risk</th><th>Recommended Clause</th></tr></thead><tbody>${missingRowsHtml}</tbody></table>` : ""}<h2>3. Indian Effort &amp; Milestone Estimate (${pricingEstimate.currency})</h2><table><thead><tr><th>Milestone</th><th>Share</th><th>Amount (Excl. GST)</th><th>Trigger</th></tr></thead><tbody>${pricingEstimate.milestones.map((m) => `<tr><td>${esc(m.stage)}</td><td>${m.percent}%</td><td>${formatInr(m.amountInr)}</td><td>${esc(m.trigger)}</td></tr>`).join("")}</tbody></table><h2>4. Phased Delivery Roadmap</h2>${roadmapHtml}<h2>5. Client Clarifying Questions (English)</h2><div class="qbox">${esc(questionsEnglish)}</div><h2>6. Client Clarifying Questions (Hinglish)</h2><div class="qbox">${esc(questionsHinglish)}</div></body></html>`;

  const analysisJson = JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      projectTitle,
      readinessVerdict,
      client: clientLabel,
      jobType: analysis.kind,
      completeness,
      pricingEstimate,
      messageDate: analysis.messageDate || null,
      thread: analysis.thread,
      items: analysis.items.map((it) => {
        const disp = formatItemDisplay(it);
        return {
          slot: it.slot,
          slotName: SLOT_NAMES[it.slot] || it.slot,
          label: it.label,
          quote: it.quote,
          value: disp.value,
          statusNote: disp.statusNote,
          start: it.start,
          end: it.end,
          verified: !!it.verified,
        };
      }),
      missing: analysis.missing.map((m) => ({
        slot: m.slot,
        slotName: SLOT_NAMES[m.slot] || m.slot,
        ...(SLOT_GUIDANCE[m.slot] || {}),
      })),
      roadmap,
      userFlows,
      systemFlows,
      requiredFiles,
      rememberChecklist,
    },
    null,
    2,
  );

  return {
    analysis,
    completeness,
    confidence,
    pricingEstimate,
    roadmap,
    userFlows,
    systemFlows,
    requiredFiles,
    rememberChecklist,
    briefMarkdown,
    architectureMarkdown,
    roadmapMarkdown,
    questionsMarkdown,
    codingStarterMarkdown,
    questionsEnglish,
    questionsHinglish,
    reportHtml,
    analysisJson,
  };
}
