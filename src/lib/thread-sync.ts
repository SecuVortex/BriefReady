import type { Message, Thread } from "@openuidev/react-headless";
import { addLocalThread, hasLocalMessages, persistLocalThreadMessages } from "@/lib/local-storage";

/**
 * Copies chat threads to the Render backend and back.
 *
 * The browser stays the working copy (the studio reads it), and the backend is
 * the durable copy. That way a cleared cache or another browser can get the
 * chats back with the same workspace sync code.
 */

const WS_TOKEN_KEY = "briefready-workspace-token";
/** Keeps one save under the backend's 4 MB request limit. */
const MAX_SYNC_CHARS = 3_000_000;
/** Fetches messages for at most this many unknown threads per page load. */
const MAX_PULL_MESSAGES = 6;
const MAX_PULL_THREADS = 30;

export function readWorkspaceToken(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(WS_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function saveWorkspaceToken(token: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(WS_TOKEN_KEY, token);
  } catch {}
}

function syncPayload(id: string, title: string, messages: Message[]) {
  let list = messages;
  while (list.length > 6 && JSON.stringify(list).length > MAX_SYNC_CHARS) {
    list = list.slice(Math.ceil(list.length / 4));
  }
  return { id, title, messages: list.slice(-200) };
}

/** Saves one thread on the backend. Returns false when there is no backend. */
export async function syncThreadToBackend(
  token: string,
  thread: { id: string; title: string },
  messages: Message[],
): Promise<boolean> {
  if (!token || !thread.id || messages.length === 0) return false;
  try {
    const r = await fetch("/api/threads", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      // No keepalive: browsers reject keepalive bodies above 64 KiB, and a real
      // chat thread is larger than that.
      body: JSON.stringify(syncPayload(thread.id, thread.title, messages)),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/**
 * Copies threads the backend has but this browser does not.
 * Returns true when the local thread list changed.
 */
export async function pullThreadsFromBackend(token: string): Promise<boolean> {
  if (!token) return false;
  let threads: Array<{ id: string; title: string; createdAt?: string | number }> = [];
  try {
    const r = await fetch("/api/threads", {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!r.ok) return false;
    const j = (await r.json()) as { threads?: typeof threads; mode?: string };
    if (j.mode === "local-only" || !Array.isArray(j.threads)) return false;
    threads = j.threads;
  } catch {
    return false;
  }
  if (threads.length === 0) return false;

  let changed = false;
  let fetched = 0;
  for (const t of threads.slice(0, MAX_PULL_THREADS)) {
    addLocalThread({ id: t.id, title: t.title, createdAt: t.createdAt ?? Date.now() } as Thread);
    changed = true;
    if (hasLocalMessages(t.id) || fetched >= MAX_PULL_MESSAGES) continue;
    fetched += 1;
    try {
      const r = await fetch(`/api/threads/${encodeURIComponent(t.id)}`, {
        headers: { authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!r.ok) continue;
      const j = (await r.json()) as { thread?: { messages?: Message[] } };
      if (Array.isArray(j.thread?.messages) && j.thread.messages.length > 0) {
        persistLocalThreadMessages(t.id, j.thread.messages);
      }
    } catch {}
  }
  return changed;
}
