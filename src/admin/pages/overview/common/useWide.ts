/* Stream A shared: true when the viewport is at least 90rem (1440px). Panels that carry a wide table
   pair up side by side only from there; below it they take the full row instead of scrolling sideways. */
import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 90rem)";
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const snapshot = () => window.matchMedia(QUERY).matches;

export function useWide(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => true);
}
