/* Stream A shared: in-admin links that carry the global filters (r c s m ch g now seed) and
   optionally patch them, plus page-local params. Tile clicks and deep links use these so a
   click never loses the slice the manager is looking at. */
import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { globalSearchOf, parseGlobal, writeGlobal, type GlobalParams } from "../../../state/filters";

export type LinkBuilder = (path: string, local?: Record<string, string | null | undefined>, global?: Partial<GlobalParams>) => string;

/** Build a link from the current global params (optionally patched) plus page-local params. */
export function buildHref(sp: URLSearchParams, path: string, local?: Record<string, string | null | undefined>, global?: Partial<GlobalParams>): string {
  const base = new URLSearchParams(globalSearchOf(sp).slice(1));
  const out = global ? writeGlobal(base, { ...parseGlobal(base), ...global }) : base;
  if (local) for (const [k, v] of Object.entries(local)) if (v != null && v !== "") out.set(k, v);
  const s = out.toString();
  return s ? `${path}?${s}` : path;
}

export function useAdminHref(): LinkBuilder {
  const [sp] = useSearchParams();
  return useCallback<LinkBuilder>((path, local, global) => buildHref(sp, path, local, global), [sp]);
}

/** "YYYYMMDD-YYYYMMDD" range token for one or two ISO dates. */
export function rangeToken(fromIso: string, toIso: string = fromIso): string {
  return `${fromIso.replaceAll("-", "")}-${toIso.replaceAll("-", "")}`;
}
