/* Panel: the card every chart and table sits in (plan §5.3).
   Header: title + generated takeaway on the left; source badges, a local control and the ⋯ menu
   (Table view, Download CSV, Open in Explore, Copy link) on the right. Optional legend row,
   footnote, honesty badges (Estimate / Projection / Preview), layout-true loading and an inline
   empty state that keeps the frame. */
import { useState, type ReactNode } from "react";
import { BarChart3, Download, Ellipsis, Link2, SearchX, Sparkles, Table2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { SourceId } from "../data/types";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/Skeleton";
import { SourceBadges } from "./SourceBadge";
import { Badge } from "./Badge";
import { Menu, type MenuItem } from "./Menu";
import { IconBtn } from "./IconBtn";
import { downloadCsv, slug, type CsvCell } from "./csv";
import { showToast } from "../state/toast";
import { SPAN, type Span } from "./styles";

export interface PanelCsv {
  filename: string;
  rows: CsvCell[][];
}

export interface PanelProps {
  title: ReactNode;
  /** The finding, in one sentence (generated from the data; never "Sales over time"). */
  takeaway?: ReactNode;
  sources?: SourceId[];
  /** Local control in the header (granularity, metric toggle). */
  controls?: ReactNode;
  /** Legend row above the plot (only for ≥ 2 series). */
  legend?: ReactNode;
  /** Caption under the content: n, caveats, method notes. */
  footnote?: ReactNode;
  /** Honesty badges. */
  estimate?: boolean;
  projection?: boolean;
  preview?: boolean;
  /** CSV export (real download). */
  csv?: () => PanelCsv;
  /** Adds "Open in Explore" (in-app href with the equivalent state). */
  exploreHref?: string;
  /** Anchor id; enables "Copy link to this card". */
  id?: string;
  /** Extra ⋯ menu items (appended). */
  menuItems?: MenuItem[];
  /** Grid span inside a PanelGrid. */
  span?: Span;
  /** Show the table-view toggle (default: true when children is a function). */
  tableToggle?: boolean;
  /** Controlled table view. */
  tableView?: boolean;
  onTableViewChange?: (v: boolean) => void;
  loading?: boolean;
  /** Inline empty state that keeps the frame. `true` uses the default copy. */
  empty?: boolean | { title?: string; body?: string; icon?: LucideIcon };
  onClearFilters?: () => void;
  /** Body height for loading / empty states (px), so nothing jumps. Default 240. */
  bodyHeight?: number;
  /** Remove body padding (full-bleed tables). */
  flush?: boolean;
  className?: string;
  bodyClassName?: string;
  children?: ReactNode | ((s: { tableView: boolean }) => ReactNode);
}

export function Panel({
  title,
  takeaway,
  sources,
  controls,
  legend,
  footnote,
  estimate,
  projection,
  preview,
  csv,
  exploreHref,
  id,
  menuItems,
  span,
  tableToggle,
  tableView: tableViewProp,
  onTableViewChange,
  loading,
  empty,
  onClearFilters,
  bodyHeight = 240,
  flush,
  className,
  bodyClassName,
  children,
}: PanelProps) {
  const [tvInner, setTvInner] = useState(false);
  const tableView = tableViewProp ?? tvInner;
  const setTableView = (v: boolean) => {
    if (tableViewProp === undefined) setTvInner(v);
    onTableViewChange?.(v);
  };
  const canToggle = tableToggle ?? typeof children === "function";
  const titleText = typeof title === "string" ? title : "chart";

  const items: MenuItem[] = [];
  if (canToggle)
    items.push({
      key: "table",
      label: tableView ? "Chart view" : "Table view",
      icon: tableView ? BarChart3 : Table2,
      onSelect: () => setTableView(!tableView),
    });
  if (csv)
    items.push({
      key: "csv",
      label: "Download CSV",
      icon: Download,
      onSelect: () => {
        const c = csv();
        downloadCsv(c.filename || slug(titleText), c.rows);
      },
    });
  if (exploreHref) items.push({ key: "explore", label: "Open in Explore", icon: Sparkles, href: exploreHref });
  if (id)
    items.push({
      key: "link",
      label: "Copy link to this card",
      icon: Link2,
      onSelect: () => {
        const url = `${window.location.origin}${window.location.pathname}${window.location.search}#${id}`;
        navigator.clipboard?.writeText(url).then(
          () => showToast({ tone: "success", title: "Link copied", detail: "It opens this view with the same filters." }),
          () => showToast({ tone: "error", title: "Couldn't copy the link" }),
        );
      },
    });
  if (menuItems?.length) {
    if (items.length) items.push({ kind: "separator", key: "sep-extra" });
    items.push(...menuItems);
  }

  const emptyCfg = empty ? (empty === true ? {} : empty) : null;
  const EmptyIcon = emptyCfg?.icon ?? SearchX;

  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-title` : undefined}
      className={cn(
        "flex min-w-0 scroll-mt-28 flex-col rounded-md border border-hairline bg-surface p-(--adm-card-pad) shadow-raised",
        span && SPAN[span],
        className,
      )}
    >
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {loading ? (
            <>
              <Skeleton shape="line" className="mt-1 h-4 w-40" />
              <Skeleton shape="line" className="mt-2.5 h-3 w-72 max-w-full" />
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <h3 id={id ? `${id}-title` : undefined} className="text-headline text-fg">
                  {title}
                </h3>
                {estimate && (
                  <Badge tone="outline" dashed title="Estimated from related measurements">
                    Estimate
                  </Badge>
                )}
                {projection && (
                  <Badge tone="outline" dashed title="A projection from assumptions you set">
                    Projection
                  </Badge>
                )}
                {preview && (
                  <Badge tone="outline" dashed title="Simulated until the feed goes live">
                    Simulated
                  </Badge>
                )}
              </div>
              {takeaway && <p className="mt-0.5 text-label font-medium text-fg-2">{takeaway}</p>}
            </>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {sources && sources.length > 0 && <SourceBadges sources={sources} />}
          {controls}
          {items.length > 0 && (
            <Menu
              label={`${titleText}: options`}
              items={items}
              trigger={(p) => <IconBtn {...p} icon={Ellipsis} label={`More options for ${titleText}`} size="sm" className="-mr-1.5" />}
            />
          )}
        </div>
      </header>

      {legend && !loading && !emptyCfg && !tableView && <div className="mt-3">{legend}</div>}

      <div className={cn("relative min-w-0 flex-1", flush ? cn("mt-3 -mx-(--adm-card-pad)", !(footnote && !loading) && "-mb-(--adm-card-pad)") : "mt-3", bodyClassName)}>
        {loading ? (
          <div aria-hidden className="animate-fade-in-late" style={{ height: bodyHeight }}>
            <Skeleton className="h-full w-full rounded-xs" />
          </div>
        ) : emptyCfg ? (
          <div className="flex flex-col items-center justify-center rounded-xs bg-surface-muted px-6 text-center" style={{ minHeight: bodyHeight }}>
            <EmptyIcon size={24} strokeWidth={1.75} aria-hidden className="text-fg-3" />
            <p className="mt-2 text-label text-fg">{emptyCfg.title ?? "No orders match these filters"}</p>
            {emptyCfg.body && <p className="mt-0.5 max-w-sm text-caption text-fg-2">{emptyCfg.body}</p>}
            {onClearFilters && (
              <button type="button" onClick={onClearFilters} className="mt-2 inline-flex h-8 items-center rounded-full px-3 text-label text-fg underline-offset-2 hover:bg-tonal hover:underline">
                Clear filters
              </button>
            )}
          </div>
        ) : typeof children === "function" ? (
          children({ tableView })
        ) : (
          children
        )}
      </div>

      {footnote && !loading && <p className="mt-3 text-caption text-fg-2">{footnote}</p>}
    </section>
  );
}

/** 12-column grid for panels; gap = var(--adm-gap) (24 at ≥1440, 16 below). */
export function PanelGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-12 gap-(--adm-gap)", className)}>{children}</div>;
}
