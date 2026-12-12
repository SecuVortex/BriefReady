import librarySpec from "@/generated/spec.json";
import {
  analyzeRequest,
  buildBlueprintMarkdownExports,
  formatItemDisplay,
  SLOT_NAMES,
  type BlueprintDashboardInput,
} from "@/lib/engine-bridge";
import { getActiveBackend } from "@/lib/env";
import { storeTurn } from "@/lib/history";
import {
  estimateIndiaPricing,
  formatInr,
  refineIndiaPricingEstimate,
  type IndiaPricingEstimate,
} from "@/lib/india-pricing";
import { parsePlanChoice } from "@/lib/plan-choice";
import { FALLBACK_OPENROUTER_MODEL, resolveRequestedModel } from "@/lib/models";
import { ownsThread } from "@/lib/openui";
import { mergeThreadClientText, runWithThreadContext } from "@/lib/thread-context";
import { appTools } from "@/lib/tools";
import { createOpenAI } from "@ai-sdk/openai";
import { generateSystemPrompt, type LibrarySpec } from "@openuidev/lang-core";
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  type UIMessage,
  type UIMessageChunk,
} from "ai";

const { promptOptions: specPromptOptions, ...library } = librarySpec as unknown as LibrarySpec & {
  promptOptions?: { preamble?: string; additionalRules?: string[]; examples?: string[] };
};

const promptOptions = {
  ...specPromptOptions,
  preamble:
    "You are BriefReady AI, an India-first Product Architect & Scope Verification Advisor. Automatically recognize whether the user is a Founder/Builder pitching an idea or an Agency/Freelancer auditing a client chat (ask gently inside interactive buttons if truly ambiguous). Prioritize interactive OpenUI components (Grid, Chart, Form with Slider/RadioGroup/Checkbox, Table, timeline Lists, @ToAssistant buttons), realistic INR pricing & milestones, and concrete engineering knowledge.",
  additionalRules: [
    ...(specPromptOptions?.additionalRules ?? []),
    "Detect intent automatically: (1) Founder/Builder/Doubts -> call `publish_project_dashboard` ONCE with specific `rolesMatrix`, `dbTables`, `apiRoutes`, `userFlows`, `systemFlows`, `requiredFiles`, and `clarifyingQuestions`. (2) Client email/WhatsApp chat -> call `analyze_client_request` FIRST and never invent quotes. Server auto-publishes all 5 Markdown files (`project-brief.md`, `architecture-and-flows.md`, `delivery-roadmap.md`, `clarifying-questions.md`, `coding-starter-prompt.md`).",
    "Always tailor estimates in INR (`₹`) with Indian payment considerations (UPI/Razorpay/Instamojo/Stripe pluggable) and GST/milestone breakdown.",
    "Include an interactive OpenUI `Form` (Slider + RadioGroup + Checkbox + Submit @ToAssistant Button) so first-time users can adjust budget, payment method, and timeline visually.",
  ],
};

const COMPACT_OPENUI_PROMPT = `You are BriefReady AI — an India-first Senior Product & Systems Architect AND Scope Verifier.

HOW TO DETECT USER INTENT AUTOMATICALLY (NO manual mode switch exists):
1. BUILDER / FOUNDER / FIRST-TIMER MODE (startup idea, product pitch, short "Build me a..." prompt, follow-up doubts, or form answers):
   - NEVER call \`analyze_client_request\` for product ideas or follow-up questions; call \`publish_project_dashboard\` AT MOST ONCE (keep each array to 3-5 crisp high-signal items so streaming stays fast — the server expands them into full Markdown deliverables).
   - Answer all user doubts clearly in \`answerToUser\` (plain language, zero jargon, never mention tools or file generation).
   - Provide specific \`directionSummary\`, \`userFlows\`, \`systemFlows\`, \`requiredFiles\`, \`rolesMatrix\` (whenever multiple roles exist), \`dbTables\`, \`apiRoutes\`, \`rememberChecklist\`, \`missingDecisions\`, and beginner-friendly \`clarifyingQuestions\`.
   - If genuinely unclear whether they are building for themselves or quoting a client, include an interactive question + clickable \`Button\` choices asking which one they are doing.

2. CLIENT CHAT / WHATSAPP / EMAIL AUDIT MODE (multi-line pasted third-party conversation, requirements doc, or email thread):
   - Call \`analyze_client_request\` AT MOST ONCE (NEVER also call \`publish_project_dashboard\`) so the deterministic verifier extracts verbatim quotes at exact offsets.
   - Never invent or paraphrase client quotes, budgets, or deadlines.

The server automatically generates and publishes ALL FIVE deep Markdown deliverables (\`project-brief.md\`, \`architecture-and-flows.md\`, \`delivery-roadmap.md\`, \`clarifying-questions.md\`, \`coding-starter-prompt.md\`) from your tool call — do NOT call \`create_project_artifact\` manually.
- NEVER drop facts from earlier user messages in the conversation: merge every follow-up (e.g. "deadline is 20 dec", "add UPI") with prior deliverables, budgets, and constraints. When auditing a client chat, pass the client's full message history so far to \`analyze_client_request\`, never only the newest line.
- NEVER prefix numbered list questions with "1.", "2." inside \`List(..., "number")\` — OpenUI numbers them automatically.

OPENUI LANG OUTPUT RULES (stream ONLY valid OpenUI Lang \`name = expression\` after tool call finishes):
- Entry MUST be \`root = Col([...])\`. Every list prop needs \`[...]\`. Declare state defaults \`$var = val\` before binding.
- Exact signatures:
  Col(children: Node[], gap?: number)
  Row(children: Node[], gap?: number, align?: "start" | "center" | "end" | "stretch", justify?: "start" | "center" | "end" | "between", wrap?: boolean)
  Grid(children: Node[], columns?: number, minChildWidth?: number, gap?: number)
  Card(children: Node[], variant?: "outline" | "soft", gap?: number, padding?: number)
  Title(text: string, size?: "sm" | "md" | "lg" | "xl")
  Text(text: string, size?: "xs" | "sm" | "md" | "lg")
  Caption(text: string)
  Badge(text: string, color?: "neutral" | "info" | "success" | "warning" | "danger" | "purple")
  Divider()
  Markdown(text: string)
  List(items: (string | ListItem)[], marker?: "bullet" | "number" | "none", timeline?: boolean)
  ListItem(title: string, description?: string)
  Table(columns: string[], rows: any[][])
  Chart(type: "bar" | "donut", data: Record<string, string | number>[], x?: string, series?: string[], format?: "number" | "percent")
  Form(children: Node[])
  Slider(value: $binding<number>, min: number, max: number, step?: number, label?: string, unit?: string)
  RadioGroup(value: $binding<string>, options: string[], label?: string, variant?: "list" | "pills" | "cards")
  Checkbox(checked: $binding<boolean>, label: string)
  Button(label: string, action?: ActionExpression, variant?: "solid" | "outline" | "soft", color?: "primary" | "success")`;

export const runtime = "nodejs";
export const maxDuration = 60;

function extractUserText(question: { content: unknown }): string {
  if (typeof question.content === "string") return question.content;
  if (Array.isArray(question.content)) {
    return question.content
      .map((p) => (p && typeof p === "object" && "text" in p ? String((p as { text?: unknown }).text || "") : ""))
      .join("\n");
  }
  return "";
}

function buildCumulativeUserContext(modelMessages: Array<{ role: string; content: unknown }>): {
  cumulativeText: string;
  latestText: string;
  isFollowUp: boolean;
} {
  const userTurns = modelMessages
    .filter((m) => m.role === "user")
    .map((m) => extractUserText(m).trim())
    .filter(Boolean);
  const latestText = userTurns.at(-1) || "";
  const substantiveTurns = userTurns.filter(
    (t, idx) =>
      idx === userTurns.length - 1 ||
      (!/^Set budget to ₹/i.test(t) && !/^Update my plan with target budget/i.test(t)),
  );
  return {
    cumulativeText: substantiveTurns.join("\n"),
    latestText,
    isFollowUp: substantiveTurns.length > 1,
  };
}

function createOpenRouterClient() {
  return createOpenAI({
    baseURL: "https://openrouter.ai/api/v1",
    apiKey: process.env.OPENROUTER_API_KEY!,
    headers: {
      "HTTP-Referer": process.env.APP_URL || "https://github.com/SecuVortex/BriefReady",
      "X-Title": "BriefReady Studio",
    },
    fetch: async (url, init) => {
      if (init?.body && typeof init.body === "string" && String(url).includes("/chat/completions")) {
        try {
          const payload = JSON.parse(init.body) as Record<string, unknown>;
          const modelId = typeof payload.model === "string" ? payload.model : "";
          payload.parallel_tool_calls = false;
          if (modelId.startsWith("nvidia/") || modelId === "openrouter/free") {
            payload.reasoning = { effort: "none", exclude: true };
          }
          init = { ...init, body: JSON.stringify(payload) };
        } catch {}
      }
      return fetch(url, init);
    },
  });
}

function buildArtifactEntriesFromToolOutput(output: unknown): Array<{
  id: string;
  title: string;
  filename: string;
  format: "markdown";
  content: string;
  version: number;
}> {
  if (!output || typeof output !== "object") return [];
  const d = output as Record<string, unknown>;
  const out: Array<{
    id: string;
    title: string;
    filename: string;
    format: "markdown";
    content: string;
    version: number;
  }> = [];
  if (typeof d.briefMarkdown === "string" && d.briefMarkdown.trim()) {
    out.push({
      id: "verified-brief",
      title: "Product Brief & Pricing Estimate",
      filename: "project-brief.md",
      format: "markdown",
      content: d.briefMarkdown,
      version: 1,
    });
  }
  if (typeof d.architectureMarkdown === "string" && d.architectureMarkdown.trim()) {
    out.push({
      id: "architecture-flows",
      title: "Direction, Flows, Roles & Files",
      filename: "architecture-and-flows.md",
      format: "markdown",
      content: d.architectureMarkdown,
      version: 1,
    });
  }
  if (typeof d.roadmapMarkdown === "string" && d.roadmapMarkdown.trim()) {
    out.push({
      id: "delivery-roadmap",
      title: "Phased Build Roadmap",
      filename: "delivery-roadmap.md",
      format: "markdown",
      content: d.roadmapMarkdown,
      version: 1,
    });
  }
  if (typeof d.questionsMarkdown === "string" && d.questionsMarkdown.trim()) {
    out.push({
      id: "clarifying-questions",
      title: "Clarifying Questions & Options",
      filename: "clarifying-questions.md",
      format: "markdown",
      content: d.questionsMarkdown,
      version: 1,
    });
  }
  if (typeof d.codingStarterMarkdown === "string" && d.codingStarterMarkdown.trim()) {
    out.push({
      id: "coding-starter",
      title: "AI Engineering Starter Spec",
      filename: "coding-starter-prompt.md",
      format: "markdown",
      content: d.codingStarterMarkdown,
      version: 1,
    });
  }
  return out;
}

function buildFallbackOpenUIProgramFromTool(output: Record<string, unknown>, extraMarkdown?: string): string {
  const escStr = (s: string) => JSON.stringify(s);
  const readiness = Number(output.readinessPercent ?? output.completeness ?? 45);
  const category = String(output.category || output.jobType || "web");
  const pricing = output.pricingEstimate as IndiaPricingEstimate | undefined;
  const estLabel = pricing ? `${formatInr(pricing.recommendedInr)} (${pricing.estimatedWeeks})` : "Scope Estimate Pending";

  const title =
    typeof output.projectTitle === "string"
      ? `${output.projectTitle} — ${readiness}% Defined`
      : `BriefReady Workspace — ${readiness}% Complete`;
  const summary =
    typeof output.directionSummary === "string"
      ? output.directionSummary
      : `Project type: ${category} | Estimate: ${estLabel} | 5 engineering deliverables ready in Files`;

  const answerText = extraMarkdown || (typeof output.answerToUser === "string" ? output.answerToUser : "");
  const userFlows = Array.isArray(output.userFlows) ? output.userFlows.map(String) : [];
  const systemFlows = Array.isArray(output.systemFlows) ? output.systemFlows.map(String) : [];
  const requiredFiles = Array.isArray(output.requiredFiles)
    ? (output.requiredFiles as Array<{ path?: string; purpose?: string }>)
    : [];
  const reminders = Array.isArray(output.rememberChecklist) ? output.rememberChecklist.map(String) : [];
  const missing = Array.isArray(output.missingDecisions)
    ? output.missingDecisions.map(String)
    : Array.isArray(output.missingSlots)
      ? output.missingSlots.map((m) => (typeof m === "string" ? m : String((m as { slotName?: string }).slotName || "")))
      : [];

  const questions = Array.isArray(output.clarifyingQuestions)
    ? (output.clarifyingQuestions as Array<{ question?: string; whyItMatters?: string; suggestedOptions?: string[] }>)
    : [];
  const roadmap = Array.isArray(output.roadmap)
    ? (output.roadmap as Array<{ phase?: string; title?: string; points?: string[] }>)
    : [];

  const flowItems = [
    ...userFlows.slice(0, 5).map((f, i) => ({ title: `User Step ${i + 1}`, desc: f.replace(/^\d+\.\s*/, "") })),
    ...systemFlows.slice(0, 3).map((s, i) => ({ title: `System Flow ${i + 1}`, desc: s.replace(/^\d+\.\s*/, "") })),
  ];
  const flowRefs = flowItems.map((f, i) => ({
    name: `f${i + 1}`,
    line: `f${i + 1} = ListItem(${escStr(f.title)}, ${escStr(f.desc)})`,
  }));
  const fileRefs = requiredFiles.slice(0, 8).map((rf, i) => ({
    name: `rf${i + 1}`,
    line: `rf${i + 1} = [${escStr(String(rf.path || ""))}, ${escStr(String(rf.purpose || ""))}]`,
  }));
  const phaseRefs = roadmap.slice(0, 4).map((p, i) => ({
    name: `p${i + 1}`,
    line: `p${i + 1} = ListItem(${escStr(`${p.phase || `Phase ${i + 1}`} — ${p.title || "Milestone"}`)}, ${escStr(
      (p.points || []).slice(0, 3).join(" | ") || "Execute verified tasks",
    )})`,
  }));

  const milestoneRefs = (pricing?.milestones || []).map((m, i) => ({
    name: `m${i + 1}`,
    line: `m${i + 1} = [${escStr(m.stage)}, ${escStr(`${m.percent}%`)}, ${escStr(formatInr(m.amountInr))}, ${escStr(m.trigger)}]`,
  }));

  const qItemRefs = questions.slice(0, 5).map((q, i) => ({
    name: `q${i + 1}`,
    line: `q${i + 1} = ListItem(${escStr(String(q.question || "").replace(/^\d+\.\s*/, ""))}, ${escStr(String(q.whyItMatters || ""))})`,
  }));

  const optionBtns: Array<{ name: string; line: string }> = [];
  for (const q of questions.slice(0, 2)) {
    for (const opt of (q.suggestedOptions || []).slice(0, 2)) {
      const idx = optionBtns.length + 1;
      optionBtns.push({
        name: `b${idx}`,
        line: `b${idx} = Button(${escStr(opt)}, @ToAssistant(${escStr(`For "${q.question}": ${opt}`)}), ${idx === 1 ? `"soft", "primary"` : `"outline"`})`,
      });
    }
  }

  const definedCount = Number(output.confirmedCount ?? userFlows.length ?? 0);
  const sliderDefault = Math.min(300000, Math.max(15000, pricing?.recommendedInr || 45000));

  const lines: string[] = [
    `$budget = ${sliderDefault}`,
    `$payRail = "UPI / Razorpay"`,
    `$launchWindow = "2-4 weeks MVP"`,
    `$includeGst = true`,
    `root = Col([overviewCard, kpiGrid, chartCard${answerText ? ", guidanceCard" : ""}${milestoneRefs.length ? ", pricingCard" : ""}, tunerCard${flowRefs.length ? ", flowsCard" : ""}${fileRefs.length ? ", filesCard" : ""}, guidanceGrid${phaseRefs.length ? ", roadmapCard" : ""}${qItemRefs.length ? ", questionsCard" : ""}], 14)`,
    `overviewCard = Card([Title(${escStr(title)}, "lg"), Text(${escStr(summary)})], "soft")`,
    `kpiGrid = Grid([k1, k2, k3], 3, 180, 10)`,
    `k1 = Card([Caption("Estimated Cost (INR)"), Title(${escStr(pricing ? formatInr(pricing.recommendedInr) : "Custom")}, "md"), Badge(${escStr(pricing?.estimatedWeeks || category)}, "info")], "outline")`,
    `k2 = Card([Caption("Blueprints Ready"), Title("5 Knowledge Files", "md"), Badge("ZIP / Share Ready", "success")], "outline")`,
    `k3 = Card([Caption("Open Decisions"), Title(${escStr(`${missing.length + questions.length} Items`)}, "md"), Badge(${escStr(questions.length ? "Tune Below" : "Review Gaps")}, "warning")], "outline")`,
    `chartCard = Card([Title("Scope & Readiness Breakdown", "md"), Chart("bar", [{"bucket": "Defined", "count": ${Math.max(1, definedCount)}}, {"bucket": "Files", "count": ${Math.max(1, requiredFiles.length)}}, {"bucket": "Safeguards", "count": ${Math.max(1, reminders.length)}}, {"bucket": "Missing", "count": ${missing.length}}], "bucket", ["count"])], "outline")`,
    ...(answerText ? [`guidanceCard = Card([Title("Direction & Answers", "md"), Markdown(${escStr(answerText)})], "outline")`] : []),
    ...(milestoneRefs.length
      ? [
          `pricingCard = Card([Title(${escStr(`Indian Pricing & Milestone Schedule (${formatInr(pricing!.minInr)} – ${formatInr(pricing!.maxInr)} + ${pricing!.gstPercent}% GST)`)}, "md"), Table(["Milestone", "Share", "Amount (INR)", "Release Trigger"], [${milestoneRefs.map((m) => m.name).join(", ")}])], "outline")`,
          ...milestoneRefs.map((m) => m.line),
        ]
      : []),
    `tunerCard = Card([Title("Interactive Scope & INR Budget Tuner", "md"), Text("Adjust your preferred Indian budget, payment rail, and timeline to refine the deliverables:"), scopeForm], "outline")`,
    `scopeForm = Form([budgetSlider, payRadio, timeRadio, gstCheck, applyBtn])`,
    `budgetSlider = Slider($budget, 15000, 300000, 5000, "Target Budget Ceiling (INR)", " INR")`,
    `payRadio = RadioGroup($payRail, ["UPI / Razorpay", "Instamojo Link", "Pay at Desk / Bank NEFT", "Stripe International"], "Preferred Payment Method", "pills")`,
    `timeRadio = RadioGroup($launchWindow, ["1-2 weeks Quick Launch", "2-4 weeks MVP", "4-8 weeks Full SaaS"], "Target Delivery Timeline", "pills")`,
    `gstCheck = Checkbox($includeGst, "Include 18% GST & formal milestone invoicing")`,
    `applyBtn = Button("Apply Choices & Recalculate Plan", @ToAssistant("Update my plan with target budget ₹" + $budget + ", payment rail: " + $payRail + ", timeline: " + $launchWindow + ", include GST: " + $includeGst), "solid", "primary")`,
    ...(flowRefs.length
      ? [`flowsCard = Card([Title("User & System Flows", "md"), List([${flowRefs.map((f) => f.name).join(", ")}], "bullet", true)], "outline")`, ...flowRefs.map((f) => f.line)]
      : []),
    ...(fileRefs.length
      ? [
          `filesCard = Card([Title("Files You Will Need", "md"), Table(["File / Module", "Purpose"], [${fileRefs.map((f) => f.name).join(", ")}])], "outline")`,
          ...fileRefs.map((f) => f.line),
        ]
      : []),
    `guidanceGrid = Grid([remCard, missCard], 2, 260, 12)`,
    `remCard = Card([Title("Remember While Building", "md"), List([${(reminders.length ? reminders : ["Validate inputs on server & client"]).map(escStr).join(", ")}], "bullet")], "outline")`,
    `missCard = Card([Title("What Is Still Missing", "md"), List([${(missing.length ? missing : ["No unresolved blockers"]).slice(0, 8).map(escStr).join(", ")}], "bullet")], "outline")`,
    ...(phaseRefs.length
      ? [`roadmapCard = Card([Title("Build Roadmap", "md"), List([${phaseRefs.map((p) => p.name).join(", ")}], "bullet", true)], "outline")`, ...phaseRefs.map((p) => p.line)]
      : []),
    ...(qItemRefs.length
      ? [
          `questionsCard = Card([Title("Clarifying Questions", "md"), Text("Click a quick choice or reply in your own words:"), List([${qItemRefs.map((q) => q.name).join(", ")}], "number")${optionBtns.length ? `, Divider(), Row([${optionBtns.map((b) => b.name).join(", ")}], 8, "center", "start", true)` : ""}], "outline")`,
          ...qItemRefs.map((q) => q.line),
          ...optionBtns.map((b) => b.line),
        ]
      : []),
  ];

  return lines.join("\n");
}

function writeDeterministicChunks(
  writer: { write: (chunk: UIMessageChunk) => void },
  rawText: string,
  includeStart = true,
  followUpNote?: string,
) {
  const bundle = analyzeRequest(rawText);
  const confirmed = bundle.analysis.items.filter((i) => i.label === "confirmed");
  const unclear = bundle.analysis.items.filter((i) => i.label === "unclear");
  const verifiedCount = bundle.analysis.items.filter((i) => i.verified).length;
  const msgId = `br-msg-${crypto.randomUUID()}`;
  const analyzeId = `call-${crypto.randomUUID()}`;
  const deliverableItem = confirmed.find((i) => i.slot === "deliverable");
  const cleanTitle = (deliverableItem?.value || deliverableItem?.quote || `Scoped ${bundle.analysis.kind} project`)
    .replace(/\bngo\b/gi, "NGO")
    .replace(/\bcms\b/gi, "CMS");

  const analyzeOutput = {
    projectTitle: cleanTitle,
    category: bundle.analysis.kind,
    directionSummary: `${cleanTitle} (${bundle.analysis.kind}) scoped at ${formatInr(bundle.pricingEstimate.recommendedInr)} over ${bundle.pricingEstimate.estimatedWeeks}.`,
    sourceText: bundle.analysis.text,
    messageDate: null,
    jobType: bundle.analysis.kind,
    completeness: bundle.completeness,
    verifiedCount,
    totalItems: bundle.analysis.items.length,
    pricingEstimate: bundle.pricingEstimate,
    items: bundle.analysis.items.map((it) => {
      const disp = formatItemDisplay(it);
      return {
        slot: it.slot,
        slotName: SLOT_NAMES[it.slot] || it.slot,
        label: it.label,
        value: disp.value,
        statusNote: disp.statusNote,
        quote: it.quote,
        start: it.start,
        end: it.end,
        verified: it.verified,
      };
    }),
    readinessPercent: bundle.completeness,
    confirmedCount: confirmed.length,
    missingDecisions: bundle.analysis.missing.map((m) => SLOT_NAMES[m.slot] || m.slot),
    clarifyingQuestions: bundle.questionsEnglish
      .split("\n")
      .filter((l) => /^\d+\./.test(l.trim()))
      .slice(0, 6)
      .map((l) => ({
        question: l.trim().replace(/^\d+\.\s*/, ""),
        whyItMatters: "Prevents scope creep, pricing changes, or rework after kickoff.",
        suggestedOptions: [],
      })),
    missingSlots: bundle.analysis.missing.map((m) => SLOT_NAMES[m.slot] || m.slot),
    roadmap: bundle.roadmap,
    userFlows: bundle.userFlows,
    systemFlows: bundle.systemFlows,
    requiredFiles: bundle.requiredFiles,
    rememberChecklist: bundle.rememberChecklist,
    questionsEnglish: bundle.questionsEnglish,
    briefMarkdown: bundle.briefMarkdown,
    architectureMarkdown: bundle.architectureMarkdown,
    roadmapMarkdown: bundle.roadmapMarkdown,
    questionsMarkdown: bundle.questionsMarkdown,
    codingStarterMarkdown: bundle.codingStarterMarkdown,
  };

  const artifacts = buildArtifactEntriesFromToolOutput(analyzeOutput);
  const escStr = (s: string) => JSON.stringify(s);
  const rowRefs = bundle.analysis.items.slice(0, 12).map((it, i) => {
    const color =
      it.label === "confirmed"
        ? "success"
        : it.label === "unclear"
          ? "warning"
          : it.label === "superseded"
            ? "neutral"
            : "danger";
    const slot = escStr(SLOT_NAMES[it.slot] || it.slot);
    const val = escStr(formatItemDisplay(it).value);
    const quote = escStr(`'${it.quote}' @${it.start}`);
    return {
      name: `r${i + 1}`,
      line: `r${i + 1} = [${slot}, Badge(${escStr(it.label)}, ${escStr(color)}), ${val}, ${quote}]`,
    };
  });

  const milestoneRefs = bundle.pricingEstimate.milestones.map((m, i) => ({
    name: `m${i + 1}`,
    line: `m${i + 1} = [${escStr(m.stage)}, ${escStr(`${m.percent}%`)}, ${escStr(formatInr(m.amountInr))}, ${escStr(m.trigger)}]`,
  }));

  const flowRefs = bundle.userFlows.map((f, i) => ({
    name: `f${i + 1}`,
    line: `f${i + 1} = ListItem(${escStr(`Step ${i + 1}`)}, ${escStr(f.replace(/^\d+\.\s*/, ""))})`,
  }));

  const fileRefs = bundle.requiredFiles.map((rf, i) => ({
    name: `rf${i + 1}`,
    line: `rf${i + 1} = [${escStr(rf.path)}, ${escStr(rf.purpose)}]`,
  }));

  const phaseRefs = bundle.roadmap.map((p, i) => ({
    name: `p${i + 1}`,
    line: `p${i + 1} = ListItem(${escStr(`${p.phase} — ${p.title}`)}, ${escStr(
      `${p.goal} ${p.points.slice(0, 2).join(" | ")}`,
    )})`,
  }));

  const qLines = bundle.questionsEnglish
    .split("\n")
    .filter((l) => /^\d+\./.test(l.trim()))
    .slice(0, 6)
    .map((l) => escStr(l.trim().replace(/^\d+\.\s*/, "")));
  if (qLines.length === 0) qLines.push(escStr(bundle.questionsEnglish.trim()));

  const lowerAll = rawText.toLowerCase();
  const quickReplies: string[] = [];
  if (/\bcms\b|wordpress|blog|ngo/i.test(lowerAll)) {
    quickReplies.push("CMS modules: Cause pages, Blog posts, Media gallery & Volunteer form");
    quickReplies.push("Include UPI / Razorpay donation form");
    quickReplies.push("Skip public member login for Phase 1 (admin-only CMS)");
  } else {
    quickReplies.push("Use 2 consolidated revision rounds");
    quickReplies.push("I will provide final copy & logo");
    quickReplies.push("Exclude native mobile app from Phase 1");
  }
  const quickBtns = quickReplies.map((opt, idx) => ({
    name: `qb${idx + 1}`,
    line: `qb${idx + 1} = Button(${escStr(opt)}, @ToAssistant(${escStr(opt)}), ${idx === 0 ? `"soft", "primary"` : `"outline"`})`,
  }));

  const guidanceSummary = [
    followUpNote
      ? `**Updated your existing plan** with your latest input (“${followUpNote}”) while keeping all previously confirmed scope and budget.`
      : `**Verified scope for ${cleanTitle}:** ${confirmed.length} confirmed item(s), ${unclear.length} phrase(s) needing clarity, and estimated Phase 1 effort of **${formatInr(bundle.pricingEstimate.recommendedInr)}** (${bundle.pricingEstimate.estimatedWeeks}).`,
    unclear.length > 0
      ? `Next priority before quoting final delivery: clarify ${unclear.map((u) => `“${u.quote}”`).join(", ")} — pick a quick option below or reply in plain words.`
      : `All stated items are clear; answer the top remaining kickoff questions below or click **Share Sign-Off** in the right panel.`,
  ].join("\n\n");

  const remLines = bundle.rememberChecklist.map((r) => escStr(r));
  const missLines = bundle.analysis.missing.slice(0, 8).map((m) => escStr(SLOT_NAMES[m.slot] || m.slot));

  const openuiProgram = [
    `$budget = ${Math.min(300000, Math.max(10000, bundle.pricingEstimate.recommendedInr))}`,
    `$payRail = "UPI / Razorpay"`,
    `root = Col([summaryCard, kpiGrid, guidanceCard, chartCard${rowRefs.length ? ", evidenceTable" : ""}, pricingCard, tunerCard, flowsCard, filesCard, guidanceGrid, roadmapCard, questionsCard], 14)`,
    `summaryCard = Card([Title(${escStr(`${cleanTitle} — ${bundle.completeness}% Complete`)}, "lg"), Text(${escStr(
      `Project type: ${bundle.analysis.kind} | Estimate: ${formatInr(bundle.pricingEstimate.recommendedInr)} (${bundle.pricingEstimate.estimatedWeeks}) | ${verifiedCount}/${bundle.analysis.items.length} quotes verified`,
    )})], "soft")`,
    `kpiGrid = Grid([k1, k2, k3], 3, 180, 10)`,
    `k1 = Card([Caption("Estimated Scope (INR)"), Title(${escStr(formatInr(bundle.pricingEstimate.recommendedInr))}, "md"), Badge(${escStr(bundle.analysis.kind)}, "info")], "outline")`,
    `k2 = Card([Caption("Blueprints Ready"), Title("5 Files", "md"), Badge("ZIP / Share Ready", "success")], "outline")`,
    `k3 = Card([Caption("Open Decisions"), Title(${escStr(`${unclear.length + bundle.analysis.missing.length}`)}, "md"), Badge(${escStr(unclear.length ? "Clarify First" : "Check Terms")}, "warning")], "outline")`,
    `guidanceCard = Card([Title("Direction & Next Step", "md"), Markdown(${escStr(guidanceSummary)})], "outline")`,
    `chartCard = Card([Title("Scope Breakdown", "md"), Chart("bar", [{"bucket": "Confirmed", "count": ${confirmed.length}}, {"bucket": "Needs Clarity", "count": ${unclear.length}}, {"bucket": "Missing", "count": ${bundle.analysis.missing.length}}, {"bucket": "Safeguards", "count": ${bundle.rememberChecklist.length}}], "bucket", ["count"])], "outline")`,
    ...(rowRefs.length
      ? [
          `evidenceTable = Table(["Slot", "Status", "Specification", "Exact Quote"], [${rowRefs.map((r) => r.name).join(", ")}])`,
          ...rowRefs.map((r) => r.line),
        ]
      : []),
    `pricingCard = Card([Title("Indian Pricing & Milestone Schedule", "md"), Table(["Milestone", "Share", "Amount (INR)", "Release Trigger"], [${milestoneRefs.map((m) => m.name).join(", ")}])], "outline")`,
    ...milestoneRefs.map((m) => m.line),
    `tunerCard = Card([Title("Interactive INR Budget & Payment Tuner", "md"), scopeForm], "outline")`,
    `scopeForm = Form([budgetSlider, payRadio, applyBtn])`,
    `budgetSlider = Slider($budget, 10000, 300000, 5000, "Target Budget (INR)", " INR")`,
    `payRadio = RadioGroup($payRail, ["UPI / Razorpay", "Instamojo Link", "Bank NEFT / Cash", "Stripe"], "Payment Preference", "pills")`,
    `applyBtn = Button("Update Estimate & Scope", @ToAssistant("Set budget to ₹" + $budget + " with payment preference " + $payRail), "soft", "primary")`,
    `flowsCard = Card([Title("User Flows", "md"), List([${flowRefs.map((f) => f.name).join(", ")}], "bullet", true)], "outline")`,
    ...flowRefs.map((f) => f.line),
    `filesCard = Card([Title("Files You Will Need", "md"), Table(["File / Module", "Purpose"], [${fileRefs.map((f) => f.name).join(", ")}])], "outline")`,
    ...fileRefs.map((f) => f.line),
    `guidanceGrid = Grid([remCard, missCard], 2, 260, 12)`,
    `remCard = Card([Title("Remember While Building", "md"), List([${remLines.join(", ")}], "bullet")], "outline")`,
    `missCard = Card([Title("Still Missing", "md"), List([${missLines.length ? missLines.join(", ") : escStr("All tracked slots covered")}], "bullet")], "outline")`,
    `roadmapCard = Card([Title("Delivery Roadmap", "md"), List([${phaseRefs.map((p) => p.name).join(", ")}], "bullet", true)], "outline")`,
    ...phaseRefs.map((p) => p.line),
    `questionsCard = Card([Title("Clarifying Questions (Top Priorities)", "md"), Text("Click a quick choice or reply in your own words:"), List([${qLines.join(", ")}], "number"), Divider(), Row([${quickBtns.map((b) => b.name).join(", ")}], 8, "center", "start", true)], "outline")`,
    ...quickBtns.map((b) => b.line),
  ].join("\n");

  if (includeStart) writer.write({ type: "start" });
  writer.write({ type: "start-step" });
  writer.write({
    type: "tool-input-available",
    toolCallId: analyzeId,
    toolName: "analyze_client_request",
    input: { text: rawText },
  });
  writer.write({
    type: "tool-output-available",
    toolCallId: analyzeId,
    output: analyzeOutput,
  });
  for (const art of artifacts) {
    const callId = `call-${crypto.randomUUID()}`;
    writer.write({
      type: "tool-input-available",
      toolCallId: callId,
      toolName: "create_project_artifact",
      input: art,
    });
    writer.write({
      type: "tool-output-available",
      toolCallId: callId,
      output: art,
    });
  }
  writer.write({ type: "text-start", id: msgId });
  writer.write({ type: "text-delta", id: msgId, delta: openuiProgram });
  writer.write({ type: "text-end", id: msgId });
  writer.write({ type: "finish-step" });
  writer.write({ type: "finish", finishReason: "stop" });
}

/** Last dashboard payload the model published in this thread, if any. */
function findLastBlueprintPayload(messages: UIMessage[]): Record<string, unknown> | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const parts = messages[i].parts ?? [];
    for (let j = parts.length - 1; j >= 0; j--) {
      const part = parts[j] as { type?: string; output?: unknown };
      if (!part?.type) continue;
      if (part.type !== "dynamic-tool" && !part.type.startsWith("tool-")) continue;
      const output = part.output;
      if (!output || typeof output !== "object" || Array.isArray(output)) continue;
      const record = output as Record<string, unknown>;
      if (typeof record.projectTitle === "string" && Array.isArray(record.userFlows)) return record;
    }
  }
  return null;
}

function launchWindowOption(label?: string | null): string | null {
  if (!label) return null;
  if (/^1\s*[-–]\s*2\s*(week|weeks)/i.test(label)) return "1-2 weeks Quick Launch";
  if (/^2\s*[-–]\s*4\s*(week|weeks)/i.test(label)) return "2-4 weeks MVP";
  if (/^4\s*[-–]\s*8\s*(week|weeks)/i.test(label)) return "4-8 weeks Full SaaS";
  return null;
}

/**
 * Recomputes the plan from the dashboard form answer, so the dashboard, the
 * brief files and the client sign-off link all show the applied timeline.
 * This path is deterministic and does not call the model.
 */
function planChoiceResponse(messages: UIMessage[], userText: string): Response | null {
  const choice = parsePlanChoice(userText);
  if (!choice) return null;
  const previous = findLastBlueprintPayload(messages);
  if (!previous) return null;

  const basePricing =
    (previous.pricingEstimate as IndiaPricingEstimate | undefined) ??
    estimateIndiaPricing({
      categoryOrKind: String(previous.category || "web"),
      title: String(previous.projectTitle || ""),
      featureHints: String(previous.directionSummary || ""),
      featureCount: Array.isArray(previous.requiredFiles) ? previous.requiredFiles.length : 0,
    });

  const pricing = refineIndiaPricingEstimate(basePricing, {
    budgetInr: choice.budgetInr,
    timelineLabel: choice.timelineLabel,
    gstPercent: choice.includeGst === false ? 0 : undefined,
  });

  const blueprint = {
    ...previous,
    targetBudgetInr: choice.budgetInr ?? (previous.targetBudgetInr as number | undefined),
    pricingEstimate: pricing,
  } as unknown as BlueprintDashboardInput;

  const docs = buildBlueprintMarkdownExports(blueprint, undefined, pricing);
  const output: Record<string, unknown> = { ...blueprint, ...docs };

  const summary = [
    `**Plan updated.** Timeline **${pricing.estimatedWeeks}** · Phase 1 **${formatInr(pricing.recommendedInr)}** · GST **${pricing.gstPercent}%**${choice.paymentRail ? ` · ${choice.paymentRail}` : ""}.`,
    "The workspace dashboard, the brief files and the client sign-off link now use these numbers.",
  ].join("\n\n");

  const program = buildFallbackOpenUIProgramFromTool(output, summary).replace(
    '$launchWindow = "2-4 weeks MVP"',
    `$launchWindow = ${JSON.stringify(launchWindowOption(choice.timelineLabel) || "2-4 weeks MVP")}`,
  );

  const stream = createUIMessageStream({
    execute: ({ writer }) => {
      const msgId = `br-msg-${crypto.randomUUID()}`;
      writer.write({ type: "start" });
      writer.write({ type: "start-step" });
      const callId = `call-${crypto.randomUUID()}`;
      writer.write({
        type: "tool-input-available",
        toolCallId: callId,
        toolName: "publish_project_dashboard",
        input: { projectTitle: output.projectTitle, targetBudgetInr: choice.budgetInr ?? undefined },
      });
      writer.write({ type: "tool-output-available", toolCallId: callId, output });
      for (const art of buildArtifactEntriesFromToolOutput(output)) {
        const artCallId = `call-${crypto.randomUUID()}`;
        writer.write({ type: "tool-input-available", toolCallId: artCallId, toolName: "create_project_artifact", input: art });
        writer.write({ type: "tool-output-available", toolCallId: artCallId, output: art });
      }
      writer.write({ type: "text-start", id: msgId });
      writer.write({ type: "text-delta", id: msgId, delta: program });
      writer.write({ type: "text-end", id: msgId });
      writer.write({ type: "finish-step" });
      writer.write({ type: "finish", finishReason: "stop" });
    },
  });
  return createUIMessageStreamResponse({ stream });
}

function deterministicFallbackResponse(rawText: string, followUpNote?: string) {
  const stream = createUIMessageStream({
    execute: ({ writer }) => {
      writeDeterministicChunks(writer, rawText, true, followUpNote);
    },
  });
  return createUIMessageStreamResponse({ stream });
}

export async function POST(req: Request) {
  const backend = getActiveBackend();

  const {
    messages,
    threadId,
    model: requestedModel,
  } = (await req.json()) as {
    messages?: UIMessage[];
    threadId?: string;
    model?: unknown;
  };

  if (!Array.isArray(messages) || messages.length === 0) {
    return badRequest("messages must be a non-empty UIMessage[]");
  }

  if (typeof threadId !== "string" || !threadId.trim()) {
    return badRequest("threadId is required");
  }

  if (!(await ownsThread(threadId, req.signal))) {
    return Response.json({ error: { message: "Thread not found" } }, { status: 404 });
  }

  const modelMessages = await convertToModelMessages(messages);
  const question = modelMessages.at(-1);
  if (question?.role !== "user") {
    return badRequest("messages must end with a user message");
  }
  const { cumulativeText, latestText: userText, isFollowUp } = buildCumulativeUserContext(modelMessages);
  const followUpNote = isFollowUp ? userText.slice(0, 140) : undefined;
  // The browser may resend only part of the thread (and the model usually calls
  // tools with just the newest line), so merge this turn with the thread's
  // earlier client turns before anything is analyzed.
  const threadClientText = mergeThreadClientText(threadId, userText, cumulativeText);

  const planResponse = planChoiceResponse(messages, userText);
  if (planResponse) return planResponse;

  if (backend === "none") {
    return deterministicFallbackResponse(threadClientText, followUpNote);
  }

  const primaryModel = resolveRequestedModel(requestedModel, backend);
  if (!primaryModel) {
    return badRequest("model is not available in this agent");
  }

  const providerClient =
    backend === "openui-gateway"
      ? createOpenAI({ baseURL: "https://api.thesys.dev/v1", apiKey: process.env.THESYS_API_KEY! })
      : createOpenRouterClient();

  const systemPrompt =
    backend === "openui-gateway"
      ? generateSystemPrompt({ cloud: true, library, promptOptions })
      : COMPACT_OPENUI_PROMPT;

  const candidateModels =
    backend === "openrouter" && primaryModel !== FALLBACK_OPENROUTER_MODEL
      ? [primaryModel, FALLBACK_OPENROUTER_MODEL]
      : [primaryModel];

  const wrappedStream = createUIMessageStream({
    execute: async ({ writer }) =>
      runWithThreadContext({ threadId, clientText: threadClientText }, async () => {
      let wroteStart = false;
      let sawToolOrText = false;
      let stopAllRetries = false;

      for (const candidate of candidateModels) {
        if (stopAllRetries) break;
        const publishedArtifactIds = new Set<string>();
        const toolNamesByCallId = new Map<string, string>();
        let lastToolOutput: Record<string, unknown> | null = null;
        let activeText = "";
        let bufferedOpenUIPrefix = false;
        const bufferedChunks: UIMessageChunk[] = [];
        let attemptSawText = false;
        let inStep = false;
        let sawFinish = false;

        try {
          const timeoutSignal = AbortSignal.any([req.signal, AbortSignal.timeout(48000)]);
          const result = streamText({
            model: providerClient.chat(candidate),
            system: systemPrompt,
            messages: modelMessages,
            tools: appTools,
            maxRetries: 0,
            maxOutputTokens: 3200,
            stopWhen: stepCountIs(2),
            prepareStep: ({ stepNumber }) => (stepNumber >= 1 ? { toolChoice: "none" } : undefined),
            abortSignal: timeoutSignal,
            onFinish: async ({ response }) => {
              if (backend === "openui-gateway") {
                try {
                  await storeTurn(threadId, [question, ...response.messages]);
                } catch (error) {
                  console.error("Failed to save turn to OpenUI Cloud:", error);
                }
              }
            },
          });

          const uiStream = result.toUIMessageStream();
          const reader = uiStream.getReader();
          let retryNextModel = false;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            if (value.type === "error") {
              const errStr = JSON.stringify(value).toLowerCase();
              if (!sawToolOrText) {
                if (errStr.includes("free-models-per-day") || errStr.includes("429") || errStr.includes("rate limit")) {
                  stopAllRetries = true;
                  break;
                }
                retryNextModel = true;
                break;
              }
              writer.write(value);
              return;
            }

            if (value.type === "start") {
              if (wroteStart) continue;
              wroteStart = true;
              writer.write(value);
              continue;
            }

            if (value.type === "start-step") {
              inStep = true;
              writer.write(value);
              continue;
            }

            if (value.type === "tool-input-available" || value.type === "tool-input-start") {
              if ("toolCallId" in value && "toolName" in value && typeof value.toolName === "string") {
                toolNamesByCallId.set(String(value.toolCallId), value.toolName);
              }
              writer.write(value);
              continue;
            }

            if (value.type === "tool-output-available") {
              sawToolOrText = true;
              writer.write(value);
              const resolvedToolName =
                ("toolName" in value && typeof value.toolName === "string" ? value.toolName : undefined) ||
                toolNamesByCallId.get(String(value.toolCallId));
              if (resolvedToolName === "create_project_artifact" && value.output && typeof value.output === "object") {
                const id = (value.output as { id?: unknown }).id;
                if (typeof id === "string") publishedArtifactIds.add(id);
              }
              if (
                (resolvedToolName === "publish_project_dashboard" || resolvedToolName === "analyze_client_request") &&
                value.output &&
                typeof value.output === "object"
              ) {
                lastToolOutput = value.output as Record<string, unknown>;
                const entries = buildArtifactEntriesFromToolOutput(value.output);
                for (const art of entries) {
                  if (publishedArtifactIds.has(art.id)) continue;
                  publishedArtifactIds.add(art.id);
                  const callId = `call-${crypto.randomUUID()}`;
                  writer.write({
                    type: "tool-input-available",
                    toolCallId: callId,
                    toolName: "create_project_artifact",
                    input: art,
                  });
                  writer.write({
                    type: "tool-output-available",
                    toolCallId: callId,
                    output: art,
                  });
                }
              }
              continue;
            }

            if (value.type === "text-start") {
              activeText = "";
              bufferedOpenUIPrefix = false;
              bufferedChunks.length = 0;
              bufferedChunks.push(value);
              continue;
            }

            if (value.type === "text-delta") {
              sawToolOrText = true;
              activeText += value.delta;
              if (value.delta.trim()) attemptSawText = true;
              if (!bufferedOpenUIPrefix) {
                const stripped = activeText.trimStart().replace(/^```(?:[a-z]+\s*)?/i, "");
                if (stripped.length >= 6 || !stripped.startsWith("root")) {
                  if (/^\s*root\s*=/.test(stripped) || /^\s*\$[a-zA-Z]/.test(stripped)) {
                    bufferedOpenUIPrefix = true;
                    for (const bc of bufferedChunks) writer.write(bc);
                    bufferedChunks.length = 0;
                    writer.write(value);
                  } else {
                    bufferedChunks.push(value);
                  }
                } else {
                  bufferedChunks.push(value);
                }
              } else {
                writer.write(value);
              }
              continue;
            }

            if (value.type === "text-end") {
              if (!bufferedOpenUIPrefix) {
                const trimmed = activeText.trim().replace(/^```(?:[a-z]+)?\s*|\s*```$/gi, "");
                if (!trimmed) {
                  bufferedChunks.length = 0;
                  continue;
                }
                const isOpenUI = /^\s*(?:root|\$[a-zA-Z])/m.test(trimmed) && /\broot\s*=/.test(trimmed);
                const msgId = value.id || `br-msg-${crypto.randomUUID()}`;
                writer.write({ type: "text-start", id: msgId });
                if (isOpenUI) {
                  writer.write({ type: "text-delta", id: msgId, delta: trimmed });
                } else if (lastToolOutput) {
                  const program = buildFallbackOpenUIProgramFromTool(lastToolOutput, trimmed);
                  writer.write({ type: "text-delta", id: msgId, delta: program });
                } else {
                  const program = `root = Col([card], 12)\ncard = Card([Title("BriefReady Guidance", "md"), Markdown(${JSON.stringify(trimmed)})], "soft")`;
                  writer.write({ type: "text-delta", id: msgId, delta: program });
                }
                writer.write({ type: "text-end", id: msgId });
                bufferedChunks.length = 0;
              } else {
                writer.write(value);
              }
              continue;
            }

            if (value.type === "finish-step" || value.type === "finish") {
              if (value.type === "finish-step") inStep = false;
              if (value.type === "finish") {
                if (lastToolOutput && !attemptSawText) {
                  const msgId = `br-msg-${crypto.randomUUID()}`;
                  const program = buildFallbackOpenUIProgramFromTool(lastToolOutput);
                  writer.write({ type: "start-step" });
                  writer.write({ type: "text-start", id: msgId });
                  writer.write({ type: "text-delta", id: msgId, delta: program });
                  writer.write({ type: "text-end", id: msgId });
                  writer.write({ type: "finish-step" });
                  attemptSawText = true;
                }
                sawFinish = true;
              }
              writer.write(value);
              continue;
            }

            writer.write(value);
          }

          if (!retryNextModel && sawToolOrText) {
            if (!attemptSawText && lastToolOutput) {
              const msgId = `br-msg-${crypto.randomUUID()}`;
              if (!inStep) writer.write({ type: "start-step" });
              writer.write({ type: "text-start", id: msgId });
              writer.write({ type: "text-delta", id: msgId, delta: buildFallbackOpenUIProgramFromTool(lastToolOutput) });
              writer.write({ type: "text-end", id: msgId });
              writer.write({ type: "finish-step" });
              inStep = false;
            } else if (inStep) {
              writer.write({ type: "finish-step" });
              inStep = false;
            }
            if (!sawFinish) {
              writer.write({ type: "finish", finishReason: "stop" });
            }
            return;
          }
        } catch (err) {
          if (sawToolOrText) {
            if (!attemptSawText && lastToolOutput) {
              const msgId = `br-msg-${crypto.randomUUID()}`;
              if (!inStep) writer.write({ type: "start-step" });
              writer.write({ type: "text-start", id: msgId });
              writer.write({ type: "text-delta", id: msgId, delta: buildFallbackOpenUIProgramFromTool(lastToolOutput) });
              writer.write({ type: "text-end", id: msgId });
              writer.write({ type: "finish-step" });
              inStep = false;
            } else if (inStep) {
              writer.write({ type: "finish-step" });
              inStep = false;
            }
            if (!sawFinish) {
              writer.write({ type: "finish", finishReason: "stop" });
            }
            return;
          }
          const msg = String(err instanceof Error ? err.message : err || "").toLowerCase();
          if (msg.includes("free-models-per-day") || msg.includes("429") || msg.includes("rate limit")) {
            stopAllRetries = true;
            break;
          }
        }
      }

      if (!sawToolOrText) {
        writeDeterministicChunks(writer, threadClientText, !wroteStart, followUpNote);
      }
      }),
  });

  return createUIMessageStreamResponse({ stream: wrappedStream });
}

function badRequest(message: string): Response {
  return Response.json({ error: { message } }, { status: 400 });
}
