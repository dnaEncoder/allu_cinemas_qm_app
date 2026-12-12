/* SegmentedBar (§7): one whole split into parts (≤ 6; ≤ 4 colours + Other).
   Thin: 8px, fully rounded, no text. Tall: 28px, 4px corners, 2px gaps, share printed inside where it fits
   (ivory or navy-950 by luminance); a legend names the parts. Part hover: name, amount, share. */
import { useState } from "react";
import { cn } from "@/lib/cn";
import { useDisplay } from "../state/theme";
import { ChartTooltip, TipRow, TipTitle, type TooltipAnchor } from "./ChartTooltip";
import { ChartTable } from "./ChartTable";
import { Legend } from "./Legend";
import { inkForOrdinal, inkForSlot, ordinalColors, ordinalSteps, slotColor, slotFor, type Dimension, type Slot } from "./palette";
import { HATCH_45, patternFor } from "./hatch";
import { textWidth } from "./measure";
import { useChartSize } from "./useChartSize";
import { pct } from "../metrics/format";
import { handleIndexKeys } from "./interaction";

export interface SegmentPart {
  key: string;
  label: string;
  value: number;
}

export interface SegmentedBarProps {
  parts: SegmentPart[];
  variant?: "thin" | "tall";
  ordinal?: boolean;
  dimension?: Dimension;
  format: (v: number) => string;
  /** Legend (default: on for tall). */
  legend?: boolean;
  tableView?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function SegmentedBar({ parts, variant = "thin", ordinal, dimension, format, legend, tableView, ariaLabel, className }: SegmentedBarProps) {
  const { theme, patterns } = useDisplay();
  const { ref, width } = useChartSize();
  const [active, setActive] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const total = parts.reduce((a, b) => a + Math.max(0, b.value), 0);
  const ord = ordinal ? ordinalColors(parts.length) : null;
  const slots: Slot[] = parts.map((p, i) => (ordinal ? 1 : dimension ? slotFor(dimension, p.key) : i < 4 ? ((i + 1) as Slot) : "other"));
  const colorOf = (i: number) => (ord ? ord[i] : slotColor(slots[i] === "other" ? 0 : (slots[i] as number)));
  const tall = variant === "tall";

  if (tableView) {
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[
          { key: "label", header: "Part" },
          { key: "value", header: "Amount", align: "right" },
          { key: "share", header: "Share", align: "right" },
        ]}
        rows={parts.map((p) => ({ label: p.label, value: format(p.value), share: total ? pct(p.value / total, 1) : "–" }))}
      />
    );
  }

  const gapTotal = Math.max(0, parts.filter((p) => p.value > 0).length - 1) * 2;
  const tip = active != null ? parts[active] : null;
  const aria = ariaLabel ?? parts.map((p) => `${p.label} ${format(p.value)} (${total ? pct(p.value / total, 0) : "–"})`).join(", ");

  return (
    <div className={cn("min-w-0", className)}>
      {(legend ?? tall) && <Legend items={parts.map((p, i) => ({ key: p.key, label: p.label, color: colorOf(i), kind: "rect", hatch: ord ? null : patternFor(slots[i] as number, patterns) }))} />}
      <div
        ref={ref}
        role="img"
        aria-label={aria}
        tabIndex={0}
        className="flex w-full gap-0.5 outline-offset-2"
        style={{ height: tall ? 28 : 8 }}
        onKeyDown={(e) =>
          handleIndexKeys(e, parts.length, active, (i) => {
            setActive(i);
            const el = i == null ? null : (e.currentTarget.children[i] as HTMLElement | undefined);
            if (el) {
              const r = el.getBoundingClientRect();
              setAnchor({ x: r.left + r.width / 2, y: r.top });
            } else setAnchor(null);
          })
        }
        onBlur={() => setActive(null)}
        onPointerLeave={() => {
          setActive(null);
          setAnchor(null);
        }}
      >
        {parts.map((p, i) => {
          if (p.value <= 0) return null;
          const share = total ? p.value / total : 0;
          const px = ((width - gapTotal) * share) | 0;
          const label = pct(share, 0);
          const fits = tall && textWidth(label, 12, 650) + 12 <= px;
          const pat = ord ? null : patternFor(slots[i] as number, patterns);
          return (
            <div
              key={p.key}
              className={cn("relative h-full transition-[flex-grow] duration-(--dur-quick)", tall ? "rounded-[4px]" : "rounded-full")}
              style={{ flexGrow: p.value, flexBasis: 0, background: colorOf(i), filter: active === i ? "brightness(1.08)" : undefined, minWidth: 2 }}
              onPointerMove={(e) => {
                setActive(i);
                setAnchor({ x: e.clientX, y: e.clientY });
              }}
            >
              {pat && (
                <svg className="absolute inset-0 h-full w-full" aria-hidden>
                  <rect width="100%" height="100%" fill={`url(#${pat === HATCH_45 ? HATCH_45 : pat})`} />
                </svg>
              )}
              {fits && (
                <span className="absolute inset-y-0 left-2 flex items-center text-caption font-semibold tnum" style={{ color: ord ? inkForOrdinal(ordinalSteps(parts.length)[i] ?? 2, theme) : inkForSlot(slots[i], theme) }}>
                  {label}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <ChartTooltip anchor={tip ? anchor : null}>
        {tip && active != null && (
          <>
            <TipTitle>{tip.label}</TipTitle>
            <TipRow color={colorOf(active)} swatch="rect" value={format(tip.value)} sub={total ? pct(tip.value / total, 1) : undefined} />
          </>
        )}
      </ChartTooltip>
    </div>
  );
}
