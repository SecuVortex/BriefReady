import { callRenderBackend } from "@/lib/backend-client";

export const runtime = "nodejs";

function extractBearer(req: Request): string {
  const auth = req.headers.get("authorization") || "";
  return auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const token = extractBearer(req);
  if (!token) return Response.json({ error: "Workspace token required" }, { status: 401 });
  const { id } = await ctx.params;
  const remote = await callRenderBackend(`/api/projects/${encodeURIComponent(id)}`, { token });
  if (remote) return Response.json(remote.data, { status: remote.status });
  return Response.json({ error: "Backend unreachable" }, { status: 503 });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const token = extractBearer(req);
  if (!token) return Response.json({ error: "Workspace token required" }, { status: 401 });
  const { id } = await ctx.params;
  const remote = await callRenderBackend(`/api/projects/${encodeURIComponent(id)}`, { method: "DELETE", token });
  if (remote) return Response.json(remote.data, { status: remote.status });
  return Response.json({ error: "Backend unreachable" }, { status: 503 });
}
