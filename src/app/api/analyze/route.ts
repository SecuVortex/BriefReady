import { analyzeRequest, formatItemDisplay, SLOT_NAMES } from "@/lib/engine-bridge";
import { analyzeWithAI, provider } from "../../../../lib/ai.js";

export const runtime = "nodejs";

export async function GET() {
  const p = provider();
  return Response.json({ enabled: !!p, provider: p ? p.id : null, deterministic: true });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return Response.json({ error: "Expected a JSON object." }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text : "";
  if (!text.trim()) {
    return Response.json({ error: '"text" must be a non-empty string.' }, { status: 400 });
  }
  if (text.length > 25000) {
    return Response.json({ error: '"text" exceeds maximum 25,000 characters.' }, { status: 413 });
  }

  const messageDate = typeof body.messageDate === "string" ? body.messageDate : undefined;
  const bundle = analyzeRequest(text, { messageDate });

  let aiMeta: { provider: string | null; extraSuggested: number } | undefined;
  if (body.includeAI === true && provider()) {
    const aiRes = await analyzeWithAI({ text, known: bundle.analysis.items }, () => {});
    if (aiRes.status === 200 && Array.isArray(aiRes.body?.items)) {
      aiMeta = { provider: String(aiRes.body.provider || ""), extraSuggested: aiRes.body.items.length };
    }
  }

  return Response.json({
    ok: true,
    analysis: {
      ...bundle.analysis,
      completeness: bundle.completeness,
      items: bundle.analysis.items.map((it) => {
        const disp = formatItemDisplay(it);
        return {
          ...it,
          slotName: SLOT_NAMES[it.slot] || it.slot,
          value: disp.value,
          statusNote: disp.statusNote,
        };
      }),
    },
    pricingEstimate: bundle.pricingEstimate,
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
    ...(aiMeta ? { ai: aiMeta } : {}),
  });
}
