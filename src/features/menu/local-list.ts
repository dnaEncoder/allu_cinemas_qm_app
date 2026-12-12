/* Tiny localStorage-backed lists (recent searches, "notify me" requests) with a React hook. */
import { useSyncExternalStore } from "react";

export interface LocalList<T> {
  read: () => T[];
  write: (next: T[]) => void;
  useList: () => T[];
}

export function createLocalList<T>(key: string, max: number): LocalList<T> {
  const listeners = new Set<() => void>();
  let cache: T[] | null = null;

  const read = (): T[] => {
    if (cache) return cache;
    try {
      const raw = localStorage.getItem(key);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      cache = Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      cache = [];
    }
    return cache;
  };

  const write = (next: T[]) => {
    cache = next.slice(0, max);
    try {
      localStorage.setItem(key, JSON.stringify(cache));
    } catch {
      /* storage full or blocked: keep the in-memory copy */
    }
    listeners.forEach((l) => l());
  };

  // resetEverything wipes the storage keys; drop the in-memory copy too.
  if (typeof window !== "undefined") {
    window.addEventListener("cineflow:reset", () => {
      cache = null;
      listeners.forEach((l) => l());
    });
  }

  const subscribe = (cb: () => void) => {
    listeners.add(cb);
    return () => listeners.delete(cb);
  };

  return {
    read,
    write,
    useList: () => useSyncExternalStore(subscribe, read, read),
  };
}
