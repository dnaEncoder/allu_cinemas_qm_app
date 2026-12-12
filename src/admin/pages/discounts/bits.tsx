/* Small Discounts visuals: the code chip, the status word, the ROI meter, the row ⋯ menu and the guest
   Offers-sheet row used as the drawer's live preview. */
import { CalendarClock, CircleAlert, Ellipsis, Pause } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { trackColor } from "../../charts/palette";
import type { DiscountDef } from "../../data/types";
import * as F from "../../metrics/format";
import { Menu, Tooltip } from "../../ui";
import { codeMenuItems, type CodeActions } from "./menu";
import { roiText, type StatusInfo } from "./model";

/** The code as guests type it: dashed outline chip, tracked caps (matches the guest app's chip). */
export function CodeChip({ code, size = "md", className }: { code: string; size?: "md" | "lg"; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-xs border border-dashed border-fg-3/60 tracking-wide text-fg",
        size === "lg" ? "h-9 px-3 text-headline" : "h-6 px-1.5 text-label",
        className,
      )}
    >
      {code}
    </span>
  );
}

/** Status as icon + word (never colour alone). */
export function StatusText({ s, className }: { s: StatusInfo; className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap", className)}>
      {s.tone === "live" && <span aria-hidden className="size-2 shrink-0 rounded-full bg-success" />}
      {s.tone === "paused" && <Pause size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-warning" />}
      {s.tone === "scheduled" && <CalendarClock size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-fg-2" />}
      {s.tone === "ended" && <span aria-hidden className="size-2 shrink-0 rounded-full border-[1.5px] border-fg-3" />}
      <span className={cn(s.tone === "ended" ? "text-fg-2" : "text-fg")}>{s.word}</span>
      {s.qualifier && <span className="text-fg-2">· {s.qualifier}</span>}
    </span>
  );
}

/** ROI as figure + meter on a 0–3× track with a break-even tick at 1×; below 1× flags with an icon. */
export function RoiMeter({ roi, width = "w-16", className }: { roi: number | null; width?: string; className?: string }) {
  if (roi == null)
    return (
      <Tooltip content="Not enough matched orders to estimate yet">
        <span tabIndex={0} className={cn("text-fg-3", className)}>
          {F.DASH}
        </span>
      </Tooltip>
    );
  const max = 3;
  const below = roi < 1;
  const fill = below ? "var(--warning)" : "var(--viz-1)";
  return (
    <Tooltip content={`${roiText(roi)} estimated contribution per ₹1 of discount · ${below ? "below break-even (1.0×)" : roi >= 2 ? "comfortably above break-even" : "above break-even (1.0×)"}`}>
      <span tabIndex={0} className={cn("inline-flex items-center justify-end gap-2", className)}>
        <span className="inline-flex items-center gap-1 tnum text-fg">
          {below && <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="text-warning" />}
          {roiText(roi)}
          {below && <span className="sr-only">, below break-even</span>}
        </span>
        <span aria-hidden className={cn("relative h-1.5 shrink-0 rounded-full", width)} style={{ background: trackColor("var(--viz-1)") }}>
          <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(2, Math.min(100, (Math.max(0, roi) / max) * 100))}%`, background: fill }} />
          <span className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-mark" style={{ left: `calc(${100 / max}% - 1px)` }} />
        </span>
      </span>
    </Tooltip>
  );
}

/** Row ⋯ menu. Clicks stop here so the row's own click (open detail) doesn't fire. */
export function CodeMenu({ d, actions }: { d: DiscountDef; actions: CodeActions }) {
  return (
    <span className="inline-flex" onClick={(e) => e.stopPropagation()}>
      <Menu
        label={`Actions for ${d.code}`}
        items={codeMenuItems(d, actions)}
        trigger={(p) => (
          <button
            type="button"
            {...p}
            aria-label={`Actions for ${d.code}`}
            className="inline-flex size-8 items-center justify-center rounded-full text-fg-2 opacity-70 transition-opacity group-hover:opacity-100 hover:bg-tonal hover:text-fg focus-visible:opacity-100 aria-expanded:bg-tonal aria-expanded:opacity-100"
          >
            <Ellipsis size={20} strokeWidth={1.75} aria-hidden />
          </button>
        )}
      />
    </span>
  );
}

/** The guest Offers sheet's promo row, same markup and tokens (OffersSheet.tsx › OfferRow), inert. */
export function GuestOfferRow({ title, terms, code, saving, ok = true, reason }: { title: string; terms: string; code: string; saving: number | null; ok?: boolean; reason?: string }) {
  const sub = ok ? `${terms}${saving != null && saving > 0 ? ` · saves ${F.inr(saving)}` : ""}` : (reason ?? terms);
  return (
    <div className="flex items-center gap-3 p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-tonal text-fg">
        <span className="text-caption font-bold">%</span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 text-body font-medium text-fg">
          {title || <span className="text-fg-3">Offer title</span>}
          <span className="rounded-xs border border-dashed border-fg-3/60 px-1.5 text-caption tracking-wide text-fg-2">{code || "CODE"}</span>
        </p>
        <p className="text-caption text-fg-2">{sub || <span className="text-fg-3">Terms line</span>}</p>
      </div>
      <Button size="sm" variant="tonal" disabled={!ok} tabIndex={-1}>
        Apply
      </Button>
    </div>
  );
}
