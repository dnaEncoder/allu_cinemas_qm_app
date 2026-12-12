/* Small shared Manage visuals: the food-cost meter, class and "New" badges, the item identity cell. */
import { CircleAlert, OctagonAlert, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import { ProductImage } from "@/components/ui/ProductImage";
import { VegMark } from "@/components/ui/VegMark";
import { guestProductOf } from "./guest";
import { trackColor } from "../../../charts/palette";
import * as F from "../../../metrics/format";
import type { MeClass } from "../../../metrics/registry";
import { Badge, Tooltip } from "../../../ui";
import type { CatalogItem } from "../../../data/types";
import { costStatus } from "./items";

/** Food cost % as a meter against the category target (§4.8): slot-1 fill, warning / danger past target with an icon, gold target tick. */
export function CostMeter({ pct, target, width = "w-16", showValue = true, className }: { pct: number | null; target: number; width?: string; showValue?: boolean; className?: string }) {
  const st = costStatus(pct, target);
  if (pct == null)
    return (
      <span className={cn("text-label text-fg-3", className)} title="No recipe yet">
        No recipe
      </span>
    );
  const max = Math.max(target * 1.6, pct * 1.05, 0.0001);
  const fill = st === "danger" ? "var(--danger)" : st === "warning" ? "var(--warning)" : "var(--viz-1)";
  const Icon = st === "danger" ? OctagonAlert : st === "warning" ? CircleAlert : null;
  return (
    <Tooltip content={`${F.pct(pct, 1)} food cost · target ≤ ${F.pct(target, 0)} · ${st === "ok" ? "on target" : `${F.pp(pct - target)} over`}`}>
      <span className={cn("inline-flex items-center justify-end gap-2", className)} tabIndex={-1}>
        {showValue && (
          <span className="inline-flex items-center gap-1 tnum text-fg">
            {Icon && <Icon size={16} strokeWidth={1.75} aria-hidden className={st === "danger" ? "text-danger" : "text-warning"} />}
            {F.pct(pct, 1)}
            {st !== "ok" && <span className="sr-only">, over target</span>}
          </span>
        )}
        <span aria-hidden className={cn("relative h-1.5 shrink-0 rounded-full", width)} style={{ background: trackColor("var(--viz-1)") }}>
          <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-(--dur-quick)" style={{ width: `${Math.min(100, (pct / max) * 100)}%`, background: fill }} />
          <span className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-mark" style={{ left: `calc(${(target / max) * 100}% - 1px)` }} />
        </span>
      </span>
    </Tooltip>
  );
}

export function ClassBadge({ cls, className }: { cls: MeClass | null; className?: string }) {
  if (!cls) return <span className={cn("text-label text-fg-3", className)}>{F.DASH}</span>;
  return (
    <Badge tone={cls === "Star" ? "accent" : cls === "Dog" ? "outline" : "neutral"} className={className}>
      {cls}
    </Badge>
  );
}

export function NewBadge({ className }: { className?: string }) {
  return (
    <Badge tone="info" className={className} title="Created in the back office: no sales history yet">
      <Sparkles size={12} strokeWidth={1.75} aria-hidden />
      New
    </Badge>
  );
}

/** Thumbnail + veg mark + name + badges: the first cell of item tables and lists. */
export function ItemIdentity({ it, size = 32, sub, badges = true, className }: { it: CatalogItem; size?: number; sub?: string; badges?: boolean; className?: string }) {
  const p = guestProductOf(it);
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <ProductImage item={p} radius="xs" size={size} dimmed={!it.available} />
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-1.5">
          <VegMark veg={p.veg} />
          <span className="truncate font-medium text-fg">{p.name}</span>
          {badges && it.createdInAdmin && <NewBadge className="shrink-0" />}
        </span>
        {sub && <span className="block truncate text-caption text-fg-2">{sub}</span>}
      </span>
    </span>
  );
}
