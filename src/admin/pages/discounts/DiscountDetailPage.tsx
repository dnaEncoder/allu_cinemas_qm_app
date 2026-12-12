/* /admin/discounts/:code (plan §4.9): how one code performs. Header with status and actions (Pause /
   Resume, Edit, Duplicate, End); ended codes are read-only with Duplicate as the way to run it again.
   Six KPI tiles, then the evidence: redemptions over time, who redeems, basket shape, what they buy and
   the ROI workings. A code with no redemptions yet gets an explanation and its projection instead.
   Figures follow the selected range, or the code's whole run (dc.basis=run; forced when the code did not
   run in the range). */
import { useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { CalendarClock, Copy, Ellipsis, Hourglass, Lock, Pause, Pencil, Play, SearchX, Square } from "lucide-react";
import type { DiscountDef } from "../../data/types";
import * as F from "../../metrics/format";
import { useAdminData, useFilters, useMetrics, useStaleClass } from "../../metrics/hooks";
import type { Filters } from "../../metrics/types";
import { appNow } from "../../state/clock";
import { usePageParam } from "../../state/filters";
import { Banner, ConfirmDialog, EmptyState, KpiRow, Menu, PageHeader, PanelGrid } from "../../ui";
import { Btn, MetricTile, Segmented, withoutParams } from "../menu/common";
import { endDiscount, pauseDiscount, resumeDiscount } from "./actions";
import { CodeChip, StatusText } from "./bits";
import { BasketShapePanel, RedemptionsOverTime, RoiWorkings, WhatTheyBuy, WhoRedeems } from "./DetailPanels";
import { DiscountDrawer, ProjectionBlock } from "./DiscountDrawer";
import { DRAWER_KEYS, useDiscountDrawer } from "./drawerUrl";
import { conditionsText, dayShort, offerText, runText, runWindow, statusOf } from "./model";
import { project } from "./projection";
import { CODE_METRICS, codeFilters, type Basis, type CodeMetricId } from "./stats";

export default function DiscountDetailPage() {
  const { code = "" } = useParams();
  const { ctx } = useAdminData();
  const { search } = useLocation();
  const navigate = useNavigate();
  const def = ctx.discounts.find((d) => d.code === code.toUpperCase());
  const back = `/admin/discounts${withoutParams(search, ...DRAWER_KEYS, "dc.basis")}`;
  if (!def)
    return (
      <div className="rounded-md border border-hairline bg-surface">
        <EmptyState icon={SearchX} title="Code not found" body={`There is no promo code “${code}”. It may have been undone or never created.`} action={{ label: "All codes", onClick: () => navigate(back) }} />
      </div>
    );
  return <Detail key={def.code} def={def} back={back} />;
}

function Detail({ def, back }: { def: DiscountDef; back: string }) {
  const { ctx, filters } = useAdminData();
  const { range, compareLabel } = useFilters();
  const ds = ctx.ds;
  const stale = useStaleClass();
  const drawer = useDiscountDrawer();
  const [ending, setEnding] = useState(false);
  const [basisParam, setBasis] = usePageParam("dc.basis", "range");

  const run = runWindow(def, ds.today);
  const inRange = codeFilters(filters, def, "range", ds.today).window != null;
  const forced = !inRange && run != null;
  const basis: Basis = forced || basisParam === "run" ? "run" : "range";
  const cf = codeFilters(filters, def, basis, ds.today);
  const vals = useMetrics([...CODE_METRICS], { filters: cf.filters, noCompare: cf.noCompare });
  const m = Object.fromEntries(CODE_METRICS.map((id, i) => [id, vals[i]])) as Record<CodeMetricId, (typeof vals)[number]>;

  // The slice the evidence panels read: the figures' window, promo set, live cut kept for today.
  const pf: Filters = useMemo(() => ({ ...filters, ...(cf.window ? { from: cf.window.from, to: cf.window.to } : {}), promo: def.code, ...(basis === "run" ? { cutMin: undefined, stackDays: undefined } : {}) }), [filters, cf.window, def.code, basis]);
  const redemptions = m.redemptions.value ?? 0;
  const st = statusOf(ds, def);
  const ended = def.status === "ended";

  // A code that started today reads by the hour; otherwise its run with context either side.
  const startedToday = run != null && run.from === ds.today;
  const chartFrom = startedToday ? ds.today : run ? Math.max(0, Math.min(run.from - 14, ds.today - 27)) : Math.max(0, ds.today - 27);
  const chartTo = startedToday ? ds.today : run ? Math.min(ds.today, Math.max(run.to + 14, run.from + 27)) : ds.today;

  const actions = ended ? (
    <Btn variant="primary" icon={Copy} onClick={() => drawer.openDuplicate(def.code)}>
      Duplicate
    </Btn>
  ) : (
    <>
      {def.status === "paused" ? (
        <Btn variant="primary" icon={Play} onClick={() => resumeDiscount(def.code)}>
          Resume
        </Btn>
      ) : def.status === "active" ? (
        <Btn variant="outline" icon={Pause} onClick={() => pauseDiscount(def.code)}>
          Pause
        </Btn>
      ) : null}
      <Btn variant="outline" icon={Pencil} onClick={() => drawer.openEdit(def.code)}>
        Edit
      </Btn>
      <Btn variant="outline" icon={Copy} onClick={() => drawer.openDuplicate(def.code)}>
        Duplicate
      </Btn>
      <Menu
        label={`More actions for ${def.code}`}
        items={[{ key: "end", label: "End code…", icon: Square, danger: true, onSelect: () => setEnding(true), detail: "Stops it for good; history stays" }]}
        trigger={(p) => (
          <button type="button" {...p} aria-label={`More actions for ${def.code}`} className="inline-flex size-9 items-center justify-center rounded-full border border-hairline bg-surface text-fg hover:bg-tonal aria-expanded:bg-tonal">
            <Ellipsis size={20} strokeWidth={1.75} aria-hidden />
          </button>
        )}
      />
    </>
  );

  return (
    <div className={`space-y-(--adm-gap) ${stale}`}>
      <PageHeader
        back={{ to: back, label: "All codes" }}
        leading={<CodeChip code={def.code} size="lg" className="mt-0.5" />}
        title={def.title}
        meta={
          <>
            <StatusText s={st} />
            <span>{offerText(def)}</span>
            <span>{conditionsText(def)}</span>
            <span>{runText(ds, def)}</span>
            {def.createdAt != null && <span>Created today {F.clock(def.createdAt)}</span>}
          </>
        }
        actions={<div className="flex items-center gap-2">{actions}</div>}
      />

      {ended && (
        <Banner tone="info" icon={Lock} title="Read-only." action={{ label: "Duplicate to run again", onClick: () => drawer.openDuplicate(def.code) }}>
          {def.code} ended {def.endDay != null ? `on ${dayShort(ds, def.endDay)}` : ""}. Its rule and results stay as they ran.
        </Banner>
      )}
      {def.status === "paused" && (
        <Banner tone="warning" icon={Pause} title="Paused." action={{ label: "Resume", onClick: () => resumeDiscount(def.code) }}>
          Guests can't apply {def.code}{def.listed ? " and it is hidden from the Offers sheet" : ""}. Its history below is unaffected.
        </Banner>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Figures for"
          hideLabel
          size="sm"
          value={basis}
          onChange={(v) => setBasis(v === "range" ? null : v)}
          options={[
            { value: "range", label: range.label, disabled: !inRange, title: !inRange ? `${def.code} did not run in this range` : undefined },
            { value: "run", label: run ? `Whole run · ${F.dateRange(ds.days[run.from], ds.days[run.to])}` : "Whole run", disabled: !run },
          ]}
        />
        <p className="text-caption text-fg-2">
          {forced
            ? `${def.code} ${def.status === "ended" ? "ran" : "has run"} ${runText(ds, def).replace(/^Since/, "since")}, outside ${range.label.toLowerCase()}, so these figures cover its whole run.`
            : basis === "run"
              ? "Whole run, no comparison."
              : compareLabel
                ? `Deltas ${compareLabel}.`
                : ""}
        </p>
      </div>

      <KpiRow label={`${def.code} performance`}>
        <MetricTile m={m.redemptions} />
        <MetricTile m={m.redemption_rate} />
        <MetricTile m={m.disc_cost} />
        <MetricTile m={m.disc_aov_lift} />
        <MetricTile m={m.disc_incremental} label="Incremental contribution" />
        <MetricTile m={m.disc_roi} label="ROI" />
      </KpiRow>

      {redemptions === 0 ? (
        <ZeroState def={def} basis={basis} rangeLabel={range.label} />
      ) : (
        <PanelGrid>
          <RedemptionsOverTime def={def} chartFrom={chartFrom} chartTo={chartTo} active={run} filters={filters} />
          <WhoRedeems def={def} filters={pf} newGuest={m.new_guest_share} />
          <BasketShapePanel def={def} filters={pf} stretch={m.min_spend_stretch} />
          <WhatTheyBuy def={def} filters={pf} />
          <RoiWorkings def={def} filters={pf} m={m} />
        </PanelGrid>
      )}

      <DiscountDrawer />
      <ConfirmDialog
        open={ending}
        title={`End ${def.code}?`}
        body="Guests can no longer apply it, listed or typed. Its results stay on this page. An ended code can't be restarted; duplicate it to run the offer again."
        confirmLabel="End code"
        destructive
        onCancel={() => setEnding(false)}
        onConfirm={() => {
          endDiscount(def.code);
          setEnding(false);
        }}
      />
    </div>
  );
}

/** No redemptions: say why, and show what to expect (the drawer's projection). */
function ZeroState({ def, basis, rangeLabel }: { def: DiscountDef; basis: Basis; rangeLabel: string }) {
  const { ctx } = useAdminData();
  const ds = ctx.ds;
  const proj = useMemo(() => project(ctx, def), [ctx, def]);
  const now = appNow();
  let icon = Hourglass;
  let title = "No redemptions yet";
  let body: string;
  if (def.status === "scheduled") {
    icon = CalendarClock;
    title = `Starts ${dayShort(ds, def.startDay)}`;
    body = `${def.code} goes live that morning. Until then no order can use it, so there is nothing to judge yet.`;
  } else if (def.status === "paused") {
    body = `${def.code} is paused and had no redeeming orders before that. Resume it to let app orders use it.`;
  } else if (def.createdAt != null && def.startDay === ds.today) {
    const mins = Math.max(0, Math.round((now - def.createdAt) / 60_000));
    body = `${def.code} went live at ${F.clock(def.createdAt)}${mins > 0 ? `, ${mins} min ago` : ", moments ago"}. No eligible app order has used it since. Redemptions appear here as soon as one does, and the charts and ROI fill in from there.`;
  } else {
    body = basis === "range" ? `No app order used ${def.code} in ${rangeLabel.toLowerCase()}. Its conditions may be narrow, or guests are choosing other offers.` : `No app order has used ${def.code} yet. Its conditions may be narrow, or guests are choosing other offers.`;
  }
  return (
    <PanelGrid>
      <section className="col-span-7 flex min-w-0 flex-col justify-center rounded-md border border-hairline bg-surface shadow-raised">
        <EmptyState icon={icon} title={title} body={body} />
      </section>
      <ProjectionBlock proj={proj} ctx={ctx} title="What to expect" className="col-span-5 p-(--adm-card-pad) shadow-raised" />
    </PanelGrid>
  );
}
