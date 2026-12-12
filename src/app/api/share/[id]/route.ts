import { callRenderBackend, signStatelessToken, verifyStatelessToken } from "@/lib/backend-client";

export const runtime = "nodejs";

function readToken(req: Request, url: URL): string {
  const auth = req.headers.get("authorization") || "";
  return (auth.startsWith("Bearer ") ? auth.slice(7).trim() : url.searchParams.get("token")) || "";
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const token = readToken(req, url);
  if (!token) return Response.json({ error: "Share token required" }, { status: 401 });

  const remote = await callRenderBackend(`/api/share/${encodeURIComponent(id)}`, { token });
  if (remote?.ok) return Response.json(remote.data, { status: remote.status });

  // The backend may not know this share (asleep, timed out, or the link was made
  // in signed-token mode). Try the signed token before reporting a failure.
  const claims = verifyStatelessToken(token);
  if (claims && claims.role === "client" && claims.shareId === id && claims.share) {
    return Response.json({ share: claims.share, viewerRole: "client", mode: "stateless" });
  }
  if (remote) return Response.json(remote.data, { status: remote.status });
  return Response.json({ error: "Share link not found or invalid token" }, { status: 404 });
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const token = readToken(req, url);
  if (!token) return Response.json({ error: "Share token required" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return Response.json({ error: "Invalid JSON" }, { status: 400 });
  if (body.approvalStatus === "approved" && !String(body.clientName || "").trim()) {
    return Response.json({ error: "Client signatory name is required before approving the scope." }, { status: 400 });
  }

  const remote = await callRenderBackend(`/api/share/${encodeURIComponent(id)}/respond`, {
    method: "POST",
    token,
    body,
  });
  if (remote?.ok) return Response.json(remote.data, { status: remote.status });

  const claims = verifyStatelessToken(token);
  if (claims && claims.role === "client" && claims.shareId === id && claims.share && typeof claims.share === "object") {
    const b = body as Record<string, unknown>;
    const updated = {
      ...(claims.share as Record<string, unknown>),
      approvalStatus: b.approvalStatus === "approved" ? "approved" : "changes_requested",
      clientName: String(b.clientName || ""),
      clientNote: String(b.clientNote || ""),
      clientAnswers: Array.isArray(b.answers) ? b.answers : [],
      updatedAt: new Date().toISOString(),
    };
    // Re-sign the token with the saved answer so a reload still shows it.
    const clientToken = signStatelessToken({ role: "client", shareId: id, share: updated });
    return Response.json({ share: updated, clientToken, mode: "stateless" });
  }
  if (remote) return Response.json(remote.data, { status: remote.status });
  return Response.json({ error: "Share link not found or invalid token" }, { status: 404 });
}
