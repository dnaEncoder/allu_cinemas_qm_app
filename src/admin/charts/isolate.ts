import { useCallback, useState } from "react";

/** Isolate/restore state for a legend. */
export function useIsolate() {
  const [isolated, setIsolated] = useState<string | null>(null);
  const toggle = useCallback((key: string) => setIsolated((cur) => (cur === key ? null : key)), []);
  const visible = useCallback((key: string) => isolated == null || isolated === key, [isolated]);
  return { isolated, toggle, visible, reset: () => setIsolated(null) };
}
