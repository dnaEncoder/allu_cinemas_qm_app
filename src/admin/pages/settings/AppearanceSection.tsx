/* 6. Appearance: Lobby / Auditorium, density and the chart-pattern channel. Personal display
   preferences, applied immediately and remembered on this device (not part of the edit log). */
import { Palette } from "lucide-react";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/cn";
import { patternFor, slotColor, useVizDefs } from "../../charts";
import { useDisplay, type AdminTheme, type Density } from "../../state/theme";
import { Segmented } from "../menu/common";
import { Card, SettingsSection } from "./kit";

const THEMES: { value: AdminTheme; label: string; detail: string }[] = [
  { value: "lobby", label: "Lobby", detail: "Light. For daytime and bright offices." },
  { value: "auditorium", label: "Auditorium", detail: "Dark. For the floor during evening shows." },
];

/** A tiny drawing of the page in each theme, built from palette tokens (not a screenshot). */
function ThemeThumb({ theme }: { theme: AdminTheme }) {
  const dark = theme === "auditorium";
  return (
    <span aria-hidden className={cn("flex h-20 w-full gap-1.5 overflow-hidden rounded-xs border border-hairline p-1.5", dark ? "bg-navy-950" : "bg-ivory-100")}>
      <span className={cn("w-5 shrink-0 rounded-[3px]", dark ? "bg-navy-900" : "bg-ivory-50")} />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className={cn("h-2 w-1/2 rounded-full", dark ? "bg-ivory-100/40" : "bg-navy-900/70")} />
        <span className={cn("flex flex-1 items-end gap-1 rounded-[3px] p-1.5", dark ? "bg-navy-900" : "bg-ivory-50")}>
          {[40, 65, 50, 85, 60].map((h, i) => (
            <span key={i} className={cn("flex-1 rounded-t-[2px]", i === 3 ? "bg-gold-500" : dark ? "bg-ivory-100/50" : "bg-navy-800")} style={{ height: `${h}%` }} />
          ))}
        </span>
      </span>
    </span>
  );
}

function PatternSwatches({ on }: { on: boolean }) {
  useVizDefs();
  return (
    <svg width={148} height={28} aria-hidden className="adm-plot-well block shrink-0 rounded-xs">
      {[1, 2, 3, 4].map((slot, i) => {
        const pat = patternFor(slot, on);
        return (
          <g key={slot}>
            <rect x={6 + i * 35} y={6} width={30} height={16} rx={3} style={{ fill: slotColor(slot) }} />
            {pat && <rect x={6 + i * 35} y={6} width={30} height={16} rx={3} fill={`url(#${pat})`} />}
          </g>
        );
      })}
    </svg>
  );
}

export function AppearanceSection() {
  const { theme, setTheme, density, setDensity, patterns, setPatterns } = useDisplay();
  return (
    <SettingsSection id="appearance" title="Appearance" icon={Palette} detail="Your display preferences. They apply straight away and are remembered on this device.">
      <Card className="divide-y divide-hairline">
        <div className="px-(--adm-card-pad) py-4">
          <p id="theme-l" className="text-label font-medium text-fg">
            Theme
          </p>
          <div
            role="radiogroup"
            aria-labelledby="theme-l"
            className="mt-2 grid max-w-xl grid-cols-2 gap-3"
            onKeyDown={(e) => {
              if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
              e.preventDefault();
              const next = theme === "lobby" ? "auditorium" : "lobby";
              setTheme(next);
              requestAnimationFrame(() => (e.currentTarget.querySelector<HTMLElement>(`[data-theme-opt="${next}"]`) ?? null)?.focus());
            }}
          >
            {THEMES.map((t) => {
              const on = theme === t.value;
              return (
                <button
                  key={t.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  data-theme-opt={t.value}
                  onClick={() => setTheme(t.value)}
                  className={cn(
                    "rounded-sm border p-2 text-left transition-colors duration-(--dur-quick) outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                    on ? "border-primary bg-accent-soft" : "border-hairline hover:bg-tonal",
                  )}
                >
                  <ThemeThumb theme={t.value} />
                  <span className="mt-2 flex items-center gap-2 px-0.5">
                    <span aria-hidden className={cn("flex size-4 shrink-0 items-center justify-center rounded-full border", on ? "border-primary" : "border-fg-3")}>
                      {on && <span className="size-2 rounded-full bg-primary" />}
                    </span>
                    <span className="text-label font-medium text-fg">{t.label}</span>
                  </span>
                  <span className="mt-0.5 block px-0.5 pl-6.5 text-caption text-fg-2">{t.detail}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-6 px-(--adm-card-pad) py-4">
          <div className="min-w-0">
            <p className="text-label font-medium text-fg">Density</p>
            <p className="text-caption text-fg-2">Compact fits more rows on a laptop: smaller table text and tighter cards.</p>
          </div>
          <Segmented<Density>
            label="Density"
            hideLabel
            value={density}
            onChange={setDensity}
            options={[
              { value: "comfortable", label: "Comfortable" },
              { value: "compact", label: "Compact" },
            ]}
          />
        </div>

        <div className="flex items-center justify-between gap-6 px-(--adm-card-pad) py-4">
          <div className="min-w-0">
            <p id="patterns-l" className="text-label font-medium text-fg">
              Patterns on charts
            </p>
            <p className="text-caption text-fg-2">Adds a texture to the third and fourth series colours, so screens and channels stay apart without relying on colour.</p>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <PatternSwatches on={patterns} />
            <Switch checked={patterns} onChange={setPatterns} label="Patterns on charts" />
          </div>
        </div>
      </Card>
    </SettingsSection>
  );
}
