/* Meter / MeterList (§7): name, 6px same-ramp track, figure; bars aligned across rows.
   Fill carries severity: slot 1 → warning → danger past the limit, always with an icon (never colour alone).
   Off-well mark: slot 1 only. */
import { useState, type ReactNode } from "react";
import { CircleAlert, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import { ChartTooltip, TipNote, TipRow, TipTitle, type TooltipAnchor } from "./ChartTooltip";
import { ChartTable } from "./ChartTable";
import { STATUS_COLOR, trackColor } from "./palette";
import { handleIndexKeys } from "./interaction";

export interface MeterRow {
  key: string;
  label: ReactNode;
  /** Plain-text name (tooltips, table, aria). Defaults to label when it is a string. */
  name?: string;
  value: number;
  /** Target / limit, drawn as a 2px --mark tick. */
  limit?: number;
  /** Track maximum (default: max of value and limit × 1.15, or 1 for ratios). */
  max?: number;
  format: (v: number) => string;
  /** Explicit status; otherwise derived from direction vs limit. */
  status?: "ok" | "warning" | "danger";
  /** Definition line for the row tooltip. */
  definition?: string;
}

export interface MeterListProps {
  rows: MeterRow[];
  /** "down": over the limit is bad (food cost %). "up": under the limit is bad. */
  direction?: "up" | "down";
  /** Shared max across rows so bars align (default: per-row). */
  max?: number;
  /** Width of the name column. */
  labelWidth?: string;
  onSelect?: (key: string) => void;
  tableView?: boolean;
  ariaLabel?: string;
  className?: string;
}

function statusOf(r: MeterRow, direction: "up" | "down"): "ok" | "warning" | "danger" {
  if (r.status) return r.status;
  if (r.limit == null) return "ok";
  if (direction === "down") return r.value > r.limit * 1.1 ? "danger" : r.value > r.limit ? "warning" : "ok";
  return r.value < r.limit * 0.9 ? "danger" : r.value < r.limit ? "warning" : "ok";
}

export function MeterList({ rows, direction = "down", max, labelWidth = "40%", onSelect, tableView, ariaLabel, className }: MeterListProps) {
  const [active, setActive] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const nameOf = (r: MeterRow) => r.name ?? (typeof r.label === "string" ? r.label : r.key);

  if (tableView) {
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[
          { key: "name", header: "Name" },
          { key: "value", header: "Value", align: "right" },
          { key: "limit", header: "Limit", align: "right" },
          { key: "status", header: "Status" },
        ]}
        rows={rows.map((r) => {
          const st = statusOf(r, direction);
          return { name: nameOf(r), value: r.format(r.value), limit: r.limit == null ? "–" : r.format(r.limit), status: st === "ok" ? "Within limit" : st === "warning" ? "Over limit" : "Well over limit" };
        })}
      />
    );
  }

  const tip = active != null ? rows[active] : null;
  return (
    <div
      role="list"
      aria-label={ariaLabel}
      tabIndex={0}
      className={cn("outline-offset-2", className)}
      onKeyDown={(e) => {
        handleIndexKeys(e, rows.length, active, (i) => {
          setActive(i);
          setAnchor(null);
        }, onSelect ? (i) => onSelect(rows[i].key) : undefined);
      }}
      onBlur={() => setActive(null)}
      onPointerLeave={() => {
        setActive(null);
        setAnchor(null);
      }}
    >
      {rows.map((r, i) => {
        const st = statusOf(r, direction);
        const m = max ?? r.max ?? (Math.max(r.value, r.limit ?? 0) * 1.15 || 1);
        const fill = st === "ok" ? "var(--viz-1)" : st === "warning" ? STATUS_COLOR.warning : STATUS_COLOR.danger;
        const Icon = st === "danger" ? CircleAlert : st === "warning" ? TriangleAlert : null;
        return (
          <div
            key={r.key}
            role="listitem"
            className={cn("grid items-center gap-3 rounded-xs py-1.5", onSelect && "cursor-pointer", active === i && "bg-tonal")}
            style={{ gridTemplateColumns: `${labelWidth} 1fr auto` }}
            onPointerMove={(e) => {
              setActive(i);
              setAnchor({ x: e.clientX, y: e.clientY });
            }}
            onClick={onSelect ? () => onSelect(r.key) : undefined}
            aria-label={`${nameOf(r)}: ${r.format(r.value)}${r.limit != null ? `, limit ${r.format(r.limit)}` : ""}`}
          >
            <div className="min-w-0 truncate pl-1 text-label text-fg">{r.label}</div>
            <div className="relative h-1.5 rounded-full" style={{ background: trackColor("var(--viz-1)", 16) }}>
              <div className="adm-anim h-full rounded-full transition-[width] duration-(--dur-quick)" style={{ width: `${Math.min(100, (r.value / (m || 1)) * 100)}%`, background: fill }} />
              {r.limit != null && <div className="absolute top-[-5px] h-4 w-0.5 rounded-full bg-mark" style={{ left: `calc(${Math.min(100, (r.limit / (m || 1)) * 100)}% - 1px)` }} />}
            </div>
            <div className="flex min-w-16 items-center justify-end gap-1 pr-1 text-label tnum text-fg">
              {Icon && <Icon size={16} strokeWidth={1.75} aria-hidden className={st === "danger" ? "text-danger" : "text-warning"} />}
              {r.format(r.value)}
            </div>
          </div>
        );
      })}
      <ChartTooltip anchor={tip ? anchor : null}>
        {tip && (
          <>
            <TipTitle>{nameOf(tip)}</TipTitle>
            <TipRow swatch="none" value={tip.format(tip.value)} />
            {tip.limit != null && <TipRow color="var(--mark)" value={tip.format(tip.limit)} label="limit" muted />}
            {tip.definition && <TipNote>{tip.definition}</TipNote>}
          </>
        )}
      </ChartTooltip>
    </div>
  );
}

/** A single meter row (same anatomy as MeterList). */
export function Meter(props: Omit<MeterRow, "key"> & { direction?: "up" | "down"; className?: string }) {
  const { direction, className, ...row } = props;
  return <MeterList rows={[{ ...row, key: "m" }]} direction={direction} className={className} labelWidth="auto" />;
}
