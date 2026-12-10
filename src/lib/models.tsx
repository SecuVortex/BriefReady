import type { ModelOption } from "@openuidev/react-ui";

export type Backend = "openui-gateway" | "openrouter" | "none";

/** A model we are willing to offer. Whether it is actually offered is decided at runtime:
 *  OpenRouter models must appear in OpenRouter's live catalog (see model-catalog.ts). */
export interface ModelCandidate {
  id: string;
  name: string;
  provider: "google" | "openai" | "anthropic" | "meta" | "deepseek" | "qwen";
  backend: Exclude<Backend, "none">;
  /** We ran our 12-case weak-area suite against this model (scripts/eval-ai.js). */
  tested?: string;
}

/** Public facts about one offered model, as sent to the browser by /api/models. */
export interface ModelInfo {
  id: string;
  name: string;
  provider: ModelCandidate["provider"];
  backend: ModelCandidate["backend"];
  tested?: string;
  /** null = not known (catalog unavailable or not published for this backend). */
  contextLength: number | null;
  /** USD per 1M tokens; null = not known. */
  priceIn: number | null;
  priceOut: number | null;
  free: boolean;
}

export const CANDIDATES: ModelCandidate[] = [
  // OpenRouter. Only ids present in OpenRouter's live /api/v1/models catalog are shown.
  { id: "google/gemini-2.5-flash", name: "Gemini 2.5 Flash", provider: "google", backend: "openrouter", tested: "41/45 on our 12-case suite" },
  { id: "google/gemini-2.5-flash-lite", name: "Gemini 2.5 Flash Lite", provider: "google", backend: "openrouter" },
  { id: "google/gemini-2.5-pro", name: "Gemini 2.5 Pro", provider: "google", backend: "openrouter" },
  { id: "openai/gpt-4.1-mini", name: "GPT-4.1 Mini", provider: "openai", backend: "openrouter" },
  { id: "openai/gpt-4o-mini", name: "GPT-4o Mini", provider: "openai", backend: "openrouter" },
  { id: "anthropic/claude-haiku-4.5", name: "Claude Haiku 4.5", provider: "anthropic", backend: "openrouter" },
  { id: "anthropic/claude-3.5-sonnet", name: "Claude 3.5 Sonnet", provider: "anthropic", backend: "openrouter" },
  { id: "meta-llama/llama-3.3-70b-instruct", name: "Llama 3.3 70B", provider: "meta", backend: "openrouter" },
  { id: "deepseek/deepseek-chat-v3.1", name: "DeepSeek V3.1", provider: "deepseek", backend: "openrouter" },
  { id: "google/gemini-2.0-flash-001", name: "Gemini 2.0 Flash", provider: "google", backend: "openrouter" },
  // OpenUI Gateway (Thesys). There is no public catalog to check these against, so they are
  // shown only when the gateway backend is active, and marked "not verified" in the UI.
  { id: "google/gemini-3.6-flash-free", name: "Gemini 3.6 Flash", provider: "google", backend: "openui-gateway" },
  { id: "google/gemini-4-neon-free", name: "Gemini 4 Neon", provider: "google", backend: "openui-gateway" },
  { id: "google/gemini-4-hydrogen-free", name: "Gemini 4 Hydrogen", provider: "google", backend: "openui-gateway" },
];

export const DEFAULT_OPENROUTER_MODEL = "google/gemini-2.5-flash";
export const DEFAULT_GATEWAY_MODEL = "google/gemini-3.6-flash-free";

export function defaultModelFor(backend: Backend): string | null {
  if (backend === "openrouter") return DEFAULT_OPENROUTER_MODEL;
  if (backend === "openui-gateway") return DEFAULT_GATEWAY_MODEL;
  return null;
}

const PROVIDER_LABEL: Record<ModelCandidate["provider"], string> = {
  google: "Google",
  openai: "OpenAI",
  anthropic: "Anthropic",
  meta: "Meta",
  deepseek: "DeepSeek",
  qwen: "Qwen",
};
export const providerLabel = (p: ModelCandidate["provider"]) => PROVIDER_LABEL[p];

const svgLogo = (name: "anthropic" | "openai" | "google") => ({
  light: <img src={`/logos/${name}-light.svg`} alt="" />,
  dark: <img src={`/logos/${name}-dark.svg`} alt="" />,
});
const letterLogo = (letter: string) => <span className="model-letter-logo" aria-hidden="true">{letter}</span>;

function logoFor(p: ModelCandidate["provider"]) {
  if (p === "google" || p === "openai" || p === "anthropic") return svgLogo(p);
  return letterLogo(PROVIDER_LABEL[p].charAt(0));
}

export function formatContext(n: number | null): string | null {
  if (!n) return null;
  if (n >= 1_000_000) return `${+(n / 1_048_576).toFixed(n % 1_048_576 === 0 ? 0 : 1)}M`;
  return `${Math.round(n / 1000)}K`;
}

export function formatPrice(usdPerM: number | null): string | null {
  if (usdPerM === null) return null;
  if (usdPerM === 0) return "$0";
  return usdPerM < 0.1 ? `$${usdPerM.toFixed(3)}` : `$${usdPerM.toFixed(2)}`;
}

/** ModelSwitcher options built only from models the server says are offered. */
export function toModelOptions(models: ModelInfo[]): ModelOption[] {
  return models.map((m) => ({
    id: m.id,
    name: m.name,
    group: m.backend === "openui-gateway" ? "OpenUI Gateway" : PROVIDER_LABEL[m.provider],
    badge: m.free ? "Free" : m.priceIn !== null ? `${formatPrice(m.priceIn)}/M in` : undefined,
    recommended: Boolean(m.tested),
    logo: logoFor(m.provider),
  }));
}

/** Server-side: the model id to call, or null if it cannot be used with this backend.
 *  Never swaps the user's choice for another model silently. */
export function resolveRequestedModel(model: unknown, backend: Backend): string | null {
  if (backend === "none") return null;
  if (model === undefined || model === null || model === "") return defaultModelFor(backend);
  if (typeof model !== "string") return null;
  return CANDIDATES.some((c) => c.id === model && c.backend === backend) ? model : null;
}
