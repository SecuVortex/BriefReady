import crypto from "crypto";

const DEFAULT_LOCAL_BACKEND = "http://127.0.0.1:4000";

export function getBackendBaseUrl(): string | null {
  const configured = process.env.RENDER_BACKEND_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  if (process.env.NODE_ENV !== "production") return DEFAULT_LOCAL_BACKEND;
  return null;
}

export async function callRenderBackend(
  path: string,
  init: { method?: string; token?: string; body?: unknown } = {},
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> } | null> {
  const baseUrl = getBackendBaseUrl();
  if (!baseUrl) return null;

  const headers: Record<string, string> = { "content-type": "application/json" };
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  const secret = (process.env.RENDER_BACKEND_SECRET || process.env.BACKEND_SHARED_SECRET || "").trim();
  if (secret) headers["x-backend-secret"] = secret;

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method: init.method || "GET",
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(18000),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return null;
  }
}

/**
 * Stateless signed fallback helpers used only when no Render backend URL is configured/reachable,
 * ensuring share links and local workspace sessions still function reliably out-of-the-box.
 */
function fallbackSecret(): string {
  return process.env.BRIEFREADY_AUTH_SECRET?.trim() || "briefready-stateless-dev-fallback-secret";
}

export function signStatelessToken(payload: Record<string, unknown>): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", fallbackSecret()).update(encoded).digest("base64url");
  return `st1.${encoded}.${sig}`;
}

export function verifyStatelessToken(token: string): Record<string, unknown> | null {
  if (!token.startsWith("st1.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const expected = crypto.createHmac("sha256", fallbackSecret()).update(parts[1]).digest("base64url");
  const a = Buffer.from(parts[2]);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}
