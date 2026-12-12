/* Alerts page parts: severity count tiles (a facet), category chips (a facet), one ranked alert
   row with its deep link, Snooze menu and Dismiss, and the collapsed Snoozed and dismissed list. */
import { forwardRef, useId, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlarmClock, ChevronDown, ChevronRight, Inbox, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Alert, AlertCategory } from "../../metrics/alerts";
import type { Dataset } from "../../data/types";
import { Badge, Menu, SEVERITY_META, SourceBadge, type MenuItem } from "../../ui";
import { SEVERITIES, dayClock, lowerDay, snoozeOptions, span, whenOf, type CatFacet, type HiddenAlert, type SevFacet, type SnoozeOption } from "./model";

/* ---------------- severity tiles ---------------- */

interface TileProps {
  pressed: boolean;
  onPress: () => void;
  head: ReactNode;
  value: number;
  foot: string;
  label: string;
}

function Tile({ pressed, onPress, head, value, foot, label }: TileProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      onClick={onPress}
      className={cn(
        "group relative flex min-w-0 flex-col rounded-md border bg-surface p-(--adm-card-pad) text-left shadow-raised transition-colors duration-(--dur-quick)",
        pressed ? "border-mark bg-accent-soft" : "border-hairline hover:border-fg-3",
      )}
    >
      {pressed && <span aria-hidden className="absolute inset-y-4 left-0 w-0.75 rounded-r-full bg-mark" />}
      <span className="flex min-h-5 items-center gap-1.5 text-label text-fg-2">{head}</span>
      <span className={cn("mt-2 adm-figure tnum", value ? "text-fg" : "text-fg-3")}>{value}</span>
      <span className="mt-1 truncate text-caption text-fg-2">{foot}</span>
    </button>
  );
}

function breakdown(list: Alert[]): string {
  if (!list.length) return "None in this view";
  const m = new Map<AlertCategory, number>();
  for (const a of list) m.set(a.category, (m.get(a.category) ?? 0) + 1);
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([c, n]) => `${c} ${n}`)
    .join(" · ");
}

export function SeverityTiles({ list, sev, onSev, hidden, scope }: { list: Alert[]; sev: SevFacet; onSev: (v: SevFacet) => void; hidden: HiddenAlert[]; scope?: { cat: string; total: number } }) {
  const snoozed = hidden.filter((h) => h.kind === "snoozed").length;
  const dismissed = hidden.length - snoozed;
  const hiddenFoot = hidden.length ? [snoozed && `${snoozed} snoozed`, dismissed && `${dismissed} dismissed`].filter(Boolean).join(" · ") : "Nothing snoozed or dismissed";
  return (
    <div role="group" aria-label="Open alerts by severity. Choose one to filter the list." className="grid grid-cols-4 gap-(--adm-gap)">
      <Tile
        pressed={sev === "all"}
        onPress={() => onSev("all")}
        label={`Open: ${list.length}. Show every severity`}
        head={
          <>
            <Inbox size={16} strokeWidth={1.75} aria-hidden className="text-fg-2" />
            <span className="font-semibold text-fg">Open</span>
          </>
        }
        value={list.length}
        foot={scope ? `${scope.cat} only · ${scope.total} in all` : hiddenFoot}
      />
      {SEVERITIES.map((s) => {
        const m = SEVERITY_META[s];
        const Icon = m.icon;
        const sub = list.filter((a) => a.severity === s);
        return (
          <Tile
            key={s}
            pressed={sev === s}
            onPress={() => onSev(sev === s ? "all" : s)}
            label={`${m.label}: ${sub.length}. ${sev === s ? "Show every severity" : `Show only ${m.label.toLowerCase()}`}`}
            head={
              <>
                <Icon size={16} strokeWidth={1.75} aria-hidden className={m.iconCls} />
                <span className={cn("font-semibold", m.word)}>{m.label}</span>
              </>
            }
            value={sub.length}
            foot={breakdown(sub)}
          />
        );
      })}
    </div>
  );
}

/* ---------------- category chips ---------------- */

export function CategoryChips({ cats, counts, value, onChange }: { cats: AlertCategory[]; counts: Map<AlertCategory, number>; value: CatFacet; onChange: (v: CatFacet) => void }) {
  const total = [...counts.values()].reduce((s, n) => s + n, 0);
  const opts: { id: CatFacet; label: string; n: number }[] = [{ id: "all", label: "All", n: total }, ...cats.map((c) => ({ id: c as CatFacet, label: c, n: counts.get(c) ?? 0 }))];
  return (
    <div role="group" aria-label="Filter by category" className="flex flex-wrap items-center gap-1.5">
      {opts.map((o) => {
        const on = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on && o.id !== "all" ? "all" : o.id)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-label whitespace-nowrap transition-colors duration-(--dur-quick)",
              on ? "bg-primary text-on-primary" : "border border-hairline text-fg hover:bg-tonal",
              !on && !o.n && "text-fg-2",
            )}
          >
            {o.label}
            <span className={cn("tnum font-medium", on ? "opacity-80" : "text-fg-2")}>{o.n}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- one alert ---------------- */

const actionBtn = "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-label text-fg transition-colors duration-(--dur-instant) hover:bg-tonal";

export interface AlertRowProps {
  alert: Alert;
  rank: number;
  ds: Dataset;
  now: number;
  onSnooze: (o: SnoozeOption) => void;
  onDismiss: () => void;
}

export const AlertRow = forwardRef<HTMLAnchorElement, AlertRowProps>(function AlertRow({ alert: a, rank, ds, now, onSnooze, onDismiss }, linkRef) {
  const m = SEVERITY_META[a.severity];
  const Icon = m.icon;
  const when = whenOf(ds, a.at, now);
  const titleId = useId();
  const menuItems: MenuItem[] = [
    { kind: "heading", key: "h", label: "Snooze this alert" },
    ...snoozeOptions(now).map<MenuItem>((o) => ({ key: o.key, label: o.label, detail: `Back ${lowerDay(dayClock(ds, o.until))}`, onSelect: () => onSnooze(o) })),
  ];
  return (
    <div className="flex items-start gap-4 px-(--adm-card-pad) py-4" role="group" aria-labelledby={titleId}>
      <span aria-hidden className="mt-2.5 w-5 shrink-0 text-right text-caption text-fg-3 tnum">
        {rank}
      </span>
      <span aria-hidden className={cn("mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full", m.soft)}>
        <Icon size={20} strokeWidth={1.75} className={m.iconCls} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-caption text-fg-2">
          <span className={cn("font-semibold", m.word)}>{m.label}</span>
          <span aria-hidden>·</span>
          <span>{a.category}</span>
          <span aria-hidden>·</span>
          <time dateTime={new Date(a.at).toISOString()} title={new Date(a.at).toLocaleString("en-IN")}>
            <span className="text-fg">{when.label}</span>
            {when.rel && <span>{` ${when.tone === "now" ? "" : "· "}${when.rel}`}</span>}
          </time>
          {when.tone === "ahead" && (
            <Badge tone="outline" className="ml-1">
              Ahead
            </Badge>
          )}
          {a.category === "CV" && <SourceBadge source="CV" className="ml-1" />}
        </p>
        <p id={titleId} className="mt-1 text-body font-semibold text-fg">
          <span className="sr-only">{`Rank ${rank}, ${m.label}: `}</span>
          {a.title}
        </p>
        <p className="mt-0.5 text-label font-medium text-fg-2 tnum">{a.evidence}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1 self-center">
        <Link ref={linkRef} to={a.href} data-alert-link className={cn(actionBtn, "bg-tonal pr-2 pl-3.5 font-semibold hover:bg-tonal-strong")}>
          {a.action}
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
        </Link>
        <Menu
          label={`Snooze: ${a.title}`}
          items={menuItems}
          trigger={(p) => (
            <button {...p} type="button" className={actionBtn} aria-label={`Snooze: ${a.title}`}>
              <AlarmClock size={16} strokeWidth={1.75} aria-hidden className="text-fg-2" />
              Snooze
              <ChevronDown size={16} strokeWidth={1.75} aria-hidden className="-ml-0.5 text-fg-3" />
            </button>
          )}
        />
        <button type="button" onClick={onDismiss} className={actionBtn} aria-label={`Dismiss: ${a.title}`}>
          <X size={16} strokeWidth={1.75} aria-hidden className="text-fg-2" />
          Dismiss
        </button>
      </div>
    </div>
  );
});

/* ---------------- snoozed and dismissed ---------------- */

export function HiddenSection({
  hidden,
  elsewhere,
  ds,
  now,
  open,
  onToggle,
  onRestore,
  onRestoreAll,
}: {
  hidden: HiddenAlert[];
  elsewhere: number;
  ds: Dataset;
  now: number;
  open: boolean;
  onToggle: () => void;
  onRestore: (h: HiddenAlert) => void;
  onRestoreAll: () => void;
}) {
  const bodyId = useId();
  const snoozed = hidden.filter((h) => h.kind === "snoozed").length;
  const dismissed = hidden.length - snoozed;
  const summary = hidden.length
    ? [snoozed && `${snoozed} snoozed`, dismissed && `${dismissed} dismissed`].filter(Boolean).join(" · ")
    : "None in this range. Snoozed and dismissed alerts wait here until you restore them.";
  return (
    <section aria-label="Snoozed and dismissed alerts" className="rounded-md border border-hairline bg-surface shadow-raised">
      <div className="flex items-center gap-3 px-(--adm-card-pad) py-3">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={onToggle}
          disabled={!hidden.length}
          className="-ml-2 flex min-w-0 flex-1 items-center gap-2 rounded-xs px-2 py-1.5 text-left transition-colors hover:bg-tonal disabled:pointer-events-none"
        >
          <ChevronRight size={20} strokeWidth={1.75} aria-hidden className={cn("shrink-0 text-fg-2 transition-transform duration-(--dur-quick)", open && hidden.length > 0 && "rotate-90", !hidden.length && "opacity-40")} />
          <span className="text-headline text-fg">Snoozed and dismissed</span>
          <span className="ml-1 truncate text-label font-medium text-fg-2">{summary}</span>
        </button>
        {open && hidden.length > 1 && (
          <button type="button" onClick={onRestoreAll} className={actionBtn}>
            <RotateCcw size={16} strokeWidth={1.75} aria-hidden className="text-fg-2" />
            Restore all
          </button>
        )}
      </div>
      {open && hidden.length > 0 && (
        <div id={bodyId}>
          <ul className="border-t border-hairline">
            {hidden.map((h) => {
              const m = SEVERITY_META[h.alert.severity];
              const Icon = m.icon;
              const state =
                h.kind === "snoozed" ? `Snoozed until ${lowerDay(dayClock(ds, h.state.snoozedUntil!))}` : `Dismissed ${lowerDay(dayClock(ds, h.state.dismissedAt!))}`;
              return (
                <li key={h.alert.key} className="flex items-center gap-3 border-b border-hairline px-(--adm-card-pad) py-3 last:border-b-0">
                  <Icon size={20} strokeWidth={1.75} aria-hidden className={cn("shrink-0", m.iconCls)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-label text-fg">
                      <span className={cn("font-semibold", m.word)}>{m.label}</span>
                      <span className="text-fg-2"> · {h.alert.category} · </span>
                      <span className="font-medium">{h.alert.title}</span>
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-caption text-fg-2">
                      {h.kind === "snoozed" ? <AlarmClock size={16} strokeWidth={1.75} aria-hidden /> : <X size={16} strokeWidth={1.75} aria-hidden />}
                      {state}
                      {h.kind === "snoozed" && <span>· back in {span(h.state.snoozedUntil! - now)}</span>}
                    </p>
                  </div>
                  <button type="button" onClick={() => onRestore(h)} className={actionBtn} aria-label={`Restore: ${h.alert.title}`}>
                    <RotateCcw size={16} strokeWidth={1.75} aria-hidden className="text-fg-2" />
                    Restore
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {elsewhere > 0 && (
        <p className="border-t border-hairline px-(--adm-card-pad) py-2.5 text-caption text-fg-2">
          {elsewhere} more {elsewhere === 1 ? "alert is" : "alerts are"} snoozed or dismissed outside this date range. Widen the range to see {elsewhere === 1 ? "it" : "them"}.
        </p>
      )}
    </section>
  );
}
