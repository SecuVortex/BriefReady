import librarySpec from "@/generated/spec.json";
import { analyzeRequest, formatItemDisplay, SLOT_NAMES } from "@/lib/engine-bridge";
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

function writeDeterministicChunks(
  writer: { write: (chunk: UIMessageChunk) => void },
  rawText: string,
  includeStart = true,
  notice?: string,
) {
  const t0 = performance.now();
  const bundle = analyzeRequest(rawText);
  const engineMs = Math.round((performance.now() - t0) * 10) / 10;
  const confirmed = bundle.analysis.items.filter((i) => i.label === "confirmed");
  const unclear = bundle.analysis.items.filter((i) => i.label === "unclear");
  const verifiedCount = bundle.analysis.items.filter((i) => i.verified).length;
  const msgId = `br-msg-${crypto.randomUUID()}`;
  const analyzeId = `call-${crypto.randomUUID()}`;
  const briefCallId = `call-${crypto.randomUUID()}`;
  const roadmapCallId = `call-${crypto.randomUUID()}`;
  const questionsCallId = `call-${crypto.randomUUID()}`;

  const analyzeOutput = {
    engineMs,
    answeredBy: "rule-engine",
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
    `root = Col([${notice ? "noticeCard, " : ""}summaryCard${rowRefs.length ? ", evidenceTable" : ""}, roadmapCard, questionsCard])`,
    ...(notice ? [`noticeCard = Card([Title("No AI model answered this", "sm"), Text(${escStr(notice)})], "outline")`] : []),
    `summaryCard = Card([Title(${escStr(`BriefReady Analysis — ${bundle.completeness}% Complete`)}, "lg"), Text(${escStr(
      `Job type: ${bundle.analysis.kind} | ${confirmed.length} confirmed, ${unclear.length} unclear, ${bundle.analysis.missing.length} missing | ${verifiedCount}/${bundle.analysis.items.length} quotes verified | 3 Markdown deliverables ready in Files`,
    )})], "soft")`,
    ...(rowRefs.length
      ? [
          `evidenceTable = Table(["Slot", "Status", "Specification", "Exact Quote"], [${rowRefs.map((r) => r.name).join(", ")}])`,
          ...rowRefs.map((r) => r.line),
        ]
      : []),
    `roadmapCard = Card([Title("Delivery Roadmap", "md"), List([${phaseRefs.map((p) => p.name).join(", ")}], "bullet", true)], "outline")`,
    ...phaseRefs.map((p) => p.line),
    `questionsCard = Card([Title("Clarifying Questions (English)", "md"), List([${qLines.join(", ")}], "number")], "outline")`,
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

  if (backend === "none") {
    return deterministicFallbackResponse(
      userText,
      "This server has no AI key configured, so the result below comes only from the BriefReady rule engine.",
    );
  }

  const model = resolveRequestedModel(requestedModel, backend);
  if (!model) {
    return badRequest(
      `Model "${String(requestedModel)}" cannot be used with this server's AI backend (${backend}). Pick a model from the list.`,
    );
  }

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
