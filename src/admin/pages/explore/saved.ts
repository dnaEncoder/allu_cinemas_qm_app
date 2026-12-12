/* Saved Explore views: in memory for this session only (plan §4.6). Each is just a URL query. */
import { create } from "zustand";

export interface SavedView {
  id: number;
  name: string;
  /** Full query string (global filters + ex.*), without "?". */
  search: string;
  mode: string;
}

interface SavedState {
  views: SavedView[];
  add: (v: Omit<SavedView, "id">) => void;
  remove: (id: number) => void;
}

let next = 1;

export const useSavedViews = create<SavedState>((set) => ({
  views: [],
  add: (v) => set((s) => ({ views: [{ ...v, id: next++ }, ...s.views.filter((x) => x.search !== v.search)].slice(0, 12) })),
  remove: (id) => set((s) => ({ views: s.views.filter((v) => v.id !== id) })),
}));
