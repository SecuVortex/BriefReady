"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

const THEME_KEY = "briefready-site-theme";
const THEME_EVENT = "briefready-theme-change";

function subscribe(cb: () => void) {
  window.addEventListener(THEME_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(THEME_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function getSnapshot(): "dark" | "light" {
  try {
    return window.localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function ThemeToggle() {
  const mode = useSyncExternalStore(subscribe, getSnapshot, () => "dark");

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

  return (
    <button
      type="button"
      className="btn btn--quiet btn--nav theme-toggle-btn"
      onClick={toggle}
      aria-label={`Switch to ${mode === "dark" ? "light paper" : "dark obsidian"} theme`}
      aria-pressed={mode === "light"}
    >
      {mode === "dark" ? <Sun size={14} aria-hidden="true" /> : <Moon size={14} aria-hidden="true" />}
      <span>{mode === "dark" ? "Paper" : "Obsidian"}</span>
    </button>
  );
}
