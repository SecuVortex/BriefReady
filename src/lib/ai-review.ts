// Server-only: the verified multi-stage AI review (lib/orchestrator.js) for the live Studio.
// The model only proposes. Code checks every quote, label, date, number and question; wrong output is sent
// back for repair; a second AI pass looks for misses; anything that still fails is blocked and reported.
import orchestrator from "../../lib/orchestrator.js";
import BriefReady from "../../engine.js";
import { buildBundle, type BriefAnalysisResult, type BriefArtifactBundle, type EngineGap } from "@/lib/engine-bridge";

export interface ReviewStage {
  name: string;
  ms?: number;
  [k: string]: unknown;
}

export interface ReviewSummary {
  status: "done" | "off" | "failed";
  why?: string;
  model?: string;
  ms?: number;
  calls?: number;
  costUsd?: number;
  stages: ReviewStage[];
  /** Items the AI proposed in its first reading (before code checks). */
  suggested: number;
  /** Final items the AI added or changed and code accepted. */
  accepted: Array<{ slot: string; label: string; quote: string; source: string }>;
  /** AI output that code rejected, with the reason. */
  blocked: Array<{ stage: string; quote: string | null; reason: string }>;
  repairs: number;
  secondReviewFixes: number;
  skills: string[];
}

type OrchItem = { id: string; slot: string; label: string; quote: string; start: number; end: number; value?: string; note?: string; cat?: string; source: string };
type OrchResult = {
  kind: string;
  items: OrchItem[];
  gaps: Array<EngineGap & { source: string }>;
  questions: Array<{ whatsapp: string; email: string; hinglish: string; source?: string }>;
  questionSource: string;
  audit: { model: string; stages: ReviewStage[]; skills: string[]; dropped: Array<{ stage: string; quote?: string | null; reason: string }>; calls: number; cost: number; ms: number };
};

type LogFn = (level: string, event: string, data: ReviewStage) => void;
const orchestrate = orchestrator.orchestrate as unknown as (input: Record<string, unknown>, log: LogFn) => Promise<OrchResult>;

/** Checker messages are written for the model; make them readable for the user. */
function plainReason(stage: string, reason: string): string {
  let r = reason.replace(/^quote:\s*/i, "");
  r = r.replace(/is not an exact substring of the client's words/i, "is not in the client's message");
  const gap = r.match(/^(\w+): why: (.*)$/);
  if (stage === "missing" && gap) r = `Explanation for "${gap[1]}" rejected: ${gap[2]}`;
  const q = r.match(/^question \d+: (.*)$/);
  if (q) r = `Question rejected: ${q[1]}`;
  return r;
}

export function reviewAvailable(): { ok: boolean; why?: string } {
  const info = orchestrator.info() as { enabled: boolean };
  return info.enabled ? { ok: true } : { ok: false, why: "The verified AI review needs OPENROUTER_API_KEY on the server." };
}

const off = (why: string, status: ReviewSummary["status"] = "off"): ReviewSummary => ({
  status, why, stages: [], suggested: 0, accepted: [], blocked: [], repairs: 0, secondReviewFixes: 0, skills: [],
});

/** Runs the review and builds the bundle from the reviewed items. Never throws: on failure the rule engine result stands. */
export async function reviewedBundle(
  text: string,
  opts: { model?: string; messageDate?: string; parts?: number[]; onStage?: (stage: ReviewStage) => void },
): Promise<{ bundle: BriefArtifactBundle; review: ReviewSummary; aiItems: OrchItem[] }> {
  const base = BriefReady.analyze(text, { messageDate: opts.messageDate, parts: opts.parts }) as BriefAnalysisResult;
  const avail = reviewAvailable();
  if (!avail.ok) return { bundle: buildBundle(base), review: off(avail.why!), aiItems: [] };
  let res: OrchResult;
  try {
    res = await orchestrate({ text, messageDate: opts.messageDate, model: opts.model, parts: opts.parts }, (_lvl, ev, data) => {
      if (ev === "orch.stage" && opts.onStage) opts.onStage({ ...data, name: String((data as { stage?: string }).stage || data.name) });
    });
  } catch (e) {
    const why = e instanceof Error ? e.message : "review failed";
    return { bundle: buildBundle(base), review: off(`AI review did not finish (${why.slice(0, 140)}). The result below comes from the rule engine.`, "failed"), aiItems: [] };
  }
  // Keep the engine's superseded/resolved history, take everything else from the reviewed list.
  const history = base.items.filter((i) => i.label === "superseded" || i.label === "resolved");
  const reviewed = res.items.filter((i) => i.label !== "dismissed");
  const analysis = BriefReady.withItems({ ...base, kind: res.kind || base.kind }, [...history, ...reviewed]) as BriefAnalysisResult;
  const gaps = res.gaps?.length ? (res.gaps as EngineGap[]) : undefined;
  const aiQuestions = res.questionSource !== "templates" ? res.questions : [];
  const bundle = buildBundle(analysis, {
    gaps,
    questionsEn: aiQuestions.map((q) => q.whatsapp),
    questionsHi: aiQuestions.map((q) => q.hinglish),
  });
  const ex = res.audit.stages.find((s) => s.name === "extract");
  const critic = res.audit.stages.find((s) => s.name === "critic");
  const review: ReviewSummary = {
    status: "done",
    model: res.audit.model,
    ms: res.audit.ms,
    calls: res.audit.calls,
    costUsd: res.audit.cost,
    stages: res.audit.stages,
    suggested: Number(ex?.items || 0),
    accepted: reviewed.filter((i) => i.source !== "rules").map((i) => ({ slot: i.slot, label: i.label, quote: i.quote, source: i.source })),
    blocked: res.audit.dropped.map((d) => ({ stage: d.stage, quote: d.quote ?? null, reason: plainReason(d.stage, d.reason) })),
    repairs: res.audit.stages.filter((s) => /^repair_/.test(s.name)).length,
    secondReviewFixes: Number(critic?.applied || 0),
    skills: res.audit.skills,
  };
  return { bundle, review, aiItems: reviewed.filter((i) => i.source === "ai" || i.source === "critic") };
}
