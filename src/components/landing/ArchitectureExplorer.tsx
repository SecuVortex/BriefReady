"use client";

import { CheckCircle2, ShieldCheck } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { PIPELINE_STAGES } from "./workbench-presets";

export function ArchitectureExplorer() {
  const [activeIdx, setActiveIdx] = useState(0);
  const current = PIPELINE_STAGES[activeIdx] || PIPELINE_STAGES[0];

  const onTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((idx + 1) % PIPELINE_STAGES.length);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((idx - 1 + PIPELINE_STAGES.length) % PIPELINE_STAGES.length);
    }
  };

  return (
    <div className="arch-explorer">
      <div className="arch-steps" role="tablist" aria-label="BriefReady pipeline stages">
        {PIPELINE_STAGES.map((stage, idx) => {
          const active = idx === activeIdx;
          return (
            <button
              key={stage.id}
              type="button"
              role="tab"
              id={`arch-tab-${stage.id}`}
              aria-selected={active}
              aria-controls={`arch-panel-${stage.id}`}
              tabIndex={active ? 0 : -1}
              className={`arch-step${active ? " is-active" : ""}`}
              onClick={() => setActiveIdx(idx)}
              onKeyDown={(e) => onTabKeyDown(e, idx)}
            >
              <span className="arch-step__num">{stage.step}</span>
              <span className="arch-step__body">
                <strong>{stage.title}</strong>
                <small>{stage.latency}</small>
              </span>
            </button>
          );
        })}
      </div>

      <article
        role="tabpanel"
        id={`arch-panel-${current.id}`}
        aria-labelledby={`arch-tab-${current.id}`}
        className="arch-detail"
      >
        <div className="arch-detail__head">
          <div>
            <span className="arch-detail__eyebrow">Stage {current.step} · {current.latency}</span>
            <h3>{current.title}</h3>
          </div>
          <span className="arch-contract-badge">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>{current.contract}</span>
          </span>
        </div>

        <p className="arch-detail__lead">{current.summary}</p>

        <ul className="arch-detail__list">
          {current.details.map((line, i) => (
            <li key={i}>
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </article>
    </div>
  );
}
