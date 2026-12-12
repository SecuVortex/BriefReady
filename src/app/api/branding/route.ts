import { callRenderBackend } from "@/lib/backend-client";
import { DEFAULT_AGENCY_BRANDING } from "@/lib/engine-bridge";

export const runtime = "nodejs";

function extractBearer(req: Request): string {
  const auth = req.headers.get("authorization") || "";
  return auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
}

export async function GET(req: Request) {
  const token = extractBearer(req);
  if (!token) return Response.json({ branding: DEFAULT_AGENCY_BRANDING, mode: "local-only" });
  const remote = await callRenderBackend("/api/branding", { token });
  if (remote && remote.ok) return Response.json(remote.data, { status: remote.status });
  // No backend: the browser keeps its own copy, so do not overwrite it with defaults.
  return Response.json({ branding: DEFAULT_AGENCY_BRANDING, mode: "local-only" });
}

function sanitizeBrandingPatch(raw: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  if (typeof raw.agencyName === "string" && raw.agencyName.trim()) {
    out.agencyName = raw.agencyName.replace(/[<>]/g, "").trim().slice(0, 80);
  }
  if (typeof raw.tagline === "string") {
    out.tagline = raw.tagline.replace(/[<>]/g, "").trim().slice(0, 120);
  }
  if (typeof raw.logoMark === "string" && raw.logoMark.trim()) {
    out.logoMark = raw.logoMark.replace(/[<>]/g, "").trim().slice(0, 4);
  }
  if (typeof raw.accentColor === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw.accentColor.trim())) {
    out.accentColor = raw.accentColor.trim();
  }
  if (raw.gstPercent !== undefined) {
    const g = Number(raw.gstPercent);
    if (Number.isFinite(g)) out.gstPercent = Math.max(0, Math.min(28, Math.round(g)));
  }
  if (typeof raw.upiNote === "string") out.upiNote = raw.upiNote.replace(/[<>]/g, "").trim().slice(0, 160);
  if (typeof raw.footerText === "string") out.footerText = raw.footerText.replace(/[<>]/g, "").trim().slice(0, 140);
  return out;
}

export async function PUT(req: Request) {
  const token = extractBearer(req);
  if (!token) return Response.json({ error: "Workspace token required" }, { status: 401 });
  const rawBody = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!rawBody || typeof rawBody !== "object") return Response.json({ error: "Invalid JSON" }, { status: 400 });
  const body = sanitizeBrandingPatch(rawBody);
  const remote = await callRenderBackend("/api/branding", { method: "PUT", token, body });
  if (remote) return Response.json(remote.data, { status: remote.status });
  return Response.json({ branding: { ...DEFAULT_AGENCY_BRANDING, ...body }, mode: "local-only" });
}
