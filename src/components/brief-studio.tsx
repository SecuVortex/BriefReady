"use client";

import {
  briefArtifactRenderers,
  buildExportsFromAnyTool,
  downloadFullZipPack,
  printHtmlReport,
  triggerDownload,
  type AnalysisToolPayload,
  type BlueprintDashboardPayload,
} from "@/components/brief-artifacts";
import { usePersistedModel } from "@/hooks/use-persisted-model";
import {
  DEFAULT_AGENCY_BRANDING,
  type AgencyBranding,
} from "@/lib/engine-bridge";
import { formatInr } from "@/lib/india-pricing";
import { library } from "@/lib/library";
import {
  createLocalChatStorage,
  getRememberedLocalThread,
  persistLocalThreadMessages,
  rememberLocalThread,
} from "@/lib/local-storage";
import {
  pullThreadsFromBackend,
  readWorkspaceToken,
  saveWorkspaceToken,
  syncThreadToBackend,
} from "@/lib/thread-sync";
import { DEFAULT_GATEWAY_MODEL, DEFAULT_OPENROUTER_MODEL, MODEL_OPTIONS } from "@/lib/models";
import { resolveReadiness } from "@/lib/plan-choice";
import { STARTERS } from "@/lib/starters";
import {
  artifactViewId,
  useActiveDetailedView,
  useArtifactList,
  useDetailedView,
  useDetailedViewStore,
  useThread,
  useThreadList,
} from "@openuidev/react-headless";
import {
  AgentInterface,
  fetchLLM,
  ModelSwitcher,
  ThemeProvider,
  useOpenuiCloudStorage,
  useThemeModePreference,
  vercelAIAdapter,
  vercelAIMessageFormat,
} from "@openuidev/react-ui";
import {
  AlertTriangle,
  ArrowLeft,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  FolderKanban,
  HelpCircle,
  Lightbulb,
  Loader2,
  Package,
  Palette,
  Printer,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type BackendMode = "loading" | "openui-gateway" | "openrouter" | "none";

interface SavedProjectRecord {
  id: string;
  title: string;
  mode: string;
  category: string;
  readinessPercent: number;
  version: number;
  updatedAt: string;
  payload: {
    analysisPayload?: AnalysisToolPayload | null;
    blueprintPayload?: BlueprintDashboardPayload | null;
  };
}

const WS_TOKEN_KEY = "briefready-workspace-token";
const LOCAL_PROJECTS_KEY = "briefready-saved-projects-v1";
const LOCAL_BRANDING_KEY = "briefready-agency-branding-v1";

function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, val: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function LocalThreadSync({ enabled }: { enabled: boolean }) {
  const activeThreadId = useThreadList((s) => s.selectedThreadId);
  const messages = useThread((s) => s.messages);
  const isRunning = useThread((s) => s.isRunning);
  const threads = useThreadList((s) => s.threads);
  const loadThreads = useThreadList((s) => s.loadThreads);
  const pushedRef = useRef("");
  const pulledRef = useRef(false);

  const latest = useRef({ threadId: activeThreadId, messages });
  useEffect(() => {
    latest.current = { threadId: activeThreadId, messages };
  }, [activeThreadId, messages]);

  const save = useCallback(
    (threadId: string | null, list: typeof messages) => {
      if (!enabled || !threadId || list.length === 0) return;
      if (persistLocalThreadMessages(threadId, list)) rememberLocalThread(threadId);
    },
    [enabled],
  );

  // Write the finished conversation once the run stops (and on each idle change).
  useEffect(() => {
    if (isRunning) return;
    save(activeThreadId, messages);
  }, [activeThreadId, isRunning, messages, save]);

  // Load the chats kept on the Render backend once the studio has started.
  useEffect(() => {
    if (!enabled || pulledRef.current) return;
    pulledRef.current = true;
    void pullThreadsFromBackend(readWorkspaceToken()).then((changed) => {
      if (changed) loadThreads();
    });
  }, [enabled, loadThreads]);

  // Copy the finished thread to the backend so it is not only on this device.
  useEffect(() => {
    if (!enabled || isRunning || !activeThreadId || messages.length === 0) return;
    const signature = `${activeThreadId}:${messages.length}`;
    if (pushedRef.current === signature) return;
    const token = readWorkspaceToken();
    if (!token) return;
    pushedRef.current = signature;
    const title = threads.find((t) => t.id === activeThreadId)?.title || "New client brief";
    void syncThreadToBackend(token, { id: activeThreadId, title }, messages);
  }, [enabled, isRunning, activeThreadId, messages, threads]);

  // Keep what exists if the tab closes, reloads or unmounts mid-run.
  useEffect(() => {
    const flush = () => {
      const current = latest.current;
      save(current.threadId, current.messages);
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
      flush();
    };
  }, [save]);

  return null;
}

function RestoreLastThread({ skip }: { skip: boolean }) {
  const threads = useThreadList((s) => s.threads);
  const selectedThreadId = useThreadList((s) => s.selectedThreadId);
  const selectThread = useThreadList((s) => s.selectThread);
  const settledRef = useRef(false);

  useEffect(() => {
    if (skip || settledRef.current || threads.length === 0) return;
    settledRef.current = true;
    if (selectedThreadId) return;
    const remembered = getRememberedLocalThread();
    if (remembered && threads.some((t) => t.id === remembered)) selectThread(remembered);
  }, [skip, threads, selectedThreadId, selectThread]);

  return null;
}

function StarterAutoSend({ starterIdx }: { starterIdx: number | null }) {
  const processMessage = useThread((s) => s.processMessage);
  const messages = useThread((s) => s.messages);
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current || starterIdx === null) return;
    const starter = STARTERS[starterIdx];
    if (!starter || messages.length > 0) return;
    firedRef.current = true;
    void processMessage({ role: "user", content: starter.prompt });
  }, [starterIdx, messages.length, processMessage]);

  return null;
}

function DraftAutoSend({ draft }: { draft: string | null }) {
  const processMessage = useThread((s) => s.processMessage);
  const messages = useThread((s) => s.messages);
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current || !draft) return;
    if (messages.length > 0) return;
    firedRef.current = true;
    void processMessage({ role: "user", content: draft.slice(0, 4000) });
    try {
      window.history.replaceState(null, "", "/studio");
    } catch {}
  }, [draft, messages.length, processMessage]);

  return null;
}

function FileUploadAction() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const processMessage = useThread((s) => s.processMessage);
  const isRunning = useThread((s) => s.isRunning);
  const { isDetailedViewActive } = useActiveDetailedView();

  const onFile = (file?: File) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || "").replace(/\r\n?/g, "\n");
      if (!raw.trim() || raw.includes("\u0000")) return;
      const clipped = raw.slice(-18000);
      void processMessage({
        role: "user",
        content: `Analyze this uploaded client file (${file.name}) and generate the verified brief, flows, INR estimate, roadmap, and clarifying questions:\n\n${clipped}`,
      });
    };
    reader.readAsText(file);
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".txt,.md,.csv,.log,text/plain"
        hidden
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        className="studio-upload-btn"
        disabled={isRunning}
        onClick={() => inputRef.current?.click()}
        title="Upload .txt or WhatsApp chat export"
        aria-label="Upload .txt or WhatsApp chat export"
      >
        <Upload size={14} />
        {!isDetailedViewActive && <span>Upload .txt</span>}
      </button>
    </>
  );
}

function HeaderRightActions({
  savedCount,
  onOpenProjects,
  onOpenBranding,
}: {
  savedCount: number;
  onOpenProjects: () => void;
  onOpenBranding: () => void;
}) {
  const { isDetailedViewActive } = useActiveDetailedView();
  if (isDetailedViewActive) {
    return (
      <div className="studio-header-right">
        <button
          type="button"
          className="studio-icon-btn"
          onClick={onOpenProjects}
          title={`Saved projects (${savedCount})`}
          aria-label={`Saved projects (${savedCount})`}
        >
          <FolderKanban size={15} />
        </button>
        <button
          type="button"
          className="studio-icon-btn"
          onClick={onOpenBranding}
          title="Agency Branding"
          aria-label="Agency Branding"
        >
          <Palette size={15} />
        </button>
      </div>
    );
  }
  return (
    <div className="studio-header-right">
      <button type="button" className="studio-upload-btn" onClick={onOpenProjects}>
        <FolderKanban size={14} />
        <span>Projects ({savedCount})</span>
      </button>
      <button type="button" className="studio-upload-btn" onClick={onOpenBranding}>
        <Palette size={14} />
        <span>Branding</span>
      </button>
    </div>
  );
}

interface WorkspaceControls {
  branding: AgencyBranding;
  savedProjects: SavedProjectRecord[];
  activeProjectId: string | null;
  savingProject: boolean;
  sharingLink: boolean;
  shareStatus: { id: string; title: string; url: string; status: string; clientName?: string; clientNote?: string; answers?: number } | null;
  onClearShare: () => void;
  onSaveProject: (
    analysis: AnalysisToolPayload | null,
    blueprint: BlueprintDashboardPayload | null,
  ) => Promise<void>;
  onCreateShare: (
    analysis: AnalysisToolPayload | null,
    blueprint: BlueprintDashboardPayload | null,
  ) => Promise<void>;
  onOpenProjects: () => void;
  onOpenBranding: () => void;
  reopened: SavedProjectRecord | null;
  onReopenProject: (project: SavedProjectRecord) => void;
  onCloseReopened: () => void;
}

function StudioRightWorkspace({
  backend,
  workspace,
}: {
  backend: BackendMode;
  workspace: WorkspaceControls;
}) {
  const entries = useArtifactList();
  const isRunning = useThread((s) => s.isRunning);
  const messages = useThread((s) => s.messages);
  const { isDetailedViewActive } = useActiveDetailedView();
  const detailedStore = useDetailedViewStore();
  const [collapsed, setCollapsed] = useState(false);

  const latestEntries = useMemo(() => {
    return Object.values(entries)
      .map((versions) => versions[versions.length - 1])
      .filter((entry): entry is NonNullable<typeof entry> => entry !== undefined);
  }, [entries]);

  // A new chat turn leaves the saved-project view.
  const wasReopenedRef = useRef(false);
  useEffect(() => {
    wasReopenedRef.current = Boolean(workspace.reopened);
  }, [workspace.reopened]);
  useEffect(() => {
    if (wasReopenedRef.current) workspace.onCloseReopened();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  const detectedFacts = useMemo(() => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    const raw =
      lastUser && typeof lastUser.content === "string"
        ? lastUser.content
        : lastUser && Array.isArray(lastUser.content)
          ? lastUser.content
              .map((p) => (p && typeof p === "object" && "text" in p ? String((p as { text?: unknown }).text || "") : ""))
              .join(" ")
          : "";
    const facts: string[] = [];
    const money = raw.match(/₹\s*[\d][\d,]*(?:\.\d+)?(?:\s*(?:k|lakh|lac))?/gi);
    if (money) facts.push(`Budget: ${money[0]}`);
    const deadline = raw.match(/\b(?:deadline|by|before|due)\s*[:\-]?\s*[^.\n]{2,24}/i);
    if (deadline) facts.push(`Deadline: ${deadline[0].replace(/^\s*(deadline|by|before|due)\s*[:\-]?\s*/i, "").trim()}`);
    const keywords = ["cms", "ngo", "donation", "upi", "razorpay", "mobile app", "admin"];
    for (const k of keywords) {
      if (new RegExp(`\\b${k}\\b`, "i").test(raw)) facts.push(`Mentioned: ${k.toUpperCase()}`);
    }
    return facts.slice(0, 6);
  }, [messages]);

  const { analysisPayload, blueprintPayload } = useMemo(() => {
    if (workspace.reopened) {
      return {
        analysisPayload: workspace.reopened.payload?.analysisPayload ?? null,
        blueprintPayload: workspace.reopened.payload?.blueprintPayload ?? null,
      };
    }
    let analysis: AnalysisToolPayload | null = null;
    let blueprint: BlueprintDashboardPayload | null = null;
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role === "tool" && typeof m.content === "string") {
        try {
          const parsed = JSON.parse(m.content) as Record<string, unknown>;
          if (!blueprint && typeof parsed.projectTitle === "string" && Array.isArray(parsed.userFlows)) {
            blueprint = parsed as unknown as BlueprintDashboardPayload;
          }
          if (!analysis && Array.isArray(parsed.items) && typeof parsed.completeness === "number") {
            analysis = parsed as unknown as AnalysisToolPayload;
          }
          if (blueprint && analysis) break;
        } catch {}
      }
    }
    return { analysisPayload: analysis, blueprintPayload: blueprint };
  }, [messages, workspace.reopened]);

  if (isDetailedViewActive) return null;

  if (collapsed) {
    return (
      <button
        type="button"
        className="studio-rail-reopen"
        onClick={() => setCollapsed(false)}
        title="Show Workspace Dashboard"
      >
        <Sparkles size={15} />
        <span>Workspace ({latestEntries.length})</span>
      </button>
    );
  }

  const readiness = resolveReadiness(blueprintPayload?.readinessPercent, analysisPayload?.completeness);
  const projectTitle =
    blueprintPayload?.projectTitle ?? (analysisPayload ? `${analysisPayload.jobType} scope` : "New Project");
  const modeLabel = blueprintPayload
    ? blueprintPayload.category
    : analysisPayload
      ? `${analysisPayload.jobType} audit`
      : "Ready";
  const missingList =
    blueprintPayload?.missingDecisions ??
    (analysisPayload ? analysisPayload.missingSlots.map((m) => (typeof m === "string" ? m : m.slotName)) : []);
  const reminders = blueprintPayload?.rememberChecklist ?? analysisPayload?.rememberChecklist ?? [];
  const pricingEstimate = blueprintPayload?.pricingEstimate ?? analysisPayload?.pricingEstimate;
  const exportsPack = buildExportsFromAnyTool(analysisPayload, blueprintPayload, workspace.branding);

  const hasResult = latestEntries.length > 0 || analysisPayload !== null || blueprintPayload !== null || messages.length > 0;
  const steps = [
    { label: "Understand idea, chat & goals", done: hasResult && !isRunning, active: isRunning },
    { label: "Map flows, roles & INR estimate", done: latestEntries.length > 0 || blueprintPayload !== null || analysisPayload !== null, active: isRunning },
    { label: "Generate 5 deep knowledge files", done: latestEntries.length > 0, active: false },
    { label: "Highlight missing items & questions", done: latestEntries.length > 0 || blueprintPayload !== null || analysisPayload !== null, active: false },
  ];

  return (
    <aside className="studio-right-rail" aria-label="Workspace dashboard, files, and project readiness">
      <div className="studio-right-rail__top">
        <div className="studio-brand-pill">
          <span
            className="studio-brand-dot"
            style={{ background: workspace.branding.accentColor || "#e5b869" }}
            aria-hidden="true"
          >
            {workspace.branding.logoMark || "B"}
          </span>
          <span className="studio-right-rail__eyebrow">{workspace.branding.agencyName}</span>
        </div>
        <button
          type="button"
          className="studio-icon-btn"
          onClick={() => setCollapsed(true)}
          aria-label="Close workspace dashboard"
        >
          <X size={16} />
        </button>
      </div>

      {workspace.reopened && (
        <div className="studio-reopened-note">
          <span>
            Viewing saved: <strong>{workspace.reopened.title}</strong> (v{workspace.reopened.version})
          </span>
          <button
            type="button"
            className="studio-icon-btn"
            aria-label="Close saved project view"
            onClick={workspace.onCloseReopened}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {(blueprintPayload || analysisPayload) && (
        <section className="studio-dash-card">
          <div className="studio-dash-card__head">
            <strong>{projectTitle}</strong>
            <span className="studio-dash-badge">{modeLabel}</span>
          </div>
          {readiness !== null && (
            <div className="studio-meter">
              <div className="studio-meter__row">
                <span>Clarity &amp; Readiness</span>
                <strong>{readiness}%</strong>
              </div>
              <div className="studio-meter__track">
                <div
                  className="studio-meter__fill"
                  style={{
                    width: `${Math.min(100, Math.max(4, readiness))}%`,
                    background: workspace.branding.accentColor || "#e5b869",
                  }}
                />
              </div>
            </div>
          )}
          <div className="studio-stat-grid">
            <div>
              {pricingEstimate ? (
                <>
                  <strong>{formatInr(pricingEstimate.recommendedInr)}</strong>
                  <span>{pricingEstimate.estimatedWeeks || "Timeline not set"}</span>
                </>
              ) : (
                <>
                  <strong className="is-unset">—</strong>
                  <span>No timeline</span>
                </>
              )}
            </div>
            <div>
              <strong>{missingList.length}</strong>
              <span>Missing</span>
            </div>
            <div>
              <strong>{latestEntries.length}</strong>
              <span>Files</span>
            </div>
          </div>

          {!pricingEstimate && (
            <p className="studio-dash-note">
              No price or timeline yet. Add a budget in the chat to get a ₹ INR estimate and a delivery window.
            </p>
          )}

          <div className="studio-dash-actions">
            <button
              type="button"
              className="studio-action-chip"
              disabled={workspace.savingProject}
              onClick={() => workspace.onSaveProject(analysisPayload, blueprintPayload)}
            >
              <BookmarkCheck size={13} />
              <span>{workspace.savingProject ? "Saving…" : workspace.activeProjectId ? "Update Save" : "Save Project"}</span>
            </button>
            <button
              type="button"
              className="studio-action-chip is-accent"
              disabled={workspace.sharingLink}
              onClick={() => workspace.onCreateShare(analysisPayload, blueprintPayload)}
            >
              <Share2 size={13} />
              <span>{workspace.sharingLink ? "Sharing…" : "Share Sign-Off"}</span>
            </button>
            {exportsPack && (
              <>
                <button
                  type="button"
                  className="studio-action-chip"
                  onClick={() => downloadFullZipPack(exportsPack)}
                >
                  <Package size={13} />
                  <span>ZIP Pack</span>
                </button>
                <button
                  type="button"
                  className="studio-action-chip"
                  onClick={() => printHtmlReport(exportsPack.reportHtml)}
                >
                  <Printer size={13} />
                  <span>Print / PDF</span>
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {workspace.shareStatus && (
        <section className="studio-dash-card">
          <div className="studio-dash-card__head">
            <strong>Client Sign-Off</strong>
            <span className={`studio-dash-badge is-${workspace.shareStatus.status}`}>
              {workspace.shareStatus.status === "approved"
                ? "Approved"
                : workspace.shareStatus.status === "changes_requested"
                  ? "Changes"
                  : "Pending"}
            </span>
          </div>
          <p className="studio-dash-note">
            {workspace.shareStatus.status === "approved"
              ? `Approved by ${workspace.shareStatus.clientName || "client"}${workspace.shareStatus.clientNote ? ` — “${workspace.shareStatus.clientNote}”` : ""}`
              : workspace.shareStatus.status === "changes_requested"
                ? `Changes requested${workspace.shareStatus.clientNote ? `: “${workspace.shareStatus.clientNote}”` : ""}`
                : "Waiting for the client to review and submit."}
          </p>
          {workspace.shareStatus.answers ? (
            <p className="studio-dash-note">Client answered {workspace.shareStatus.answers} question(s).</p>
          ) : null}
          <div className="studio-dash-actions">
            {workspace.shareStatus.url && (
              <a
                className="studio-action-chip is-accent"
                href={workspace.shareStatus.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={13} />
                <span>Open Client View</span>
              </a>
            )}
            <button type="button" className="studio-action-chip" onClick={workspace.onClearShare}>
              <X size={13} />
              <span>Clear</span>
            </button>
          </div>
        </section>
      )}

      {analysisPayload && Array.isArray(analysisPayload.items) && analysisPayload.items.some((i) => i.label === "confirmed") && (
        <section className="studio-right-section">
          <h3>Confirmed Scope ({analysisPayload.items.filter((i) => i.label === "confirmed").length})</h3>
          <ul className="studio-mini-notes">
            {analysisPayload.items
              .filter((i) => i.label === "confirmed")
              .slice(0, 6)
              .map((it, idx) => (
                <li key={idx}>
                  <CheckCircle2 size={13} />
                  <span>
                    <strong>{it.slotName}:</strong> {it.value || it.quote}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}

      {(blueprintPayload?.clarifyingQuestions?.length || (analysisPayload?.questionsEnglish && analysisPayload.questionsEnglish.trim())) && (
        <section className="studio-right-section">
          <h3>Clarifying Questions</h3>
          <ul className="studio-mini-notes">
            {(blueprintPayload?.clarifyingQuestions ?? [])
              .slice(0, 4)
              .map((q, idx) => (
                <li key={idx}>
                  <HelpCircle size={13} />
                  <span>{q.question}</span>
                </li>
              ))}
            {!blueprintPayload &&
              (analysisPayload?.questionsEnglish || "")
                .split("\n")
                .filter((l) => /^\d+\./.test(l.trim()))
                .slice(0, 4)
                .map((l, idx) => (
                  <li key={`q-${idx}`}>
                    <HelpCircle size={13} />
                    <span>{l.trim().replace(/^\d+\.\s*/, "")}</span>
                  </li>
                ))}
          </ul>
        </section>
      )}

      {detectedFacts.length > 0 && (
        <section className="studio-right-section">
          <h3>Detected in Latest Message</h3>
          <ul className="studio-mini-notes">
            {detectedFacts.map((f, idx) => (
              <li key={idx}>
                <Sparkles size={13} />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="studio-right-section">
        <h3>Progress</h3>
        <ul className="studio-progress-list">
          {steps.map((st) => (
            <li key={st.label} className={st.done ? "is-done" : st.active ? "is-active" : undefined}>
              {st.active ? (
                <Loader2 size={15} className="spin" />
              ) : (
                <CheckCircle2 size={15} />
              )}
              <span>{st.label}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="studio-right-section">
        <h3>Files &amp; Blueprints</h3>
        {latestEntries.length > 0 ? (
          <ul className="studio-files-list">
            {latestEntries.map((entry) => {
              const viewId = artifactViewId(entry.id, entry.version);
              return (
                <li key={viewId}>
                  <FileItemButton
                    viewId={viewId}
                    label={entry.heading}
                    onOpen={() => detailedStore.getState().setActiveDetailedView(viewId)}
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="studio-empty-note">
            Explain your startup/product idea, ask doubts, or paste a client chat to generate flows, INR estimate, coding spec, and shareable sign-off links.
          </p>
        )}

        {exportsPack && (
          <div className="studio-quick-exports">
            <button
              type="button"
              onClick={() => triggerDownload("project-brief.md", exportsPack.briefMarkdown, "markdown")}
            >
              <Download size={13} />
              <span>project-brief.md</span>
            </button>
            <button
              type="button"
              onClick={() => triggerDownload("architecture-and-flows.md", exportsPack.architectureMarkdown, "markdown")}
            >
              <Download size={13} />
              <span>architecture-and-flows.md</span>
            </button>
            <button
              type="button"
              onClick={() => triggerDownload("coding-starter-prompt.md", exportsPack.codingStarterMarkdown, "markdown")}
            >
              <Download size={13} />
              <span>coding-starter-prompt.md</span>
            </button>
          </div>
        )}
      </section>

      {reminders.length > 0 && (
        <section className="studio-right-section">
          <h3>Remember While Building</h3>
          <ul className="studio-mini-notes">
            {reminders.slice(0, 3).map((item, idx) => (
              <li key={idx}>
                <Lightbulb size={13} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {missingList.length > 0 && (
        <section className="studio-right-section">
          <h3>Still Missing ({missingList.length})</h3>
          <ul className="studio-mini-notes is-warn">
            {missingList.slice(0, 4).map((item, idx) => (
              <li key={idx}>
                <AlertTriangle size={13} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="studio-right-section">
        <h3>Active Capabilities</h3>
        <ul className="studio-skills-list">
          <li>
            <Cpu size={15} />
            <span>OpenUI Product Architect (INR)</span>
          </li>
          <li>
            <ShieldCheck size={15} />
            <span>Verbatim Verifier &amp; Role Auth</span>
          </li>
          <li>
            <FileCode2 size={15} />
            <span>
              {backend === "openui-gateway"
                ? "OpenUI Gateway"
                : backend === "openrouter"
                  ? "OpenUI + OpenRouter"
                  : "Offline Rule Mode"}
            </span>
          </li>
        </ul>
      </section>
    </aside>
  );
}

function FileItemButton({
  viewId,
  label,
  onOpen,
}: {
  viewId: string;
  label: string;
  onOpen: () => void;
}) {
  const { isActive } = useDetailedView(viewId);
  return (
    <button
      type="button"
      className={`studio-file-chip${isActive ? " is-active" : ""}`}
      onClick={onOpen}
    >
      <FileText size={15} />
      <span>{label}</span>
    </button>
  );
}

function StudioInner({
  backend,
  starterIdx,
  draft,
}: {
  backend: BackendMode;
  starterIdx: number | null;
  draft: string | null;
}) {
  const { setPreference, mode } = useThemeModePreference();
  const [selectedModel, setSelectedModel] = usePersistedModel(
    backend === "openui-gateway" ? DEFAULT_GATEWAY_MODEL : DEFAULT_OPENROUTER_MODEL,
  );

  const [workspaceToken, setWorkspaceToken] = useState<string>("");
  const [branding, setBranding] = useState<AgencyBranding>(() =>
    readLocalJson<AgencyBranding>(LOCAL_BRANDING_KEY, DEFAULT_AGENCY_BRANDING),
  );
  const [savedProjects, setSavedProjects] = useState<SavedProjectRecord[]>(() =>
    readLocalJson<SavedProjectRecord[]>(LOCAL_PROJECTS_KEY, []),
  );
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [savingProject, setSavingProject] = useState(false);
  const [liveReadiness, setLiveReadiness] = useState<number | null>(null);
  const [reopenedProject, setReopenedProject] = useState<SavedProjectRecord | null>(null);
  const [sharingLink, setSharingLink] = useState(false);

  const [projectsOpen, setProjectsOpen] = useState(false);
  const [brandingOpen, setBrandingOpen] = useState(false);
  const [brandingDraft, setBrandingDraft] = useState<AgencyBranding>(branding);
  const [shareResult, setShareResult] = useState<{ url: string; title: string } | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [shareStatus, setShareStatus] = useState<{
    id: string;
    title: string;
    url: string;
    status: string;
    clientName?: string;
    clientNote?: string;
    answers?: number;
  } | null>(() => readLocalJson("briefready-last-share", null));
  const shareStatusRef = useRef(shareStatus);
  useEffect(() => {
    shareStatusRef.current = shareStatus;
  }, [shareStatus]);
  const [syncCodeDraft, setSyncCodeDraft] = useState("");
  const [codeCopied, setCodeCopied] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const anyDialogOpen = projectsOpen || brandingOpen || shareResult !== null;

  useEffect(() => {
    if (!anyDialogOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (shareResult) setShareResult(null);
      else if (brandingOpen) setBrandingOpen(false);
      else if (projectsOpen) setProjectsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [anyDialogOpen, brandingOpen, projectsOpen, shareResult]);

  const copySyncCode = useCallback(() => {
    if (!workspaceToken) return;
    navigator.clipboard?.writeText(workspaceToken).catch(() => {});
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 2000);
  }, [workspaceToken]);

  const applySyncCode = useCallback(() => {
    const code = syncCodeDraft.trim();
    if (!code) return;
    saveWorkspaceToken(code);
    window.location.reload();
  }, [syncCodeDraft]);

  const closeMobileSidebar = useCallback(() => {
    const overlay = document.querySelector<HTMLElement>(".openui-agent-sidebar-container__overlay");
    if (overlay && getComputedStyle(overlay).pointerEvents !== "none") overlay.click();
  }, []);

  const flashToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  useEffect(() => {
    const existingToken = typeof window !== "undefined" ? window.localStorage.getItem(WS_TOKEN_KEY) || "" : "";
    fetch("/api/workspace", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: existingToken }),
    })
      .then((r) => r.json())
      .then(async (j: { token?: string }) => {
        if (!j.token) return;
        setWorkspaceToken(j.token);
        try {
          window.localStorage.setItem(WS_TOKEN_KEY, j.token);
        } catch {}

        const [bRes, pRes] = await Promise.all([
          fetch("/api/branding", { headers: { authorization: `Bearer ${j.token}` } }).then((r) => r.json()).catch(() => null),
          fetch("/api/projects", { headers: { authorization: `Bearer ${j.token}` } }).then((r) => r.json()).catch(() => null),
        ]);
        // Without a backend the saved copy lives in this browser; keep it.
        if (bRes?.branding && bRes.mode !== "local-only") {
          setBranding(bRes.branding);
          setBrandingDraft(bRes.branding);
          writeLocalJson(LOCAL_BRANDING_KEY, bRes.branding);
        }
        if (Array.isArray(pRes?.projects) && pRes.projects.length > 0) {
          setSavedProjects(pRes.projects);
          writeLocalJson(LOCAL_PROJECTS_KEY, pRes.projects);
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveProject = useCallback(
    async (analysisPayload: AnalysisToolPayload | null, blueprintPayload: BlueprintDashboardPayload | null) => {
      if (!analysisPayload && !blueprintPayload) return;
      setSavingProject(true);
      const title =
        blueprintPayload?.projectTitle ??
        (analysisPayload ? `${analysisPayload.jobType.toUpperCase()} Scope Audit` : "Saved Project");
      const category = blueprintPayload?.category ?? analysisPayload?.jobType ?? "web";
      const readinessPercent = resolveReadiness(blueprintPayload?.readinessPercent, analysisPayload?.completeness) ?? 40;
      setLiveReadiness(readinessPercent);
      const bodyPayload = {
        id: activeProjectId || undefined,
        title,
        mode: blueprintPayload ? "product_blueprint" : "client_scope",
        category,
        readinessPercent,
        branding,
        payload: { analysisPayload, blueprintPayload },
      };

      try {
        if (workspaceToken) {
          const r = await fetch("/api/projects", {
            method: "POST",
            headers: { "content-type": "application/json", authorization: `Bearer ${workspaceToken}` },
            body: JSON.stringify(bodyPayload),
          });
          if (r.ok) {
            const j = (await r.json()) as { project: SavedProjectRecord };
            setActiveProjectId(j.project.id);
            setSavedProjects((prev) => {
              const next = [j.project, ...prev.filter((p) => p.id !== j.project.id)];
              writeLocalJson(LOCAL_PROJECTS_KEY, next);
              return next;
            });
            flashToast(`Saved "${j.project.title}" (v${j.project.version})`);
            return;
          }
        }
        const localRec: SavedProjectRecord = {
          id: activeProjectId || `local-${crypto.randomUUID().slice(0, 10)}`,
          title,
          mode: bodyPayload.mode,
          category,
          readinessPercent,
          version: (savedProjects.find((p) => p.id === activeProjectId)?.version || 0) + 1,
          updatedAt: new Date().toISOString(),
          payload: bodyPayload.payload,
        };
        setActiveProjectId(localRec.id);
        setSavedProjects((prev) => {
          const next = [localRec, ...prev.filter((p) => p.id !== localRec.id)];
          writeLocalJson(LOCAL_PROJECTS_KEY, next);
          return next;
        });
        flashToast(`Saved "${localRec.title}" locally (v${localRec.version})`);
      } finally {
        setSavingProject(false);
      }
    },
    [activeProjectId, branding, flashToast, savedProjects, workspaceToken],
  );

  const handleDeleteProject = useCallback(
    async (id: string) => {
      if (workspaceToken) {
        await fetch(`/api/projects/${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers: { authorization: `Bearer ${workspaceToken}` },
        }).catch(() => {});
      }
      setSavedProjects((prev) => {
        const next = prev.filter((p) => p.id !== id);
        writeLocalJson(LOCAL_PROJECTS_KEY, next);
        return next;
      });
      if (activeProjectId === id) setActiveProjectId(null);
    },
    [activeProjectId, workspaceToken],
  );

  const handleSaveBranding = useCallback(async () => {
    setBranding(brandingDraft);
    writeLocalJson(LOCAL_BRANDING_KEY, brandingDraft);
    if (workspaceToken) {
      await fetch("/api/branding", {
        method: "PUT",
        headers: { "content-type": "application/json", authorization: `Bearer ${workspaceToken}` },
        body: JSON.stringify(brandingDraft),
      }).catch(() => {});
    }
    setBrandingOpen(false);
    flashToast(`Agency branding updated (${brandingDraft.agencyName})`);
  }, [brandingDraft, flashToast, workspaceToken]);

  const handleCreateShare = useCallback(
    async (analysisPayload: AnalysisToolPayload | null, blueprintPayload: BlueprintDashboardPayload | null) => {
      if (!analysisPayload && !blueprintPayload) return;
      setSharingLink(true);
      const title =
        blueprintPayload?.projectTitle ??
        (analysisPayload ? `${analysisPayload.jobType.toUpperCase()} Scope Sign-Off` : "Project Sign-Off");
      try {
        const r = await fetch("/api/share", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${workspaceToken || "local"}`,
          },
          body: JSON.stringify({
            projectId: activeProjectId || "live-session",
            title,
            branding,
            snapshot: {
              analysisPayload: analysisPayload
                ? {
                    jobType: analysisPayload.jobType,
                    completeness: analysisPayload.completeness,
                    verifiedCount: analysisPayload.verifiedCount,
                    totalItems: analysisPayload.totalItems,
                    pricingEstimate: analysisPayload.pricingEstimate,
                    questionsEnglish: analysisPayload.questionsEnglish,
                    items: analysisPayload.items.filter((i) => i.label === "confirmed" || i.label === "excluded"),
                  }
                : null,
              blueprintPayload: blueprintPayload
                ? {
                    projectTitle: blueprintPayload.projectTitle,
                    directionSummary: blueprintPayload.directionSummary,
                    userFlows: blueprintPayload.userFlows,
                    pricingEstimate: blueprintPayload.pricingEstimate,
                    clarifyingQuestions: blueprintPayload.clarifyingQuestions,
                  }
                : null,
            },
          }),
        });
        const j = (await r.json()) as { share?: { id: string }; clientToken?: string };
        if (j.share?.id && j.clientToken) {
          const shareUrl = `${window.location.origin}/share/${encodeURIComponent(j.share.id)}?token=${encodeURIComponent(j.clientToken)}`;
          setShareResult({ url: shareUrl, title });
          const next = { id: j.share.id, title, url: shareUrl, status: "pending" as const };
          setShareStatus(next);
          writeLocalJson("briefready-last-share", next);
          navigator.clipboard?.writeText(shareUrl).catch(() => {});
          flashToast("Client sign-off link created");
        }
      } finally {
        setSharingLink(false);
      }
    },
    [activeProjectId, branding, flashToast, workspaceToken],
  );

  // Poll the latest share link so the owner sees the client's decision.
  useEffect(() => {
    const id = shareStatus?.id;
    if (!id || !workspaceToken) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const r = await fetch(`/api/share/${encodeURIComponent(id)}`, {
          headers: { authorization: `Bearer ${workspaceToken}` },
          cache: "no-store",
        });
        if (!r.ok || cancelled) return;
        const j = (await r.json()) as { share?: { approvalStatus?: string; clientName?: string; clientNote?: string; clientAnswers?: unknown[] } };
        const s = j.share;
        if (!s || cancelled) return;
        const prev = shareStatusRef.current;
        const next = {
          id,
          title: prev?.title || "Project Scope Sign-Off",
          url: prev?.url || "",
          status: s.approvalStatus || "pending",
          clientName: s.clientName,
          clientNote: s.clientNote,
          answers: Array.isArray(s.clientAnswers) ? s.clientAnswers.length : 0,
        };
        if (prev && prev.status === "pending" && next.status !== "pending") {
          flashToast(
            next.status === "approved"
              ? `Client approved the scope${next.clientName ? ` (${next.clientName})` : ""}.`
              : "Client requested changes.",
          );
        }
        setShareStatus(next);
        writeLocalJson("briefready-last-share", next);
      } catch {}
    };
    void poll();
    const timer = setInterval(poll, 12000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [shareStatus?.id, workspaceToken, flashToast]);

  const clearShareStatus = useCallback(() => {
    setShareStatus(null);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem("briefready-last-share");
      } catch {}
    }
  }, []);

  const effectiveMode = mode || "dark";

  useEffect(() => {
    if (!projectsOpen && !brandingOpen && !shareResult) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setProjectsOpen(false);
        setBrandingOpen(false);
        setShareResult(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [projectsOpen, brandingOpen, shareResult]);

  const llm = useMemo(
    () =>
      fetchLLM({
        url: "/api/chat",
        streamAdapter: vercelAIAdapter(),
        messageFormat: vercelAIMessageFormat,
        body: { model: selectedModel },
      }),
    [selectedModel],
  );

  const cloudStorage = useOpenuiCloudStorage({
    token: "/api/frontend-token",
    apiBaseUrl: "https://api.thesys.dev",
    features: { artifact: false },
  });

  const localStorage = useMemo(() => createLocalChatStorage(), []);
  const storage = backend === "openui-gateway" ? cloudStorage : localStorage;

  const workspaceControls: WorkspaceControls = useMemo(
    () => ({
      branding,
      savedProjects,
      shareStatus,
      onClearShare: clearShareStatus,
      activeProjectId,
      savingProject,
      sharingLink,
      onSaveProject: handleSaveProject,
      onCreateShare: handleCreateShare,
      reopened: reopenedProject,
      onReopenProject: (project) => {
        setReopenedProject(project);
        setActiveProjectId(project.id);
        setProjectsOpen(false);
        flashToast(`Opened \"${project.title}\" (v${project.version})`);
      },
      onCloseReopened: () => setReopenedProject(null),
      onOpenProjects: () => setProjectsOpen(true),
      onOpenBranding: () => {
        setBrandingDraft(branding);
        setBrandingOpen(true);
      },
    }),
    [
      activeProjectId,
      branding,
      flashToast,
      handleCreateShare,
      handleSaveProject,
      reopenedProject,
      savedProjects,
      savingProject,
      shareStatus,
      clearShareStatus,
      sharingLink,
    ],
  );

  return (
    <ThemeProvider mode={effectiveMode}>
      <div className="brief-studio-shell" data-studio-theme={effectiveMode}>
        <h1 className="sr-only">BriefReady Studio Workspace</h1>
        <AgentInterface
          key={backend}
          storage={storage}
          llm={llm}
          componentLibrary={library}
          artifactRenderers={briefArtifactRenderers}
          artifactAutoOpen={false}
          agentName="BriefReady"
          theme={{ mode: effectiveMode }}
          starters={STARTERS}
          starterVariant="card"
        >
          <LocalThreadSync enabled={backend !== "openui-gateway"} />
          <RestoreLastThread skip={starterIdx !== null || Boolean(draft)} />
          <StarterAutoSend starterIdx={starterIdx} />
          <DraftAutoSend draft={starterIdx === null ? draft : null} />

          <AgentInterface.SidebarHeader
            agentName={
              <div className="studio-brand-head">
                <span
                  className="studio-brand-mark"
                  style={{ background: branding.accentColor || "#e5b869" }}
                >
                  {branding.logoMark || "B"}
                </span>
                <span className="studio-brand-name">BriefReady</span>
              </div>
            }
          />

          <AgentInterface.SidebarFooter>
            <div className="studio-sidebar-foot">
              <div className="studio-sidebar-actions">
                <button
                  type="button"
                  className="studio-sidebar-action"
                  onClick={() => {
                    closeMobileSidebar();
                    setProjectsOpen(true);
                  }}
                >
                  <FolderKanban size={14} aria-hidden="true" />
                  Projects ({savedProjects.length})
                </button>
                <button
                  type="button"
                  className="studio-sidebar-action"
                  onClick={() => {
                    closeMobileSidebar();
                    setBrandingDraft(branding);
                    setBrandingOpen(true);
                  }}
                >
                  <Palette size={14} aria-hidden="true" />
                  Branding
                </button>
              </div>
              <Link className="studio-back-link" href="/" aria-label="Back to Product Showcase">
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Product showcase</span>
              </Link>
              <div className="studio-account-pill">
                <span className="studio-account-avatar">{branding.logoMark || "L"}</span>
                <div>
                  <strong>{branding.agencyName}</strong>
                  <span>Owner Role · Render Ready</span>
                </div>
              </div>
              <AgentInterface.ThemeModeToggle mode={effectiveMode} onModeChange={setPreference} />
            </div>
          </AgentInterface.SidebarFooter>

          <AgentInterface.MobileHeader
            agentName="BriefReady"
            logo={
              <ModelSwitcher
                models={MODEL_OPTIONS}
                value={selectedModel}
                onValueChange={setSelectedModel}
              />
            }
          />

          <AgentInterface.ThreadHeader
            showChatTitle={false}
            start={
              <div className="studio-header-left">
                <ModelSwitcher
                  models={MODEL_OPTIONS}
                  value={selectedModel}
                  onValueChange={setSelectedModel}
                />
                <FileUploadAction />
              </div>
            }
            end={<HeaderRightActions savedCount={savedProjects.length} onOpenProjects={() => setProjectsOpen(true)} onOpenBranding={() => { setBrandingDraft(branding); setBrandingOpen(true); }} />}
          />

          <AgentInterface.Welcome
            title="BriefReady Studio"
            description="Pitch a startup idea, ask build doubts, or paste a WhatsApp client chat. Get direction, interactive OpenUI flows, Indian ₹ INR pricing & milestones, coding specs, ZIP export packs, and shareable client sign-off links."
            starterVariant="card"
            glowAnimation
          />

          <AgentInterface.Workspace>
            <StudioRightWorkspace backend={backend} workspace={workspaceControls} />
          </AgentInterface.Workspace>
        </AgentInterface>

        {toastMsg && <div className="studio-toast">{toastMsg}</div>}

        {projectsOpen && (
          <div
            className="studio-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Saved projects"
            onClick={(e) => {
              if (e.target === e.currentTarget) setProjectsOpen(false);
            }}
          >
            <div className="studio-modal">
              <div className="studio-modal__head">
                <h3>Saved Workspace Projects</h3>
                <button
                  type="button"
                  className="studio-icon-btn"
                  aria-label="Close saved projects"
                  onClick={() => setProjectsOpen(false)}
                >
                  <X size={16} />
                </button>
              </div>
              {savedProjects.length === 0 ? (
                <p className="studio-empty-note">
                  No saved projects yet. Run any prompt or WhatsApp audit and click <strong>Save Project</strong> in the Workspace Dashboard.
                </p>
              ) : (
                <ul className="studio-saved-list">
                  {savedProjects.map((p) => {
                    const pack = buildExportsFromAnyTool(
                      p.payload?.analysisPayload || null,
                      p.payload?.blueprintPayload || null,
                      branding,
                    );
                    return (
                      <li key={p.id} className="studio-saved-item">
                        <div>
                          <strong>{p.title}</strong>
                          <span>
                            v{p.version} · {p.category} ·{" "}
                            {p.id === activeProjectId && liveReadiness !== null ? liveReadiness : p.readinessPercent}% defined
                          </span>
                        </div>
                        <div className="studio-saved-item__btns">
                          <button
                            type="button"
                            className="studio-pill-btn"
                            aria-label={`Open ${p.title}`}
                            onClick={() => workspaceControls.onReopenProject(p)}
                          >
                            <FolderKanban size={13} />
                            <span>Open</span>
                          </button>
                          {pack && (
                            <>
                              <button
                                type="button"
                                className="studio-pill-btn"
                                onClick={() => downloadFullZipPack(pack)}
                              >
                                <Package size={13} />
                                <span>ZIP</span>
                              </button>
                              <button
                                type="button"
                                className="studio-pill-btn"
                                onClick={() => printHtmlReport(pack.reportHtml)}
                              >
                                <Printer size={13} />
                                <span>PDF</span>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className="studio-icon-btn"
                            aria-label={`Delete ${p.title}`}
                            onClick={() => handleDeleteProject(p.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="studio-sync-block">
                <h4>Sync code</h4>
                <p>
                  Your chats, projects and branding are saved on the BriefReady backend. This code opens the same
                  workspace in another browser. Keep it private — anyone with it can read your work.
                </p>
                <div className="studio-sync-row">
                  <input
                    readOnly
                    aria-label="Workspace sync code"
                    value={workspaceToken || "Not ready yet"}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <button type="button" className="studio-pill-btn" onClick={copySyncCode} disabled={!workspaceToken}>
                    <ShieldCheck size={13} />
                    <span>{codeCopied ? "Copied" : "Copy"}</span>
                  </button>
                </div>
                <div className="studio-sync-row">
                  <input
                    aria-label="Paste a sync code"
                    placeholder="Paste a sync code from another browser"
                    value={syncCodeDraft}
                    onChange={(e) => setSyncCodeDraft(e.target.value)}
                  />
                  <button
                    type="button"
                    className="studio-pill-btn"
                    onClick={applySyncCode}
                    disabled={!syncCodeDraft.trim()}
                  >
                    <span>Use code</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {brandingOpen && (
          <div
            className="studio-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Custom agency branding"
            onClick={(e) => {
              if (e.target === e.currentTarget) setBrandingOpen(false);
            }}
          >
            <div className="studio-modal">
              <div className="studio-modal__head">
                <h3>Custom Agency &amp; Workspace Branding</h3>
                <button
                  type="button"
                  className="studio-icon-btn"
                  aria-label="Close branding settings"
                  onClick={() => setBrandingOpen(false)}
                >
                  <X size={16} />
                </button>
              </div>
              <div className="studio-form-grid">
                <label>
                  <span>Studio / Agency Name</span>
                  <input
                    value={brandingDraft.agencyName}
                    onChange={(e) => setBrandingDraft((b) => ({ ...b, agencyName: e.target.value }))}
                  />
                </label>
                <label>
                  <span>Logo Initials (1–2 chars)</span>
                  <input
                    maxLength={2}
                    value={brandingDraft.logoMark}
                    onChange={(e) => setBrandingDraft((b) => ({ ...b, logoMark: e.target.value.toUpperCase() }))}
                  />
                </label>
                <label className="is-full">
                  <span>Tagline</span>
                  <input
                    value={brandingDraft.tagline}
                    onChange={(e) => setBrandingDraft((b) => ({ ...b, tagline: e.target.value }))}
                  />
                </label>
                <label>
                  <span>Accent Color</span>
                  <input
                    type="color"
                    value={brandingDraft.accentColor}
                    onChange={(e) => setBrandingDraft((b) => ({ ...b, accentColor: e.target.value }))}
                  />
                </label>
                <label>
                  <span>GST % (India Billing)</span>
                  <input
                    type="number"
                    min={0}
                    max={28}
                    value={brandingDraft.gstPercent}
                    onChange={(e) => setBrandingDraft((b) => ({ ...b, gstPercent: Number(e.target.value) || 0 }))}
                  />
                </label>
                <label className="is-full">
                  <span>UPI / Payment Rails Note (Razorpay / Instamojo / Stripe ready)</span>
                  <input
                    placeholder="e.g. agency@okicici · Razorpay milestone link shared upon approval"
                    value={brandingDraft.upiNote}
                    onChange={(e) => setBrandingDraft((b) => ({ ...b, upiNote: e.target.value }))}
                  />
                </label>
                <label className="is-full">
                  <span>Report &amp; Sign-Off Footer</span>
                  <input
                    value={brandingDraft.footerText}
                    onChange={(e) => setBrandingDraft((b) => ({ ...b, footerText: e.target.value }))}
                  />
                </label>
              </div>
              <div className="studio-modal__foot">
                <button type="button" className="studio-pill-btn" onClick={() => setBrandingOpen(false)}>
                  Cancel
                </button>
                <button type="button" className="studio-pill-btn studio-pill-btn--primary" onClick={handleSaveBranding}>
                  Save Branding
                </button>
              </div>
            </div>
          </div>
        )}

        {shareResult && (
          <div
            className="studio-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Client sign-off link"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShareResult(null);
            }}
          >
            <div className="studio-modal">
              <div className="studio-modal__head">
                <h3>Shareable Client Sign-Off Link</h3>
                <button
                  type="button"
                  className="studio-icon-btn"
                  aria-label="Close sign-off link"
                  onClick={() => setShareResult(null)}
                >
                  <X size={16} />
                </button>
              </div>
              <p className="studio-empty-note">
                This URL uses a scoped <strong>Client Reviewer</strong> HMAC token: your client can inspect verified scope, INR milestones, answer questions, and submit approval — without editing workspace branding or other projects.
              </p>
              <div className="studio-share-box">
                <code>{shareResult.url}</code>
              </div>
              <div className="studio-modal__foot">
                <button
                  type="button"
                  className="studio-pill-btn"
                  onClick={() => {
                    navigator.clipboard.writeText(shareResult.url).then(() => {
                      setCopiedShare(true);
                      setTimeout(() => setCopiedShare(false), 1800);
                    });
                  }}
                >
                  {copiedShare ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedShare ? "Copied Link" : "Copy Link"}</span>
                </button>
                <a
                  className="studio-pill-btn studio-pill-btn--primary"
                  href={shareResult.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink size={14} />
                  <span>Open Client Sign-Off View</span>
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </ThemeProvider>
  );
}

export default function BriefStudio() {
  const [backend, setBackend] = useState<BackendMode>("loading");
  const searchParams = useSearchParams();
  const starterParam = searchParams.get("starter");
  const starterIdx = starterParam !== null && !Number.isNaN(Number(starterParam)) ? Number(starterParam) : null;
  const draft = searchParams.get("draft");

  useEffect(() => {
    try {
      if (window.localStorage.getItem("openui-agent-sidebar-open") === null) {
        window.localStorage.setItem("openui-agent-sidebar-open", "true");
      }
    } catch {}
    fetch("/api/frontend-token")
      .then((r) => (r.ok ? r.json() : { backend: "none" }))
      .then((j: { backend?: BackendMode }) => setBackend(j.backend || "none"))
      .catch(() => setBackend("none"));
  }, []);

  if (backend === "loading") {
    return (
      <div className="studio-loading-screen">
        <span>Loading BriefReady Studio…</span>
      </div>
    );
  }

  return <StudioInner backend={backend} starterIdx={starterIdx} draft={draft} />;
}
