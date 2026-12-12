import { getBackendBaseUrl } from "@/lib/backend-client";
import { getActiveBackend } from "@/lib/env";

export const runtime = "nodejs";

export async function GET() {
  return Response.json(
    {
      status: "ok",
      name: "briefready",
      version: "5.1.0",
      backend: getActiveBackend(),
      renderBackendConfigured: Boolean(getBackendBaseUrl()),
      uptime: Math.round(process.uptime()),
      node: process.version,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
