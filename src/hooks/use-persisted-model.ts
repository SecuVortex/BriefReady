"use client";

import { DEFAULT_GATEWAY_MODEL } from "@/lib/models";
import { useCallback, useSyncExternalStore } from "react";

const STORAGE_KEY = "briefready-selected-model-v2";
const MODEL_EVENT = "briefready-model-change";

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(MODEL_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(MODEL_EVENT, onStoreChange);
  };
}

export function usePersistedModel(initial = DEFAULT_GATEWAY_MODEL) {
  const model = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return window.localStorage.getItem(STORAGE_KEY) || initial;
      } catch {
        return initial;
      }
    },
    () => initial,
  );

  const update = useCallback((next: string) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      window.dispatchEvent(new Event(MODEL_EVENT));
    } catch {}
  }, []);

  return [model, update] as const;
}
