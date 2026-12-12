/* Date range popover (plan §2.3): preset rows with a check on the selected one; a custom range behind
   a hairline in the footer (two-month calendar, click or drag a range). Days outside the 91-day
   dataset window are disabled. */
import { useMemo, useState } from "react";
import { CalendarRange, Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import * as F from "../metrics/format";
import { RANGE_PRESETS, customRangeToken, resolveRange } from "../state/filters";
import { Popover, selectTriggerClasses } from "../ui";

export interface DateRangePickerProps {
  value: string;
  onChange: (r: string) => void;
  /** Dataset calendar (ISO dates, oldest first) and today's index. */
  days: string[];
  today: number;
  /** Restrict to single days (Show Timings' day picker). */
  singleDay?: boolean;
  className?: string;
}

export function DateRangePicker({ value, onChange, days, today, singleDay, className }: DateRangePickerProps) {
  const res = resolveRange(value, days, today);
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const label = singleDay ? (res.from === today ? "Today" : F.dateWithDay(days[res.from])) : res.label;

  return (
    <Popover
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) setCustom(res.preset == null);
      }}
      label="Date range"
      placement="bottom-start"
      className="p-1"
      trigger={(p) => (
        <button type="button" {...p} className={selectTriggerClasses(false, cn("shrink-0 font-semibold", className))} aria-label={`Date range: ${label}`}>
          <CalendarRange size={16} strokeWidth={1.75} className="-ml-0.5 shrink-0 text-fg-2" aria-hidden />
          <span className="truncate">{label}</span>
          {!singleDay && res.preset && <span className="font-normal text-fg-2 tnum">{F.dateRange(days[res.from], days[res.to])}</span>}
          <ChevronDown size={16} strokeWidth={1.75} aria-hidden className="-mr-1 shrink-0 text-fg-2" />
        </button>
      )}
    >
      {({ close }) => (
        <div className={cn("flex", custom ? "w-[42rem]" : "w-72")}>
          {!singleDay && (
            <div className={cn("flex shrink-0 flex-col", custom ? "w-48 border-r border-hairline pr-1" : "w-full")} role="listbox" aria-label="Presets">
              {RANGE_PRESETS.map((p) => {
                const r = resolveRange(p.id, days, today);
                const sel = res.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="option"
                    aria-selected={sel}
                    onClick={() => {
                      onChange(p.id);
                      close();
                    }}
                    className={cn("flex h-9 items-center gap-2 rounded-xs px-2.5 text-left text-label outline-none hover:bg-tonal focus-visible:bg-tonal", sel ? "font-semibold text-fg" : "text-fg")}
                  >
                    <Check size={16} strokeWidth={1.75} className={cn("shrink-0", sel ? "text-fg" : "invisible")} aria-hidden />
                    <span className="flex-1">{p.label}</span>
                    {!custom && <span className="text-caption text-fg-2 tnum">{p.id === "today" ? "live" : r.from === r.to ? F.dateShort(days[r.from]) : F.dateRange(days[r.from], days[r.to])}</span>}
                  </button>
                );
              })}
              <div className="mt-1 border-t border-hairline pt-1">
                <button
                  type="button"
                  onClick={() => setCustom(true)}
                  aria-expanded={custom}
                  className={cn("flex h-9 w-full items-center gap-2 rounded-xs px-2.5 text-left text-label outline-none hover:bg-tonal focus-visible:bg-tonal", res.preset == null && "font-semibold")}
                >
                  <Check size={16} strokeWidth={1.75} className={cn("shrink-0", res.preset == null ? "text-fg" : "invisible")} aria-hidden />
                  <span className="flex-1">Custom range…</span>
                </button>
              </div>
            </div>
          )}
          {(custom || singleDay) && (
            <RangeCalendar
              days={days}
              today={today}
              from={res.from}
              to={res.to}
              single={!!singleDay}
              onApply={(a, b) => {
                onChange(customRangeToken(days[a], days[b]));
                close();
              }}
            />
          )}
        </div>
      )}
    </Popover>
  );
}

/* ---------------- two-month calendar ---------------- */

const WD = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function RangeCalendar({ days, today, from, to, single, onApply }: { days: string[]; today: number; from: number; to: number; single: boolean; onApply: (a: number, b: number) => void }) {
  const idx = useMemo(() => new Map(days.map((d, i) => [d, i])), [days]);
  const last = F.isoToDate(days[today]);
  // Right month = the month of the range end (or today); left = the month before.
  const [anchor, setAnchor] = useState(() => {
    const e = F.isoToDate(days[to]);
    return { y: e.getFullYear(), m: e.getMonth() };
  });
  const [a, setA] = useState<number | null>(single ? from : from);
  const [b, setB] = useState<number | null>(single ? from : to);
  const [picking, setPicking] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState(false);

  const lo = a != null && (picking ? (hover ?? a) : (b ?? a)) != null ? Math.min(a, picking ? (hover ?? a) : (b ?? a)) : null;
  const hi = a != null ? Math.max(a, picking ? (hover ?? a) : (b ?? a)) : null;

  const pick = (i: number) => {
    if (single) {
      setA(i);
      setB(i);
      return;
    }
    if (!picking) {
      setA(i);
      setB(null);
      setPicking(true);
    } else {
      setB(i);
      setPicking(false);
    }
  };

  const months = [
    { y: anchor.m === 0 ? anchor.y - 1 : anchor.y, m: (anchor.m + 11) % 12 },
    { y: anchor.y, m: anchor.m },
  ];
  const canPrev = F.isoToDate(days[0]) < new Date(months[0].y, months[0].m, 1);
  const canNext = new Date(anchor.y, anchor.m + 1, 1) <= last;
  const shift = (k: number) => setAnchor((x) => ({ y: x.y + Math.floor((x.m + k) / 12), m: (((x.m + k) % 12) + 12) % 12 }));
  const len = lo != null && hi != null ? hi - lo + 1 : 0;

  return (
    <div className="flex min-w-0 flex-1 flex-col p-2 pl-3" onPointerLeave={() => setHover(null)}>
      <div className="mb-1 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} disabled={!canPrev} className="inline-flex size-8 items-center justify-center rounded-full text-fg-2 hover:bg-tonal disabled:opacity-30" aria-label="Previous month">
          <ChevronLeft size={16} strokeWidth={1.75} />
        </button>
        <button type="button" onClick={() => shift(1)} disabled={!canNext} className="inline-flex size-8 items-center justify-center rounded-full text-fg-2 hover:bg-tonal disabled:opacity-30" aria-label="Next month">
          <ChevronRight size={16} strokeWidth={1.75} />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-5">
        {months.map((mo) => (
          <Month
            key={`${mo.y}-${mo.m}`}
            y={mo.y}
            m={mo.m}
            idx={idx}
            lo={lo}
            hi={hi}
            onKeyPick={pick}
            onHover={(i) => {
              setHover(i);
              if (drag && i != null) setB(i);
            }}
            onDown={(i) => {
              if (single) return pick(i);
              if (!picking) {
                setA(i);
                setB(null);
                setPicking(true);
                setDrag(true);
              } else {
                setB(i);
                setPicking(false);
              }
            }}
            onUp={(i) => {
              if (!drag) return;
              setDrag(false);
              if (i !== a) {
                setB(i);
                setPicking(false);
              }
            }}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3 border-t border-hairline pt-3">
        <p className="flex-1 text-caption text-fg-2 tnum">
          {lo != null && hi != null ? (
            <>
              <span className="font-semibold text-fg">{lo === hi ? F.dateWithDay(days[lo]) : F.dateRange(days[lo], days[hi])}</span> · {len} day{len === 1 ? "" : "s"}
            </>
          ) : (
            "Pick a start day"
          )}
          {picking && !single && " · pick an end day"}
        </p>
        <button
          type="button"
          disabled={lo == null || hi == null || (picking && !single)}
          onClick={() => lo != null && hi != null && onApply(lo, hi)}
          className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-label font-semibold text-on-primary hover:bg-primary-pressed disabled:opacity-40"
        >
          Apply
        </button>
      </div>
    </div>
  );
}

function Month({ y, m, idx, lo, hi, onKeyPick, onHover, onDown, onUp }: { y: number; m: number; idx: Map<string, number>; lo: number | null; hi: number | null; onKeyPick: (i: number) => void; onHover: (i: number | null) => void; onDown: (i: number) => void; onUp: (i: number) => void }) {
  const first = new Date(y, m, 1);
  const lead = (first.getDay() + 6) % 7;
  const n = new Date(y, m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return (
    <div>
      <p className="mb-1.5 text-center text-label font-semibold text-fg">
        {F.monthShort(m)} {y}
      </p>
      <div className="grid grid-cols-7 text-center" role="grid" aria-label={`${F.monthShort(m)} ${y}`}>
        {WD.map((w) => (
          <span key={w} className="pb-1 text-caption text-fg-3">
            {w}
          </span>
        ))}
        {cells.map((d, k) => {
          if (d == null) return <span key={k} />;
          const iso = F.dateToIso(new Date(y, m, d));
          const i = idx.get(iso);
          const off = i == null;
          const inRange = !off && lo != null && hi != null && i >= lo && i <= hi;
          const edge = !off && (i === lo || i === hi);
          return (
            <button
              key={k}
              type="button"
              disabled={off}
              onPointerDown={() => i != null && onDown(i)}
              onPointerUp={() => i != null && onUp(i)}
              onClick={(e) => e.detail === 0 && i != null && onKeyPick(i)}
              onPointerEnter={() => onHover(i ?? null)}
              aria-pressed={inRange}
              aria-label={F.dateWithDay(iso)}
              className={cn(
                "relative h-8 text-label tnum outline-none focus-visible:ring-2 focus-visible:ring-focus",
                off ? "cursor-default text-fg-3 opacity-40" : "text-fg",
                inRange && !edge && "bg-tonal",
                edge && "rounded-full bg-primary font-semibold text-on-primary",
                !inRange && !off && "rounded-full hover:bg-tonal",
              )}
            >
              {d}
            </button>
          );
        })}
      </div>
    </div>
  );
}
