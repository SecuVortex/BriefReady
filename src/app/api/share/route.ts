import { callRenderBackend, signStatelessToken } from "@/lib/backend-client";
import crypto from "crypto";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return Response.json({ error: "Workspace token required" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return Response.json({ error: "Invalid JSON" }, { status: 400 });

  const remote = await callRenderBackend("/api/share", { method: "POST", token, body });
  if (remote && remote.ok) {
    return Response.json(remote.data, { status: remote.status });
  }

  // Stateless HMAC signed share token fallback when running without Render backend
  const b = body as Record<string, unknown>;
  const shareId = "st-" + crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  const rawSnap = (b.snapshot && typeof b.snapshot === "object" ? b.snapshot : {}) as {
    analysisPayload?: Record<string, unknown> | null;
    blueprintPayload?: Record<string, unknown> | null;
  };
  const bp = rawSnap.blueprintPayload;
  const ap = rawSnap.analysisPayload;
  const compactSnapshot = {
    blueprintPayload: bp
      ? {
          projectTitle: bp.projectTitle,
          directionSummary: bp.directionSummary,
          userFlows: Array.isArray(bp.userFlows) ? bp.userFlows.slice(0, 8) : [],
          pricingEstimate: bp.pricingEstimate,
          clarifyingQuestions: Array.isArray(bp.clarifyingQuestions) ? bp.clarifyingQuestions.slice(0, 6) : [],
        }
      : null,
    analysisPayload: ap
      ? {
          jobType: ap.jobType,
          completeness: ap.completeness,
          verifiedCount: ap.verifiedCount,
          totalItems: ap.totalItems,
          pricingEstimate: ap.pricingEstimate,
          questionsEnglish: ap.questionsEnglish,
          items: Array.isArray(ap.items)
            ? ap.items.filter((it: { label?: string }) => it.label === "confirmed" || it.label === "excluded").slice(0, 20)
            : [],
        }
      : null,
  };
  const compactShare = {
    id: shareId,
    title: String(b.title || "Project Scope Sign-Off"),
    snapshot: compactSnapshot,
    branding: b.branding || {},
    approvalStatus: "pending",
    createdAt: new Date().toISOString(),
  };
  const clientToken = signStatelessToken({ role: "client", shareId, share: compactShare });
  return Response.json({ share: compactShare, clientToken, mode: "stateless" }, { status: 201 });
}
