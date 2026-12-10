"use client";

import {
  briefArtifactRenderers,
  buildDerivedExports,
  triggerDownload,
  type AnalysisToolPayload,
} from "@/components/brief-artifacts";
import { usePersistedModel } from "@/hooks/use-persisted-model";
import { library } from "@/lib/library";
import { createLocalChatStorage, persistLocalThreadMessages } from "@/lib/local-storage";
import { formatContext, formatPrice, providerLabel, toModelOptions, type ModelInfo } from "@/lib/models";
import { STARTERS } from "@/lib/starters";
import {
  artifactViewId,
  pairToolActivity,
  type AssistantMessage,
  type Message,
  type ToolActivity,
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
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Download,
  FileCode2,
  FileText,
  Loader2,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
  XCircle,
  Circle,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

type BackendMode = "loading" | "openui-gateway" | "openrouter" | "none";

interface ModelCatalog {
  backend: Exclude<BackendMode, "loading">;
  defaultModel: string | null;
  source: "openrouter-live" | "unavailable" | "not-applicable";
  fetchedAt: string | null;
  error?: string;
  models: ModelInfo[];
}

/** Tool activity of the latest turn (every assistant message after the last user message). */
function latestTurnActivities(messages: Message[]): ToolActivity[] {
  let lastUser = -1;
  messages.forEach((m, i) => {
    if (m.role === "user") lastUser = i;
  });
  const out: ToolActivity[] = [];
  messages.slice(lastUser + 1).forEach((m) => {
    if (m.role === "assistant") out.push(...pairToolActivity(m as AssistantMessage, messages));
  });
  return out;
}

const REVIEW_STAGE_LABEL: Record<string, string> = {
  ai_first_reading: "AI first reading",
  ai_fix_after_code_check: "AI fixes what code rejected",
  merge_with_rule_engine: "Merge with rule engine",
  ai_second_review: "AI second review",
  ai_explain_gaps: "AI explains what is missing",
  ai_write_questions: "AI writes questions",
};
function stageDetail(name: string, d: Record<string, unknown> | null): string | undefined {
  if (!d) return undefined;
  const n = (k: string) => (typeof d[k] === "number" ? (d[k] as number) : null);
  const ms = n("ms") !== null ? ` · ${(n("ms")! / 1000).toFixed(1)} s` : "";
  if (d.error) return `skipped (${String(d.error)})${ms}`;
  switch (name) {
    case "ai_first_reading": return `${n("items") ?? 0} suggestions · ${n("violations") ?? 0} failed code checks${ms}`;
    case "ai_fix_after_code_check": return `${n("violations_left") ?? 0} problems left${ms}`;
    case "merge_with_rule_engine": return `${n("items") ?? 0} items · ${n("from_ai") ?? 0} only from AI · ${n("agreed") ?? 0} agreed`;
    case "ai_second_review": return `${n("applied") ?? 0} fixes kept · ${n("rejected") ?? 0} rejected${ms}`;
    case "ai_explain_gaps": return `${n("ai") ?? 0} AI explanations kept · ${n("rules") ?? 0} from rules${ms}`;
    case "ai_write_questions": return `${n("kept") ?? 0} questions passed checks${ms}`;
    default: return ms ? ms.slice(3) : undefined;
  }
}

/** Paste what the client answered; the server turns it into a new version of the brief. */
function ClientReplyBox({ enabled }: { enabled: boolean }) {
  const processMessage = useThread((s) => s.processMessage);
  const isRunning = useThread((s) => s.isRunning);
  const [text, setText] = useState("");
  return (
    <form
      className="studio-reply-box"
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.trim();
        if (!t || isRunning || !enabled) return;
        void processMessage({ role: "user", content: `Client reply:\n${t}` });
        setText("");
      }}
    >
      <label htmlFor="studio-client-reply">Paste the client&apos;s answer to your questions</label>
      <textarea
        id="studio-client-reply"
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={enabled ? "e.g. 6 pages, budget 25k, by 20 January…" : "Analyse a client request first"}
        disabled={!enabled}
      />
      <button type="submit" disabled={!enabled || isRunning || !text.trim()}>
        Update brief
      </button>
    </form>
  );
}

const parseResult = (a?: ToolActivity): Record<string, unknown> | null => {
  if (!a || a.status !== "complete" || typeof a.result !== "string") return null;
  try {
    return JSON.parse(a.result) as Record<string, unknown>;
  } catch {
    return null;
  }
};

/** What the user is actually talking to: model, context window and price, with the source of those facts. */
function ModelInfoChip({ catalog, model }: { catalog: ModelCatalog; model: ModelInfo | null }) {
  if (catalog.backend === "none" || !model) {
    return (
      <div className="studio-model-chip" title="No AI key is configured on this server">
        <Cpu size={13} />
        <span><strong>Rule engine only</strong> · no AI model configured</span>
      </div>
    );
  }
  const ctx = formatContext(model.contextLength);
  const pin = formatPrice(model.priceIn);
  const pout = formatPrice(model.priceOut);
  const facts = [
    providerLabel(model.provider),
    ctx ? `${ctx} context` : null,
    model.free ? "free" : pin && pout ? `${pin} in / ${pout} out per 1M tokens` : null,
  ].filter(Boolean);
  const source =
    catalog.source === "openrouter-live"
      ? "Context and price: OpenRouter live catalog"
      : catalog.source === "unavailable"
        ? `OpenRouter catalog unreachable (${catalog.error || "error"}); price and context unknown`
        : "Gateway model: context and price not published";
  return (
    <div className="studio-model-chip" title={`${model.id}\n${source}${model.tested ? `\nTested: ${model.tested}` : ""}`}>
      <span className="studio-model-chip__name">{model.name}</span>
      <span className="studio-model-chip__facts">{facts.join(" · ")}</span>
      {model.tested && <span className="studio-model-chip__badge">Tested</span>}
      {catalog.backend === "openui-gateway" && <span className="studio-model-chip__badge is-muted">Not verified</span>}
    </div>
  );
}

function LocalThreadSync({ enabled }: { enabled: boolean }) {
  const activeThreadId = useThreadList((s) => s.selectedThreadId);
  const messages = useThread((s) => s.messages);
  const isRunning = useThread((s) => s.isRunning);

  useEffect(() => {
    if (!enabled || !activeThreadId || isRunning || messages.length === 0) return;
    persistLocalThreadMessages(activeThreadId, messages);
  }, [enabled, activeThreadId, messages, isRunning]);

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

function FileUploadAction() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const processMessage = useThread((s) => s.processMessage);
  const isRunning = useThread((s) => s.isRunning);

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
        content: `Analyze this uploaded client file (${file.name}) and generate the verified brief, delivery roadmap, and clarifying questions:\n\n${clipped}`,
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
      >
        <Upload size={14} />
        <span>Upload .txt</span>
      </button>
    </>
  );
}

function StudioRightWorkspace({ backend, modelName }: { backend: BackendMode; modelName: string | null }) {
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

  const analysisPayload = useMemo<AnalysisToolPayload | null>(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role === "tool" && typeof m.content === "string") {
        try {
          const parsed = JSON.parse(m.content) as Partial<AnalysisToolPayload>;
          if (parsed && Array.isArray(parsed.items) && typeof parsed.completeness === "number") {
            return parsed as AnalysisToolPayload;
          }
        } catch {}
      }
    }
    return null;
  }, [messages]);

  if (isDetailedViewActive) return null;

  if (collapsed) {
    return (
      <button
        type="button"
        className="studio-rail-reopen"
        onClick={() => setCollapsed(false)}
        title="Show Progress & Files panel"
      >
        <Sparkles size={15} />
        <span>Files ({latestEntries.length})</span>
      </button>
    );
  }

  // Every step below is read from this turn's real tool calls and results.
  const activities = latestTurnActivities(messages);
  const analyze = activities.find((a) => a.toolName === "analyze_client_request" || a.toolName === "apply_client_reply");
  const analyzeOut = parseResult(analyze);
  const isReplyTurn = analyze?.toolName === "apply_client_reply";
  // a client reply is merged by the rule engine only; review stages belong to the first analysis
  const reviewActs = isReplyTurn ? [] : activities.filter((a) => REVIEW_STAGE_LABEL[a.toolName]);
  const review = (analyzeOut?.aiReview as {
    status: string; why?: string; model?: string; suggested: number;
    accepted: unknown[]; blocked: Array<{ stage: string; quote: string | null; reason: string }>;
  } | undefined) ?? null;
  const versions = (analyzeOut?.versions as Array<{ version: number; completeness: number }> | undefined) ?? null;
  // a reply needs an earlier analysis in this thread
  const hasAnalysis = messages.some((m) => m.role === "assistant") && messages.some((m) => m.role === "user");
  const fileCalls = activities.filter((a) => a.toolName === "create_project_artifact");
  const filesDone = fileCalls.filter((a) => a.status === "complete").length;
  const fileErr = fileCalls.find((a) => a.status === "error");
  const asked = messages.some((m) => m.role === "user");
  const answeredBy = analyzeOut?.answeredBy === "rule-engine" ? "BriefReady rule engine (no AI model)" : modelName || "rule engine";
  type Step = { label: string; detail?: string; state: "idle" | "active" | "done" | "error" };
  const steps: Step[] = !asked
    ? [{ label: "Waiting for a client request", state: "idle" }]
    : [
        { label: isReplyTurn ? "Client reply sent to the rule engine" : `Sent to ${modelName || "the rule engine"}`, state: "done" },
        ...reviewActs.map((a): Step => ({
          label: REVIEW_STAGE_LABEL[a.toolName],
          state: a.status === "complete" ? "done" : a.status === "error" ? "error" : "active",
          detail: stageDetail(a.toolName, parseResult(a)),
        })),
        {
          label: isReplyTurn ? "Rule engine: apply_client_reply" : reviewActs.length ? "Code checks + final brief" : "Rule engine: analyze_client_request",
          state: !analyze ? (isRunning ? "active" : "idle") : analyze.status === "complete" ? "done" : analyze.status === "error" ? "error" : "active",
          detail:
            analyze?.status === "error"
              ? analyze.errorText
              : analyzeOut
                ? `${analyzeOut.totalItems} items · ${analyzeOut.verifiedCount} quotes verified · ${analyzeOut.completeness}% complete${typeof analyzeOut.engineMs === "number" ? ` · ${analyzeOut.engineMs} ms` : ""}`
                : undefined,
        },
        {
          label: "Files created",
          state: fileErr ? "error" : filesDone >= 3 ? "done" : fileCalls.length > 0 || (analyzeOut && isRunning) ? "active" : "idle",
          detail: fileErr ? fileErr.errorText : `${filesDone} of 3`,
        },
        {
          label: "Answer",
          state: isRunning ? (analyzeOut ? "active" : "idle") : analyzeOut || filesDone ? "done" : "idle",
          detail: !isRunning && (analyzeOut || filesDone) ? `by ${answeredBy}` : undefined,
        },
      ];
  const lastEngineMs = typeof analyzeOut?.engineMs === "number" ? (analyzeOut.engineMs as number) : null;

  return (
    <aside className="studio-right-rail" aria-label="Progress, files, and studio tools">
      <div className="studio-right-rail__top">
        <span className="studio-right-rail__eyebrow">Workspace</span>
        <button
          type="button"
          className="studio-icon-btn"
          onClick={() => setCollapsed(true)}
          aria-label="Close workspace card"
        >
          <X size={16} />
        </button>
      </div>

      <section className="studio-right-section">
        <h4>Progress</h4>
        <ul className="studio-progress-list">
          {steps.map((st) => (
            <li key={st.label} className={`is-${st.state}`}>
              {st.state === "active" ? (
                <Loader2 size={15} className="spin" />
              ) : st.state === "error" ? (
                <XCircle size={15} />
              ) : st.state === "done" ? (
                <CheckCircle2 size={15} />
              ) : (
                <Circle size={15} />
              )}
              <span>
                {st.label}
                {st.detail && <small className="studio-step-detail">{st.detail}</small>}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {review && (
        <section className="studio-right-section">
          <h4>AI review</h4>
          {review.status === "done" ? (
            <>
              <p className="studio-review-line">
                {review.model}: {review.suggested} suggested · {review.accepted.length} kept · {review.blocked.length} blocked
              </p>
              {review.blocked.length > 0 && (
                <ul className="studio-blocked-list">
                  {review.blocked.slice(0, 4).map((b, i) => (
                    <li key={i}>
                      <strong>{b.quote ? `“${b.quote}”` : b.stage}</strong> {b.reason}
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="studio-review-line">{review.why}</p>
          )}
        </section>
      )}

      <section className="studio-right-section">
        <h4>Client reply</h4>
        {versions && versions.length > 1 && (
          <p className="studio-review-line">{versions.map((v) => `v${v.version} ${v.completeness}%`).join(" → ")}</p>
        )}
        <ClientReplyBox enabled={hasAnalysis} />
      </section>

      <section className="studio-right-section">
        <h4>Files</h4>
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
            Send a client request or choose a starter to generate your brief, roadmap, and client report.
          </p>
        )}

        {analysisPayload && (() => {
          const derived = buildDerivedExports(analysisPayload);
          return (
            <div className="studio-quick-exports">
              <button
                type="button"
                onClick={() => triggerDownload("project-brief.md", derived.briefMarkdown, "markdown")}
              >
                <Download size={13} />
                <span>project-brief.md</span>
              </button>
              <button
                type="button"
                onClick={() => triggerDownload("delivery-roadmap.md", derived.roadmapMarkdown, "markdown")}
              >
                <Download size={13} />
                <span>delivery-roadmap.md</span>
              </button>
              <button
                type="button"
                onClick={() => triggerDownload("clarifying-questions.md", derived.questionsMarkdown, "markdown")}
              >
                <Download size={13} />
                <span>clarifying-questions.md</span>
              </button>
              <button
                type="button"
                onClick={() => triggerDownload("client-report.html", derived.reportHtml, "html")}
              >
                <Download size={13} />
                <span>client-report.html</span>
              </button>
            </div>
          );
        })()}
      </section>

      <section className="studio-right-section">
        <h4>Skills &amp; apps</h4>
        <ul className="studio-skills-list">
          <li>
            <Cpu size={15} />
            <span>BriefReady rule engine{lastEngineMs !== null ? ` · last run ${lastEngineMs} ms` : ""}</span>
          </li>
          <li>
            <ShieldCheck size={15} />
            <span>Verbatim Quote Verifier</span>
          </li>
          <li>
            <FileCode2 size={15} />
            <span>
              {backend === "openui-gateway"
                ? "OpenUI Gateway"
                : backend === "openrouter"
                  ? "OpenRouter"
                  : "No AI model (rule engine only)"}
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
  catalog,
  starterIdx,
}: {
  catalog: ModelCatalog;
  starterIdx: number | null;
}) {
  const backend = catalog.backend;
  const { setPreference, mode } = useThemeModePreference();
  const [storedModel, setSelectedModel] = usePersistedModel(catalog.defaultModel || "");
  // A model saved earlier that this server no longer offers falls back to the server default.
  const selectedInfo =
    catalog.models.find((m) => m.id === storedModel) || catalog.models.find((m) => m.id === catalog.defaultModel) || null;
  const selectedModel = selectedInfo?.id ?? "";
  const modelOptions = useMemo(() => toModelOptions(catalog.models), [catalog.models]);
  const switcher =
    modelOptions.length > 0 ? (
      <ModelSwitcher models={modelOptions} value={selectedModel} onValueChange={setSelectedModel} />
    ) : null;

  const effectiveMode = mode || "dark";

  const llm = useMemo(
    () =>
      fetchLLM({
        url: "/api/chat",
        streamAdapter: vercelAIAdapter(),
        messageFormat: vercelAIMessageFormat,
        body: selectedModel ? { model: selectedModel } : {},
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

  return (
    <ThemeProvider mode={effectiveMode}>
      <div className="brief-studio-shell" data-studio-theme={effectiveMode}>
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
          <StarterAutoSend starterIdx={starterIdx} />

          <AgentInterface.SidebarHeader
            agentName={
              <div className="studio-brand-head">
                <span className="studio-brand-mark">B</span>
                <span className="studio-brand-name">BriefReady</span>
              </div>
            }
          />

          <AgentInterface.SidebarFooter>
            <div className="studio-sidebar-foot">
              <Link className="studio-back-link" href="/">
                <ArrowLeft size={14} />
                <span>Product showcase</span>
              </Link>
              <div className="studio-account-pill">
                <span className="studio-account-avatar">{backend === "openui-gateway" ? "C" : "B"}</span>
                <div>
                  <strong>{backend === "openui-gateway" ? "Chats synced to OpenUI Cloud" : "Chats saved in this browser"}</strong>
                  <span>{backend === "openui-gateway" ? "Shared demo workspace" : "No account needed"}</span>
                </div>
              </div>
              <AgentInterface.ThemeModeToggle mode={effectiveMode} onModeChange={setPreference} />
            </div>
          </AgentInterface.SidebarFooter>

          <AgentInterface.MobileHeader
            agentName="BriefReady"
            logo={switcher ?? undefined}
          />

          <AgentInterface.ThreadHeader
            showChatTitle={false}
            start={
              <div className="studio-header-left">
                {switcher}
                <FileUploadAction />
              </div>
            }
            end={<ModelInfoChip catalog={catalog} model={selectedInfo} />}
          />

          <AgentInterface.Welcome
            title="BriefReady Studio"
            description="Paste any client message, WhatsApp export, or Hinglish brief. Every quote is verified at exact character offsets."
            starterVariant="card"
            glowAnimation
          />

          <AgentInterface.Workspace>
            <StudioRightWorkspace backend={backend} modelName={selectedInfo?.name ?? null} />
          </AgentInterface.Workspace>
        </AgentInterface>
      </div>
    </ThemeProvider>
  );
}

export default function BriefStudio() {
  const [catalog, setCatalog] = useState<ModelCatalog | null>(null);
  const searchParams = useSearchParams();
  const starterParam = searchParams.get("starter");
  const starterIdx = starterParam !== null && !Number.isNaN(Number(starterParam)) ? Number(starterParam) : null;

  useEffect(() => {
    try {
      if (window.localStorage.getItem("openui-agent-sidebar-open") === null) {
        window.localStorage.setItem("openui-agent-sidebar-open", "true");
      }
    } catch {}
    const noModels = (backend: ModelCatalog["backend"]): ModelCatalog => ({ backend, defaultModel: null, source: "not-applicable", fetchedAt: null, models: [] });
    fetch("/api/models")
      .then((r) => (r.ok ? (r.json() as Promise<ModelCatalog>) : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setCatalog)
      .catch(() =>
        fetch("/api/frontend-token")
          .then((r) => (r.ok ? r.json() : { backend: "none" }))
          .then((j: { backend?: ModelCatalog["backend"] }) => setCatalog(noModels(j.backend || "none")))
          .catch(() => setCatalog(noModels("none"))),
      );
  }, []);

  if (!catalog) {
    return (
      <div className="studio-loading-screen">
        <span>Loading BriefReady Studio…</span>
      </div>
    );
  }

  return <StudioInner catalog={catalog} starterIdx={starterIdx} />;
}
