/* /admin/settings (plan §4.13): one scrolling page, anchored sub-nav on the left that follows the
   section in view and marks sections with unsaved changes. Data sections save per section with one
   Undo; Appearance and Demo apply immediately. */
import { useCallback, useEffect, useState } from "react";
import { Bell, Calculator, Clapperboard, FlaskConical, Palette, Target, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { DirtyContext } from "./draft";
import { TargetsSection } from "./TargetsSection";
import { AlertsSection } from "./AlertsSection";
import { CostingSection } from "./CostingSection";
import { RosterSection } from "./RosterSection";
import { SourcesSection } from "./SourcesSection";
import { AppearanceSection } from "./AppearanceSection";
import { DemoSection } from "./DemoSection";

const SECTIONS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "targets", label: "Targets", icon: Target },
  { id: "alerts", label: "Alert thresholds", icon: Bell },
  { id: "costing", label: "Costing", icon: Calculator },
  { id: "roster", label: "Roster", icon: Users },
  { id: "sources", label: "Data sources", icon: Clapperboard },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "demo", label: "Demo", icon: FlaskConical },
];

function useSectionInView(): [string, (id: string) => void] {
  const [active, setActive] = useState(() => (SECTIONS.some((s) => `#${s.id}` === window.location.hash) ? window.location.hash.slice(1) : SECTIONS[0].id));
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e);
    // The section whose top crossed the upper third of the viewport is the one in view.
    const pick = () => {
      const line = window.innerHeight * 0.3;
      let cur = SECTIONS[0].id;
      for (const el of els) if (el.getBoundingClientRect().top <= line) cur = el.id;
      // At the very bottom, the last section wins even when it's short.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = els[els.length - 1]?.id ?? cur;
      setActive(cur);
    };
    pick();
    window.addEventListener("scroll", pick, { passive: true });
    window.addEventListener("resize", pick);
    return () => {
      window.removeEventListener("scroll", pick);
      window.removeEventListener("resize", pick);
    };
  }, []);
  return [active, setActive];
}

export default function SettingsPage() {
  const [active, setActive] = useSectionInView();
  const [dirty, setDirty] = useState<Record<string, number>>({});
  const report = useCallback((id: string, n: number) => setDirty((d) => (d[id] === n ? d : { ...d, [id]: n })), []);
  const anyDirty = Object.values(dirty).some((n) => n > 0);

  // Arriving with #section scrolls to it once the sections have laid out.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!SECTIONS.some((s) => s.id === id)) return;
    const raf = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Leaving the app with unsaved settings asks first.
  useEffect(() => {
    if (!anyDirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [anyDirty]);

  const go = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#${id}`);
    setActive(id);
    el.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  };

  return (
    <DirtyContext.Provider value={report}>
      <div className="grid grid-cols-[12.5rem_minmax(0,1fr)] gap-8">
        <nav aria-label="Settings sections" className="sticky top-[calc(var(--adm-topbar-h)+1.5rem)] self-start">
          <ul className="space-y-0.5">
            {SECTIONS.map((s) => {
              const on = active === s.id;
              const n = dirty[s.id] ?? 0;
              const Icon = s.icon;
              return (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    aria-current={on ? "location" : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      go(s.id);
                    }}
                    className={cn(
                      "relative flex h-9 items-center gap-2.5 rounded-xs pr-2 pl-3 text-label transition-colors duration-(--dur-quick) outline-none focus-visible:outline-2 focus-visible:outline-focus",
                      on ? "bg-tonal font-medium text-fg" : "text-fg-2 hover:bg-tonal hover:text-fg",
                    )}
                  >
                    {on && <span aria-hidden className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-mark" />}
                    <Icon size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{s.label}</span>
                    {n > 0 && (
                      <span className="inline-flex items-center gap-1 text-caption text-fg-2 tnum" title={`${n} unsaved change${n === 1 ? "" : "s"}`}>
                        <span aria-hidden className="size-1.5 rounded-full bg-mark" />
                        {n}
                        <span className="sr-only"> unsaved</span>
                      </span>
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 px-3 text-caption text-fg-2">Targets, thresholds and costing save per section with Undo. Display and demo controls apply at once.</p>
        </nav>

        <div className="min-w-0 max-w-[64rem] space-y-12 pb-24">
          <TargetsSection />
          <AlertsSection />
          <CostingSection />
          <RosterSection />
          <SourcesSection />
          <AppearanceSection />
          <DemoSection />
        </div>
      </div>
    </DirtyContext.Provider>
  );
}
