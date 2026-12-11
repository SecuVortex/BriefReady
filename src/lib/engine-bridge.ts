import BriefReady from "../../engine.js";

export interface EngineGap {
  slot: string;
  name: string;
  status: "vague" | "not_mentioned";
  evidence: { quote: string; start: number; end: number } | null;
  why: string;
  affects: "price" | "timeline" | "rework" | "handover" | "setup";
  priority: "high" | "medium" | "low";
  question: string;
  questionHi: string;
}

/** The gap list as the AI model sees it: enough to explain each gap without inventing reasons. */
export function gapsForModel(gaps: EngineGap[]) {
  return gaps.map((g) => ({
    slot: g.slot,
    name: g.name,
    status: g.status,
    clientWords: g.evidence?.quote ?? null,
    priority: g.priority,
    affects: g.affects,
    whyItMatters: g.why,
    askClient: g.question,
    askClientHinglish: g.questionHi,
  }));
}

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

export interface BriefArtifactBundle {
  analysis: BriefAnalysisResult;
  /** Every unsettled slot, with a job-specific reason and the question to ask. */
  gaps: EngineGap[];
  completeness: number;
  confidence: { low: boolean; reasons: string[] };
  roadmap: RoadmapPhase[];
  briefMarkdown: string;
  roadmapMarkdown: string;
  questionsMarkdown: string;
  questionsEnglish: string;
  questionsHinglish: string;
  reportHtml: string;
  analysisJson: string;
}

interface SlotGuidance {
  priority: "P0 — Blocker" | "P1 — Commercial & Handoff";
  recommendedClause: string;
}

const SLOT_GUIDANCE: Record<string, SlotGuidance> = {
  deliverable: {
    priority: "P0 — Blocker",
    recommendedClause: "Confirm the exact primary deliverable (e.g., marketing website, web app, mobile app, brand kit).",
  },
  scope: {
    priority: "P0 — Blocker",
    recommendedClause: "Lock an exact list of pages, screens, or asset deliverables in Phase 1 before quoting.",
  },
  features: {
    priority: "P0 — Blocker",
    recommendedClause: "List every Phase 1 workflow explicitly and defer unconfirmed features to a change order.",
  },
  deadline: {
    priority: "P0 — Blocker",
    recommendedClause: "Lock a calendar launch date conditional on timely client asset and feedback turnaround.",
  },
  budget: {
    priority: "P0 — Blocker",
    recommendedClause: "Confirm fixed budget ceiling and payment schedule (e.g., 50% kickoff / 50% pre-launch).",
  },
  content: {
    priority: "P1 — Commercial & Handoff",
    recommendedClause: "Specify whether the client provides final copy/media before build or commissions copywriting separately.",
  },
  design: {
    priority: "P1 — Commercial & Handoff",
    recommendedClause: "Collect 2–3 reference links plus brand colours/fonts before starting visual design.",
  },
  responsibilities: {
    priority: "P1 — Commercial & Handoff",
    recommendedClause: "Assign a single client point of contact with a 48-hour feedback SLA per milestone.",
  },
  revisions: {
    priority: "P1 — Commercial & Handoff",
    recommendedClause: "Propose 2 consolidated revision rounds per milestone; additional rounds billed as a change request.",
  },
  done: {
    priority: "P1 — Commercial & Handoff",
    recommendedClause: "Define completion as desktop/mobile responsiveness QA, staging approval, and production deployment.",
  },
  platform: {
    priority: "P1 — Commercial & Handoff",
    recommendedClause: "Confirm target hosting/domain provider and ensure client pays third-party SaaS/API fees directly.",
  },
  ownership: {
    priority: "P1 — Commercial & Handoff",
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

export interface BundleOverride {
  /** Explained gaps from the AI review (already checked by code). */
  gaps?: EngineGap[];
  /** Questions from the AI review (already linted by code). */
  questionsEn?: string[];
  questionsHi?: string[];
}

export function analyzeRequest(text: string, opts?: { messageDate?: string }): BriefArtifactBundle {
  const cleanText = stripPromptWrapper(text);
  const analysis = BriefReady.analyze(cleanText, {
    messageDate: opts?.messageDate || undefined,
  }) as BriefAnalysisResult;
  return buildBundle(analysis);
}

/** Builds the brief, roadmap, questions and report from any verified analysis (rules, AI review, or a client reply). */
export function buildBundle(analysis: BriefAnalysisResult, override?: BundleOverride): BriefArtifactBundle {
  const state: Record<string, string> = {};
  const completeness = BriefReady.completeness(analysis, state) as number;
  const confidence = BriefReady.confidence(analysis) as { low: boolean; reasons: string[] };

  const gaps = override?.gaps ?? (BriefReady.explainMissing(analysis, state) as EngineGap[]);
  const gapFor = (slot: string) => gaps.find((g) => g.slot === slot);
  const gapStatus = (g?: EngineGap) => (g?.status === "vague" ? `Vague: “${g.evidence?.quote}”` : "Not mentioned");
  const qEnList = override?.questionsEn?.length ? override.questionsEn : (BriefReady.questions(analysis, state, "en") as string[]);
  const qHiList = override?.questionsHi?.length ? override.questionsHi : (BriefReady.questions(analysis, state, "hi") as string[]);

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
  const projectTitle = deliverableItem?.value || deliverableItem?.quote || `Scoped ${analysis.kind} project`;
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
      "> The client either did not mention these, or mentioned them too vaguely to act on. The suggested terms are your proposal and need the client's agreement before work starts.",
      "",
      "| Missing Slot | Status | Why it matters for this job | Ask the client | Suggested term (needs sign-off) |",
      "|---|---|---|---|---|",
    );
    for (const m of analysis.missing) {
      const gap = gapFor(m.slot);
      const g = SLOT_GUIDANCE[m.slot] || { priority: "P1 — Commercial & Handoff", recommendedClause: `Confirm ${SLOT_NAMES[m.slot] || m.slot} in writing before kickoff.` };
      briefLines.push(
        `| **${escMd(SLOT_NAMES[m.slot] || m.slot)}** (${g.priority}) | ${escMd(gapStatus(gap))} | ${escMd(gap?.why || "Not stated.")} | ${escMd(gap?.question || "")} | ${escMd(g.recommendedClause)} |`,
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
      const gap = gapFor(m.slot);
      return `<tr><td><strong>${esc(SLOT_NAMES[m.slot] || m.slot)}</strong><br><small>${esc(g?.priority || "P1")} · ${esc(gapStatus(gap))}</small></td><td>${esc(gap?.why || "Not stated.")}</td><td>${esc(gap?.question || "")}</td><td>${esc(g?.recommendedClause || "")}</td></tr>`;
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

  const reportHtml = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>BriefReady Report — ${esc(projectTitle)}</title><style>body{font-family:system-ui,-apple-system,sans-serif;max-width:920px;margin:40px auto;padding:0 24px;line-height:1.58;color:#18181b;background:#fff}h1{font-size:1.75rem;margin-bottom:6px}h2{margin-top:32px;padding-bottom:6px;border-bottom:1px solid #e4e4e7;font-size:1.2rem}h3{font-size:1rem;margin-bottom:6px}.meta{display:flex;gap:18px;flex-wrap:wrap;padding:12px 16px;background:#f4f4f5;border-radius:10px;font-size:.9rem;margin:14px 0}.verdict{padding:12px 16px;background:#fef3c7;border-left:4px solid #d97706;border-radius:6px;margin:14px 0;font-size:.94rem}table{width:100%;border-collapse:collapse;margin:14px 0;font-size:.9rem}th,td{text-align:left;padding:10px;border-bottom:1px solid #e4e4e7;vertical-align:top}th{background:#fafafa;font-weight:600}.badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:.75rem;font-weight:600}.badge--confirmed{background:#dcfce7;color:#166534}.badge--unclear{background:#fef3c7;color:#92400e}.badge--excluded{background:#fee2e2;color:#991b1b}.badge--superseded{background:#e4e4e7;color:#3f3f46}.phase{padding:14px 16px;border:1px solid #e4e4e7;border-radius:10px;margin:12px 0}.qbox{white-space:pre-wrap;background:#f8fafc;border:1px solid #cbd5e1;padding:14px 16px;border-radius:8px;font-size:.92rem}small{color:#52525b}</style></head><body><h1>BriefReady Scope &amp; Verification Report — ${esc(projectTitle)}</h1><div class="meta"><span><strong>Client:</strong> ${esc(clientLabel)}</span><span><strong>Job Type:</strong> ${esc(analysis.kind)}</span><span><strong>Completeness:</strong> ${completeness}%</span><span><strong>Verified Quotes:</strong> ${verifiedCount}/${analysis.items.length}</span></div><div class="verdict"><strong>Readiness Verdict:</strong> ${esc(readinessVerdict)}</div><h2>1. Extracted Evidence &amp; Quote Verification</h2><table><thead><tr><th>Decision Slot</th><th>Status</th><th>Normalized Specification &amp; Notes</th><th>Exact Client Quote</th></tr></thead><tbody>${evidenceRowsHtml || '<tr><td colspan="4">No explicit items extracted yet.</td></tr>'}</tbody></table>${analysis.missing.length ? `<h2>2. Missing Terms &amp; Risk Register (${analysis.missing.length})</h2><table><thead><tr><th>Slot</th><th>Why it matters for this job</th><th>Ask the client</th><th>Suggested term (needs sign-off)</th></tr></thead><tbody>${missingRowsHtml}</tbody></table>` : ""}<h2>3. Phased Delivery Roadmap</h2>${roadmapHtml}<h2>4. Client Clarifying Questions (English)</h2><div class="qbox">${esc(questionsEnglish)}</div><h2>5. Client Clarifying Questions (Hinglish)</h2><div class="qbox">${esc(questionsHinglish)}</div></body></html>`;

  const analysisJson = JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      projectTitle,
      readinessVerdict,
      client: clientLabel,
      jobType: analysis.kind,
      completeness,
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
      missing: gaps.map((g) => ({ ...g, ...(SLOT_GUIDANCE[g.slot] || {}) })),
      roadmap,
    },
    null,
    2,
  );

  return {
    analysis,
    gaps,
    completeness,
    confidence,
    roadmap,
    briefMarkdown,
    roadmapMarkdown,
    questionsMarkdown,
    questionsEnglish,
    questionsHinglish,
    reportHtml,
    analysisJson,
  };
}
