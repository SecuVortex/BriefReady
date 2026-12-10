// Server-only: which offered models really exist right now, with their real context size and price.
// Source: OpenRouter's public model catalog (GET https://openrouter.ai/api/v1/models, no key needed).
// Cached in memory for one hour; if the catalog cannot be fetched we say so instead of guessing.
import { CANDIDATES, type Backend, type ModelInfo } from "@/lib/models";

interface CatalogEntry {
  id: string;
  context_length?: number;
  pricing?: { prompt?: string; completion?: string };
}

export interface CatalogResult {
  source: "openrouter-live" | "unavailable" | "not-applicable";
  fetchedAt: string | null;
  error?: string;
  models: ModelInfo[];
}

const TTL_MS = 60 * 60 * 1000;
let cache: { at: number; byId: Map<string, CatalogEntry> } | null = null;

async function fetchCatalog(): Promise<Map<string, CatalogEntry>> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.byId;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch("https://openrouter.ai/api/v1/models", { signal: ctl.signal, headers: { accept: "application/json" } });
    if (!r.ok) throw new Error(`OpenRouter catalog HTTP ${r.status}`);
    const j = (await r.json()) as { data?: CatalogEntry[] };
    const byId = new Map((j.data || []).map((m) => [m.id, m]));
    if (byId.size === 0) throw new Error("OpenRouter catalog was empty");
    cache = { at: Date.now(), byId };
    return byId;
  } finally {
    clearTimeout(timer);
  }
}

const perMillion = (perToken?: string): number | null => {
  if (perToken === undefined || perToken === null || perToken === "") return null;
  const n = Number(perToken);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 1e6 * 1000) / 1000 : null;
};

export async function offeredModels(backend: Backend): Promise<CatalogResult> {
  if (backend === "none") return { source: "not-applicable", fetchedAt: null, models: [] };

  const candidates = CANDIDATES.filter((c) => c.backend === backend);
  if (backend === "openui-gateway") {
    // No public catalog for the gateway: offer the configured ids, with unknown context/price.
    return {
      source: "not-applicable",
      fetchedAt: null,
      models: candidates.map((c) => ({ ...c, contextLength: null, priceIn: null, priceOut: null, free: c.id.endsWith("-free") })),
    };
  }

  try {
    const byId = await fetchCatalog();
    const models = candidates
      .filter((c) => byId.has(c.id))
      .map((c) => {
        const e = byId.get(c.id)!;
        const priceIn = perMillion(e.pricing?.prompt);
        const priceOut = perMillion(e.pricing?.completion);
        return { ...c, contextLength: e.context_length ?? null, priceIn, priceOut, free: priceIn === 0 && priceOut === 0 };
      });
    return { source: "openrouter-live", fetchedAt: new Date(cache!.at).toISOString(), models };
  } catch (e) {
    // Catalog unreachable: still offer the candidates (the call may work), but claim nothing about them.
    return {
      source: "unavailable",
      fetchedAt: null,
      error: e instanceof Error ? e.message : "catalog fetch failed",
      models: candidates.map((c) => ({ ...c, contextLength: null, priceIn: null, priceOut: null, free: false })),
    };
  }
}
