"use client";

import { analyzeRequest, buildBlueprintHtmlReport, DEFAULT_AGENCY_BRANDING, type AgencyBranding } from "@/lib/engine-bridge";
import { formatInr, type IndiaPricingEstimate } from "@/lib/india-pricing";
import { downloadZipPack } from "@/lib/zip";
import { defineArtifactRenderer } from "@openuidev/react-ui";
import { Check, Compass, Copy, Download, FileCode2, FileText, Package, Printer } from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";

export interface BriefArtifactPayload {
  id: string;
  title: string;
  filename: string;
  format: "markdown" | "text" | "html" | "json";
  content: string;
  version: number;
}

export interface BlueprintDashboardPayload {
  projectTitle: string;
  mode?: "product_blueprint" | "client_scope" | "qa_guidance";
  category: string;
  directionSummary: string;
  answerToUser?: string;
  readinessPercent: number;
  confirmedCount: number;
  openQuestionsCount: number;
  missingCount: number;
  userFlows: string[];
  systemFlows: string[];
  requiredFiles: Array<{ path: string; purpose: string }>;
  rememberChecklist: string[];
  missingDecisions: string[];
  clarifyingQuestions: Array<{ question: string; whyItMatters: string; suggestedOptions?: string[] }>;
  roadmap: Array<{ phase: string; title: string; status: string; goal?: string; gate?: string; points: string[] }>;
  pricingEstimate?: IndiaPricingEstimate;
  briefMarkdown?: string;
  architectureMarkdown?: string;
  roadmapMarkdown?: string;
  questionsMarkdown?: string;
  codingStarterMarkdown?: string;
  reportHtml?: string;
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
  userFlows?: string[];
  systemFlows?: string[];
  requiredFiles?: Array<{ path: string; purpose: string }>;
  rememberChecklist?: string[];
  questionsEnglish: string;
  questionsHinglish?: string;
  briefMarkdown?: string;
  architectureMarkdown?: string;
  roadmapMarkdown?: string;
  questionsMarkdown?: string;
  codingStarterMarkdown?: string;
  pricingEstimate?: IndiaPricingEstimate;
  reportHtml?: string;
}

export interface UnifiedExportsPack {
  title: string;
  briefMarkdown: string;
  architectureMarkdown: string;
  roadmapMarkdown: string;
  questionsMarkdown: string;
  codingStarterMarkdown: string;
  reportHtml: string;
  analysisJson: string;
}

export function buildExportsFromAnyTool(
  analysisPayload: AnalysisToolPayload | null,
  blueprintPayload: BlueprintDashboardPayload | null,
  branding: AgencyBranding = DEFAULT_AGENCY_BRANDING,
): UnifiedExportsPack | null {
  if (blueprintPayload) {
    const briefMarkdown = blueprintPayload.briefMarkdown || `# ${blueprintPayload.projectTitle}\n\n${blueprintPayload.directionSummary}`;
    const architectureMarkdown =
      blueprintPayload.architectureMarkdown ||
      `# Architecture & Flows — ${blueprintPayload.projectTitle}\n\n${blueprintPayload.userFlows.join("\n")}`;
    const roadmapMarkdown =
      blueprintPayload.roadmapMarkdown ||
      blueprintPayload.roadmap.map((p) => `## ${p.phase} — ${p.title}\n${p.points.map((x) => `- ${x}`).join("\n")}`).join("\n\n");
    const questionsMarkdown =
      blueprintPayload.questionsMarkdown ||
      blueprintPayload.clarifyingQuestions.map((q, i) => `${i + 1}. ${q.question}\n   - ${q.whyItMatters}`).join("\n\n");
    const codingStarterMarkdown =
      blueprintPayload.codingStarterMarkdown || `# Implementation Prompt — ${blueprintPayload.projectTitle}\n\n${blueprintPayload.directionSummary}`;
    const reportHtml =
      blueprintPayload.reportHtml ||
      (blueprintPayload.pricingEstimate
        ? buildBlueprintHtmlReport(blueprintPayload as Parameters<typeof buildBlueprintHtmlReport>[0], blueprintPayload.pricingEstimate, branding)
        : `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${blueprintPayload.projectTitle}</title></head><body><h1>${blueprintPayload.projectTitle}</h1><pre>${briefMarkdown}</pre></body></html>`);

    return {
      title: blueprintPayload.projectTitle,
      briefMarkdown,
      architectureMarkdown,
      roadmapMarkdown,
      questionsMarkdown,
      codingStarterMarkdown,
      reportHtml,
      analysisJson: JSON.stringify(blueprintPayload, null, 2),
    };
  }
  if (analysisPayload) {
    const derived = buildDerivedExports(analysisPayload);
    return {
      title: `${analysisPayload.jobType} scope`,
      briefMarkdown: derived.briefMarkdown,
      architectureMarkdown: derived.architectureMarkdown,
      roadmapMarkdown: derived.roadmapMarkdown,
      questionsMarkdown: derived.questionsMarkdown,
      codingStarterMarkdown: derived.codingStarterMarkdown,
      reportHtml: derived.reportHtml,
      analysisJson: derived.analysisJson,
    };
  }
  return null;
}

export function printHtmlReport(html: string) {
  const win = window.open("", "_blank", "noopener,noreferrer,width=960,height=780");
  if (!win) {
    triggerDownload("client-report-print.html", html, "html");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  setTimeout(() => {
    try {
      win.focus();
      win.print();
    } catch {}
  }, 250);
}

export function downloadFullZipPack(pack: UnifiedExportsPack) {
  const slug =
    pack.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "briefready-project";
  downloadZipPack(`${slug}-briefready-pack.zip`, [
    { name: "project-brief.md", content: pack.briefMarkdown },
    { name: "architecture-and-flows.md", content: pack.architectureMarkdown },
    { name: "delivery-roadmap.md", content: pack.roadmapMarkdown },
    { name: "clarifying-questions.md", content: pack.questionsMarkdown },
    { name: "coding-starter-prompt.md", content: pack.codingStarterMarkdown },
    { name: "client-report.html", content: pack.reportHtml },
    { name: "brief-spec.json", content: pack.analysisJson },
  ]);
}

export function buildDerivedExports(data: AnalysisToolPayload) {
  if (data.sourceText) {
    const full = analyzeRequest(data.sourceText, { messageDate: data.messageDate || undefined });
    return {
      briefMarkdown: full.briefMarkdown,
      architectureMarkdown: full.architectureMarkdown,
      roadmapMarkdown: full.roadmapMarkdown,
      questionsMarkdown: full.questionsMarkdown,
      codingStarterMarkdown: full.codingStarterMarkdown,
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

  const architectureMarkdown =
    data.architectureMarkdown ||
    [
      `# Direction, Flows & Files (${data.jobType})`,
      "",
      ...(data.userFlows?.length ? ["## User Flows", ...data.userFlows.map((f) => `- ${f}`), ""] : []),
      ...(data.requiredFiles?.length
        ? ["## Required Files", ...data.requiredFiles.map((f) => `- \`${f.path}\` — ${f.purpose}`), ""]
        : []),
      ...(data.rememberChecklist?.length ? ["## Remember While Building", ...data.rememberChecklist.map((r) => `- [ ] ${r}`), ""] : []),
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

  const codingStarterMarkdown =
    data.codingStarterMarkdown ||
    `# AI Engineering Starter Spec (${data.jobType})\n\n${briefMarkdown}`;

  const analysisJson = JSON.stringify(data, null, 2);
  const reportHtml = data.reportHtml || `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>BriefReady Report</title></head><body><h1>BriefReady Report</h1><pre>${esc(briefMarkdown)}</pre><pre>${esc(architectureMarkdown)}</pre><pre>${esc(data.questionsEnglish)}</pre></body></html>`;

  return {
    briefMarkdown,
    architectureMarkdown,
    roadmapMarkdown,
    questionsMarkdown,
    codingStarterMarkdown,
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

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim().startsWith("```")) i++;
      blocks.push(
        <pre key={blocks.length} className="studio-doc-preview__code">
          {codeLines.join("\n")}
        </pre>,
      );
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
    if (/^[-*]\s+/.test(trimmed)) {
      const items: Array<{ checked: boolean | null; text: string }> = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        const rawItem = lines[i].trim().replace(/^[-*]\s+/, "");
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

    // Ordered list block
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={blocks.length} className="studio-md-olist">
          {items.map((it, idx) => (
            <li key={idx}>{renderInlineMarkdown(it)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph
    const paraLines: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(?:#|>|\||```|---+|[-*]\s+|\d+\.\s+)/.test(lines[i].trim())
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

function BlueprintDashboardView({ data }: { data: BlueprintDashboardPayload }) {
  const [tab, setTab] = useState<"flows" | "pricing" | "files" | "remember" | "questions" | "starter">("flows");
  const pack = buildExportsFromAnyTool(null, data);

  const fullMarkdown = data.briefMarkdown || [
    `# ${data.projectTitle} (${data.category})`,
    "",
    `> **Direction:** ${data.directionSummary}`,
    "",
    `- **Readiness:** ${data.readinessPercent}% | **Core Items:** ${data.confirmedCount} | **Missing Decisions:** ${data.missingCount} | **Open Questions:** ${data.openQuestionsCount}`,
    "",
    "## User Flows",
    ...data.userFlows.map((f) => `- ${f}`),
    "",
    "## System & Data Flows",
    ...data.systemFlows.map((s) => `- ${s}`),
    "",
    "## Files You Will Need",
    "| File / Module | Purpose |",
    "|---|---|",
    ...data.requiredFiles.map((rf) => `| \`${rf.path}\` | ${rf.purpose} |`),
    "",
    "## Things to Remember While Building",
    ...data.rememberChecklist.map((r) => `- [ ] ${r}`),
    "",
    "## What Is Still Missing",
    ...(data.missingDecisions.length ? data.missingDecisions.map((m) => `- ${m}`) : ["- Nothing missing"]),
    "",
    "## Phased Roadmap",
    ...data.roadmap.flatMap((p) => [`### ${p.phase} — ${p.title}`, ...(p.points || []).map((pt) => `- ${pt}`), ""]),
  ].join("\n");

  return (
    <div className="studio-doc-preview">
      <div className="studio-doc-preview__bar">
        <div>
          <h3>{data.projectTitle}</h3>
          <span>
            {data.category} — {data.readinessPercent}% defined, {data.requiredFiles.length} files
            {data.pricingEstimate ? `, Est. ${formatInr(data.pricingEstimate.recommendedInr)}` : ""}
          </span>
        </div>
        <div className="studio-doc-preview__actions">
          {pack && (
            <>
              <button type="button" className="studio-pill-btn" onClick={() => printHtmlReport(pack.reportHtml)}>
                <Printer size={14} />
                <span>PDF</span>
              </button>
              <button
                type="button"
                className="studio-pill-btn studio-pill-btn--primary"
                onClick={() => downloadFullZipPack(pack)}
              >
                <Package size={14} />
                <span>ZIP Pack</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="studio-doc-tabs">
        {(
          [
            ["flows", "Direction & Flows"],
            ["pricing", "INR Pricing"],
            ["files", "Files & Roadmap"],
            ["remember", "Remember & Missing"],
            ["questions", "Questions"],
            ["starter", "Coding Prompt"],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" className={tab === k ? "is-active" : undefined} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      <div className="studio-md-body">
        {tab === "flows" && (
          <>
            <blockquote className="studio-md-quote">
              <p>{data.directionSummary}</p>
            </blockquote>
            {data.answerToUser && (
              <>
                <h2>Guidance &amp; Answers</h2>
                <p>{data.answerToUser}</p>
              </>
            )}
            <h2>End-to-End User Flows</h2>
            <ol className="studio-md-olist">
              {data.userFlows.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ol>
            <h2>System &amp; Technical Flows</h2>
            <ol className="studio-md-olist">
              {data.systemFlows.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </>
        )}

        {tab === "pricing" && (
          <>
            {data.pricingEstimate ? (
              <>
                <h2>Indian Effort &amp; Pricing Estimator ({data.pricingEstimate.currency})</h2>
                <div className="studio-doc-table-wrap">
                  <table className="studio-doc-table">
                    <tbody>
                      <tr>
                        <th>Scope Tier</th>
                        <td>{data.pricingEstimate.tierLabel}</td>
                      </tr>
                      <tr>
                        <th>Estimated Effort</th>
                        <td>~{data.pricingEstimate.estimatedHours} hrs ({data.pricingEstimate.estimatedWeeks})</td>
                      </tr>
                      <tr>
                        <th>Phase 1 Budget Band</th>
                        <td>
                          <strong>{formatInr(data.pricingEstimate.recommendedInr)}</strong> ({formatInr(data.pricingEstimate.minInr)} – {formatInr(data.pricingEstimate.maxInr)} / ~${data.pricingEstimate.usdApprox} USD)
                        </td>
                      </tr>
                      <tr>
                        <th>GST ({data.pricingEstimate.gstPercent}%)</th>
                        <td>{formatInr(data.pricingEstimate.gstAmountInr)} (Total incl. GST: <strong>{formatInr(data.pricingEstimate.totalWithGstInr)}</strong>)</td>
                      </tr>
                      <tr>
                        <th>Payment Gateways</th>
                        <td>{data.pricingEstimate.paymentRailsNote}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <h2>Milestone Schedule</h2>
                <div className="studio-doc-table-wrap">
                  <table className="studio-doc-table">
                    <thead>
                      <tr>
                        <th>Milestone</th>
                        <th>Share</th>
                        <th>Amount</th>
                        <th>Trigger</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.pricingEstimate.milestones.map((m, i) => (
                        <tr key={i}>
                          <td>{m.stage}</td>
                          <td>{m.percent}%</td>
                          <td>{formatInr(m.amountInr)}</td>
                          <td>{m.trigger}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <MarkdownDocumentView content={fullMarkdown} />
            )}
          </>
        )}

        {tab === "starter" && (
          <MarkdownDocumentView content={data.codingStarterMarkdown || fullMarkdown} />
        )}

        {tab === "files" && (
          <>
            <h2>Files &amp; Modules You Will Need</h2>
            <div className="studio-doc-table-wrap">
              <table className="studio-doc-table">
                <thead>
                  <tr>
                    <th>File / Module Path</th>
                    <th>Responsibility</th>
                  </tr>
                </thead>
                <tbody>
                  {data.requiredFiles.map((f, i) => (
                    <tr key={i}>
                      <td>
                        <code>{f.path}</code>
                      </td>
                      <td>{f.purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h2>Phased Build Roadmap</h2>
            {data.roadmap.map((p, i) => (
              <div key={i}>
                <h3>
                  {p.phase} — {p.title}
                </h3>
                <ul className="studio-md-list">
                  {p.points.map((pt, j) => (
                    <li key={j} className="is-task">
                      <span className="studio-md-check" aria-hidden="true" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </>
        )}

        {tab === "remember" && (
          <>
            <h2>Things to Remember While Building</h2>
            <ul className="studio-md-list">
              {data.rememberChecklist.map((r, i) => (
                <li key={i} className="is-task">
                  <span className="studio-md-check" aria-hidden="true" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
            <h2>What Is Still Missing</h2>
            {data.missingDecisions.length > 0 ? (
              <ul className="studio-md-list">
                {data.missingDecisions.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            ) : (
              <p>All major architectural and scope decisions have been addressed.</p>
            )}
          </>
        )}

        {tab === "questions" && (
          <>
            <h2>Clarifying Questions (Beginner-Friendly)</h2>
            {data.clarifyingQuestions.map((q, i) => (
              <div key={i} className="studio-question-detail">
                <h3>
                  {i + 1}. {q.question}
                </h3>
                <p>
                  <strong>Why it matters:</strong> {q.whyItMatters}
                </p>
                {q.suggestedOptions && q.suggestedOptions.length > 0 && (
                  <ul className="studio-md-list">
                    {q.suggestedOptions.map((opt, j) => (
                      <li key={j}>{opt}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

function AnalysisReportView({ data }: { data: AnalysisToolPayload }) {
  const [tab, setTab] = useState<"brief" | "architecture" | "roadmap" | "questions" | "evidence">("evidence");
  const derived = buildDerivedExports(data);

  const activeContent =
    tab === "brief"
      ? { name: "project-brief.md", text: derived.briefMarkdown, fmt: "markdown" }
      : tab === "architecture"
        ? { name: "architecture-and-flows.md", text: derived.architectureMarkdown, fmt: "markdown" }
        : tab === "roadmap"
          ? { name: "delivery-roadmap.md", text: derived.roadmapMarkdown, fmt: "markdown" }
          : { name: "clarifying-questions.md", text: derived.questionsMarkdown, fmt: "markdown" };

  return (
    <div className="studio-doc-preview">
      <div className="studio-doc-preview__bar">
        <div>
          <h3>BriefReady Verification &amp; Blueprint Report</h3>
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
            ["architecture", "Flows & Files"],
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
    type: "brief_blueprint",
    label: "Product Blueprint Dashboard",
    icon: <Compass size={16} />,
    toolName: ["publish_project_dashboard"],
    parser: ({ response }, { isStreaming }) => {
      if (isStreaming || !response || typeof response !== "object") return null;
      const d = response as BlueprintDashboardPayload;
      if (!d.projectTitle || !Array.isArray(d.userFlows)) return null;
      return {
        props: d,
        meta: {
          id: `blueprint-${d.projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32)}`,
          version: 1,
          heading: `Blueprint (${d.readinessPercent}%)`,
        },
      };
    },
    preview: (data, { open }) => (
      <button type="button" className="studio-inline-artifact" onClick={open}>
        <Compass size={16} />
        <div>
          <strong>{data.projectTitle}</strong>
          <span>
            {data.readinessPercent}% defined — {data.requiredFiles.length} files, {data.openQuestionsCount} open questions
          </span>
        </div>
      </button>
    ),
    actual: (data) => <BlueprintDashboardView data={data} />,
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
          <strong>BriefReady Verification &amp; Blueprint Report</strong>
          <span>
            {data.completeness}% complete — {data.verifiedCount}/{data.totalItems} verbatim quotes verified
          </span>
        </div>
      </button>
    ),
    actual: (data) => <AnalysisReportView data={data} />,
  }),
];
