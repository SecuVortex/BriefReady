import librarySpec from "@/generated/spec.json";
import { analyzeRequest, buildBundle, formatItemDisplay, gapsForModel, SLOT_NAMES, stripPromptWrapper, type BriefAnalysisResult, type BriefArtifactBundle } from "@/lib/engine-bridge";
import { reviewedBundle, type ReviewStage, type ReviewSummary } from "@/lib/ai-review";
import BriefReady from "../../../../engine.js";
import { getActiveBackend } from "@/lib/env";
import { storeTurn } from "@/lib/history";
import { resolveRequestedModel } from "@/lib/models";
import { ownsThread } from "@/lib/openui";
import { appTools } from "@/lib/tools";
import { createOpenAI } from "@ai-sdk/openai";
import { generateSystemPrompt, type LibrarySpec } from "@openuidev/lang-core";
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  toUIMessageStream,
  type UIMessage,
  type UIMessageChunk,
} from "ai";

const { promptOptions: specPromptOptions, ...library } = librarySpec as unknown as LibrarySpec & {
  promptOptions?: { preamble?: string; additionalRules?: string[]; examples?: string[] };
};

const promptOptions = {
  ...specPromptOptions,
  preamble:
    "You are BriefReady AI, a strict evidence-first project scoping assistant. You convert messy client messages, emails, and WhatsApp exports into verified project briefs, delivery roadmaps, and clarifying questions.",
  additionalRules: [
    ...(specPromptOptions?.additionalRules ?? []),
    "Whenever the user sends a client request or WhatsApp chat, call `analyze_client_request` first.",
    "Never invent or paraphrase any quote, budget, or deadline. Cite only exact quotes from `analyze_client_request`.",
    "Publish the complete Markdown deliverables returned by `analyze_client_request` using `create_project_artifact`: (1) id `'verified-brief'`, filename `'project-brief.md'`, content `briefMarkdown`; (2) id `'delivery-roadmap'`, filename `'delivery-roadmap.md'`, content `roadmapMarkdown`; (3) id `'clarifying-questions'`, filename `'clarifying-questions.md'`, content `questionsMarkdown`.",
  ],
};

const COMPACT_OPENUI_PROMPT = `You are BriefReady AI, an evidence-first project scoping assistant.
Rules:
1. When the user sends a client request or chat, call \`analyze_client_request\` first.
2. Call \`create_project_artifact\` for ALL THREE verified deliverables returned in \`analyze_client_request\` output:
   - \`id: "verified-brief"\`, \`title: "Verified Project Brief & Scope"\`, \`filename: "project-brief.md"\`, \`format: "markdown"\`, \`content: briefMarkdown\`
   - \`id: "delivery-roadmap"\`, \`title: "Phased Delivery Roadmap"\`, \`filename: "delivery-roadmap.md"\`, \`format: "markdown"\`, \`content: roadmapMarkdown\`
   - \`id: "clarifying-questions"\`, \`title: "Client Clarifying Questions"\`, \`filename: "clarifying-questions.md"\`, \`format: "markdown"\`, \`content: questionsMarkdown\`
3. Never invent or paraphrase quotes, budgets, or deadlines; cite only exact quotes from \`analyze_client_request\`.
3b. If the user pastes what the client answered, tell them to send it again starting with "Client reply:" (or use the "Client replied?" box) so the brief is updated as a new version. Do not merge it yourself.
4. Output ONLY valid OpenUI Lang (one statement per line: \`name = expression\`). Every array/children/rows/items argument MUST be wrapped in \`[...]\`. Follow this exact structure:
root = Col([summaryCard, evidenceTable, roadmapCard, questionsCard])
summaryCard = Card([Title("BriefReady Analysis — 42% Complete", "lg"), Text("Job type: web | 6 confirmed, 2 unclear, 7 missing | 9/9 quotes verified")], "soft")
evidenceTable = Table(["Slot", "Status", "Specification", "Exact Quote"], [r1, r2])
r1 = ["Deliverable", Badge("confirmed", "success"), "Website for restaurant", "'website for my restaurant' @34"]
r2 = ["Design direction", Badge("unclear", "warning"), "Clarify style 'modern' (needs 2-3 visual references)", "'modern' @71"]
roadmapCard = Card([Title("Delivery Roadmap", "md"), List([p1, p2], "bullet", true)], "outline")
p1 = ListItem("Phase 01 — Clarifications & Scope Lock", "Resolve ambiguous phrases & lock commercial terms")
p2 = ListItem("Phase 02 — Assets & Design Alignment", "Gather brand palette, copy & photos before build")
questionsCard = Card([Title("Clarifying Questions", "md"), List(["1. Question one?", "2. Question two?"], "number")], "outline")

Exact component signatures:
- Col(children: Node[])
- Card(children: Node[], variant?: "outline" | "soft")
- Title(text: string, size?: "sm" | "md" | "lg")
- Text(text: string)
- Badge(text: string, color?: "neutral" | "success" | "warning" | "danger")
- Table(columns: string[], rows: any[][])
- List(items: (string | ListItem)[], marker?: "bullet" | "number" | "none", timeline?: boolean)
- ListItem(title: string, description?: string)`;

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

interface AnswerExtras {
  bundle?: BriefArtifactBundle;
  engineMs?: number;
  answeredBy?: string;
  toolName?: string;
  toolCallId?: string;
  /** The tool-input chunk was already written (live progress), so only write the output. */
  inputWritten?: boolean;
  extraOutput?: Record<string, unknown>;
  /** Extra OpenUI cards placed after the notice: `refs` go into root, `lines` define them. */
  cards?: { refs: string[]; lines: string[] };
}

function writeDeterministicChunks(
  writer: { write: (chunk: UIMessageChunk) => void },
  rawText: string,
  includeStart = true,
  notice?: string,
  extras: AnswerExtras = {},
) {
  const t0 = performance.now();
  const bundle = extras.bundle ?? analyzeRequest(rawText);
  const engineMs = extras.engineMs ?? Math.round((performance.now() - t0) * 10) / 10;
  const confirmed = bundle.analysis.items.filter((i) => i.label === "confirmed");
  const unclear = bundle.analysis.items.filter((i) => i.label === "unclear");
  const verifiedCount = bundle.analysis.items.filter((i) => i.verified).length;
  const msgId = `br-msg-${crypto.randomUUID()}`;
  const analyzeId = extras.toolCallId ?? `call-${crypto.randomUUID()}`;
  const toolName = extras.toolName ?? "analyze_client_request";
  const briefCallId = `call-${crypto.randomUUID()}`;
  const roadmapCallId = `call-${crypto.randomUUID()}`;
  const questionsCallId = `call-${crypto.randomUUID()}`;

  const analyzeOutput = {
    ...(extras.extraOutput || {}),
    engineMs,
    answeredBy: extras.answeredBy ?? "rule-engine",
    sourceText: bundle.analysis.text,
    messageDate: null,
    jobType: bundle.analysis.kind,
    completeness: bundle.completeness,
    verifiedCount,
    totalItems: bundle.analysis.items.length,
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
    missingSlots: bundle.analysis.missing.map((m) => SLOT_NAMES[m.slot] || m.slot),
    missing: gapsForModel(bundle.gaps),
    roadmap: bundle.roadmap,
    questionsEnglish: bundle.questionsEnglish,
  };

  const artifactOutputs = [
    {
      callId: briefCallId,
      data: {
        id: "verified-brief",
        title: "Verified Project Brief & Scope",
        filename: "project-brief.md",
        format: "markdown" as const,
        content: bundle.briefMarkdown,
        version: 1,
      },
    },
    {
      callId: roadmapCallId,
      data: {
        id: "delivery-roadmap",
        title: "Phased Delivery Roadmap & Checklists",
        filename: "delivery-roadmap.md",
        format: "markdown" as const,
        content: bundle.roadmapMarkdown,
        version: 1,
      },
    },
    {
      callId: questionsCallId,
      data: {
        id: "clarifying-questions",
        title: "Client Clarifying Questions Playbook",
        filename: "clarifying-questions.md",
        format: "markdown" as const,
        content: bundle.questionsMarkdown,
        version: 1,
      },
    },
  ];

  const escStr = (s: string) => JSON.stringify(s);
  const rowRefs = bundle.analysis.items.slice(0, 14).map((it, i) => {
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

  // What is missing, why it matters for this job, and what to ask. Highest-impact first.
  const gapRefs = bundle.gaps.slice(0, 6).map((g, i) => ({
    name: `g${i + 1}`,
    line: `g${i + 1} = ListItem(${escStr(`${g.name} — ${g.status === "vague" ? "vague" : "not mentioned"}${g.priority === "high" ? " · blocks the quote" : ""}`)}, ${escStr(`${g.why} Ask: ${g.question}`)})`,
  }));

  const phaseRefs = bundle.roadmap.map((p, i) => ({
    name: `p${i + 1}`,
    line: `p${i + 1} = ListItem(${escStr(`${p.phase} — ${p.title}`)}, ${escStr(
      `${p.goal} ${p.points.slice(0, 3).join(" | ")}`,
    )})`,
  }));

  const qLines = bundle.questionsEnglish
    .split("\n")
    .filter((l) => /^\d+\./.test(l.trim()))
    .map((l) => escStr(l.trim()));
  if (qLines.length === 0) qLines.push(escStr(bundle.questionsEnglish.trim()));

  const openuiProgram = [
    `root = Col([${notice ? "noticeCard, " : ""}${extras.cards?.refs.length ? extras.cards.refs.join(", ") + ", " : ""}summaryCard${rowRefs.length ? ", evidenceTable" : ""}${gapRefs.length ? ", missingCard" : ""}, roadmapCard, questionsCard])`,
    ...(notice ? [`noticeCard = Card([Title("No AI model answered this", "sm"), Text(${escStr(notice)})], "outline")`] : []),
    ...(extras.cards?.lines || []),
    `summaryCard = Card([Title(${escStr(`BriefReady Analysis — ${bundle.completeness}% Complete`)}, "lg"), Text(${escStr(
      `Job type: ${bundle.analysis.kind} | ${confirmed.length} confirmed, ${unclear.length} unclear, ${bundle.analysis.missing.length} missing | ${verifiedCount}/${bundle.analysis.items.length} quotes verified | 3 Markdown deliverables ready in Files`,
    )})], "soft")`,
    ...(rowRefs.length
      ? [
          `evidenceTable = Table(["Slot", "Status", "Specification", "Exact Quote"], [${rowRefs.map((r) => r.name).join(", ")}])`,
          ...rowRefs.map((r) => r.line),
        ]
      : []),
    ...(gapRefs.length
      ? [
          `missingCard = Card([Title(${escStr(`What is missing (${bundle.gaps.length}) and why it matters`)}, "md"), List([${gapRefs.map((g) => g.name).join(", ")}], "bullet", true)], "outline")`,
          ...gapRefs.map((g) => g.line),
        ]
      : []),
    `roadmapCard = Card([Title("Delivery Roadmap", "md"), List([${phaseRefs.map((p) => p.name).join(", ")}], "bullet", true)], "outline")`,
    ...phaseRefs.map((p) => p.line),
    `questionsCard = Card([Title("Clarifying Questions (English)", "md"), List([${qLines.join(", ")}], "number")], "outline")`,
  ].join("\n");

  if (includeStart) writer.write({ type: "start" });
  writer.write({ type: "start-step" });
  if (!extras.inputWritten) {
    writer.write({
      type: "tool-input-available",
      toolCallId: analyzeId,
      toolName,
      input: { text: rawText },
    });
  }
  writer.write({
    type: "tool-output-available",
    toolCallId: analyzeId,
    output: analyzeOutput,
  });
  for (const art of artifactOutputs) {
    writer.write({
      type: "tool-input-available",
      toolCallId: art.callId,
      toolName: "create_project_artifact",
      input: art.data,
    });
    writer.write({
      type: "tool-output-available",
      toolCallId: art.callId,
      output: art.data,
    });
  }
  writer.write({ type: "text-start", id: msgId });
  writer.write({ type: "text-delta", id: msgId, delta: openuiProgram });
  writer.write({ type: "text-end", id: msgId });
  writer.write({ type: "finish-step" });
  writer.write({ type: "finish", finishReason: "stop" });
}

function deterministicFallbackResponse(rawText: string, notice?: string) {
  const stream = createUIMessageStream({
    execute: ({ writer }) => {
      writeDeterministicChunks(writer, rawText, true, notice);
    },
  });
  return createUIMessageStreamResponse({ stream });
}


// ---------- verified AI review + client reply loop (answers built by code from checked data) ----------
type Writer = { write: (chunk: UIMessageChunk) => void };
const REPLY_PREFIX = /^\s*client(?:'s)?\s+reply\s*[:\-–]\s*/i;
const cleanRequest = (t: string) => stripPromptWrapper(t).replace(/\r\n?/g, "\n").trim();
const escStr = (s: string) => JSON.stringify(s);
const STAGE_TOOL: Record<string, string> = {
  extract: "ai_first_reading",
  merge: "merge_with_rule_engine",
  critic: "ai_second_review",
  missing: "ai_explain_gaps",
  questions: "ai_write_questions",
};
const stageTool = (name: string) => STAGE_TOOL[name] || (/^repair_/.test(name) ? "ai_fix_after_code_check" : `ai_${name}`);

function userTextsOf(messages: UIMessage[]): string[] {
  return messages
    .filter((m) => m.role === "user")
    .map((m) => (m.parts || []).map((p) => (p.type === "text" ? (p as { text: string }).text : "")).join("\n").trim())
    .filter(Boolean);
}

type CarriedItem = { slot: string; label: string; quote: string; start: number; end: number; value?: string; note?: string; cat?: string; source?: string };
/** AI-found items from the previous answer in this thread (their offsets stay valid: the text only grows at the end). */
function previousAiItems(messages: UIMessage[]): CarriedItem[] {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role !== "assistant") continue;
    for (const p of [...(m.parts || [])].reverse()) {
      const out = (p as { output?: { aiItems?: CarriedItem[] } }).output;
      if (p.type.startsWith("tool-") && out && Array.isArray(out.aiItems)) return out.aiItems;
    }
  }
  return [];
}

function reviewCards(review: ReviewSummary): { refs: string[]; lines: string[] } {
  if (review.status !== "done") {
    return { refs: ["reviewCard"], lines: [`reviewCard = Card([Title("AI review did not run", "sm"), Text(${escStr(review.why || "No AI review.")})], "outline")`] };
  }
  const blocked = review.blocked.slice(0, 5).map((b, i) => ({
    name: `bl${i + 1}`,
    line: `bl${i + 1} = ListItem(${escStr(b.quote ? `Blocked: “${b.quote}”` : `Blocked (${b.stage})`)}, ${escStr(b.reason.slice(0, 180))})`,
  }));
  const secs = review.ms ? `${Math.round(review.ms / 100) / 10} s` : "";
  const summary = `${review.model} proposed ${review.suggested} item(s). Code checked every quote against the client's words: ${review.accepted.length} AI addition(s) or change(s) kept, ${review.blocked.length} blocked. Repair rounds: ${review.repairs}. Fixes from the second review: ${review.secondReviewFixes}. ${review.calls} model call(s)${secs ? `, ${secs}` : ""}${review.costUsd ? `, $${review.costUsd.toFixed(4)}` : ""}.`;
  return {
    refs: ["reviewCard"],
    lines: [
      `reviewCard = Card([Title("AI review — every suggestion checked against the client's words", "md"), Text(${escStr(summary)})${blocked.length ? `, List([${blocked.map((b) => b.name).join(", ")}], "bullet")` : ""}], "outline")`,
      ...blocked.map((b) => b.line),
    ],
  };
}

type Changes = {
  fromVersion: number; toVersion: number;
  completeness: { before: number; after: number };
  added: Array<{ name: string; value: string; quote: string; label: string }>;
  replaced: Array<{ name: string; from: string; to: string | null; byQuote: string | null }>;
  resolved: Array<{ name: string; was: string; now: string | null; byQuote: string | null }>;
  filled: string[]; stillMissing: string[];
};
function changeCards(ch: Changes): { refs: string[]; lines: string[] } {
  const rows: Array<[string, string]> = [
    ...ch.replaced.map((r): [string, string] => [`Changed — ${r.name}: ${r.from} → ${r.to ?? "removed"}`, r.byQuote ? `Client wrote “${r.byQuote}”` : ""]),
    ...ch.resolved.map((r): [string, string] => [`Answered — ${r.name}: “${r.was}”`, r.now ? `Now: ${r.now}${r.byQuote ? ` (“${r.byQuote}”)` : ""}` : ""]),
    ...ch.added.map((a): [string, string] => [`${a.label === "excluded" ? "Now not needed" : a.label === "unclear" ? "New, still unclear" : "New"} — ${a.name}: ${a.value}`, `“${a.quote}”`]),
  ].slice(0, 12);
  const items = rows.map(([t, d], i) => ({ name: `ch${i + 1}`, line: `ch${i + 1} = ListItem(${escStr(t)}, ${escStr(d)})` }));
  const head = `Brief v${ch.toVersion} — ${ch.completeness.before}% → ${ch.completeness.after}% complete`;
  const tail = ch.stillMissing.length ? `Still missing: ${ch.stillMissing.join(", ")}.` : "Nothing is missing any more.";
  return {
    refs: ["changesCard"],
    lines: [
      `changesCard = Card([Title(${escStr(head)}, "md"), ${items.length ? `List([${items.map((x) => x.name).join(", ")}], "bullet"), ` : `Text("The reply did not change any item."), `}Text(${escStr(tail)})], "soft")`,
      ...items.map((x) => x.line),
    ],
  };
}

function writeStage(writer: Writer, stage: ReviewStage) {
  const id = `call-${crypto.randomUUID()}`;
  const { name, ...data } = stage;
  writer.write({ type: "tool-input-available", toolCallId: id, toolName: stageTool(name), input: { stage: name } });
  writer.write({ type: "tool-output-available", toolCallId: id, output: data });
}

/** New client request: rule engine → verified AI review (when a key is set) → answer built from checked data. */
function analysisResponse(rawText: string, opts: { model?: string }) {
  const text = cleanRequest(rawText);
  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const callId = `call-${crypto.randomUUID()}`;
      writer.write({ type: "start" });
      writer.write({ type: "start-step" });
      writer.write({ type: "tool-input-available", toolCallId: callId, toolName: "analyze_client_request", input: { text } });
      const t0 = performance.now();
      const { bundle, review, aiItems } = await reviewedBundle(text, { model: opts.model, onStage: (st) => writeStage(writer, st) });
      const ms = Math.round((performance.now() - t0) * 10) / 10;
      writeDeterministicChunks(writer, text, false, undefined, {
        bundle,
        engineMs: review.status === "done" ? undefined : ms,
        answeredBy: review.status === "done" ? "model+rule-engine" : "rule-engine",
        toolCallId: callId,
        inputWritten: true,
        extraOutput: { aiReview: review, aiItems, version: 1 },
        cards: reviewCards(review),
      });
    },
  });
  return createUIMessageStreamResponse({ stream });
}

/** Client reply: original request + every reply so far → new brief version, with what changed. */
function replyResponse(messages: UIMessage[], texts: string[], notice?: string) {
  const original = texts.find((t) => !REPLY_PREFIX.test(t));
  const replies = texts.filter((t) => REPLY_PREFIX.test(t)).map((t) => t.replace(REPLY_PREFIX, ""));
  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const callId = `call-${crypto.randomUUID()}`;
      writer.write({ type: "start" });
      writer.write({ type: "start-step" });
      writer.write({ type: "tool-input-available", toolCallId: callId, toolName: "apply_client_reply", input: { replyText: replies.at(-1) || "" } });
      const t0 = performance.now();
      const out = BriefReady.applyReply([cleanRequest(original || ""), ...replies.map((r) => r.trim())]) as {
        latest: { version: number; text: string; parts: number[]; result: BriefAnalysisResult; completeness: number };
        versions: Array<{ version: number; completeness: number }>;
        changes: Changes | null;
      };
      // keep what the AI review found earlier, unless the reply now covers that slot
      const replyStart = out.latest.parts.at(-1) ?? out.latest.text.length;
      const replySlots = new Set(out.latest.result.items.filter((i) => i.start >= replyStart).map((i) => i.slot));
      const carried = previousAiItems(messages).filter((a) => !replySlots.has(a.slot) && !out.latest.result.items.some((i) => i.start < a.end && a.start < i.end));
      const analysis = (carried.length ? BriefReady.withItems(out.latest.result, [...out.latest.result.items, ...carried]) : out.latest.result) as BriefAnalysisResult;
      const bundle = buildBundle(analysis);
      const ms = Math.round((performance.now() - t0) * 10) / 10;
      writeDeterministicChunks(writer, out.latest.text, false, notice, {
        bundle,
        engineMs: ms,
        answeredBy: "rule-engine",
        toolName: "apply_client_reply",
        toolCallId: callId,
        inputWritten: true,
        extraOutput: { version: out.latest.version, versions: out.versions.map((v) => ({ version: v.version, completeness: v.completeness })), changes: out.changes, aiItems: carried, carriedFromAiReview: carried.length },
        cards: out.changes ? changeCards(out.changes) : undefined,
      });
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
  const userText = extractUserText(question);
  const texts = userTextsOf(messages);
  const isReply = REPLY_PREFIX.test(texts.at(-1) || userText) && texts.some((t) => !REPLY_PREFIX.test(t));
  const noKeyNotice = "This server has no AI key configured, so the result below comes only from the BriefReady rule engine.";

  if (backend === "none") {
    if (isReply) return replyResponse(messages, texts, noKeyNotice);
    return deterministicFallbackResponse(userText, noKeyNotice);
  }

  const model = resolveRequestedModel(requestedModel, backend);
  if (!model) {
    return badRequest(
      `Model "${String(requestedModel)}" cannot be used with this server's AI backend (${backend}). Pick a model from the list.`,
    );
  }

  // The client's reply to our questions: update the brief to a new version.
  if (isReply) return replyResponse(messages, texts);
  // A new client request (first message of a thread): verified multi-stage AI review, answer built by code.
  if (texts.length <= 1) return analysisResponse(userText, { model: backend === "openrouter" ? model : undefined });
  // Follow-up chat ("shorten question 2"): the model answers, with the same tools.

  const providerClient =
    backend === "openui-gateway"
      ? createOpenAI({ baseURL: "https://api.thesys.dev/v1", apiKey: process.env.THESYS_API_KEY! })
      : createOpenAI({ baseURL: "https://openrouter.ai/api/v1", apiKey: process.env.OPENROUTER_API_KEY! });

  const systemPrompt =
    backend === "openui-gateway"
      ? generateSystemPrompt({ cloud: true, library, promptOptions })
      : COMPACT_OPENUI_PROMPT;

  const result = streamText({
    model: providerClient.chat(model),
    system: systemPrompt,
    messages: modelMessages,
    tools: appTools,
    maxOutputTokens: 900,
    stopWhen: stepCountIs(4),
    abortSignal: req.signal,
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

  // If the provider fails before producing anything (e.g. OpenRouter 402 credits, unknown model),
  // fall back to the rule engine, and say so in the answer: the user must know no model answered.
  const failNotice = (why: string) =>
    `${model} did not respond (${why.slice(0, 160)}). The result below comes only from the BriefReady rule engine; no AI model was used.`;
  const wrappedStream = createUIMessageStream({
    execute: async ({ writer }) => {
      let wroteStart = false;
      let sawToolOrText = false;
      try {
        const uiStream = toUIMessageStream({ stream: result.stream });
        const reader = uiStream.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value.type === "error") {
            if (!sawToolOrText) {
              writeDeterministicChunks(writer, userText, !wroteStart, failNotice(String((value as { errorText?: string }).errorText || "provider error")));
              return;
            }
            writer.write(value);
            return;
          }
          if (value.type === "start") wroteStart = true;
          if (value.type === "tool-output-available" || value.type === "text-delta") sawToolOrText = true;
          writer.write(value);
        }
      } catch (e) {
        if (!sawToolOrText) {
          writeDeterministicChunks(writer, userText, !wroteStart, failNotice(e instanceof Error ? e.message : "request failed"));
        }
      }
    },
  });

  return createUIMessageStreamResponse({ stream: wrappedStream });
}

function badRequest(message: string): Response {
  return Response.json({ error: { message } }, { status: 400 });
}
