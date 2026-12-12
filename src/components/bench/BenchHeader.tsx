"use client";

import { ArrowRight, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore } from "react";

const THEME_KEY = "briefready-paper-theme";
const THEME_EVENT = "briefready-paper-theme-change";
const LINKS = [
  { href: "#xray-demo", label: "X-Ray Demo" },
  { href: "#hallucination-diff", label: "Hallucination Diff" },
  { href: "#slot-simulator", label: "12-Slot Simulator" },
];

function subscribe(cb: () => void) {
  window.addEventListener(THEME_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(THEME_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function getSnapshot(): "light" | "dark" {
  try {
    return window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function BenchHeader() {
  const mode = useSyncExternalStore(subscribe, getSnapshot, () => "light");
  const ctaRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    document.documentElement.dataset.mode = mode;
  }, [mode]);

  const toggle = () => {
    const next = mode === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {}
    document.documentElement.dataset.mode = next;
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  const onMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
    const el = ctaRef.current;
    if (!el || window.matchMedia("(pointer: coarse)").matches) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left - r.width / 2) / r.width;
    const y = (e.clientY - r.top - r.height / 2) / r.height;
    el.style.setProperty("--mx", `${(x * 4).toFixed(2)}px`);
    el.style.setProperty("--my", `${(y * 3).toFixed(2)}px`);
  };

  const onLeave = () => {
    ctaRef.current?.style.setProperty("--mx", "0px");
    ctaRef.current?.style.setProperty("--my", "0px");
  };

  return (
    <div className="bench-bar-wrap">
      <div className="bench-bar">
        <Link className="bench-brand" href="/" aria-label="BriefReady home">
          <span className="bench-brand__mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
              <path d="m9 15 2 2 4-4" />
            </svg>
          </span>
          <span className="bench-brand__word">BriefReady</span>
          <span className="bench-status">
            <i aria-hidden="true" />
            Engine: Local · 0ms
          </span>
        </Link>

        <nav className="bench-links" aria-label="Page sections">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="bench-bar__actions">
          <button
            type="button"
            className="bench-theme"
            onClick={toggle}
            aria-label={`Switch to ${mode === "light" ? "Ink" : "Paper"} theme`}
            aria-pressed={mode === "dark"}
          >
            {mode === "light" ? <Moon size={14} aria-hidden="true" /> : <Sun size={14} aria-hidden="true" />}
            <span>{mode === "light" ? "Ink" : "Paper"}</span>
          </button>
          <Link ref={ctaRef} className="bench-cta bench-cta--sm" href="/studio" onPointerMove={onMove} onPointerLeave={onLeave}>
            <span className="bench-cta__inner">
              Open Studio
              <ArrowRight size={15} aria-hidden="true" />
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
