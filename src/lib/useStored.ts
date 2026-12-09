"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

const EVENT = "clinicaai-store-change";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENT, callback);
  };
}

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

// True only once the page is running in the browser, so saved data is not flashed as "empty".
export function useMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}

// Keeps a value in the browser's localStorage. Pass a constant (not a new object each time) as the fallback.
export function useStored<T>(key: string, fallback: T) {
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(key),
    () => null
  );

  const value = useMemo<T>(() => {
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }, [raw, fallback]);

  // Returns true if the value was saved, false if the browser refused (storage full or blocked).
  const setValue = useCallback(
    (next: T | ((prev: T) => T)): boolean => {
      try {
        const currentRaw = window.localStorage.getItem(key);
        let current = fallback;
        if (currentRaw !== null) {
          try {
            current = JSON.parse(currentRaw) as T;
          } catch {
            current = fallback;
          }
        }
        const resolved = typeof next === "function" ? (next as (prev: T) => T)(current) : next;
        window.localStorage.setItem(key, JSON.stringify(resolved));
        window.dispatchEvent(new Event(EVENT));
        return true;
      } catch {
        return false;
      }
    },
    [key, fallback]
  );

  return { value, setValue };
}