import type { Artifact, ArtifactSummary, ChatStorage, Message, Thread, UserMessage } from "@openuidev/react-headless";

const THREADS_KEY = "briefready-openui-threads";
const MESSAGES_PREFIX = "briefready-openui-msgs:";
const ARTIFACTS_KEY = "briefready-openui-artifacts";
const LAST_THREAD_KEY = "briefready-openui-last-thread";

/** Longest string kept in a message part when storage is nearly full. */
const CLIPPED_PART_CHARS = 4000;

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Shrinks long text and tool payloads so a large thread still fits in storage. */
function compactMessages(messages: Message[]): Message[] {
  const clip = (value: unknown): unknown =>
    typeof value === "string" && value.length > CLIPPED_PART_CHARS
      ? `${value.slice(0, CLIPPED_PART_CHARS)}\n…`
      : value;
  const compactPart = (part: unknown): unknown => {
    if (!part || typeof part !== "object") return part;
    const copy: Record<string, unknown> = { ...(part as Record<string, unknown>) };
    if ("text" in copy) copy.text = clip(copy.text);
    if ("output" in copy) copy.output = clip(copy.output);
    if ("input" in copy) copy.input = clip(copy.input);
    return copy;
  };
  return messages.map((message) => {
    const content = (message as unknown as { content?: unknown }).content;
    if (typeof content === "string") {
      return { ...message, content: clip(content) } as Message;
    }
    if (!Array.isArray(content)) return message;
    return { ...message, content: content.map(compactPart) } as Message;
  });
}

function extractTitle(firstMessage: UserMessage): string {
  const c = firstMessage.content;
  const text =
    typeof c === "string"
      ? c
      : Array.isArray(c)
        ? c.map((p) => (p && typeof p === "object" && "text" in p ? String(p.text || "") : "")).join(" ")
        : "";
  const cleaned = text.replace(/\s+/g, " ").trim();
  return cleaned ? cleaned.slice(0, 44) : "New client brief";
}

export function createLocalChatStorage(): ChatStorage {
  return {
    thread: {
      async listThreads() {
        const threads = readJson<Thread[]>(THREADS_KEY, []);
        return { threads };
      },
      async createThread(firstMessage: UserMessage): Promise<Thread> {
        const thread: Thread = {
          id: "br-" + crypto.randomUUID(),
          title: extractTitle(firstMessage),
          createdAt: Date.now(),
        };
        const existing = readJson<Thread[]>(THREADS_KEY, []);
        writeJson(THREADS_KEY, [thread, ...existing].slice(0, 50));
        return thread;
      },
      async getMessages(threadId: string): Promise<Message[]> {
        return readJson<Message[]>(MESSAGES_PREFIX + threadId, []);
      },
      async updateThread(thread: Thread): Promise<Thread> {
        const list = readJson<Thread[]>(THREADS_KEY, []).map((t) => (t.id === thread.id ? thread : t));
        writeJson(THREADS_KEY, list);
        return thread;
      },
      async deleteThread(id: string): Promise<void> {
        const list = readJson<Thread[]>(THREADS_KEY, []).filter((t) => t.id !== id);
        writeJson(THREADS_KEY, list);
        if (typeof window !== "undefined") {
          try {
            window.localStorage.removeItem(MESSAGES_PREFIX + id);
            if (readJson<string | null>(LAST_THREAD_KEY, null) === id) {
              window.localStorage.removeItem(LAST_THREAD_KEY);
            }
          } catch {}
        }
      },
    },
    artifact: {
      async list(params) {
        let all = readJson<Artifact[]>(ARTIFACTS_KEY, []);
        if (params?.name) {
          const q = params.name.toLowerCase();
          all = all.filter((a) => a.title.toLowerCase().includes(q));
        }
        if (params?.type?.length) {
          all = all.filter((a) => params.type!.includes(a.type));
        }
        const summaries: ArtifactSummary[] = all.map((artifact) => {
          const rest = { ...artifact } as Record<string, unknown>;
          delete rest.content;
          return rest as unknown as ArtifactSummary;
        });
        return { artifacts: summaries };
      },
      async get(id: string) {
        const all = readJson<Artifact[]>(ARTIFACTS_KEY, []);
        const found = all.find((a) => a.id === id);
        if (!found) throw new Error("Artifact not found");
        return found;
      },
      async update({ id, content }) {
        const all = readJson<Artifact[]>(ARTIFACTS_KEY, []);
        const idx = all.findIndex((a) => a.id === id);
        if (idx >= 0) {
          all[idx] = { ...all[idx], content, updatedAt: Date.now() };
          writeJson(ARTIFACTS_KEY, all);
          return all[idx];
        }
        const created: Artifact = {
          id,
          title: id,
          type: "brief_file",
          threadId: "local",
          updatedAt: Date.now(),
          content,
        };
        writeJson(ARTIFACTS_KEY, [created, ...all].slice(0, 80));
        return created;
      },
    },
  };
}

/** Saves a thread's messages. Tries the full list, then a clipped copy. */
export function persistLocalThreadMessages(threadId: string, messages: Message[]): boolean {
  if (!threadId || messages.length === 0) return false;
  if (writeJson(MESSAGES_PREFIX + threadId, messages)) return true;
  return writeJson(MESSAGES_PREFIX + threadId, compactMessages(messages));
}

/** Remembers the thread to reopen when the studio loads again. */
export function rememberLocalThread(threadId: string) {
  if (!threadId) return;
  writeJson(LAST_THREAD_KEY, threadId);
}

export function getRememberedLocalThread(): string | null {
  return readJson<string | null>(LAST_THREAD_KEY, null);
}

/** Threads kept in this browser. */
export function readLocalThreads(): Thread[] {
  return readJson<Thread[]>(THREADS_KEY, []);
}

/** Adds a thread copied from the backend, if this browser does not have it yet. */
export function addLocalThread(thread: Thread) {
  const list = readLocalThreads();
  const idx = list.findIndex((t) => t.id === thread.id);
  if (idx >= 0) {
    if (list[idx].title === thread.title) return;
    list[idx] = { ...list[idx], title: thread.title };
  } else {
    list.unshift(thread);
  }
  writeJson(THREADS_KEY, list.slice(0, 50));
}

export function hasLocalMessages(threadId: string): boolean {
  return readJson<Message[]>(MESSAGES_PREFIX + threadId, []).length > 0;
}

