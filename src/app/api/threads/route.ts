import { callRenderBackend } from "@/lib/backend-client";

export const runtime = "nodejs";

function extractBearer(req: Request): string {
  const auth = req.headers.get("authorization") || "";
  return auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
}

export async function GET(req: Request) {
  const token = extractBearer(req);
  if (!token) return Response.json({ error: "Workspace token required" }, { status: 401 });
  const remote = await callRenderBackend("/api/threads", { token });
  if (remote?.ok) return Response.json(remote.data, { status: remote.status });
  if (remote) return Response.json(remote.data, { status: remote.status });
  // No backend: the browser copy is the only copy.
  return Response.json({ threads: [], mode: "local-only" });
}

export async function POST(req: Request) {
  const token = extractBearer(req);
  if (!token) return Response.json({ error: "Workspace token required" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return Response.json({ error: "Invalid JSON" }, { status: 400 });

  const remote = await callRenderBackend("/api/threads", { method: "POST", token, body });
  if (remote?.ok) return Response.json(remote.data, { status: remote.status });
  if (remote) return Response.json(remote.data, { status: remote.status });
  return Response.json({ error: "Render backend unreachable", localFallback: true }, { status: 503 });
}
