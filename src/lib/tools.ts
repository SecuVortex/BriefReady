import { analyzeRequest, buildBlueprintMarkdownExports, formatItemDisplay, SLOT_NAMES } from "@/lib/engine-bridge";
import { getThreadContext } from "@/lib/thread-context";
import { tool } from "ai";
import { z } from "zod";

function toStringList(v: unknown, fallback: string[]): string[] {
  if (Array.isArray(v)) {
    const cleaned = v.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).map((s) => s.trim()).filter(Boolean);
    return cleaned.length > 0 ? cleaned : fallback;
  }
  if (typeof v === "string" && v.trim()) {
    const split = v
      .split(/\n+|;/)
      .map((s) => s.replace(/^[-*\d.)\s]+/, "").trim())
      .filter(Boolean);
    return split.length > 0 ? split : fallback;
  }
  return fallback;
}

function toOptionalPositiveNumber(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return Math.round(v);
  if (typeof v === "string") {
    const n = Number(v.replace(/[^0-9.]/g, ""));
    if (Number.isFinite(n) && n > 0) return Math.round(n);
  }
  return undefined;
}

function toBoundedNumber(v: unknown, fallback: number, min = 0, max = 100): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[^0-9.-]/g, "")) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

const optionalList = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.preprocess((v) => (Array.isArray(v) ? v : undefined), z.array(itemSchema).optional());

export const appTools = {
  publish_project_dashboard: tool({
    description:
      "Generate and update the BriefReady Workspace Dashboard, Indian INR pricing estimator, and all 5 deep Markdown deliverables (project-brief.md, architecture-and-flows.md, delivery-roadmap.md, clarifying-questions.md, coding-starter-prompt.md) in one call.",
    inputSchema: z.object({
      projectTitle: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : "Product Blueprint"), z.string().min(1)),
      mode: z.preprocess(
        (v) => (v === "product_blueprint" || v === "client_scope" || v === "qa_guidance" ? v : "product_blueprint"),
        z.enum(["product_blueprint", "client_scope", "qa_guidance"]),
      ),
      category: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : "Web Application"), z.string().min(1)),
      directionSummary: z.preprocess(
        (v) => (typeof v === "string" && v.trim() ? v.trim() : "Structured MVP blueprint with Indian INR milestones and engineering architecture."),
        z.string().min(1),
      ),
      answerToUser: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : undefined), z.string().optional()),
      readinessPercent: z.preprocess((v) => toBoundedNumber(v, 55, 0, 100), z.number().min(0).max(100)),
      confirmedCount: z.preprocess((v) => toOptionalPositiveNumber(v), z.number().int().min(0).optional()),
      openQuestionsCount: z.preprocess((v) => toOptionalPositiveNumber(v), z.number().int().min(0).optional()),
      missingCount: z.preprocess((v) => toOptionalPositiveNumber(v), z.number().int().min(0).optional()),
      targetBudgetInr: z.preprocess((v) => toOptionalPositiveNumber(v), z.number().positive().optional()),
      userFlows: z.preprocess(
        (v) => toStringList(v, ["Visitor lands -> browses key workflow -> submits primary action -> receives confirmation"]),
        z.array(z.string()).min(1),
      ),
      systemFlows: z.preprocess(
        (v) => toStringList(v, ["Next.js UI -> Backend API validation -> PostgreSQL persistence -> Notification webhook"]),
        z.array(z.string()).min(1),
      ),
      requiredFiles: optionalList(
        z.object({
          path: z.string().min(1),
          purpose: z.string().min(1),
        }),
      ),
      rolesMatrix: optionalList(z.object({ role: z.string().min(1), permissions: z.string().min(1) })),
      dbTables: optionalList(z.object({ name: z.string().min(1), columns: z.string().min(1) })),
      apiRoutes: optionalList(z.object({ method: z.string().min(1), path: z.string().min(1), purpose: z.string().min(1) })),
      rememberChecklist: z.preprocess(
        (v) => toStringList(v, ["Lock scope & acceptance criteria before coding", "Configure UPI/Razorpay/Instamojo GST invoicing if billing in India"]),
        z.array(z.string()).min(1),
      ),
      missingDecisions: z.preprocess((v) => toStringList(v, []), z.array(z.string())),
      clarifyingQuestions: z.preprocess(
        (v) => (Array.isArray(v) ? v : []),
        z.array(
          z.object({
            question: z.string().min(1),
            whyItMatters: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : "Impacts Phase 1 effort and architecture."), z.string()),
            suggestedOptions: z.preprocess((v) => toStringList(v, []), z.array(z.string())),
          }),
        ),
      ),
      roadmap: z.preprocess(
        (v) => (Array.isArray(v) && v.length > 0 ? v : undefined),
        z
          .array(
            z.object({
              phase: z.string().min(1),
              title: z.string().min(1),
              status: z.preprocess(
                (v) => (v === "attention" || v === "confirmed" || v === "boundary" ? v : "confirmed"),
                z.enum(["attention", "confirmed", "boundary"]),
              ),
              goal: z.preprocess((v) => (typeof v === "string" ? v : undefined), z.string().optional()),
              gate: z.preprocess((v) => (typeof v === "string" ? v : undefined), z.string().optional()),
              points: z.preprocess((v) => toStringList(v, ["Complete milestone deliverables and verify acceptance criteria"]), z.array(z.string())),
            }),
          )
          .optional(),
      ),
    }),
    execute: async (input) => {
      const normalized = {
        ...input,
        requiredFiles:
          input.requiredFiles && input.requiredFiles.length > 0
            ? input.requiredFiles
            : [
                { path: "src/app/page.tsx", purpose: "Landing & core user entry screen" },
                { path: "src/app/api/health/route.ts", purpose: "Service readiness & health endpoint" },
                { path: "backend/server.js", purpose: "Role-scoped API & database persistence layer" },
              ],
        roadmap:
          input.roadmap && input.roadmap.length > 0
            ? input.roadmap
            : [
                {
                  phase: "Phase 01",
                  title: "Scope Lock, Wireframes & Role Setup",
                  status: "confirmed" as const,
                  goal: "Finalize core user flows, DB schema, and Indian payment rail choices.",
                  gate: "Client/founder approval on scope brief and kickoff milestone.",
                  points: ["Finalize primary user flows", "Confirm DB tables and RBAC roles"],
                },
                {
                  phase: "Phase 02",
                  title: "Core Build, Integrations & QA",
                  status: "confirmed" as const,
                  goal: "Ship working staging build with primary workflows and INR checkout/billing.",
                  gate: "End-to-end staging walkthrough approved.",
                  points: ["Implement core UI and API routes", "Verify mobile responsiveness and edge cases"],
                },
              ],
        confirmedCount: input.confirmedCount ?? input.userFlows.length,
        openQuestionsCount: input.openQuestionsCount ?? input.clarifyingQuestions.length,
        missingCount: input.missingCount ?? input.missingDecisions.length,
      };
      const docs = buildBlueprintMarkdownExports(normalized);
      return {
        ...normalized,
        ...docs,
        updatedAt: new Date().toISOString(),
      };
    },
  }),

  analyze_client_request: tool({
    description:
      "Analyze a client email, message, or WhatsApp chat export with BriefReady's 17ms deterministic rule engine and verbatim quote verifier. Use this whenever auditing third-party client quotes so character offsets are verified.",
    inputSchema: z.object({
      text: z.string().min(1).max(20000).describe("The client request, email, or WhatsApp chat export."),
      messageDate: z.string().optional().describe("Optional ISO date (YYYY-MM-DD) for resolving relative dates."),
    }),
    execute: async ({ text, messageDate }) => {
      // The model may pass only the newest line. The server keeps the full client
      // history for this thread, and quotes must come from the client's own words.
      const authoritative = getThreadContext()?.clientText?.trim() || text;
      const bundle = analyzeRequest(authoritative, { messageDate });
      return {
        sourceText: bundle.analysis.text,
        messageDate: messageDate || null,
        jobType: bundle.analysis.kind,
        completeness: bundle.completeness,
        verifiedCount: bundle.analysis.items.filter((i) => i.verified).length,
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
        missingSlots: bundle.analysis.missing.map((m) => SLOT_NAMES[m.slot] || m.slot),
        roadmap: bundle.roadmap,
        userFlows: bundle.userFlows,
        systemFlows: bundle.systemFlows,
        requiredFiles: bundle.requiredFiles,
        rememberChecklist: bundle.rememberChecklist,
        questionsEnglish: bundle.questionsEnglish,
        questionsHinglish: bundle.questionsHinglish,
        briefMarkdown: bundle.briefMarkdown,
        architectureMarkdown: bundle.architectureMarkdown,
        roadmapMarkdown: bundle.roadmapMarkdown,
        questionsMarkdown: bundle.questionsMarkdown,
        codingStarterMarkdown: bundle.codingStarterMarkdown,
        reportHtml: bundle.reportHtml,
      };
    },
  }),

  create_project_artifact: tool({
    description: "Register a downloadable Markdown, HTML, or JSON file in the user's right-hand Files panel.",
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
