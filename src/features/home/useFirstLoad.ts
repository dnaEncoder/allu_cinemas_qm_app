import { useEffect, useState } from "react";
import { fakeFetch } from "@/lib/fakeFetch";

const loaded = new Set<string>();

/**
 * Simulated fetch that only "loads" the first time a section mounts in this app session,
 * so switching tabs back to Home never flashes skeletons again.
 */
export function useFirstLoad(key: string, ms?: number): boolean {
  const [loading, setLoading] = useState(() => !loaded.has(key));
  useEffect(() => {
    if (!loading) return;
    let alive = true;
    void fakeFetch(ms).then(() => {
      loaded.add(key);
      if (alive) setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [key, ms, loading]);
  return loading;
}
