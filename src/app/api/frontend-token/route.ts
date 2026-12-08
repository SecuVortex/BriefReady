import { getActiveBackend } from "@/lib/env";
import { openui, userId } from "@/lib/openui";

export const runtime = "nodejs";

export async function GET() {
  return Response.json({ backend: getActiveBackend() });
}

export async function POST(request: Request) {
  if (!process.env.THESYS_API_KEY?.trim()) {
    return Response.json({ enabled: false, backend: getActiveBackend() }, { status: 200 });
  }
  try {
    const { token, expires_at } = await openui.createFrontendToken({ userId }, { signal: request.signal });
    return Response.json({ enabled: true, token, expires_at }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Token mint failed" }, { status: 502 });
  }
}
