import { analyzeWithAI, provider } from "../../../../lib/ai.js";

export const runtime = "nodejs";

export async function GET() {
  const p = provider();
  return Response.json({ enabled: !!p, provider: p ? p.id : null });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const res = await analyzeWithAI(body, () => {});
  return Response.json(res.body, { status: res.status });
}
