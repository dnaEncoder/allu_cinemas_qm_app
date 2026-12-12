/* Inventory preview bits: the "Soon" control (real, focusable, never pretends to save), the stock
   bullet with an honest tooltip, and the status label. */
import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Bullet, ChartTooltip, TipNote, TipRow, TipTitle, type TooltipAnchor } from "../../charts";
import { StatusLabel, Tooltip } from "../../ui";
import { btnClasses, type BtnVariant } from "../menu/common";
import { qty, type StockRow, type StockStatus } from "./model";
import { SOON_TIP, STATUS_META } from "./status";


/** A control rendered for real but inert: aria-disabled keeps it focusable so the reason is reachable by keyboard. */
export function SoonBtn({ icon: Icon, children, variant = "outline", size = "md", className, label }: { icon?: LucideIcon; children?: ReactNode; variant?: BtnVariant; size?: "sm" | "md"; className?: string; label?: string }) {
  return (
    <Tooltip content={SOON_TIP}>
      <button
        type="button"
        aria-disabled="true"
        aria-label={label}
        onClick={(e) => e.preventDefault()}
        className={cn(btnClasses({ variant, size }), "cursor-not-allowed opacity-55 hover:bg-transparent", variant === "primary" && "hover:bg-primary", variant === "outline" && "hover:bg-surface", className)}
      >
        {Icon && <Icon size={16} strokeWidth={1.75} aria-hidden className="-ml-0.5 shrink-0" />}
        {children}
        <span className="sr-only">: {SOON_TIP}</span>
      </button>
    </Tooltip>
  );
}


export function StockStatusLabel({ status, chip, size = "md" }: { status: StockStatus; chip?: boolean; size?: "sm" | "md" }) {
  const m = STATUS_META[status];
  return (
    <StatusLabel severity={m.severity} variant={chip ? "chip" : "inline"} size={size}>
      {m.label}
    </StatusLabel>
  );
}

/** On hand against par (gold tick) with the reorder point as the hollow tick. The kit Bullet's own
 *  tooltip says "Target / Compare", so it is made inert here and this hover layer names every mark. */
export function StockBullet({ r, className }: { r: StockRow; className?: string }) {
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const u = r.ing.unit;
  const tone = r.status === "out" || r.status === "reorder" ? "danger" : r.status === "low" ? "warning" : "default";
  const fill = tone === "danger" ? "var(--danger)" : tone === "warning" ? "var(--warning)" : "var(--viz-1)";
  return (
    <div className={cn("w-full py-1", className)} onPointerMove={(e) => setAnchor({ x: e.clientX, y: e.clientY })} onPointerLeave={() => setAnchor(null)}>
      {/* Decorative for assistive tech: the On hand / Par columns carry the same figures as text. */}
      <div className="pointer-events-none" inert>
        <Bullet value={r.onHand} target={r.par} compare={r.reorder} max={Math.max(r.max, r.onHand) || 1} tone={tone} format={(v) => qty(v, u)} label={`${r.ing.name} on hand`} height={18} />
      </div>
      <ChartTooltip anchor={anchor}>
        <TipTitle>{r.ing.name}</TipTitle>
        <TipRow color={fill} swatch="rect" value={qty(r.onHand, u)} label="On hand" />
        <TipRow color="var(--mark)" swatch="line" value={qty(r.par, u)} label="Par" muted />
        <TipRow color="var(--fg-2)" swatch="line" value={qty(r.reorder, u)} label="Reorder point" muted />
        {r.par > 0 && <TipNote>{Math.round((r.onHand / r.par) * 100)}% of par · order-up-to {qty(r.max, u)}</TipNote>}
      </ChartTooltip>
    </div>
  );
}
