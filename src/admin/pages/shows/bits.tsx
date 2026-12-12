/* Small Show Timings visuals: the show status label (icon + word, StatusLabel's anatomy with
   show-specific icons), the film identity cell with its PosterArt, the source badge and a
   floating anchor for popovers opened from chart marks. */
import { forwardRef } from "react";
import { Ban, CircleCheck, Clock, DoorOpen, Play, Popcorn, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { getMovie } from "@/data/movies";
import { PosterArt } from "@/components/ui/PosterArt";
import { movieTitle } from "../../data/entities";
import type { ShowOverride } from "../../data/types";
import { slotColor } from "../../charts/palette";
import { Badge, Portal } from "../../ui";
import { STATUS_WORD, type ShowStatus } from "./model";

const STATUS_ICON: Record<ShowStatus, { icon: LucideIcon; cls: string }> = {
  scheduled: { icon: Clock, cls: "text-fg-2" },
  doors: { icon: DoorOpen, cls: "text-fg-2" },
  running: { icon: Play, cls: "text-success" },
  interval: { icon: Popcorn, cls: "text-mark" },
  ended: { icon: CircleCheck, cls: "text-fg-3" },
  cancelled: { icon: Ban, cls: "text-danger" },
};

export function ShowStatusLabel({ status, className }: { status: ShowStatus; className?: string }) {
  const m = STATUS_ICON[status];
  const Icon = m.icon;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-label font-semibold whitespace-nowrap", status === "ended" ? "text-fg-2" : "text-fg", className)}>
      <Icon size={16} strokeWidth={1.75} aria-hidden className={cn("shrink-0", m.cls)} />
      {STATUS_WORD[status]}
    </span>
  );
}

export function Poster({ movieId, screen, className }: { movieId: string | null; screen: number; className?: string }) {
  const mv = movieId ? getMovie(movieId) : undefined;
  return mv ? (
    <span className={cn("block h-11 w-8 shrink-0 overflow-hidden rounded-[4px]", className)}>
      <PosterArt movie={mv} showMeta={false} className="h-full w-full" />
    </span>
  ) : (
    <span className={cn("block h-11 w-8 shrink-0 rounded-[4px]", className)} style={{ background: slotColor(screen) }} aria-hidden />
  );
}

export function FilmCell({ movieId, screen, sub }: { movieId: string | null; screen: number; sub?: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Poster movieId={movieId} screen={screen} />
      <span className="min-w-0">
        <span className="block truncate font-medium text-fg">{movieTitle(movieId)}</span>
        {sub && <span className="block truncate text-caption text-fg-2">{sub}</span>}
      </span>
    </span>
  );
}

export function SourceTag({ ov }: { ov: ShowOverride | null }) {
  if (ov?.source === "override") return <Badge tone="accent">Override</Badge>;
  return (
    <Badge tone="outline" title={ov ? "Box-office change accepted" : "As the box office scheduled it"}>
      Box office
    </Badge>
  );
}

export function ScreenDot({ screen, className }: { screen: number; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-[3px]", className)} style={{ background: slotColor(screen) }} />;
}

/** A zero-size fixed element at a client point: the anchor for popovers opened from SVG marks. */
export const PointAnchor = forwardRef<HTMLSpanElement, { x: number; y: number }>(function PointAnchor({ x, y }, ref) {
  return (
    <Portal>
      <span ref={ref} tabIndex={-1} aria-hidden style={{ position: "fixed", left: x, top: y, width: 1, height: 1, pointerEvents: "none" }} />
    </Portal>
  );
});
