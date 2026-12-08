export function envOr(name: string, fallback: string): string {
  const value = process.env[name]?.trim();
  return value ? value : fallback;
}

export function getActiveBackend(): "openui-gateway" | "openrouter" | "none" {
  if (process.env.THESYS_API_KEY?.trim()) return "openui-gateway";
  if (process.env.OPENROUTER_API_KEY?.trim()) return "openrouter";
  return "none";
}
