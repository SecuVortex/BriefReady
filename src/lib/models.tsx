import type { ModelOption } from "@openuidev/react-ui";

export const DEFAULT_GATEWAY_MODEL = "google/gemini-3.6-flash-free";
export const DEFAULT_OPENROUTER_MODEL = "openai/gpt-4o-mini";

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
    id: "google/gemini-3.6-flash-free",
    name: "Gemini 3.6 Flash",
    group: "OpenUI Gateway",
    badge: "Free",
    logo: logo.google,
  },
  {
    id: "google/gemini-4-neon-free",
    name: "Gemini 4 Neon",
    group: "OpenUI Gateway",
    badge: "Free",
    logo: logo.google,
  },
  {
    id: "google/gemini-4-hydrogen-free",
    name: "Gemini 4 Hydrogen",
    group: "OpenUI Gateway",
    badge: "Free",
    logo: logo.google,
  },
  {
    id: "openai/gpt-4o-mini",
    name: "GPT-4o Mini",
    group: "OpenRouter / Direct",
    logo: logo.openai,
  },
  {
    id: "google/gemini-2.0-flash-001",
    name: "Gemini 2.0 Flash",
    group: "OpenRouter / Direct",
    logo: logo.google,
  },
  {
    id: "anthropic/claude-3.5-sonnet",
    name: "Claude 3.5 Sonnet",
    group: "OpenRouter / Direct",
    logo: logo.anthropic,
  },
];

const MODEL_IDS = new Set(MODEL_OPTIONS.map((m) => m.id));

export function resolveRequestedModel(model: unknown, backend: "openui-gateway" | "openrouter" | "none"): string | null {
  if (model === undefined || model === null || model === "") {
    return backend === "openui-gateway" ? DEFAULT_GATEWAY_MODEL : DEFAULT_OPENROUTER_MODEL;
  }
  if (typeof model !== "string" || !MODEL_IDS.has(model)) return null;
  if (backend === "openrouter" && model.endsWith("-free")) {
    return DEFAULT_OPENROUTER_MODEL;
  }
  return model;
}
