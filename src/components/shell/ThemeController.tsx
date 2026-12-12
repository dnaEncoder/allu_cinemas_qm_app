import { useEffect } from "react";
import { useResolvedTheme } from "@/store/hooks";

/**
 * Applies the resolved theme: data-theme on <html> ("lobby" | "auditorium")
 * from themePreference + session phase, and syncs <meta name="theme-color">
 * with the computed --bg so browser chrome matches.
 */
export function ThemeController() {
  const theme = useResolvedTheme();
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && bg) meta.setAttribute("content", bg);
  }, [theme]);
  return null;
}
