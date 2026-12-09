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
import { DEFAULT_GATEWAY_MODEL, DEFAULT_OPENROUTER_MODEL, MODEL_OPTIONS } from "@/lib/models";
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
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

type BackendMode = "loading" | "openui-gateway" | "openrouter" | "none";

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

function StudioRightWorkspace({ backend }: { backend: BackendMode }) {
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

  const hasResult = latestEntries.length > 0 || analysisPayload !== null || messages.length > 0;
  const steps = [
    { label: "Parsing client lines & speakers", done: hasResult && !isRunning, active: isRunning },
    { label: "Verifying verbatim quotes & offsets", done: latestEntries.length > 0 || analysisPayload !== null, active: isRunning },
    { label: "Checking 12 scope decision slots", done: latestEntries.length > 0 || analysisPayload !== null, active: false },
    { label: "Generating brief, roadmap & exports", done: latestEntries.length > 0 || analysisPayload !== null, active: false },
  ];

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
            <span>BriefReady Rule Engine (17 ms)</span>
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
}: {
  backend: BackendMode;
  starterIdx: number | null;
}) {
  const { setPreference, mode } = useThemeModePreference();
  const [selectedModel, setSelectedModel] = usePersistedModel(
    backend === "openui-gateway" ? DEFAULT_GATEWAY_MODEL : DEFAULT_OPENROUTER_MODEL,
  );

  const effectiveMode = mode || "dark";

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
                <span className="studio-account-avatar">L</span>
                <div>
                  <strong>Local workspace</strong>
                  <span>Login coming soon</span>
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
          />

          <AgentInterface.Welcome
            title="BriefReady Studio"
            description="Paste any client message, WhatsApp export, or Hinglish brief. Every quote is verified at exact character offsets."
            starterVariant="card"
            glowAnimation
          />

          <AgentInterface.Workspace>
            <StudioRightWorkspace backend={backend} />
          </AgentInterface.Workspace>
        </AgentInterface>
      </div>
    </ThemeProvider>
  );
}

export default function BriefStudio() {
  const [backend, setBackend] = useState<BackendMode>("loading");
  const searchParams = useSearchParams();
  const starterParam = searchParams.get("starter");
  const starterIdx = starterParam !== null && !Number.isNaN(Number(starterParam)) ? Number(starterParam) : null;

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

  return <StudioInner backend={backend} starterIdx={starterIdx} />;
}
