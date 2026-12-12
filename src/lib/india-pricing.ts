export interface MilestoneItem {
  stage: string;
  percent: number;
  amountInr: number;
  trigger: string;
}

export interface IndiaPricingEstimate {
  currency: "INR";
  tierLabel: string;
  minInr: number;
  maxInr: number;
  recommendedInr: number;
  gstPercent: number;
  gstAmountInr: number;
  totalWithGstInr: number;
  usdApprox: number;
  estimatedWeeks: string;
  estimatedHours: number;
  phase2AddonInr: number;
  milestones: MilestoneItem[];
  paymentRailsNote: string;
  marketAssumptions: string[];
}

export function formatInr(amount: number): string {
  return "₹" + Math.round(amount).toLocaleString("en-IN");
}

/** Reads a timeline choice such as "2-4 weeks MVP" or "5-7 days". */
export function timelineLabelToWeeks(label?: string | null): { label: string; minWeeks: number; maxWeeks: number } | null {
  if (!label) return null;
  const m = String(label).match(/(\d+)\s*(?:-|–|to)\s*(\d+)\s*(day|days|week|weeks)/i);
  if (!m) return null;
  const min = Number(m[1]);
  const max = Number(m[2]);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) return null;
  if (m[3].toLowerCase().startsWith("day")) {
    return { label: `${min}–${max} days`, minWeeks: min / 7, maxWeeks: max / 7 };
  }
  return { label: `${min}–${max} weeks`, minWeeks: min, maxWeeks: max };
}

function buildMilestones(recommendedInr: number): MilestoneItem[] {
  return recommendedInr >= 40000
    ? [
        { stage: "Milestone 1 — Kickoff & Architecture Sign-Off", percent: 40, amountInr: Math.round(recommendedInr * 0.4), trigger: "Signed brief + initial wireframe/DB approval" },
        { stage: "Milestone 2 — Core Build & Staging Demo", percent: 30, amountInr: Math.round(recommendedInr * 0.3), trigger: "Working staging URL with primary flows verified" },
        { stage: "Milestone 3 — QA, Launch & Handover", percent: 30, amountInr: recommendedInr - Math.round(recommendedInr * 0.4) - Math.round(recommendedInr * 0.3), trigger: "Final sign-off, repo transfer & go-live" },
      ]
    : [
        { stage: "Milestone 1 — Kickoff Advance", percent: 50, amountInr: Math.round(recommendedInr * 0.5), trigger: "Scope locked & starter assets received" },
        { stage: "Milestone 2 — Final Delivery & Handoff", percent: 50, amountInr: recommendedInr - Math.round(recommendedInr * 0.5), trigger: "Staging approval & live deployment" },
      ];
}

/**
 * Re-applies a chosen budget, timeline and GST setting to an existing estimate.
 * Every surface (dashboard, brief files, /share) reads the result of this call.
 */
export function refineIndiaPricingEstimate(
  est: IndiaPricingEstimate,
  opts: { budgetInr?: number | null; timelineLabel?: string | null; gstPercent?: number | null },
): IndiaPricingEstimate {
  const timeline = timelineLabelToWeeks(opts.timelineLabel);
  const oldWeeks = timelineLabelToWeeks(est.estimatedWeeks);
  const oldMid = oldWeeks ? (oldWeeks.minWeeks + oldWeeks.maxWeeks) / 2 : null;
  const newMid = timeline ? (timeline.minWeeks + timeline.maxWeeks) / 2 : null;

  let estimatedHours = est.estimatedHours;
  if (oldMid && newMid) {
    estimatedHours = Math.max(8, Math.round((est.estimatedHours * newMid) / oldMid / 4) * 4);
  }

  let recommendedInr = est.recommendedInr;
  const budget = Number(opts.budgetInr);
  if (Number.isFinite(budget) && budget >= 3000) recommendedInr = Math.round(budget / 1000) * 1000;

  const gstPercent = typeof opts.gstPercent === "number" ? opts.gstPercent : est.gstPercent;
  const gstAmountInr = Math.round((recommendedInr * gstPercent) / 100);
  const hourlyRate = Math.max(1, Math.round(recommendedInr / Math.max(1, estimatedHours)));

  return {
    ...est,
    minInr: Math.round((recommendedInr * 0.85) / 500) * 500,
    maxInr: Math.round((recommendedInr * 1.15) / 500) * 500,
    recommendedInr,
    gstPercent,
    gstAmountInr,
    totalWithGstInr: recommendedInr + gstAmountInr,
    usdApprox: Math.round(recommendedInr / 85),
    estimatedWeeks: timeline ? timeline.label : est.estimatedWeeks,
    estimatedHours,
    phase2AddonInr: Math.round((recommendedInr * 0.35) / 1000) * 1000,
    milestones: buildMilestones(recommendedInr),
    marketAssumptions: [
      `Benchmark band assumes Indian freelance/boutique studio blend (~${formatInr(hourlyRate)}/hr across ~${estimatedHours} hrs).`,
      ...est.marketAssumptions.slice(1),
    ],
  };
}

function parseClientBudgetInr(text?: string): number | null {
  if (!text) return null;
  const s = text.toLowerCase().replace(/,/g, "");
  const lakh = s.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lac|l)\b/);
  if (lakh) return Math.round(parseFloat(lakh[1]) * 100000);
  const hazar = s.match(/(\d+(?:\.\d+)?)\s*(?:k|hazaar|हज़ार)\b/);
  if (hazar) return Math.round(parseFloat(hazar[1]) * 1000);
  const num = s.match(/(?:₹|rs\.?|inr)?\s*(\d{4,7})/);
  if (num) return Math.round(parseInt(num[1], 10));
  return null;
}

export function estimateIndiaPricing(opts: {
  categoryOrKind: string;
  title?: string;
  featureHints?: string;
  clientBudgetText?: string;
  featureCount?: number;
  hasPhase2?: boolean;
  gstPercent?: number;
}): IndiaPricingEstimate {
  const txt = `${opts.categoryOrKind} ${opts.title || ""} ${opts.featureHints || ""}`.toLowerCase();
  const isSaaS = /saas|platform|multi-clinic|marketplace|uber|booking|ehr|crm|portal|subscription/.test(txt);
  const isMobile = /mobile|android|ios|app|flutter|react native/.test(txt);
  const isEcommerce = /order|cart|checkout|ecommerce|shop|catalog|payment/.test(txt);
  const isLogoOrDesign = /logo|brand|poster|design|banner/.test(txt) && !/website|app|saas/.test(txt);
  const isContent = /content|copy|resume|blog|rewrite/.test(txt) && !/website|app|saas/.test(txt);

  let baseHours = 36;
  let hourlyInr = 1200; // Realistic Indian skilled freelancer / boutique studio blend
  let tierLabel = "Custom Website / Web App";
  let estimatedWeeks = "2–3 weeks";

  if (isLogoOrDesign) {
    baseHours = 16;
    hourlyInr = 900;
    tierLabel = "Brand & Visual Identity";
    estimatedWeeks = "5–7 days";
  } else if (isContent) {
    baseHours = 12;
    hourlyInr = 850;
    tierLabel = "Content & Positioning Pack";
    estimatedWeeks = "4–6 days";
  } else if (isSaaS) {
    baseHours = 110;
    hourlyInr = 1500;
    tierLabel = "Full-Stack SaaS / Marketplace MVP";
    estimatedWeeks = "5–7 weeks";
  } else if (isMobile) {
    baseHours = 95;
    hourlyInr = 1450;
    tierLabel = "Cross-Platform Mobile App MVP";
    estimatedWeeks = "4–6 weeks";
  } else if (isEcommerce) {
    baseHours = 52;
    hourlyInr = 1250;
    tierLabel = "Commerce & Ordering Web App";
    estimatedWeeks = "3–4 weeks";
  }

  const featureEffort = Math.min(48, (opts.featureCount || 0) * 6);
  const estimatedHours = baseHours + featureEffort;

  let recommendedInr = Math.round((estimatedHours * hourlyInr) / 1000) * 1000;
  let minInr = Math.round((recommendedInr * 0.82) / 1000) * 1000;
  let maxInr = Math.round((recommendedInr * 1.25) / 1000) * 1000;

  const parsedBudget = parseClientBudgetInr(opts.clientBudgetText);
  if (parsedBudget && parsedBudget >= 3000) {
    recommendedInr = parsedBudget;
    minInr = Math.round((parsedBudget * 0.85) / 500) * 500;
    maxInr = Math.round((parsedBudget * 1.15) / 500) * 500;
  }

  const gstPercent = typeof opts.gstPercent === "number" ? opts.gstPercent : 18;
  const gstAmountInr = Math.round((recommendedInr * gstPercent) / 100);
  const totalWithGstInr = recommendedInr + gstAmountInr;
  const usdApprox = Math.round(recommendedInr / 85);
  const phase2AddonInr = opts.hasPhase2 ? Math.round((recommendedInr * 0.45) / 1000) * 1000 : Math.round((recommendedInr * 0.35) / 1000) * 1000;

  const milestones = buildMilestones(recommendedInr);

  return {
    currency: "INR",
    tierLabel,
    minInr,
    maxInr,
    recommendedInr,
    gstPercent,
    gstAmountInr,
    totalWithGstInr,
    usdApprox,
    estimatedWeeks,
    estimatedHours,
    phase2AddonInr,
    milestones,
    paymentRailsNote: "Ready for UPI / Bank Transfer (NEFT/IMPS), Razorpay, Instamojo links, or Stripe (international cards).",
    marketAssumptions: [
      `Benchmark band assumes Indian freelance/boutique studio blend (~${formatInr(hourlyInr)}/hr across ~${estimatedHours} hrs).`,
      `Phase 1 base covers ${tierLabel}; third-party fees (domain, cloud hosting, WhatsApp API, Razorpay/Instamojo MDR) are paid directly by the product owner.`,
      `GST (${gstPercent}%) applies when billing via a GST-registered Indian agency/company.`,
    ],
  };
}

export function buildPricingMarkdownSection(est: IndiaPricingEstimate): string {
  return [
    "## Effort, Timeline & Indian Pricing Estimator (INR / ₹)",
    "",
    "> **Note:** Estimates below are directional Indian market planning benchmarks — adjust rate/scope once client decisions are locked.",
    "",
    "| Metric | Estimate |",
    "|---|---|",
    `| **Scope Tier** | ${est.tierLabel} |`,
    `| **Estimated Effort / Timeline** | ~${est.estimatedHours} hrs (${est.estimatedWeeks}) |`,
    `| **Recommended Phase 1 Budget** | **${formatInr(est.recommendedInr)}** (Range: ${formatInr(est.minInr)} – ${formatInr(est.maxInr)} / ~$${est.usdApprox} USD) |`,
    `| **GST (${est.gstPercent}% if applicable)** | ${formatInr(est.gstAmountInr)} (Total incl. GST: **${formatInr(est.totalWithGstInr)}**) |`,
    `| **Phase 2 Expansion Benchmark** | ~${formatInr(est.phase2AddonInr)} (quoted separately after Phase 1 launch) |`,
    `| **Supported Payment Rails** | ${est.paymentRailsNote} |`,
    "",
    "### Suggested Milestone Schedule",
    "",
    "| Milestone | Share | Amount (Excl. GST) | Release Trigger |",
    "|---|---|---|---|",
    ...est.milestones.map((m) => `| ${m.stage} | ${m.percent}% | ${formatInr(m.amountInr)} | ${m.trigger} |`),
    "",
  ].join("\n");
}

export function buildCodingStarterPromptMarkdown(opts: {
  projectTitle: string;
  category: string;
  directionSummary: string;
  userFlows: string[];
  systemFlows: string[];
  requiredFiles: Array<{ path: string; purpose: string }>;
  rememberChecklist: string[];
  rolesMatrix?: Array<{ role: string; permissions: string }>;
  dbTables?: Array<{ name: string; columns: string }>;
  apiRoutes?: Array<{ method: string; path: string; purpose: string }>;
  pricing?: IndiaPricingEstimate;
}): string {
  const roles =
    opts.rolesMatrix && opts.rolesMatrix.length > 0
      ? opts.rolesMatrix
      : [
          { role: "Admin / Owner", permissions: "Full workspace management, pricing/settings updates, share link creation" },
          { role: "End User / Client", permissions: "Scoped self-service actions only (read verified views, submit forms/approvals)" },
        ];

  const tables =
    opts.dbTables && opts.dbTables.length > 0
      ? opts.dbTables
      : [
          { name: "users_or_workspaces", columns: "id, email_or_phone, role, created_at" },
          { name: "core_records", columns: "id, workspace_id, status, metadata_json, created_at, updated_at" },
          { name: "payment_transactions", columns: "id, provider (razorpay|instamojo|stripe), amount_paise, currency, status, ref_id" },
        ];

  const routes =
    opts.apiRoutes && opts.apiRoutes.length > 0
      ? opts.apiRoutes
      : [
          { method: "GET", path: "/api/health", purpose: "Readiness probe returning status, version & DB connectivity" },
          { method: "POST", path: "/api/records", purpose: "Zod-validated mutation with rate limiting and role check" },
          { method: "POST", path: "/api/webhooks/payment", purpose: "Idempotent Razorpay/Instamojo/Stripe signature verification" },
        ];

  return [
    `# AI Engineering & Implementation Prompt — ${opts.projectTitle}`,
    "",
    `> Copy this full specification into Cursor, Antigravity, or Claude Code to build **${opts.projectTitle}** (${opts.category}) cleanly with Indian production standards.`,
    "",
    "## 1. Product Goal & Architecture Split",
    "",
    opts.directionSummary,
    "",
    "- **Frontend Host:** Vercel (Next.js App Router + TypeScript + Tailwind/OpenUI)",
    "- **Backend Host:** Render Web Service (Node.js + PostgreSQL, HMAC role tokens, CORS allowlist)",
    "- **Payments (Pluggable):** Keep payment provider abstracted behind a unified gateway adapter supporting **Razorpay**, **Instamojo**, and **Stripe** (`INR` paise integers, webhook HMAC check).",
    ...(opts.pricing ? [`- **Target Scope Budget:** ${formatInr(opts.pricing.recommendedInr)} (~${opts.pricing.estimatedWeeks})`] : []),
    "",
    "## 2. Role-Based Access Control (Only Where Roles Differ)",
    "",
    "| Role | Allowed Privileges |",
    "|---|---|",
    ...roles.map((r) => `| **${r.role}** | ${r.permissions} |`),
    "",
    "## 3. Core Database Schema",
    "",
    "| Table | Essential Columns |",
    "|---|---|",
    ...tables.map((t) => `| \`${t.name}\` | \`${t.columns}\` |`),
    "",
    "## 4. Required API Contracts",
    "",
    "| Method | Endpoint | Responsibility |",
    "|---|---|---|",
    ...routes.map((rt) => `| \`${rt.method}\` | \`${rt.path}\` | ${rt.purpose} |`),
    "",
    "## 5. End-to-End User & System Flows",
    "",
    ...opts.userFlows.map((f, i) => `- Flow ${i + 1}: ${f.replace(/^\d+\.\s*/, "")}`),
    ...opts.systemFlows.map((s, i) => `- System ${i + 1}: ${s.replace(/^\d+\.\s*/, "")}`),
    "",
    "## 6. Target File Structure",
    "",
    "| File Path | Responsibility |",
    "|---|---|",
    ...opts.requiredFiles.map((f) => `| \`${f.path}\` | ${f.purpose} |`),
    "",
    "## 7. Non-Negotiable Engineering Rules",
    "",
    ...opts.rememberChecklist.map((r) => `- [ ] ${r}`),
    "- [ ] Never log raw customer PII (phone numbers, Aadhaar/PAN, addresses) in server logs.",
    "- [ ] Validate every API payload with Zod and verify server-side payment signatures before confirming orders.",
    "- [ ] Ship loading, empty, error, and 375px mobile responsive layouts before launch.",
    "",
  ].join("\n");
}
