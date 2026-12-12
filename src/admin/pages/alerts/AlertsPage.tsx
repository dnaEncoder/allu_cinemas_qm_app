/* /admin/alerts (plan §4.7): a ranked inbox of rule breaches. Severity tiles and category chips are
   page-local facets (al.sev, al.cat); every row carries the severity icon and word, the evidence,
   when it happened, a deep link that keeps the global filters, and Snooze / Dismiss with Undo.
   Snoozed and dismissed alerts wait in a collapsed list with Restore. Keyboard: ↑ ↓ (or J K) move
   between alerts, S snoozes for an hour, D dismisses, Enter follows the link. */
import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/cn";
import { ALERT_CATEGORIES, type Alert } from "../../metrics/alerts";
import { useAdminData, useStaleClass } from "../../metrics/hooks";
import { useAdminStore } from "../../state/store";
import { usePageParam } from "../../state/filters";
import { showToast } from "../../state/toast";
import { EmptyState, Kbd, Panel, SEVERITY_META } from "../../ui";
import { useAdminHref } from "../overview/common/links";
import { AlertRow, CategoryChips, HiddenSection, SeverityTiles } from "./parts";
import { alertsCsv, countBy, dayClock, lowerDay, snoozeOptions, useAlertInbox, useCategoryFacet, useSeverityFacet, type HiddenAlert, type SnoozeOption } from "./model";

export default function AlertsPage() {
  const { ds, range } = useAdminData();
  const stale = useStaleClass();
  const href = useAdminHref();
  const inbox = useAlertInbox();
  const { open, hidden, now } = inbox;
  const [sev, setSev] = useSeverityFacet();
  const [cat, setCat] = useCategoryFacet();
  const [hiddenOpen, setHiddenOpen] = usePageParam("al.hidden", "0");
  const snooze = useAdminStore((s) => s.snoozeAlert);
  const dismiss = useAdminStore((s) => s.dismissAlert);
  const restore = useAdminStore((s) => s.restoreAlert);

  // Facets: tiles count within the chosen category, chips count within the chosen severity.
  const inCat = useMemo(() => (cat === "all" ? open : open.filter((a) => a.category === cat)), [open, cat]);
  const inSev = useMemo(() => (sev === "all" ? open : open.filter((a) => a.severity === sev)), [open, sev]);
  const visible = useMemo(() => inCat.filter((a) => sev === "all" || a.severity === sev), [inCat, sev]);
  const catCounts = useMemo(() => countBy(inSev, (a) => a.category), [inSev]);

  /* ---- focus management: after a row leaves, focus lands on its neighbour ---- */
  const links = useRef(new Map<string, HTMLAnchorElement>());
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const pendingFocus = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const target = pendingFocus.current;
    if (target === undefined) return;
    pendingFocus.current = undefined;
    // After the menu has closed and handed focus back to a trigger that no longer exists.
    const id = window.setTimeout(() => {
      const el = target ? links.current.get(target) : null;
      (el ?? bodyRef.current)?.focus();
    }, 0);
    return () => window.clearTimeout(id);
  }, [visible]);
  const focusAfter = (a: Alert) => {
    const i = visible.findIndex((x) => x.key === a.key);
    pendingFocus.current = visible[i + 1]?.key ?? visible[i - 1]?.key ?? null;
  };

  /* ---- actions (each with an Undo toast) ---- */
  const doSnooze = (a: Alert, o: SnoozeOption) => {
    focusAfter(a);
    snooze(a.key, o.until);
    showToast({ tone: "neutral", title: `Snoozed until ${lowerDay(dayClock(ds, o.until))}`, detail: a.title, action: { label: "Undo", onAction: () => restore(a.key) } });
  };
  const doDismiss = (a: Alert) => {
    focusAfter(a);
    dismiss(a.key);
    showToast({ tone: "neutral", title: "Alert dismissed", detail: a.title, action: { label: "Undo", onAction: () => restore(a.key) } });
  };
  const rehide = (h: HiddenAlert) => (h.kind === "snoozed" ? snooze(h.alert.key, h.state.snoozedUntil!) : dismiss(h.alert.key));
  const doRestore = (h: HiddenAlert) => {
    restore(h.alert.key);
    showToast({ tone: "success", title: "Alert restored", detail: h.alert.title, action: { label: "Undo", onAction: () => rehide(h) } });
  };
  const doRestoreAll = () => {
    const list = [...hidden];
    for (const h of list) restore(h.alert.key);
    showToast({ tone: "success", title: `${list.length} alerts restored`, detail: "They are back in the open list, ranked.", action: { label: "Undo", onAction: () => list.forEach(rehide) } });
  };

  /* ---- keyboard: move between rows, S snooze 1 h, D dismiss ---- */
  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const t = e.target as HTMLElement;
    // Menus render in a portal but bubble through React: ignore anything outside the list itself.
    if (!e.currentTarget.contains(t) || e.metaKey || e.ctrlKey || e.altKey) return;
    const li = t.closest<HTMLElement>("[data-alert-key]");
    if (!li) return;
    const i = visible.findIndex((x) => x.key === li.dataset.alertKey);
    if (i < 0) return;
    const k = e.key;
    if (k === "ArrowDown" || k === "j" || k === "ArrowUp" || k === "k") {
      const n = k === "ArrowDown" || k === "j" ? Math.min(visible.length - 1, i + 1) : Math.max(0, i - 1);
      e.preventDefault();
      links.current.get(visible[n].key)?.focus();
    } else if (k === "Home" || k === "End") {
      e.preventDefault();
      links.current.get(visible[k === "Home" ? 0 : visible.length - 1].key)?.focus();
    } else if (k === "s" || k === "S") {
      e.preventDefault();
      doSnooze(visible[i], snoozeOptions(now)[0]);
    } else if (k === "d" || k === "D") {
      e.preventDefault();
      doDismiss(visible[i]);
    }
  };

  /* ---- copy ---- */
  const filtered = sev !== "all" || cat !== "all";
  const crit = visible.filter((a) => a.severity === "critical").length;
  const byCat = [...countBy(visible, (a) => a.category).entries()].sort((a, b) => b[1] - a[1]);
  const lead = byCat.filter((c) => c[1] === byCat[0]?.[1]).map((c) => c[0]);
  const leadText = lead.length === 1 ? `${lead[0]} carries the most (${byCat[0][1]})` : `${lead.slice(0, -1).join(", ")} and ${lead[lead.length - 1]} carry the most (${byCat[0]?.[1]} each)`;
  const ahead = visible.filter((a) => a.at > now + 60_000).length;
  const scope = [sev !== "all" ? SEVERITY_META[sev].label.toLowerCase() : null, cat !== "all" ? cat : null].filter(Boolean).join(" ");
  const takeaway = visible.length
    ? `${visible.length} open ${scope ? `${scope} ` : ""}alert${visible.length === 1 ? "" : "s"} in ${range.label.toLowerCase().startsWith("last") ? range.label.toLowerCase() : range.label}${crit ? `, ${crit} critical` : ""}. ${
        byCat.length > 1 && byCat[0][1] > 1 && cat === "all" ? leadText : "Worst first"
      }${ahead ? `; ${ahead} ${ahead === 1 ? "is" : "are"} still ahead tonight` : ""}.`
    : filtered
      ? "Nothing open in this view"
      : "Nothing open in this range";
  const clearFacets = () => {
    setSev("all");
    setCat("all");
  };

  return (
    <div className="space-y-(--adm-gap)">
      <div className="flex items-center gap-4">
        <p className="min-w-0 flex-1 text-label font-medium text-fg-2">
          {inbox.rulesOn} of {inbox.rulesAll} rules checked over <span className="text-fg">{range.label}</span> as of {lowerDay(dayClock(ds, now))}. Alerts read the date range only.
        </p>
        <Link to={href("/admin/settings")} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-hairline px-3.5 text-label text-fg transition-colors hover:bg-tonal">
          <SlidersHorizontal size={16} strokeWidth={1.75} aria-hidden className="text-fg-2" />
          Alert rules
        </Link>
      </div>

      <SeverityTiles list={inCat} sev={sev} onSev={setSev} hidden={hidden} scope={cat === "all" ? undefined : { cat, total: open.length }} />

      <Panel
        id="alerts-list"
        title="Open alerts"
        takeaway={takeaway}
        flush
        csv={() => ({ filename: `cineflow-alerts-${ds.days[ds.today]}`, rows: alertsCsv(visible, ds, now) })}
      >
        <div ref={bodyRef} tabIndex={-1} aria-label="Open alerts" className={cn("outline-none", stale)}>
          <div className="flex items-center gap-3 px-(--adm-card-pad) pb-3">
            <CategoryChips cats={ALERT_CATEGORIES} counts={catCounts} value={cat} onChange={setCat} />
            {filtered && (
              <button type="button" onClick={clearFacets} className="ml-auto inline-flex h-8 shrink-0 items-center rounded-full px-3 text-label text-fg underline-offset-2 hover:bg-tonal hover:underline">
                Clear filters
              </button>
            )}
          </div>
          {visible.length ? (
            <>
              <ul aria-label="Open alerts, worst first" onKeyDown={onListKey} className="relative border-t border-hairline">
                <AnimatePresence initial={false} mode="popLayout">
                  {visible.map((a, i) => (
                    <motion.li
                      key={a.key}
                      data-alert-key={a.key}
                      layout="position"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className={cn("border-b border-hairline bg-surface transition-colors last:border-b-0 hover:bg-tonal/60 focus-within:bg-tonal/60")}
                    >
                      <AlertRow
                        ref={(el) => {
                          if (el) links.current.set(a.key, el);
                          else links.current.delete(a.key);
                        }}
                        alert={a}
                        rank={i + 1}
                        ds={ds}
                        now={now}
                        onSnooze={(o) => doSnooze(a, o)}
                        onDismiss={() => doDismiss(a)}
                      />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-hairline px-(--adm-card-pad) py-2.5 text-caption text-fg-2">
                <span>Ranked by severity, then by how far past its threshold each alert is.</span>
                <span className="ml-auto inline-flex items-center gap-1.5">
                  <Kbd>↑</Kbd>
                  <Kbd>↓</Kbd> move
                  <span aria-hidden className="mx-1 text-fg-3">·</span>
                  <Kbd>S</Kbd> snooze 1 h
                  <span aria-hidden className="mx-1 text-fg-3">·</span>
                  <Kbd>D</Kbd> dismiss
                  <span aria-hidden className="mx-1 text-fg-3">·</span>
                  <Kbd>Enter</Kbd> open
                </span>
              </p>
            </>
          ) : (
            <div className="border-t border-hairline">
              <EmptyState
                icon={CircleCheck}
                title="All clear."
                body={
                  filtered
                    ? `No ${scope} alerts in this range${open.length ? `; ${open.length} other${open.length === 1 ? " is" : "s are"} open` : ""}.`
                    : hidden.length
                      ? `No rule has been breached in this range that you haven't already snoozed or dismissed.`
                      : "No rule has been breached in this range."
                }
                action={filtered && open.length ? { label: "Show all alerts", onClick: clearFacets } : undefined}
              />
            </div>
          )}
        </div>
      </Panel>

      <HiddenSection
        hidden={hidden}
        elsewhere={inbox.hiddenElsewhere}
        ds={ds}
        now={now}
        open={hiddenOpen === "1"}
        onToggle={() => setHiddenOpen(hiddenOpen === "1" ? null : "1")}
        onRestore={doRestore}
        onRestoreAll={doRestoreAll}
      />
    </div>
  );
}
