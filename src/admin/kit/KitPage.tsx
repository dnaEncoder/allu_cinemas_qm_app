/* /admin/_kit (dev only, not in the sidebar): the foundation's proof. Build and recompute timings,
   the dataset invariant report, the propagation test (three Manage edits with before/after and Undo),
   palette swatches on the page surface and the plot well, every chart primitive on real data, and
   every UI component. */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CircleCheck, OctagonAlert, Undo2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { checkInvariants, type InvariantResult } from "../data/invariants";
import { aggregate } from "../metrics/aggregate";
import { useAdminData } from "../metrics/hooks";
import * as F from "../metrics/format";
import { METRICS } from "../metrics/registry";
import { useClock } from "../state/clock";
import { useAdminStore } from "../state/store";
import { useDisplay } from "../state/theme";
import { ChartGallery } from "./ChartGallery";
import { datasetFixtures } from "./fixtures";
import { PROP_EDITS, applyEdit, diffRows, propagationSnapshot, type PropEditId, type PropagationRow } from "./propagation";
import { UiGallery } from "./UiGallery";

export function KitPage() {
  const data = useAdminData();
  const { ds } = data;
  const theme = useDisplay((s) => s.theme);
  const fx = useMemo(() => datasetFixtures(data), [data]);

  return (
    <div className="space-y-8" data-kit>
      <div className="flex items-end justify-between gap-6">
        <div>
          <p className="text-overline text-fg-3">Foundation · Phase 1</p>
          <h2 className="mt-1 text-title-2 text-fg">Chart and UI kit</h2>
          <p className="mt-1 max-w-3xl text-body text-fg-2">
            Every chart primitive on the real dataset ({ds.id}), every admin UI component, and the checks behind them. Theme: {theme === "lobby" ? "Lobby (light)" : "Auditorium (dark)"}.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-6">
        <Timings />
        <Invariants />
      </div>
      <Propagation />
      <Swatches />

      <section aria-labelledby="kit-charts" className="space-y-4">
        <h2 id="kit-charts" className="text-title-3 text-fg">
          Charts
        </h2>
        <ChartGallery fx={fx} />
      </section>

      <section aria-labelledby="kit-ui" className="space-y-4">
        <h2 id="kit-ui" className="text-title-3 text-fg">
          UI components
        </h2>
        <UiGallery withToastHost={false} />
      </section>
    </div>
  );
}
export default KitPage;

/* ---------------- shared card ---------------- */

function Card({ title, sub, span = 12, children, className }: { title: string; sub?: ReactNode; span?: 4 | 5 | 6 | 7 | 8 | 12; children: ReactNode; className?: string }) {
  const spanClass = { 4: "col-span-4", 5: "col-span-5", 6: "col-span-6", 7: "col-span-7", 8: "col-span-8", 12: "col-span-12" }[span];
  return (
    <section className={cn("min-w-0 rounded-md border border-hairline bg-surface p-5 shadow-raised", spanClass, className)}>
      <header className="mb-4">
        <h3 className="text-headline text-fg">{title}</h3>
        {sub && <p className="mt-0.5 text-label text-fg-2">{sub}</p>}
      </header>
      {children}
    </section>
  );
}

/* ---------------- timings ---------------- */

function Timings() {
  const { ds, ctx, filters } = useAdminData();
  const [t, setT] = useState<{ tiles: number; chart: number; table: number } | null>(null);
  useEffect(() => {
    const id = window.setTimeout(() => {
      // A filter change: Screen 1 only. Tiles need the total and its compare; a time chart needs the day grain.
      const f = { ...filters, screens: [1] };
      const cf = { ...f, from: Math.max(0, f.from - 28), to: f.to - 28 };
      aggregate(ctx, { ...f, screens: [2] }, "total"); // warm the JIT on a different key
      const a0 = performance.now();
      aggregate(ctx, f, "total");
      aggregate(ctx, cf, "total");
      const a1 = performance.now();
      aggregate(ctx, f, "day");
      const a2 = performance.now();
      aggregate(ctx, f, "item");
      const a3 = performance.now();
      setT({ tiles: a1 - a0, chart: a2 - a1, table: a3 - a2 });
    }, 300);
    return () => window.clearTimeout(id);
  }, [ctx, filters]);
  const row = (label: string, v: number | null, limit: number) => (
    <div className="flex items-center gap-4 border-t border-hairline py-2.5 first:border-t-0">
      <span className="min-w-0 flex-1">
        <span className="block text-label text-fg">{label}</span>
        <span className="block text-caption text-fg-2">Budget {limit} ms</span>
      </span>
      <span className="adm-figure-sm shrink-0 whitespace-nowrap text-fg tnum">{v == null ? "…" : `${v.toFixed(1)} ms`}</span>
      {v != null ? <Verdict ok={v < limit} label={v < limit ? "Pass" : "Over"} /> : <span className="w-14" />}
    </div>
  );
  return (
    <Card title="Build and recompute" sub={`Seed ${ds.seed} · today ${F.dateWithDay(ds.days[ds.today])} · clock ${F.clock(ctx.now)} · ${F.count(ds.orders.length)} orders, ${F.count(ds.lines.length)} lines, ${F.count(ds.shows.length)} shows`} span={5}>
      {row("Dataset build (91 days, all sources)", ds.buildMs, 400)}
      {row("Filter recompute: tiles (total + compare)", t?.tiles ?? null, 30)}
      {row("Filter recompute: daily chart", t?.chart ?? null, 30)}
      {row("Filter recompute: item table", t?.table ?? null, 30)}
      <p className="mt-2 text-caption text-fg-3">
        Measured in this browser on a Screen 1 filter. {METRICS.length} metrics in the registry; aggregates are cached per (dataset, revision, clock, filters, grain).
      </p>
    </Card>
  );
}

function Verdict({ ok, label }: { ok: boolean; label: string }) {
  const Icon = ok ? CircleCheck : OctagonAlert;
  return (
    <span className="inline-flex w-14 shrink-0 items-center gap-1 text-caption font-semibold text-fg">
      <Icon size={16} strokeWidth={1.75} className={ok ? "text-success" : "text-danger"} aria-hidden />
      {label}
    </span>
  );
}

/* ---------------- invariants ---------------- */

function Invariants() {
  const { ds, ctx } = useAdminData();
  const [res, setRes] = useState<{ r: InvariantResult[]; ms: number } | null>(null);
  useEffect(() => {
    const id = window.setTimeout(() => {
      const t0 = performance.now();
      const r = checkInvariants(ds, ctx);
      setRes({ r, ms: performance.now() - t0 });
    }, 150);
    return () => window.clearTimeout(id);
  }, [ds, ctx]);
  const failed = res?.r.filter((x) => !x.ok).length ?? 0;
  return (
    <Card title="Dataset invariants" sub={res ? `${res.r.length - failed} of ${res.r.length} pass · checked in ${Math.round(res.ms)} ms` : "Checking…"} span={7}>
      <ul className="grid grid-cols-2 gap-x-6">
        {(res?.r ?? []).map((x) => (
          <li key={x.name} className="flex items-start gap-2 border-t border-hairline py-2 text-label">
            {x.ok ? <CircleCheck size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-success" aria-label="Pass" /> : <OctagonAlert size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-danger" aria-label="Fail" />}
            <span className="min-w-0">
              <span className="text-fg">{x.name}</span>
              {!x.ok && <span className="block text-caption text-danger">{x.detail}</span>}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------------- propagation ---------------- */

function Propagation() {
  const { ds, ctx } = useAdminData();
  const revisions = useAdminStore((s) => s.revisions);
  const undo = useAdminStore((s) => s.undo);
  const shift = useClock((s) => s.shift);
  const offset = useClock((s) => s.offsetMs);
  const resetOffset = useClock((s) => s.resetOffset);
  const [appliedRaw, setApplied] = useState<Partial<Record<PropEditId, { rev: number; before: ReturnType<typeof propagationSnapshot> }>>>({});
  // A revision undone from the toast (or reset) also clears the panel's record.
  const applied = useMemo(() => {
    const live = new Set(revisions.map((r) => r.id));
    return Object.fromEntries(Object.entries(appliedRaw).filter(([, v]) => v && live.has(v.rev))) as typeof appliedRaw;
  }, [appliedRaw, revisions]);
  const current = useMemo(() => propagationSnapshot(ds, ctx.now), [ds, ctx]);

  const run = (id: PropEditId) => {
    const before = propagationSnapshot(ds, ctx.now);
    const rev = applyEdit(id, ds.today);
    setApplied((a) => ({ ...a, [id]: { rev, before } }));
  };
  const revert = (id: PropEditId) => {
    const a = applied[id];
    if (a) undo(a.rev);
    setApplied((x) => {
      const n = { ...x };
      delete n[id];
      return n;
    });
  };

  return (
    <Card
      title="Propagation test"
      sub={
        <>
          Each button applies a real Manage edit through the admin store (with an Undo toast). Changed values are marked. Price and discount edits apply to today's orders placed <em>after</em> the edit, so advance the clock or read the full-day forecast row.
        </>
      }
    >
      <div className="grid grid-cols-3 gap-4">
        {PROP_EDITS.map((e) => {
          const a = applied[e.id];
          const rows: PropagationRow[] | null = a ? diffRows(a.before, current) : null;
          return (
            <div key={e.id} data-prop-card={e.id} className="flex min-w-0 flex-col rounded-sm border border-hairline p-4">
              <p className="text-overline text-fg-3">{e.title}</p>
              <p className="mt-1 text-label font-semibold text-fg">{e.action}</p>
              <p className="mt-0.5 text-caption text-fg-2">{e.expect}</p>
              <div className="mt-3 flex gap-2">
                {!a ? (
                  <button type="button" onClick={() => run(e.id)} className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-label font-semibold text-on-primary hover:bg-primary-pressed" data-prop={e.id}>
                    Apply edit
                  </button>
                ) : (
                  <button type="button" onClick={() => revert(e.id)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-tonal px-4 text-label font-semibold text-fg hover:bg-tonal-strong" data-undo={e.id}>
                    <Undo2 size={16} strokeWidth={1.75} aria-hidden />
                    Undo
                  </button>
                )}
              </div>
              <table className="mt-4 w-full text-label">
                <thead>
                  <tr className="text-left text-caption text-fg-3">
                    <th className="pb-1 font-semibold">Metric</th>
                    <th className="pb-1 text-right font-semibold">Before</th>
                    <th className="pb-1 text-right font-semibold">Now</th>
                  </tr>
                </thead>
                <tbody>
                  {(rows ?? current.map((c) => ({ label: c.label, before: c.display, after: c.display, changed: false }))).map((r) => (
                    <tr key={r.label} className="border-t border-hairline align-top">
                      <td className="py-1.5 pr-2 text-fg-2">{r.label}</td>
                      <td className="py-1.5 text-right text-fg-2 tnum">{a ? r.before : F.DASH}</td>
                      <td className={cn("py-1.5 pl-2 text-right tnum", r.changed ? "font-semibold text-fg" : "text-fg-2")}>
                        {r.after}
                        {r.changed && (
                          <span className="ml-1 inline-block size-1.5 -translate-y-0.5 rounded-full bg-mark" aria-label="changed" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex items-center gap-3 border-t border-hairline pt-4">
        <span className="text-label text-fg-2">
          App clock <span className="font-semibold text-fg tnum">{F.clock(ctx.now)}</span>
          {offset ? ` (advanced ${Math.round(offset / 60_000)} min)` : ""}
        </span>
        <button type="button" onClick={() => shift(30 * 60_000)} className="inline-flex h-8 items-center rounded-full bg-tonal px-3 text-label font-semibold text-fg hover:bg-tonal-strong" data-advance>
          Advance 30 min
        </button>
        {offset !== 0 && (
          <button type="button" onClick={resetOffset} className="inline-flex h-8 items-center rounded-full px-3 text-label font-semibold text-fg-2 hover:bg-tonal">
            Back to {F.clock(ctx.now - offset)}
          </button>
        )}
      </div>
    </Card>
  );
}

/* ---------------- palette swatches ---------------- */

const CAT = ["viz-1", "viz-2", "viz-3", "viz-4", "viz-other", "viz-ghost"] as const;
const SEQ_A = [1, 2, 3, 4, 5, 6, 7].map((i) => `viz-seq-a-${i}`);
const SEQ_B = [1, 2, 3, 4, 5, 6, 7].map((i) => `viz-seq-b-${i}`);
const ORD = [1, 2, 3, 4, 5].map((i) => `viz-ord-${i}`);
const DIV = ["viz-div-neg-3", "viz-div-neg-2", "viz-div-neg-1", "viz-div-mid", "viz-div-pos-1", "viz-div-pos-2", "viz-div-pos-3"];

function Swatches() {
  const theme = useDisplay((s) => s.theme);
  return (
    <Card title="Chart palette" sub={theme === "lobby" ? "Lobby: on the page surface and the plot well (white)." : "Auditorium: on the page surface and the navy-950 plot well. Off-well marks use slots 1–2 only."}>
      <div className="grid grid-cols-2 gap-6">
        <div className="p-4">
          <SwatchSet label="Page surface" />
        </div>
        <div className="adm-plot-well p-4">
          <SwatchSet label="Plot well" />
        </div>
      </div>
    </Card>
  );
}

function SwatchSet({ label }: { label: string }) {
  const row = (name: string, keys: readonly string[], big?: boolean) => (
    <div className="flex items-center gap-3">
      <span className="w-24 shrink-0 text-caption text-fg-2">{name}</span>
      <div className="flex gap-1.5">
        {keys.map((k) => (
          <span key={k} title={`--${k}`} className={cn("rounded-xs", big ? "h-7 w-10" : "h-5 w-7")} style={{ background: `var(--${k})` }} />
        ))}
      </div>
    </div>
  );
  return (
    <div className="space-y-2.5">
      <p className="text-label font-semibold text-fg">{label}</p>
      {row("Categorical", CAT, true)}
      {row("Sequential A", SEQ_A)}
      {row("Sequential B", SEQ_B)}
      {row("Ordinal", ORD)}
      {row("Diverging", DIV)}
    </div>
  );
}
