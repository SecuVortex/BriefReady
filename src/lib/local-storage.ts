import type { Artifact, ArtifactSummary, ChatStorage, Message, Thread, UserMessage } from "@openuidev/react-headless";

const THREADS_KEY = "briefready-openui-threads";
const MESSAGES_PREFIX = "briefready-openui-msgs:";
const ARTIFACTS_KEY = "briefready-openui-artifacts";

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {}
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

export function persistLocalThreadMessages(threadId: string, messages: Message[]) {
  if (!threadId) return;
  writeJson(MESSAGES_PREFIX + threadId, messages);
}
