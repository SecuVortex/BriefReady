import { callRenderBackend, signStatelessToken, verifyStatelessToken } from "@/lib/backend-client";
import crypto from "crypto";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { token?: string };
  const auth = req.headers.get("authorization");
  const token = auth?.startsWith("Bearer ") ? auth.slice(7).trim() : body.token;

  const remote = await callRenderBackend("/api/workspaces/session", {
    method: "POST",
    token,
    body: { token },
  });
  if (remote && remote.ok) {
    return Response.json({ ...remote.data, mode: "render-backend" }, { status: remote.status });
  }

  // Stateless fallback when standalone Next.js runs without Render backend connected
  if (token) {
    const claims = verifyStatelessToken(token);
    if (claims && claims.role === "owner" && typeof claims.workspaceId === "string") {
      return Response.json({ workspaceId: claims.workspaceId, role: "owner", token, mode: "local-stateless" });
    }
  }
  const workspaceId = "ws-" + crypto.randomUUID().replace(/-/g, "").slice(0, 14);
  const newToken = signStatelessToken({ role: "owner", workspaceId, iat: Date.now() });
  return Response.json({ workspaceId, role: "owner", token: newToken, mode: "local-stateless" }, { status: 201 });
}
