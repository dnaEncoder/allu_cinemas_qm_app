/* DataTable (plan §5.5): sticky header, sort (desc → asc → default), numbers right + tnum,
   4px inline bars, delta columns, sticky first column, row selection with a bulk bar, pinned
   total row, search, column chooser, CSV export, row count, windowed rendering above 200 rows,
   empty state inside the frame, keyboard-reachable rows. Designed to sit flush inside a Panel
   (edge cells use the card padding). */
import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ArrowDown, ArrowUp, Columns3, Download, SearchX } from "lucide-react";
import type { Delta } from "../metrics/types";
import { cn } from "@/lib/cn";
import { useDisplay } from "../state/theme";
import { DeltaText } from "./DeltaText";
import { Checkbox } from "./Checkbox";
import { SearchField } from "./SearchField";
import { Menu } from "./Menu";
import { IconBtn } from "./IconBtn";
import { downloadCsv, slug, type CsvCell } from "./csv";
import { count as fmtCount } from "../metrics/format";

export interface Column<T> {
  key: string;
  /** Plain header text (also used by the column chooser and CSV). */
  header: string;
  /** Unit in the header, not repeated per cell: "Net sales · ₹". */
  unit?: string;
  /** Header tooltip (definition). */
  headerTitle?: string;
  align?: "left" | "right" | "center";
  /** Right-aligned, tabular figures. */
  numeric?: boolean;
  /** CSS width ("12rem", "120px"). */
  width?: string;
  /** Default: true when `value` (or `delta`) is given. */
  sortable?: boolean;
  /** Raw value for sorting, CSV, search and inline bars. */
  value?: (row: T) => number | string | null | undefined;
  /** Display text when there is no `render`. */
  format?: (v: number | string, row: T) => string;
  render?: (row: T, ctx: { selected: boolean; index: number }) => ReactNode;
  /** 4px bar beside the number, 100% = column max (or `max`). Slot 1 (navy) or 2 (gold). */
  inlineBar?: { max?: number; slot?: 1 | 2 };
  /** Renders a delta cell (icon + signed value); sorts by the absolute change. */
  delta?: (row: T) => Delta | null;
  /** Keep this (first) column visible on horizontal scroll. */
  sticky?: boolean;
  /** Can be hidden from the column chooser (default true except the first column). */
  hideable?: boolean;
  defaultHidden?: boolean;
  /** Pinned total row content. */
  total?: ReactNode | ((rows: T[]) => ReactNode);
  /** CSV override. */
  csv?: (row: T) => CsvCell;
  /** Truncate long text (default true for left-aligned columns). */
  truncate?: boolean;
}

export interface DataTableProps<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  /** Accessible name and default CSV filename. */
  label: string;
  /** Search box; pass `match` for custom matching. */
  search?:
    boolean | { placeholder?: string; match?: (row: T, q: string) => boolean };
  /** Row count, column chooser and CSV (default true). */
  tools?: boolean;
  /** ["item", "items"] for the row count. */
  itemLabel?: [string, string];
  csvFilename?: string;
  selectable?: boolean;
  selected?: string[];
  onSelectedChange?: (keys: string[]) => void;
  /** Rendered in the toolbar while rows are selected. */
  bulkActions?: (keys: string[], clear: () => void) => ReactNode;
  onRowClick?: (row: T) => void;
  /** Highlighted row (drawer open on it). */
  activeKey?: string | null;
  /** Dimmed rows (unavailable items) render at 70%. */
  rowDimmed?: (row: T) => boolean;
  /** Pinned total row (columns' `total`). */
  totalRow?: boolean;
  defaultSort?: { key: string; dir: "asc" | "desc" };
  empty?: {
    title?: string;
    body?: string;
    action?: { label: string; onClick: () => void };
  };
  /** Scroll container height (CSS). Windowing needs one; default "36rem" past the threshold. */
  maxHeight?: string;
  windowThreshold?: number;
  /** Extra toolbar content (chips, filters), left of the tools. */
  toolbar?: ReactNode;
  className?: string;
}

type SortState = { key: string; dir: "asc" | "desc" } | null;

const OVERSCAN = 10;

function cmp(a: unknown, b: unknown): number {
  const an = a == null || (typeof a === "number" && !Number.isFinite(a));
  const bn = b == null || (typeof b === "number" && !Number.isFinite(b));
  if (an && bn) return 0;
  if (an) return 1;
  if (bn) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "en-IN", {
    numeric: true,
    sensitivity: "base",
  });
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  label,
  search,
  tools = true,
  itemLabel = ["row", "rows"],
  csvFilename,
  selectable,
  selected: selectedProp,
  onSelectedChange,
  bulkActions,
  onRowClick,
  activeKey,
  rowDimmed,
  totalRow,
  defaultSort,
  empty,
  maxHeight,
  windowThreshold = 200,
  toolbar,
  className,
}: DataTableProps<T>) {
  const density = useDisplay((s) => s.density);
  const rowH = density === "compact" ? 36 : 44;
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortState>(defaultSort ?? null);
  const [hidden, setHidden] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.defaultHidden).map((c) => c.key)),
  );
  const [selInner, setSelInner] = useState<string[]>([]);
  const selected = selectedProp ?? selInner;
  const setSelected = (k: string[]) => {
    if (selectedProp === undefined) setSelInner(k);
    onSelectedChange?.(k);
  };
  const [scrollTop, setScrollTop] = useState(0);
  const [viewH, setViewH] = useState(600);
  const [moreRight, setMoreRight] = useState(false);
  const measureMoreRight = (el: HTMLElement) => {
    const more = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    if (more !== moreRight) setMoreRight(more);
  };
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const visibleCols = columns.filter((c, i) => i === 0 || !hidden.has(c.key));
  const searchCfg = search ? (search === true ? {} : search) : null;

  const valueOf = (c: Column<T>, r: T): unknown =>
    c.delta ? (c.delta(r)?.abs ?? null) : c.value?.(r);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    let out = rows;
    if (t && searchCfg) {
      out = rows.filter((r) =>
        searchCfg.match
          ? searchCfg.match(r, t)
          : columns.some((c) =>
              String(c.value?.(r) ?? "")
                .toLowerCase()
                .includes(t),
            ),
      );
    }
    if (sort) {
      const c = columns.find((x) => x.key === sort.key);
      if (c) {
        const m = sort.dir === "asc" ? 1 : -1;
        out = [...out].sort((a, b) => {
          const va = valueOf(c, a);
          const vb = valueOf(c, b);
          const nullA = va == null;
          const nullB = vb == null;
          if (nullA || nullB) return cmp(va, vb); // nulls last either way
          return m * cmp(va, vb);
        });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, sort, columns, searchCfg?.match]);

  const barMax = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of columns) {
      if (!c.inlineBar) continue;
      if (c.inlineBar.max != null) m[c.key] = c.inlineBar.max;
      else {
        let mx = 0;
        for (const r of rows) {
          const v = c.value?.(r);
          if (typeof v === "number" && Number.isFinite(v))
            mx = Math.max(mx, Math.abs(v));
        }
        m[c.key] = mx;
      }
    }
    return m;
  }, [columns, rows]);

  const windowed = filtered.length > windowThreshold;
  const height = maxHeight ?? (windowed ? "36rem" : undefined);
  let start = 0;
  let end = filtered.length;
  if (windowed) {
    start = Math.max(0, Math.floor(scrollTop / rowH) - OVERSCAN);
    end = Math.min(
      filtered.length,
      Math.ceil((scrollTop + viewH) / rowH) + OVERSCAN,
    );
  }
  const slice = filtered.slice(start, end);

  const cycleSort = (key: string) => {
    setSort((s) =>
      !s || s.key !== key
        ? { key, dir: "desc" }
        : s.dir === "desc"
          ? { key, dir: "asc" }
          : (defaultSort ?? null),
    );
  };

  const selSet = new Set(selected);
  const filteredKeys = filtered.map(rowKey);
  const allSel =
    filteredKeys.length > 0 && filteredKeys.every((k) => selSet.has(k));
  const someSel = filteredKeys.some((k) => selSet.has(k));

  const exportCsv = () => {
    const cols = visibleCols;
    const head = cols.map((c) =>
      c.unit ? `${c.header} (${c.unit})` : c.header,
    );
    const body = filtered.map((r) =>
      cols.map((c) => {
        if (c.csv) return c.csv(r);
        if (c.delta) return c.delta(r)?.abs ?? null;
        const v = c.value?.(r);
        return v == null ? null : (v as CsvCell);
      }),
    );
    downloadCsv(csvFilename ?? slug(label), [head, ...body]);
  };

  const focusRow = (from: HTMLElement, dir: 1 | -1) => {
    const all = Array.from(
      from.closest("tbody")?.querySelectorAll<HTMLElement>("tr[data-row]") ??
        [],
    );
    const i = all.indexOf(from);
    all[i + dir]?.focus();
  };

  const edgeL = "first:pl-(--adm-card-pad)";
  const edgeR = "last:pr-(--adm-card-pad)";
  const showToolbar = !!(
    searchCfg ||
    tools ||
    toolbar ||
    (selectable && selected.length)
  );
  const countText = q
    ? `${fmtCount(filtered.length)} of ${fmtCount(rows.length)} ${rows.length === 1 ? itemLabel[0] : itemLabel[1]}`
    : `${fmtCount(rows.length)} ${rows.length === 1 ? itemLabel[0] : itemLabel[1]}`;

  const alignCls = (c: Column<T>) =>
    c.align === "center"
      ? "text-center"
      : c.align === "right" || (c.numeric && c.align !== "left")
        ? "text-right"
        : "text-left";

  const renderCell = (
    c: Column<T>,
    r: T,
    idx: number,
    isSel: boolean,
  ): ReactNode => {
    if (c.render) return c.render(r, { selected: isSel, index: idx });
    if (c.delta)
      return (
        <DeltaText
          delta={c.delta(r)}
          size="sm"
          hidePeriod
          className="justify-end"
        />
      );
    const v = c.value?.(r);
    const text =
      v == null || (typeof v === "number" && !Number.isFinite(v))
        ? "—"
        : c.format
          ? c.format(v, r)
          : typeof v === "number"
            ? fmtCount(v)
            : v;
    if (c.inlineBar && typeof v === "number") {
      const mx = barMax[c.key] || 1;
      const w = Math.max(0, Math.min(1, Math.abs(v) / mx));
      return (
        <span className="inline-flex w-full items-center justify-end gap-2.5">
          <span aria-hidden className="relative h-1 w-14 shrink-0">
            <span
              className={cn(
                "absolute inset-y-0 left-0 rounded-full",
                c.inlineBar.slot === 2 ? "bg-viz-2" : "bg-viz-1",
              )}
              style={{ width: `${w * 100}%`, minWidth: v ? 2 : 0 }}
            />
          </span>
          <span className="min-w-12">{text}</span>
        </span>
      );
    }
    return text;
  };

  return (
    <div className={cn("min-w-0", className)}>
      {showToolbar && (
        <div className="flex min-h-11 flex-wrap items-center gap-2 px-(--adm-card-pad) pb-3">
          {selectable && selected.length > 0 ? (
            <div className="flex min-h-9 flex-1 flex-wrap items-center gap-2 rounded-xs bg-accent-soft px-3 py-1">
              <span className="text-label text-fg">
                {fmtCount(selected.length)} selected
              </span>
              <span className="h-4 w-px bg-hairline" aria-hidden />
              {bulkActions?.(selected, () => setSelected([]))}
              <button
                type="button"
                onClick={() => setSelected([])}
                className="ml-auto inline-flex h-8 items-center rounded-full px-3 text-label text-fg hover:bg-tonal"
              >
                Clear selection
              </button>
            </div>
          ) : (
            <>
              {searchCfg && (
                <SearchField
                  value={q}
                  onChange={setQ}
                  label={searchCfg.placeholder ?? `Search ${itemLabel[1]}`}
                  className="w-64"
                />
              )}
              {toolbar}
              {tools && (
                <div className="ml-auto flex items-center gap-1">
                  <span
                    className="mr-2 text-caption text-fg-2 tnum"
                    aria-live="polite"
                  >
                    {countText}
                  </span>
                  <Menu
                    label="Columns"
                    placement="bottom-end"
                    items={[
                      { kind: "heading", key: "h", label: "Columns" },
                      ...columns.slice(1).map((c) => ({
                        key: c.key,
                        label: c.header,
                        checked: !hidden.has(c.key),
                        keepOpen: true,
                        disabled: c.hideable === false,
                        reason:
                          c.hideable === false ? "Always shown" : undefined,
                        onSelect: () =>
                          setHidden((h) => {
                            const n = new Set(h);
                            if (n.has(c.key)) n.delete(c.key);
                            else n.add(c.key);
                            return n;
                          }),
                      })),
                    ]}
                    trigger={(p) => (
                      <IconBtn
                        {...p}
                        icon={Columns3}
                        label="Choose columns"
                        size="sm"
                      />
                    )}
                  />
                  <IconBtn
                    icon={Download}
                    label="Download CSV"
                    size="sm"
                    onClick={exportCsv}
                  />
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div className="relative">
        <div
          ref={(el) => {
            scrollRef.current = el;
            if (el && el.clientHeight && el.clientHeight !== viewH)
              setViewH(el.clientHeight);
            if (el) measureMoreRight(el);
          }}
          onScroll={(e) => {
            if (windowed) setScrollTop(e.currentTarget.scrollTop);
            measureMoreRight(e.currentTarget);
          }}
          className={cn(
            "adm-scroll relative overflow-auto",
            height && "overflow-y-auto",
          )}
          style={{ maxHeight: height }}
        >
          <table
            aria-label={label}
            aria-rowcount={windowed ? filtered.length + 1 : undefined}
            className="w-full border-separate border-spacing-0 text-body"
          >
            <thead className="sticky top-0 z-3">
              <tr>
                {selectable && (
                  <th
                    scope="col"
                    className={cn(
                      "sticky left-0 z-4 w-10 border-b border-hairline bg-surface py-0 pr-1",
                      edgeL,
                    )}
                  >
                    <Checkbox
                      label={allSel ? "Deselect all" : "Select all"}
                      hideLabel
                      checked={allSel ? true : someSel ? "mixed" : false}
                      onChange={() =>
                        setSelected(
                          allSel
                            ? selected.filter((k) => !filteredKeys.includes(k))
                            : Array.from(
                                new Set([...selected, ...filteredKeys]),
                              ),
                        )
                      }
                    />
                  </th>
                )}
                {visibleCols.map((c, ci) => {
                  const sortable = c.sortable ?? !!(c.value || c.delta);
                  const active = sort?.key === c.key;
                  const sticky = ci === 0 && c.sticky;
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      aria-sort={
                        active
                          ? sort!.dir === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                      title={c.headerTitle}
                      style={{ width: c.width, minWidth: c.width }}
                      className={cn(
                        "h-9 border-b border-hairline bg-surface px-3 align-middle text-overline whitespace-nowrap text-fg-2",
                        alignCls(c),
                        !selectable && edgeL,
                        edgeR,
                        sticky &&
                          (selectable
                            ? "sticky left-10 z-4"
                            : "sticky left-0 z-4"),
                      )}
                    >
                      {sortable ? (
                        <button
                          type="button"
                          onClick={() => cycleSort(c.key)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-xs uppercase hover:text-fg",
                            active && "text-fg",
                            alignCls(c) === "text-right" && "flex-row-reverse",
                          )}
                        >
                          <span>
                            {c.header}
                            {c.unit && (
                              <span className="font-medium normal-case text-fg-3">
                                {" "}
                                · {c.unit}
                              </span>
                            )}
                          </span>
                          <span
                            aria-hidden
                            className="inline-flex size-3.5 items-center justify-center"
                          >
                            {active ? (
                              sort!.dir === "asc" ? (
                                <ArrowUp size={16} strokeWidth={1.75} />
                              ) : (
                                <ArrowDown size={16} strokeWidth={1.75} />
                              )
                            ) : null}
                          </span>
                        </button>
                      ) : (
                        <span>
                          {c.header}
                          {c.unit && (
                            <span className="font-medium normal-case text-fg-3">
                              {" "}
                              · {c.unit}
                            </span>
                          )}
                        </span>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleCols.length + (selectable ? 1 : 0)}
                    className="px-(--adm-card-pad)"
                  >
                    <div className="my-3 flex flex-col items-center justify-center rounded-xs bg-surface-muted px-6 py-10 text-center">
                      <SearchX
                        size={24}
                        strokeWidth={1.75}
                        aria-hidden
                        className="text-fg-3"
                      />
                      <p className="mt-2 text-label text-fg">
                        {q
                          ? `No ${itemLabel[1]} match “${q}”`
                          : (empty?.title ??
                            `No ${itemLabel[1]} match these filters`)}
                      </p>
                      {!q && empty?.body && (
                        <p className="mt-0.5 max-w-sm text-caption text-fg-2">
                          {empty.body}
                        </p>
                      )}
                      {q ? (
                        <button
                          type="button"
                          onClick={() => setQ("")}
                          className="mt-2 inline-flex h-8 items-center rounded-full px-3 text-label text-fg hover:bg-tonal hover:underline"
                        >
                          Clear search
                        </button>
                      ) : (
                        empty?.action && (
                          <button
                            type="button"
                            onClick={empty.action.onClick}
                            className="mt-2 inline-flex h-8 items-center rounded-full px-3 text-label text-fg hover:bg-tonal hover:underline"
                          >
                            {empty.action.label}
                          </button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                <>
                  {windowed && start > 0 && (
                    <tr aria-hidden style={{ height: start * rowH }} />
                  )}
                  {slice.map((r, i) => {
                    const idx = start + i;
                    const k = rowKey(r);
                    const isSel = selSet.has(k);
                    const isActive = activeKey === k;
                    const dim = rowDimmed?.(r);
                    const markBar = isSel || isActive;
                    const stickyBg =
                      isSel || isActive
                        ? "bg-surface bg-[linear-gradient(var(--accent-soft),var(--accent-soft))]"
                        : "bg-surface group-hover:bg-[linear-gradient(var(--tonal),var(--tonal))]";
                    return (
                      <tr
                        key={k}
                        data-row=""
                        aria-rowindex={windowed ? idx + 2 : undefined}
                        aria-selected={selectable ? isSel : undefined}
                        tabIndex={onRowClick ? 0 : undefined}
                        onClick={onRowClick ? () => onRowClick(r) : undefined}
                        onKeyDown={
                          onRowClick
                            ? (e: KeyboardEvent<HTMLTableRowElement>) => {
                                if (e.target !== e.currentTarget) return;
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  onRowClick(r);
                                } else if (
                                  e.key === "ArrowDown" ||
                                  e.key === "ArrowUp"
                                ) {
                                  e.preventDefault();
                                  focusRow(
                                    e.currentTarget,
                                    e.key === "ArrowDown" ? 1 : -1,
                                  );
                                }
                              }
                            : undefined
                        }
                        style={{ height: rowH }}
                        className={cn(
                          "group outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
                          onRowClick && "cursor-pointer",
                          isSel || isActive
                            ? "bg-accent-soft"
                            : "hover:bg-tonal",
                        )}
                      >
                        {selectable && (
                          <td
                            className={cn(
                              "sticky left-0 z-1 w-10 border-b border-hairline py-0 pr-1",
                              edgeL,
                              stickyBg,
                            )}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {markBar && (
                              <span
                                aria-hidden
                                className="absolute inset-y-0 left-0 w-0.75 bg-mark"
                              />
                            )}
                            <Checkbox
                              label={`Select row ${idx + 1}`}
                              hideLabel
                              checked={isSel}
                              onChange={() =>
                                setSelected(
                                  isSel
                                    ? selected.filter((x) => x !== k)
                                    : [...selected, k],
                                )
                              }
                            />
                          </td>
                        )}
                        {visibleCols.map((c, ci) => {
                          const sticky = ci === 0 && c.sticky;
                          const trunc =
                            c.truncate ?? (!c.numeric && c.align !== "right");
                          return (
                            <td
                              key={c.key}
                              className={cn(
                                "border-b border-hairline px-3 py-0 align-middle",
                                !sticky && "relative",
                                alignCls(c),
                                c.numeric && "tnum",
                                density === "compact"
                                  ? "text-label font-medium"
                                  : "text-body",
                                !selectable && edgeL,
                                edgeR,
                                sticky &&
                                  cn(
                                    selectable
                                      ? "sticky left-10 z-1"
                                      : "sticky left-0 z-1",
                                    stickyBg,
                                  ),
                                dim && "opacity-70",
                                trunc && "max-w-0",
                              )}
                              style={{ width: c.width }}
                            >
                              {!selectable && ci === 0 && markBar && (
                                <span
                                  aria-hidden
                                  className="absolute inset-y-0 left-0 w-0.75 bg-mark"
                                />
                              )}
                              {trunc ? (
                                <div className="truncate">
                                  {renderCell(c, r, idx, isSel)}
                                </div>
                              ) : (
                                renderCell(c, r, idx, isSel)
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                  {windowed && end < filtered.length && (
                    <tr
                      aria-hidden
                      style={{ height: (filtered.length - end) * rowH }}
                    />
                  )}
                </>
              )}
            </tbody>
            {totalRow && filtered.length > 0 && (
              <tfoot className="sticky bottom-0 z-2">
                <tr style={{ height: rowH }}>
                  {selectable && (
                    <td
                      className={cn(
                        "sticky left-0 z-3 border-t border-hairline bg-surface",
                        edgeL,
                      )}
                    />
                  )}
                  {visibleCols.map((c, ci) => {
                    const t =
                      typeof c.total === "function"
                        ? c.total(filtered)
                        : c.total;
                    const sticky = ci === 0 && c.sticky;
                    return (
                      <td
                        key={c.key}
                        className={cn(
                          "border-t border-hairline bg-surface px-3 align-middle font-semibold text-fg",
                          density === "compact" ? "text-label" : "text-body",
                          alignCls(c),
                          c.numeric && "tnum",
                          !selectable && edgeL,
                          edgeR,
                          sticky &&
                            (selectable
                              ? "sticky left-10 z-3"
                              : "sticky left-0 z-3"),
                        )}
                      >
                        {t ?? (ci === 0 ? "Total" : null)}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {/* Wide tables scroll sideways; a fade on the right edge says there is more. */}
        {moreRight && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-l from-surface to-transparent"
          />
        )}
      </div>
    </div>
  );
}
