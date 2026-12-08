"use client";

import { analyzeRequest } from "@/lib/engine-bridge";
import { defineArtifactRenderer } from "@openuidev/react-ui";
import { Check, Copy, Download, FileCode2, FileText } from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";

export interface BriefArtifactPayload {
  id: string;
  title: string;
  filename: string;
  format: "markdown" | "text" | "html" | "json";
  content: string;
  version: number;
}

export interface AnalysisToolPayload {
  sourceText?: string;
  messageDate?: string | null;
  jobType: string;
  completeness: number;
  verifiedCount: number;
  totalItems: number;
  items: Array<{
    slot: string;
    slotName: string;
    label: string;
    value: string | null;
    statusNote?: string;
    quote: string;
    start: number;
    end: number;
    verified: boolean;
  }>;
  missingSlots: Array<string | { slot: string; slotName: string }>;
  roadmap: Array<{ phase: string; title: string; status: string; goal?: string; gate?: string; points: string[] }>;
  questionsEnglish: string;
  questionsHinglish?: string;
  briefMarkdown?: string;
  roadmapMarkdown?: string;
  questionsMarkdown?: string;
}

export function buildDerivedExports(data: AnalysisToolPayload) {
  if (data.sourceText) {
    const full = analyzeRequest(data.sourceText, { messageDate: data.messageDate || undefined });
    return {
      briefMarkdown: full.briefMarkdown,
      roadmapMarkdown: full.roadmapMarkdown,
      questionsMarkdown: full.questionsMarkdown,
      questionsEnglish: full.questionsEnglish,
      questionsHinglish: full.questionsHinglish,
      analysisJson: full.analysisJson,
      reportHtml: full.reportHtml,
    };
  }
  const esc = (s: string) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);

  const briefMarkdown =
    data.briefMarkdown ||
    [
      `# Project Brief (${data.jobType})`,
      `Completeness: ${data.completeness}% | Quotes verified: ${data.verifiedCount}/${data.totalItems}`,
      "",
      ...data.items.filter((i) => i.label === "confirmed").map((i) => `- **${i.slotName}**: ${i.value || i.quote} (“${i.quote}”)`),
    ].join("\n");

  const roadmapMarkdown =
    data.roadmapMarkdown ||
    [
      `# Delivery Roadmap (${data.jobType})`,
      `Completeness: ${data.completeness}%`,
      "",
      ...data.roadmap.flatMap((p) => [`## ${p.phase} — ${p.title}`, ...p.points.map((pt) => `- ${pt}`), ""]),
    ].join("\n");

  const questionsMarkdown =
    data.questionsMarkdown ||
    `# Clarifying Questions\n\n${data.questionsEnglish}`;

  const analysisJson = JSON.stringify(data, null, 2);
  const reportHtml = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>BriefReady Report</title></head><body><h1>BriefReady Report</h1><pre>${esc(briefMarkdown)}</pre><pre>${esc(data.questionsEnglish)}</pre></body></html>`;

  return {
    briefMarkdown,
    roadmapMarkdown,
    questionsMarkdown,
    questionsEnglish: data.questionsEnglish,
    questionsHinglish: data.questionsHinglish || data.questionsEnglish,
    analysisJson,
    reportHtml,
  };
}

export function triggerDownload(filename: string, content: string, format: string) {
  const mime =
    format === "html"
      ? "text/html;charset=utf-8"
      : format === "json"
        ? "application/json;charset=utf-8"
        : format === "markdown"
          ? "text/markdown;charset=utf-8"
          : "text/plain;charset=utf-8";
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|~~[^~]+~~|\*[^*]+\*|_[^_]+_)/g);
  return tokens.filter(Boolean).map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={idx}>{part.slice(1, -1)}</code>;
    }
    if (part.startsWith("~~") && part.endsWith("~~")) {
      return <del key={idx}>{part.slice(2, -2)}</del>;
    }
    if ((part.startsWith("*") && part.endsWith("*")) || (part.startsWith("_") && part.endsWith("_"))) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replace(/\\\|/g, "|").trim());
}

function MarkdownDocumentView({ content }: { content: string }) {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push(<hr key={blocks.length} />);
      i++;
      continue;
    }

    if (trimmed.startsWith("### ")) {
      blocks.push(<h3 key={blocks.length}>{renderInlineMarkdown(trimmed.slice(4))}</h3>);
      i++;
      continue;
    }
    if (trimmed.startsWith("## ")) {
      blocks.push(<h2 key={blocks.length}>{renderInlineMarkdown(trimmed.slice(3))}</h2>);
      i++;
      continue;
    }
    if (trimmed.startsWith("# ")) {
      blocks.push(<h1 key={blocks.length}>{renderInlineMarkdown(trimmed.slice(2))}</h1>);
      i++;
      continue;
    }

    // Markdown table block
    if (trimmed.startsWith("|") && i + 1 < lines.length && /^\|[\s:|-]+\|?$/.test(lines[i + 1].trim())) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        bodyRows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push(
        <div key={blocks.length} className="studio-doc-table-wrap">
          <table className="studio-doc-table">
            <thead>
              <tr>
                {headers.map((h, idx) => (
                  <th key={idx}>{renderInlineMarkdown(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx}>{renderInlineMarkdown(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Blockquote block
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(
        <blockquote key={blocks.length} className="studio-md-quote">
          {quoteLines.map((q, qIdx) => (
            <p key={qIdx}>{q ? renderInlineMarkdown(q) : <br />}</p>
          ))}
        </blockquote>,
      );
      continue;
    }

    // Bullet / checklist block
    if (/^-\s+/.test(trimmed)) {
      const items: Array<{ checked: boolean | null; text: string }> = [];
      while (i < lines.length && /^-\s+/.test(lines[i].trim())) {
        const rawItem = lines[i].trim().replace(/^-\s+/, "");
        if (/^\[x\]\s+/i.test(rawItem)) {
          items.push({ checked: true, text: rawItem.replace(/^\[x\]\s+/i, "") });
        } else if (/^\[\s\]\s+/.test(rawItem)) {
          items.push({ checked: false, text: rawItem.replace(/^\[\s\]\s+/, "") });
        } else {
          items.push({ checked: null, text: rawItem });
        }
        i++;
      }
      blocks.push(
        <ul key={blocks.length} className="studio-md-list">
          {items.map((it, idx) => (
            <li key={idx} className={it.checked !== null ? "is-task" : undefined}>
              {it.checked !== null && (
                <span className={`studio-md-check${it.checked ? " is-checked" : ""}`} aria-hidden="true">
                  {it.checked ? "✓" : ""}
                </span>
              )}
              <span>{renderInlineMarkdown(it.text)}</span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Paragraph
    const paraLines: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(?:#|>|\||---+|-\s+)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(<p key={blocks.length}>{renderInlineMarkdown(paraLines.join(" "))}</p>);
  }

  return <div className="studio-md-body">{blocks}</div>;
}

function parseBriefArtifact(raw: unknown): BriefArtifactPayload | null {
  try {
    const val = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!val || typeof val !== "object") return null;
    const d = val as Record<string, unknown>;
    if (typeof d.id !== "string" || typeof d.title !== "string" || typeof d.content !== "string") return null;
    return {
      id: d.id,
      title: d.title,
      filename: typeof d.filename === "string" ? d.filename : `${d.id}.txt`,
      format: d.format === "html" || d.format === "json" || d.format === "markdown" ? d.format : "text",
      content: d.content,
      version: typeof d.version === "number" ? d.version : 1,
    };
  } catch {
    return null;
  }
}

function ArtifactDocumentView({ artifact }: { artifact: BriefArtifactPayload }) {
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<"formatted" | "raw">("formatted");

  const handleCopy = () => {
    navigator.clipboard.writeText(artifact.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="studio-doc-preview">
      <div className="studio-doc-preview__bar">
        <div>
          <h3>{artifact.title}</h3>
          <span>{artifact.filename}</span>
        </div>
        <div className="studio-doc-preview__actions">
          {artifact.format === "markdown" && (
            <div className="studio-doc-tabs" role="tablist" aria-label="Document view mode">
              <button
                type="button"
                className={viewMode === "formatted" ? "is-active" : undefined}
                onClick={() => setViewMode("formatted")}
              >
                Formatted
              </button>
              <button
                type="button"
                className={viewMode === "raw" ? "is-active" : undefined}
                onClick={() => setViewMode("raw")}
              >
                Raw .md
              </button>
            </div>
          )}
          <button type="button" className="studio-pill-btn" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <button
            type="button"
            className="studio-pill-btn studio-pill-btn--primary"
            onClick={() => triggerDownload(artifact.filename, artifact.content, artifact.format)}
          >
            <Download size={14} />
            <span>Download</span>
          </button>
        </div>
      </div>

      {artifact.format === "html" ? (
        <iframe
          className="studio-doc-preview__frame"
          sandbox="allow-same-origin"
          srcDoc={artifact.content}
          title={artifact.title}
        />
      ) : artifact.format === "markdown" && viewMode === "formatted" ? (
        <MarkdownDocumentView content={artifact.content} />
      ) : (
        <pre className="studio-doc-preview__code">{artifact.content}</pre>
      )}
    </div>
  );
}

function AnalysisReportView({ data }: { data: AnalysisToolPayload }) {
  const [tab, setTab] = useState<"brief" | "roadmap" | "questions" | "evidence">("evidence");
  const derived = buildDerivedExports(data);

  const activeContent =
    tab === "brief"
      ? { name: "project-brief.md", text: derived.briefMarkdown, fmt: "markdown" }
      : tab === "roadmap"
        ? { name: "delivery-roadmap.md", text: derived.roadmapMarkdown, fmt: "markdown" }
        : { name: "clarifying-questions.md", text: derived.questionsMarkdown, fmt: "markdown" };

  return (
    <div className="studio-doc-preview">
      <div className="studio-doc-preview__bar">
        <div>
          <h3>BriefReady Verification Report</h3>
          <span>
            {data.jobType} — {data.completeness}% complete, {data.verifiedCount}/{data.totalItems} quotes verified
          </span>
        </div>
        <div className="studio-doc-preview__actions">
          <button
            type="button"
            className="studio-pill-btn"
            onClick={() => triggerDownload("brief-analysis.json", derived.analysisJson, "json")}
          >
            <Download size={14} />
            <span>JSON</span>
          </button>
          <button
            type="button"
            className="studio-pill-btn studio-pill-btn--primary"
            onClick={() => triggerDownload("client-report.html", derived.reportHtml, "html")}
          >
            <Download size={14} />
            <span>HTML Report</span>
          </button>
        </div>
      </div>

      <div className="studio-doc-tabs">
        {(
          [
            ["evidence", "Verified Evidence"],
            ["roadmap", "Delivery Roadmap"],
            ["brief", "Verified Brief"],
            ["questions", "Questions"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={tab === k ? "is-active" : undefined}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "evidence" ? (
        <div className="studio-doc-table-wrap">
          <table className="studio-doc-table">
            <thead>
              <tr>
                <th>Decision Slot</th>
                <th>Status</th>
                <th>Specification &amp; Context</th>
                <th>Exact Client Quote (Offset)</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((it, idx) => (
                <tr key={idx}>
                  <td>{it.slotName}</td>
                  <td>
                    <span className={`studio-status-tag studio-status-tag--${it.label}`}>{it.label}</span>
                  </td>
                  <td>
                    <div>{it.value || "Needs clarification"}</div>
                    {it.statusNote && <small className="studio-cell-note">{it.statusNote}</small>}
                  </td>
                  <td>
                    <code>“{it.quote}”</code> <small>@{it.start}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.missingSlots.length > 0 && (
            <div className="studio-missing-box">
              <strong>Missing Decision Slots ({data.missingSlots.length})</strong>
              <p>{data.missingSlots.map((m) => (typeof m === "string" ? m : m.slotName)).join(", ")}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="studio-doc-stack">
          <div className="studio-doc-stack__head">
            <span>{activeContent.name}</span>
            <button
              type="button"
              className="studio-pill-btn"
              onClick={() => triggerDownload(activeContent.name, activeContent.text, activeContent.fmt)}
            >
              <Download size={14} />
              <span>Download {activeContent.name}</span>
            </button>
          </div>
          <MarkdownDocumentView content={activeContent.text} />
        </div>
      )}
    </div>
  );
}

export const briefArtifactRenderers = [
  defineArtifactRenderer({
    type: "brief_file",
    label: "Generated File",
    icon: <FileText size={16} />,
    toolName: ["create_project_artifact"],
    parser: ({ args, response }, { isStreaming }) => {
      const data = parseBriefArtifact(response ?? (isStreaming ? args : null));
      if (!data) return null;
      return {
        props: data,
        meta: isStreaming ? null : { id: data.id, version: data.version, heading: data.filename || data.title },
      };
    },
    preview: (data, { open, isStreaming }) => (
      <button type="button" className="studio-inline-artifact" onClick={open}>
        <FileText size={16} />
        <div>
          <strong>{data.filename}</strong>
          <span>{isStreaming ? "Generating file…" : data.title}</span>
        </div>
      </button>
    ),
    actual: (data) => <ArtifactDocumentView artifact={data} />,
  }),

  defineArtifactRenderer({
    type: "brief_analysis",
    label: "Verification Report",
    icon: <FileCode2 size={16} />,
    toolName: ["analyze_client_request"],
    parser: ({ response }, { isStreaming }) => {
      if (isStreaming || !response || typeof response !== "object") return null;
      const d = response as AnalysisToolPayload;
      if (!Array.isArray(d.items)) return null;
      return {
        props: d,
        meta: {
          id: `analysis-${d.jobType}-${d.totalItems}`,
          version: 1,
          heading: `Verification Report (${d.completeness}%)`,
        },
      };
    },
    preview: (data, { open }) => (
      <button type="button" className="studio-inline-artifact" onClick={open}>
        <FileCode2 size={16} />
        <div>
          <strong>BriefReady Verification Report</strong>
          <span>
            {data.completeness}% complete — {data.verifiedCount}/{data.totalItems} verbatim quotes verified
          </span>
        </div>
      </button>
    ),
    actual: (data) => <AnalysisReportView data={data} />,
  }),
];
