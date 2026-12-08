import { getActiveBackend } from "@/lib/env";

export const runtime = "nodejs";

export async function GET() {
  return Response.json(
    {
      status: "ok",
      name: "briefready",
      version: "5.0.0",
      backend: getActiveBackend(),
      uptime: Math.round(process.uptime()),
      node: process.version,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
