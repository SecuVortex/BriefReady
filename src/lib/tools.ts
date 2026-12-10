import { analyzeRequest, formatItemDisplay, gapsForModel, SLOT_NAMES } from "@/lib/engine-bridge";
import { tool } from "ai";
import { z } from "zod";

export const appTools = {
  analyze_client_request: tool({
    description:
      "Analyze a client email, message, or WhatsApp chat export with BriefReady's deterministic rule engine and verbatim quote verifier. Returns verified evidence rows plus complete pre-built Markdown documents (`briefMarkdown`, `roadmapMarkdown`, `questionsMarkdown`).",
    inputSchema: z.object({
      text: z.string().min(1).max(20000).describe("The client request, email, or WhatsApp chat export."),
      messageDate: z.string().optional().describe("Optional ISO date (YYYY-MM-DD) for resolving relative dates."),
    }),
    execute: async ({ text, messageDate }) => {
      const t0 = performance.now();
      const bundle = analyzeRequest(text, { messageDate });
      const engineMs = Math.round((performance.now() - t0) * 10) / 10;
      return {
        engineMs,
        answeredBy: "model+rule-engine",
        sourceText: bundle.analysis.text,
        messageDate: messageDate || null,
        jobType: bundle.analysis.kind,
        completeness: bundle.completeness,
        verifiedCount: bundle.analysis.items.filter((i) => i.verified).length,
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
        questionsHinglish: bundle.questionsHinglish,
        briefMarkdown: bundle.briefMarkdown,
        roadmapMarkdown: bundle.roadmapMarkdown,
        questionsMarkdown: bundle.questionsMarkdown,
      };
    },
  }),

  create_project_artifact: tool({
    description: "Register a downloadable artifact file in the user's right-hand Files panel.",
    inputSchema: z.object({
      id: z.string().min(1),
      title: z.string().min(1),
      filename: z.string().min(1),
      format: z.enum(["markdown", "text", "html", "json"]),
      content: z.string().min(1),
      version: z.number().int().min(1).default(1),
    }),
    execute: async ({ id, title, filename, format, content, version }) => ({
      id,
      title,
      filename,
      format,
      content,
      version,
    }),
  }),
} as const;
