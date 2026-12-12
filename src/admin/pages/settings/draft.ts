/* Settings drafts: per-section working copies with dirty tracking, validation helpers and the save
   that commits one revision with a specific toast and a single Undo. */
import { createContext, useContext, useEffect, useState } from "react";
import type { Settings } from "../../state/settings";
import { SILENT, store, withUndo } from "../menu/common";

/* ---------------- dirty registry (sub-nav dots, leave guard) ---------------- */

export const DirtyContext = createContext<(id: string, n: number) => void>(() => undefined);

/* ---------------- drafts ---------------- */

export type Num = number | null;

export interface Change {
  /** "SPH target" */
  what: string;
  from: string;
  to: string;
}

export interface SectionDraft<T> {
  draft: T;
  saved: T;
  set: (patch: Partial<T> | ((d: T) => T)) => void;
  reset: () => void;
  dirty: boolean;
  attempted: boolean;
  setAttempted: (v: boolean) => void;
}

/** A section's working copy of the saved values. Rebases only when the saved values themselves change
 *  (an Undo, a reset), not on every store revision. */
export function useSectionDraft<T>(sectionId: string, saved: T, changes: (draft: T, saved: T) => Change[]): SectionDraft<T> & { changes: Change[] } {
  const key = JSON.stringify(saved);
  const [st, setSt] = useState({ key, draft: saved, attempted: false });
  if (st.key !== key) setSt({ key, draft: saved, attempted: false });
  const draft = st.key === key ? st.draft : saved;
  const list = changes(draft, saved);
  const dirty = list.length > 0;
  const report = useContext(DirtyContext);
  useEffect(() => report(sectionId, list.length), [report, sectionId, list.length]);
  useEffect(() => () => report(sectionId, 0), [report, sectionId]);
  return {
    draft,
    saved,
    set: (patch) => setSt((s) => ({ ...s, draft: typeof patch === "function" ? patch(s.draft) : { ...s.draft, ...patch } })),
    reset: () => setSt((s) => ({ ...s, draft: saved, attempted: false })),
    dirty,
    attempted: st.attempted,
    setAttempted: (v) => setSt((s) => ({ ...s, attempted: v })),
    changes: list,
  };
}

/** Commit a settings edit as one revision with a specific toast and a single Undo. */
export function saveSettings(changes: Change[], section: string, apply: (s: Settings) => void, detail: string): void {
  const one = changes.length === 1 ? changes[0] : null;
  const title = one ? `${one.what}: ${one.from} → ${one.to}` : `${section}: ${changes.length} changes saved`;
  const toastDetail = one ? detail : `${changes.slice(0, 2).map((c) => `${c.what} ${c.to}`).join(" · ")}${changes.length > 2 ? ` · +${changes.length - 2} more` : ""}. ${detail}`;
  withUndo(() => store().updateSettings(title, apply, SILENT), title, toastDetail);
}

/* ---------------- number spec helpers ---------------- */

export interface NumRule {
  min: number;
  max: number;
  /** Message when out of range ("Between 1 and 100%"). */
  range: string;
}

/** Inline error: shown once a value is out of range, or for an empty field after a save attempt. */
export function numError(v: Num, r: NumRule, attempted: boolean): string | null {
  if (v == null) return attempted ? "Required" : null;
  if (v < r.min || v > r.max) return r.range;
  return null;
}

export const isBad = (v: Num, r: NumRule) => v == null || v < r.min || v > r.max;

/** Round a display number to its decimals so drafts compare cleanly with saved values. */
export function round(v: number, dp: number): number {
  const f = 10 ** dp;
  return Math.round(v * f) / f;
}
