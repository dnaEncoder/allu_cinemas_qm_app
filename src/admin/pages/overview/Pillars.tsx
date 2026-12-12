/* Overview · pillar row (plan §4.1): Sales, Operations, Efficiency, Guests. Each pillar is one lead
   metric (figure, delta, sparkline or target bullet) and three secondary rows. Every row links to the
   page that owns the metric, with the filters intact, and prints the registry value that page prints. */
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { Bullet, Sparkline } from "../../charts";
import { DeltaText, InfoPopover, SourceBadges, StatusLabel } from "../../ui";
import * as F from "../../metrics/format";
import { useAdminData, useMetrics } from "../../metrics/hooks";
import type { MetricValue } from "../../metrics/types";
import type { SourceId } from "../../data/types";
import { useAdminHref } from "./common/links";

interface PillarDef {
  key: string;
  title: string;
  path: string;
  lead: string;
  rows: { id: string; path?: string; secondary?: string; label?: string }[];
}

const PILLARS: PillarDef[] = [
  { key: "sales", title: "Sales", path: "/admin/sales", lead: "net_sales", rows: [{ id: "sph" }, { id: "strike_rate" }, { id: "aov" }] },
  { key: "ops", title: "Operations", path: "/admin/operations", lead: "served_in_interval", rows: [{ id: "fulfil_time", secondary: "fulfil_time_p90" }, { id: "accuracy" }, { id: "missed_interval" }] },
  { key: "eff", title: "Efficiency", path: "/admin/operations", lead: "contribution_pct", rows: [{ id: "sales_per_labour_hr", label: "Per labour hour" }, { id: "contribution_per_interval_min", path: "/admin/explore", label: "Interval ₹/min" }, { id: "labour_pct" }] },
  { key: "guests", title: "Guests", path: "/admin/guests", lead: "rating", rows: [{ id: "repeat_rate" }, { id: "app_share", path: "/admin/sales" }, { id: "app_conversion" }] },
];

function sourcesOf(ms: MetricValue[]): SourceId[] {
  const all = new Set<SourceId>();
  for (const m of ms) for (const s of m.def.sources) if (s !== "RCP" && s !== "CFG") all.add(s);
  return [...all];
}

function Lead({ m, pillar, period }: { m: MetricValue; pillar: PillarDef; period: string | undefined }) {
  const { range } = useAdminData();
  const isSales = m.id === "net_sales";
  const svt = useMetrics(["sales_vs_target"], { noSpark: true, noCompare: true })[0];
  const salesTarget = isSales && m.value != null && svt.value ? m.value / svt.value : null;
  const below = m.target != null && m.value != null && (m.def.direction === "up" ? m.value < m.target : m.value > m.target);
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className={cn("adm-figure", m.na ? "text-fg-3" : "text-fg")}>{m.na ? "n/a" : m.display}</span>
        {m.target != null && !isSales && m.value != null && (
          <StatusLabel severity={below ? "warning" : "ok"} variant="chip" size="sm">
            {below ? `${m.def.direction === "up" ? "Below" : "Above"} ${m.def.format(m.target)}` : "On target"}
          </StatusLabel>
        )}
      </div>
      <div className="mt-1 min-h-5">{m.na ? <span className="text-label text-fg-2">{m.na}</span> : <DeltaText delta={m.delta} period={period} />}</div>
      <div className="mt-3">
        {isSales && salesTarget != null && m.value != null ? (
          <>
            <Bullet value={m.value} target={salesTarget} compare={m.compare ?? undefined} format={(v) => F.inrCompact(v)} label="Net sales against target" />
            <p className="mt-1 text-caption text-fg-2">
              {F.pct(m.value / salesTarget, 0)} of the {F.inrCompact(salesTarget)} target for these {range.to - range.from + 1} days
            </p>
          </>
        ) : m.spark.some((v) => v != null) ? (
          <Sparkline points={m.spark} height={28} ariaLabel={`${m.def.name} trend in ${pillar.title}`} hover format={(v) => m.def.format(v)} />
        ) : (
          <div className="h-7" />
        )}
      </div>
    </div>
  );
}

function Pillar({ p }: { p: PillarDef }) {
  const href = useAdminHref();
  const { compareLabel } = useAdminData();
  const ids = [p.lead, ...p.rows.flatMap((r) => (r.secondary ? [r.id, r.secondary] : [r.id]))];
  const ms = useMetrics(ids);
  const by = Object.fromEntries(ms.map((m) => [m.id, m]));
  const lead = by[p.lead];
  return (
    <section aria-labelledby={`pillar-${p.key}`} className="col-span-12 flex min-w-0 flex-col rounded-md sm:col-span-6 min-[90rem]:col-span-3 border border-hairline bg-surface p-(--adm-card-pad) shadow-raised">
      <header className="flex items-center gap-2">
        <Link id={`pillar-${p.key}`} to={href(p.path)} className="group inline-flex items-center gap-1 text-overline text-fg-2 hover:text-fg">
          {p.title}
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden className="text-fg-3 transition-transform group-hover:translate-x-0.5" />
        </Link>
        <span className="ml-auto">
          <SourceBadges sources={sourcesOf(ms)} className="flex-nowrap" />
        </span>
      </header>
      <div className="mt-2 flex items-center gap-1.5">
        <Link to={href(p.path)} className="text-label text-fg-2 hover:text-fg hover:underline">
          {lead.def.name}
        </Link>
        <InfoPopover def={{ name: lead.def.name, definition: lead.def.definition, formula: lead.def.formula, sources: lead.def.sources }} />
      </div>
      <div className="mt-1">
        <Lead m={lead} pillar={p} period={compareLabel ?? undefined} />
      </div>
      <ul className="mt-4 border-t border-hairline">
        {p.rows.map((r) => {
          const m = by[r.id];
          const sec = r.secondary ? by[r.secondary] : null;
          return (
            <li key={r.id} className="border-b border-hairline last:border-b-0">
              <Link to={href(r.path ?? p.path)} className="group -mx-2 flex min-h-11 items-center gap-2 rounded-xs px-2 py-1.5 transition-colors hover:bg-tonal">
                <span className="min-w-0 flex-1 truncate text-label text-fg-2 group-hover:text-fg" title={m.def.definition}>
                  {r.label ?? m.def.short ?? m.def.name}
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  <span className={cn("text-body font-semibold tnum whitespace-nowrap", m.na ? "text-fg-3" : "text-fg")}>
                    {m.na ? "n/a" : m.display}
                    {sec && sec.value != null && !m.na && <span className="ml-1 text-caption font-medium text-fg-2">p90 {sec.display}</span>}
                  </span>
                  {m.na ? <span className="text-caption text-fg-2">{m.na}</span> : <DeltaText delta={m.delta} size="sm" hidePeriod />}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function PillarRow() {
  return (
    <div className="grid grid-cols-12 gap-(--adm-gap)" role="group" aria-label="Period health in four pillars">
      {PILLARS.map((p) => (
        <Pillar key={p.key} p={p} />
      ))}
    </div>
  );
}
