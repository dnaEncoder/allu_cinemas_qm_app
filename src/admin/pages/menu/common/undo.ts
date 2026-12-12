/* Store edits with Manage-page toast copy. Store actions toast their own generic label; Manage pages
   call them silently and toast the specific change ("Caramel Popcorn: ₹230 → ₹250") with one Undo
   that reverts every revision in the edit. */
import { showToast } from "../../../state/toast";
import { useAdminStore } from "../../../state/store";

export const SILENT = { silent: true } as const;

/** Run one or more silent store actions (each returns a revId), then toast with a single Undo. */
export function withUndo(run: () => number | number[], title: string, detail?: string): number[] {
  const out = run();
  const ids = (Array.isArray(out) ? out : [out]).filter((x) => typeof x === "number" && x > 0);
  showToast({
    tone: "success",
    title,
    detail,
    durationMs: 8000,
    action: {
      label: "Undo",
      onAction: () => {
        const undo = useAdminStore.getState().undo;
        // Newest first, so later revisions never fold over a removed one.
        for (const id of [...ids].reverse()) undo(id);
      },
    },
  });
  return ids;
}

export const store = () => useAdminStore.getState();
