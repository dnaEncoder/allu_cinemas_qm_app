/* Admin theme and display preferences. Persisted in localStorage (cf-admin-theme, cf-admin-display).
   AdminApp owns document[data-theme] while mounted (the counter's handover pattern). */
import { create } from "zustand";

export type AdminTheme = "lobby" | "auditorium";
export type Density = "comfortable" | "compact";

const THEME_KEY = "cf-admin-theme";
const DISPLAY_KEY = "cf-admin-display";

function readTheme(): AdminTheme {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "auditorium" ? "auditorium" : "lobby";
  } catch {
    return "lobby";
  }
}
function readDisplay(): { density: Density; patterns: boolean; sidebarCollapsed: boolean } {
  try {
    const v = JSON.parse(localStorage.getItem(DISPLAY_KEY) ?? "{}");
    return {
      density: v.density === "compact" ? "compact" : "comfortable",
      patterns: v.patterns === true,
      sidebarCollapsed: v.sidebarCollapsed === true,
    };
  } catch {
    return { density: "comfortable", patterns: false, sidebarCollapsed: false };
  }
}

interface DisplayState {
  theme: AdminTheme;
  density: Density;
  /** "Patterns on charts": slots 3–4 gain 45° / 135° hatches (texture accessibility channel). */
  patterns: boolean;
  sidebarCollapsed: boolean;
  setTheme: (t: AdminTheme) => void;
  toggleTheme: () => void;
  setDensity: (d: Density) => void;
  setPatterns: (on: boolean) => void;
  setSidebarCollapsed: (on: boolean) => void;
  toggleSidebar: () => void;
}

function persist(s: Pick<DisplayState, "density" | "patterns" | "sidebarCollapsed">) {
  try {
    localStorage.setItem(DISPLAY_KEY, JSON.stringify({ density: s.density, patterns: s.patterns, sidebarCollapsed: s.sidebarCollapsed }));
  } catch {
    /* private mode */
  }
}

export const useDisplay = create<DisplayState>((set, get) => ({
  theme: readTheme(),
  ...readDisplay(),
  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* private mode */
    }
    set({ theme });
  },
  toggleTheme: () => get().setTheme(get().theme === "lobby" ? "auditorium" : "lobby"),
  setDensity: (density) => {
    set({ density });
    persist(get());
  },
  setPatterns: (patterns) => {
    set({ patterns });
    persist(get());
  },
  setSidebarCollapsed: (sidebarCollapsed) => {
    set({ sidebarCollapsed });
    persist(get());
  },
  toggleSidebar: () => get().setSidebarCollapsed(!get().sidebarCollapsed),
}));
