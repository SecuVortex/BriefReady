import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Request-scoped client text for one chat turn.
 *
 * The model only sees the newest user line when it calls a tool, so the tool
 * must read the authoritative merged client text from here instead. That keeps
 * a short follow-up ("deadline is 20 dec") from erasing the earlier scope.
 */
export interface ThreadContext {
  threadId: string;
  clientText: string;
}

const storage = new AsyncLocalStorage<ThreadContext>();

export function runWithThreadContext<T>(ctx: ThreadContext, fn: () => T): T {
  return storage.run(ctx, fn);
}

export function getThreadContext(): ThreadContext | null {
  return storage.getStore() ?? null;
}

const MAX_CHARS = 20_000;
const TTL_MS = 6 * 60 * 60 * 1000;
/** A new paste this long is treated as a fresh brief, not a follow-up. */
const RESET_CHARS = 400;

type Entry = { turns: string[]; updatedAt: number };
const memory = new Map<string, Entry>();

function readTurns(threadId: string): string[] {
  const entry = memory.get(threadId);
  if (!entry) return [];
  if (Date.now() - entry.updatedAt > TTL_MS) {
    memory.delete(threadId);
    return [];
  }
  return entry.turns;
}

function writeTurns(threadId: string, turns: string[]) {
  const clipped: string[] = [];
  let size = 0;
  for (let i = turns.length - 1; i >= 0; i--) {
    const turn = turns[i];
    if (size + turn.length > MAX_CHARS && clipped.length > 0) break;
    clipped.unshift(turn);
    size += turn.length + 1;
  }
  memory.set(threadId, { turns: clipped, updatedAt: Date.now() });
}

/**
 * Merges the client's earlier turns with this request's turns and remembers the
 * result. Verbatim text is kept as-is, so quote offsets stay valid.
 */
export function mergeThreadClientText(threadId: string, latestTurn: string, knownText: string): string {
  const latest = latestTurn.trim();
  const known = knownText.trim();

  if (latest.length >= RESET_CHARS) {
    writeTurns(threadId, [known || latest]);
    return known || latest;
  }

  const previous = readTurns(threadId);
  const merged: string[] = [...previous];
  for (const line of (known || latest).split("\n")) {
    const turn = line.trim();
    if (turn && !merged.includes(turn)) merged.push(turn);
  }
  writeTurns(threadId, merged);
  return merged.join("\n");
}

/** Test helper: forget a thread's remembered client turns. */
export function forgetThread(threadId: string) {
  memory.delete(threadId);
}
