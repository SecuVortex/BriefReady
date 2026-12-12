import type { ModelOption } from "@openuidev/react-ui";

export const DEFAULT_GATEWAY_MODEL = "google/gemini-3.6-flash-free";
export const DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3.5-lightning:free";
export const FALLBACK_OPENROUTER_MODEL = "openrouter/free";

const logo = {
  anthropic: {
    light: <img src="/logos/anthropic-light.svg" alt="" />,
    dark: <img src="/logos/anthropic-dark.svg" alt="" />,
  },
  openai: {
    light: <img src="/logos/openai-light.svg" alt="" />,
    dark: <img src="/logos/openai-dark.svg" alt="" />,
  },
  google: {
    light: <img src="/logos/google-light.svg" alt="" />,
    dark: <img src="/logos/google-dark.svg" alt="" />,
  },
};

export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: "nvidia/nemotron-3.5-lightning:free",
    name: "Nemotron 3.5 Lightning",
    group: "OpenRouter Free",
    badge: "Fast",
    logo: logo.openai,
  },
  {
    id: "nvidia/nemotron-3-ultra-550b-a55b:free",
    name: "Nemotron 3 Ultra 550B",
    group: "OpenRouter Free",
    badge: "Deep",
    logo: logo.openai,
  },
  {
    id: "google/gemma-4-31b-it:free",
    name: "Gemma 4 31B",
    group: "OpenRouter Free",
    badge: "Free",
    logo: logo.google,
  },
  {
    id: "openrouter/free",
    name: "OpenRouter Free Router",
    group: "OpenRouter Free",
    badge: "Auto",
    logo: logo.openai,
  },
  {
    id: "google/gemini-3.6-flash-free",
    name: "Gemini 3.6 Flash",
    group: "OpenUI Gateway",
    badge: "Gateway",
    logo: logo.google,
  },
  {
    id: "google/gemini-4-neon-free",
    name: "Gemini 4 Neon",
    group: "OpenUI Gateway",
    badge: "Gateway",
    logo: logo.google,
  },
  {
    id: "openai/gpt-4o-mini",
    name: "GPT-4o Mini",
    group: "Paid / BYOK",
    logo: logo.openai,
  },
  {
    id: "anthropic/claude-3.5-sonnet",
    name: "Claude 3.5 Sonnet",
    group: "Paid / BYOK",
    logo: logo.anthropic,
  },
];

const MODEL_IDS = new Set(MODEL_OPTIONS.map((m) => m.id));

export function resolveRequestedModel(model: unknown, backend: "openui-gateway" | "openrouter" | "none"): string | null {
  if (model === undefined || model === null || model === "") {
    return backend === "openui-gateway" ? DEFAULT_GATEWAY_MODEL : DEFAULT_OPENROUTER_MODEL;
  }
  if (typeof model !== "string" || !MODEL_IDS.has(model)) return null;
  // Gateway-only free IDs end in "-free" without ":free"
  if (backend === "openrouter" && model.endsWith("-free") && !model.includes(":free")) {
    return DEFAULT_OPENROUTER_MODEL;
  }
  return model;
}
