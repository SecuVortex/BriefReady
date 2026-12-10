import { getActiveBackend } from "@/lib/env";
import { offeredModels } from "@/lib/model-catalog";
import { defaultModelFor } from "@/lib/models";

export const runtime = "nodejs";

// The models this deployment can actually call, with real context size and price where known.
export async function GET() {
  const backend = getActiveBackend();
  const catalog = await offeredModels(backend);
  const preferred = defaultModelFor(backend);
  const defaultModel = catalog.models.some((m) => m.id === preferred) ? preferred : catalog.models[0]?.id ?? null;
  return Response.json(
    { backend, defaultModel, ...catalog },
    { headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" } },
  );
}
