/* Interval editor (plan §4.10 "Edit interval"): start stepper (±5 min) and length (10 / 15 / 20).
   Every step previews: the parent redraws the load strip (onPreview), and the editor states the
   local peak before → after. Apply commits with a toast and one Undo; a local override shows its
   badge and a reset. Started shows are locked (the override would no longer apply). */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Lock, Minus, Plus, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ShowOverride } from "../../data/types";
import { MIN_MS } from "../../data/calendar";
import { useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { Badge, Tooltip } from "../../ui";
import { Btn, Segmented } from "../menu/common";
import { applyInterval, overrideFor, resetInterval } from "./actions";
import { LENGTHS, baseLoad, editBounds, loadWith, timesOf, type LoadSlot } from "./model";

export interface IntervalEditorProps {
  idx: number;
  /** Called with the previewed override (null = no preview) on every step, and null on unmount. */
  onPreview?: (ov: ShowOverride | null) => void;
  /** After Apply / Reset / Cancel. */
  onDone?: () => void;
  /** Show Cancel (popover use). */
  cancel?: boolean;
  autoFocus?: boolean;
  /** Rendered above the actions (a load preview). */
  extra?: ReactNode;
  className?: string;
}

function localPeak(slots: LoadSlot[], from: number, to: number): number {
  let m = 0;
  for (const s of slots) if (s.t + 5 * MIN_MS > from && s.t < to) m = Math.max(m, s.ratio);
  return m;
}

export function IntervalEditor({ idx, onPreview, onDone, cancel, autoFocus, extra, className }: IntervalEditorProps) {
  const { ctx } = useAdminData();
  const cur = timesOf(ctx, idx);
  const sh = cur.sh;
  const [offset, setOffset] = useState(cur.offsetMin);
  const [len, setLen] = useState(cur.lenMin);
  const spinRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const bounds = editBounds(ctx, idx, cur.shiftMin);
  const ov = overrideFor(ctx, idx, offset, len);
  const next = timesOf(ctx, idx, ov ?? cur.ov);

  // Re-sync when the stored override changes underneath (Undo, another surface).
  const stamp = `${cur.offsetMin}|${cur.lenMin}|${cur.shiftMin}`;
  const [seen, setSeen] = useState(stamp);
  if (seen !== stamp) {
    setSeen(stamp);
    setOffset(cur.offsetMin);
    setLen(cur.lenMin);
  }

  const previewRef = useRef(onPreview);
  useEffect(() => {
    previewRef.current = onPreview;
  });
  const ovKey = ov ? `${ov.intervalOffsetMin}|${ov.intervalLenMin}` : "";
  useEffect(() => {
    previewRef.current?.(ov);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ovKey]);
  useEffect(() => () => previewRef.current?.(null), []);

  useEffect(() => {
    if (autoFocus) requestAnimationFrame(() => spinRef.current?.focus({ preventScroll: true }));
  }, [autoFocus]);

  const impact = useMemo(() => {
    if (!ov) return null;
    const base = baseLoad(ctx, sh.day);
    const after = loadWith(ctx, sh.day, base, [{ idx, ov }]);
    const from = Math.min(cur.ivStart, next.ivStart) - 20 * MIN_MS;
    const to = Math.max(cur.ivEnd, next.ivEnd) + 5 * MIN_MS;
    return { before: localPeak(base, from, to), after: localPeak(after, from, to) };
  }, [ctx, sh.day, idx, ov, cur.ivStart, cur.ivEnd, next.ivStart, next.ivEnd]);

  if (cur.locked) {
    return (
      <div className={cn("flex items-start gap-3 rounded-xs bg-surface-muted px-3 py-3", className)}>
        <Lock size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-fg-2" />
        <div className="min-w-0 text-label">
          <p className="font-semibold text-fg">{sh.cancelled ? "Cancelled show" : "Locked"}</p>
          <p className="text-fg-2">
            {sh.cancelled
              ? "This show was cancelled at the box office; it has no interval to move."
              : `${sh.day < ctx.ds.today ? "This show has played" : `This show started at ${F.clock(cur.start)}`}. Intervals can only move before a show starts.`}
          </p>
          <p className="mt-1 text-fg tnum">
            Interval {F.clock(cur.ivStart)} – {F.clock(cur.ivEnd)} · {cur.lenMin} min
          </p>
        </div>
      </div>
    );
  }

  const canEarlier = offset - 5 >= bounds.minOffset;
  const canLater = offset + 5 <= bounds.maxOffset;
  const step = (d: number) => {
    const v = offset + d;
    if (v < bounds.minOffset || v > bounds.maxOffset) return;
    setOffset(v);
  };
  const onSpinKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowUp" || e.key === "ArrowRight") step(5);
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") step(-5);
    else if (e.key === "PageUp") step(Math.min(15, bounds.maxOffset - offset));
    else if (e.key === "PageDown") step(-Math.min(15, offset - bounds.minOffset));
    else if (e.key === "Home") setOffset(bounds.minOffset);
    else if (e.key === "End") setOffset(bounds.maxOffset);
    else return;
    e.preventDefault();
  };
  const driftMin = offset - cur.bo.offsetMin;
  const limit = !canEarlier ? bounds.minReason : !canLater ? bounds.maxReason : null;
  const isOverride = cur.ov?.source === "override" && (cur.ov.intervalOffsetMin != null || cur.ov.intervalLenMin != null);
  const stepBtn =
    "inline-flex size-9 shrink-0 items-center justify-center rounded-xs border border-hairline bg-surface text-fg hover:bg-tonal disabled:cursor-not-allowed disabled:text-on-disabled disabled:hover:bg-surface";

  const apply = () => {
    if (!ov) return;
    applyInterval(ctx, idx, ov);
    onDone?.();
  };

  return (
    <form
      className={cn("space-y-4", className)}
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <p className="text-label font-semibold text-fg">Interval</p>
          {isOverride ? <Badge tone="accent">Local override</Badge> : <Badge tone="outline">Box office</Badge>}
        </div>
        {isOverride && (
          <button
            type="button"
            onClick={() => {
              resetInterval(ctx, idx);
              onDone?.();
            }}
            className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-label text-fg hover:bg-tonal"
          >
            <RotateCcw size={16} strokeWidth={1.75} aria-hidden />
            Reset to box office
          </button>
        )}
      </div>

      <div>
        <p id={`${id}-l`} className="mb-1 text-label text-fg">
          Starts
        </p>
        <div className="flex items-center gap-2">
          <Tooltip content={canEarlier ? "5 min earlier" : bounds.minReason}>
            <button type="button" className={stepBtn} onClick={() => step(-5)} disabled={!canEarlier} aria-label="Start 5 minutes earlier">
              <Minus size={16} strokeWidth={1.75} />
            </button>
          </Tooltip>
          <div
            ref={spinRef}
            role="spinbutton"
            tabIndex={0}
            aria-labelledby={`${id}-l`}
            aria-valuenow={offset}
            aria-valuemin={bounds.minOffset}
            aria-valuemax={bounds.maxOffset}
            aria-valuetext={`${F.clock(next.ivStart)}, ${offset} minutes into the show`}
            aria-describedby={`${id}-d`}
            onKeyDown={onSpinKey}
            className="flex h-9 min-w-28 items-center justify-center rounded-xs border border-hairline bg-surface px-3 text-body font-semibold text-fg tnum outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
          >
            {F.clock(next.ivStart)}
          </div>
          <Tooltip content={canLater ? "5 min later" : bounds.maxReason}>
            <button type="button" className={stepBtn} onClick={() => step(5)} disabled={!canLater} aria-label="Start 5 minutes later">
              <Plus size={16} strokeWidth={1.75} />
            </button>
          </Tooltip>
          <span id={`${id}-d`} className="min-w-0 text-caption text-fg-2 tnum" title={`Box office: ${F.clock(cur.start + cur.bo.offsetMin * MIN_MS)}`}>
            {driftMin === 0 ? "As the box office set it" : `${driftMin > 0 ? "+" : F.MINUS}${Math.abs(driftMin)} min vs box office`}
          </span>
        </div>
        <p className={cn("mt-1 text-caption", limit ? "text-fg-2" : "sr-only")} role="status">
          {limit ?? ""}
        </p>
      </div>

      <Segmented<string> label="Length" value={String(len)} onChange={(v) => setLen(Number(v))} options={LENGTHS.map((l) => ({ value: String(l), label: `${l} min` }))} />

      <div className="rounded-xs bg-surface-muted px-3 py-2.5 text-label">
        <p className="text-fg tnum">
          {F.clock(next.ivStart)} – {F.clock(next.ivEnd)} · pre-orders release {F.clock(next.release)} · ends {F.clock(next.end)}
        </p>
        {impact ? (
          <p className="mt-0.5 flex items-center gap-1.5 text-fg-2 tnum" aria-live="polite">
            {impact.after > impact.before + 0.005 ? (
              <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden className="text-danger" />
            ) : impact.after < impact.before - 0.005 ? (
              <ArrowDownRight size={16} strokeWidth={1.75} aria-hidden className="text-success" />
            ) : (
              <ArrowRight size={16} strokeWidth={1.75} aria-hidden />
            )}
            Peak load around it {F.pct(impact.before, 0)} → {F.pct(impact.after, 0)} of counter capacity
          </p>
        ) : (
          <p className="mt-0.5 text-fg-2">Step the start or change the length to preview the load.</p>
        )}
      </div>

      {extra}

      <div className="flex items-center justify-end gap-2">
        {cancel && (
          <Btn variant="text" onClick={() => onDone?.()}>
            Cancel
          </Btn>
        )}
        <Tooltip content="Nothing has changed yet" disabled={!!ov}>
          <span>
            <Btn type="submit" variant="primary" disabled={!ov}>
              Apply
            </Btn>
          </span>
        </Tooltip>
      </div>
    </form>
  );
}
