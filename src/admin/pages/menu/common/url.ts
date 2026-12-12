/** Returns `search` (with its leading "?", or "") minus the given page-local keys. */
export function withoutParams(search: string, ...keys: string[]): string {
  const sp = new URLSearchParams(search);
  for (const k of keys) sp.delete(k);
  const s = sp.toString();
  return s ? `?${s}` : "";
}

/** Returns `search` with the given keys set (null deletes). */
export function withParams(search: string, patch: Record<string, string | null>): string {
  const sp = new URLSearchParams(search);
  for (const [k, v] of Object.entries(patch)) {
    if (v == null) sp.delete(k);
    else sp.set(k, v);
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}
