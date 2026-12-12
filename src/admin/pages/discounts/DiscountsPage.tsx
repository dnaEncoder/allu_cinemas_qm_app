/* /admin/discounts (plan §4.9): create and manage promo codes; judge them. KPI row across every code,
   then the codes table (offer, status, redemptions with a sparkline, cost, AOV lift, ROI meter) with a
   ⋯ menu per row (Edit, Duplicate, Pause / Resume, End). Row click opens the detail page; the drawer
   (create / edit / duplicate) lives in the URL (dc.new, dc.edit, dc.dup). Table basis: dc.basis. */
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { Sparkline } from "../../charts";
import type { DiscountDef } from "../../data/types";
import * as F from "../../metrics/format";
import { useAdminData, useFilters, useMetrics, useStaleClass } from "../../metrics/hooks";
import { getMetric } from "../../metrics/registry";
import { usePageParam } from "../../state/filters";
import { useAdminStore } from "../../state/store";
import { Badge, ConfirmDialog, DataTable, KpiRow, KpiTile, Panel, Tooltip, type Column } from "../../ui";
import { Btn, MetricTile, Segmented, withoutParams } from "../menu/common";
import { endDiscount, pauseDiscount, resumeDiscount } from "./actions";
import { CodeChip, CodeMenu, RoiMeter, StatusText } from "./bits";
import { DiscountDrawer } from "./DiscountDrawer";
import { DRAWER_KEYS, useDiscountDrawer } from "./drawerUrl";
import { conditionsText, offerText, roiText, runText, rupees, statusOf } from "./model";
import { blendedRoi, sumOf, useCodeStats, type Basis, type CodeStats } from "./stats";

const STATUS_ORDER = { active: 0, scheduled: 1, paused: 2, ended: 3 } as const;

export default function DiscountsPage() {
  const { ctx, compare } = useAdminData();
  const { compareLabel, range } = useFilters();
  const stale = useStaleClass();
  const navigate = useNavigate();
  const { search } = useLocation();
  const drawer = useDiscountDrawer();
  const discounts = useAdminStore((s) => s.discounts);
  const [basisParam, setBasis] = usePageParam("dc.basis", "range");
  const basis: Basis = basisParam === "run" ? "run" : "range";
  const [ending, setEnding] = useState<DiscountDef | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 6000);
    return () => window.clearTimeout(t);
  }, [flash]);

  const sorted = useMemo(
    () => [...discounts].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || (b.createdAt ?? 0) - (a.createdAt ?? 0) || a.startDay - b.startDay),
    [discounts],
  );
  // KPIs follow the selected range; the table can switch to each code's whole run.
  const rangeStats = useCodeStats(sorted, "range");
  const runStats = useCodeStats(basis === "run" ? sorted : [], "run");
  const stats = basis === "run" ? runStats : rangeStats;

  const hasCompare = compare != null;
  const red = sumOf(rangeStats, "redemptions", hasCompare);
  const roi = blendedRoi(rangeStats, hasCompare);
  const inc = useMemo(() => {
    const pick = (k: "value" | "compare") => rangeStats.reduce((s, r) => s + (r.m.disc_incremental[k] ?? 0), 0);
    const v = pick("value");
    const c = hasCompare ? pick("compare") : null;
    return { v, c };
  }, [rangeStats, hasCompare]);
  const [costM, rateM] = useMetrics(["dc_promo_cost", "dc_promo_rate"]);

  const active = discounts.filter((d) => d.status === "active");
  const paused = discounts.filter((d) => d.status === "paused").length;
  const scheduled = discounts.filter((d) => d.status === "scheduled").length;
  const unlisted = active.filter((d) => !d.listed).length;

  const searchFor = withoutParams(search, ...DRAWER_KEYS);
  const open = (code: string) => navigate(`/admin/discounts/${encodeURIComponent(code)}${searchFor}`);
  const actionsFor = (d: DiscountDef) => ({
    onOpen: () => open(d.code),
    onEdit: () => drawer.openEdit(d.code),
    onDuplicate: () => drawer.openDuplicate(d.code),
    onPause: () => pauseDiscount(d.code),
    onResume: () => resumeDiscount(d.code),
    onEnd: () => setEnding(d),
  });

  const columns: Column<CodeStats>[] = [
    {
      key: "code",
      header: "Code",
      sticky: true,
      width: "8.75rem",
      value: (r) => r.def.code,
      render: (r) => (
        <span className="flex min-w-0 items-center gap-2">
          <CodeChip code={r.def.code} />
          {r.def.createdInAdmin && (
            <Badge tone="info" title={r.def.createdAt ? `Created today at ${F.clock(r.def.createdAt)}` : "Created in the back office"}>
              New
            </Badge>
          )}
        </span>
      ),
      total: <span className="text-label text-fg">All codes</span>,
    },
    {
      key: "offer",
      header: "Offer",
      value: (r) => offerText(r.def),
      render: (r) => (
        <span className="block min-w-0">
          <span className="block truncate text-fg" title={offerText(r.def)}>
            {offerText({ ...r.def, minSpend: undefined })}
          </span>
          <span className="block truncate text-caption text-fg-2">{[r.def.minSpend ? `Min ${rupees(r.def.minSpend)}` : null, conditionsText(r.def)].filter(Boolean).join(" · ")}</span>
        </span>
      ),
      csv: (r) => `${offerText(r.def)} (${conditionsText(r.def)})`,
    },
    {
      key: "status",
      header: "Status",
      width: "9.75rem",
      value: (r) => STATUS_ORDER[r.def.status],
      format: (_, r) => statusOf(ctx.ds, r.def).word,
      render: (r) => (
        <span className="block min-w-0">
          <StatusText s={statusOf(ctx.ds, r.def)} />
          <span className="block truncate text-caption text-fg-2">{runText(ctx.ds, r.def)}</span>
        </span>
      ),
    },
    {
      key: "redemptions",
      header: "Redemptions",
      numeric: true,
      width: "8.75rem",
      headerTitle: getMetric("redemptions").definition,
      value: (r) => (r.window ? r.m.redemptions.value : null),
      render: (r) =>
        r.window ? (
          <span className="inline-flex items-center justify-end gap-3">
            <span className="w-12 shrink-0">
              <Sparkline points={r.m.redemptions.spark} width={48} height={20} hover format={(v) => `${F.count(v)} redemptions`} ariaLabel={`${r.def.code} redemptions per ${r.m.redemptions.spark.length > 48 ? "hour" : "day"}`} />
            </span>
            <span className="min-w-8 text-fg">{F.count(r.m.redemptions.value ?? 0)}</span>
          </span>
        ) : (
          <NotRunning d={r.def} />
        ),
      total: () => F.count(stats.reduce((s, r) => s + (r.m.redemptions.value ?? 0), 0)),
    },
    {
      key: "cost",
      header: "Cost",
      unit: "₹",
      numeric: true,
      width: "6rem",
      headerTitle: getMetric("disc_cost").definition,
      value: (r) => (r.window ? r.m.disc_cost.value : null),
      format: (v) => F.inr(Number(v)),
      render: (r) => (r.window ? <span className="text-fg">{F.inrCompact(r.m.disc_cost.value ?? 0)}</span> : <span className="text-fg-3">{F.DASH}</span>),
      total: () => F.inrCompact(stats.reduce((s, r) => s + (r.m.disc_cost.value ?? 0), 0)),
    },
    {
      key: "aov",
      header: "AOV lift",
      unit: "₹",
      numeric: true,
      width: "6.25rem",
      headerTitle: getMetric("disc_aov_lift").definition,
      value: (r) => (r.window ? r.m.disc_aov_lift.value : null),
      format: (v) => F.inr(Number(v), { signed: true }),
      render: (r) => {
        const v = r.window ? r.m.disc_aov_lift.value : null;
        return v == null ? <span className="text-fg-3">{F.DASH}</span> : <span className="text-fg">{F.inr(v, { signed: true })}</span>;
      },
    },
    {
      key: "roi",
      header: "ROI · est.",
      numeric: true,
      width: "8.25rem",
      headerTitle: `${getMetric("disc_roi").definition} Estimate.`,
      value: (r) => (r.window ? r.m.disc_roi.value : null),
      format: (v) => roiText(Number(v)),
      render: (r) => (r.window ? <RoiMeter roi={r.m.disc_roi.value} width="w-12" /> : <span className="text-fg-3">{F.DASH}</span>),
      total: () => {
        const b = blendedRoi(stats, false).value;
        return b == null ? F.DASH : `${roiText(b)} blended`;
      },
    },
    {
      key: "actions",
      header: "",
      width: "3rem",
      align: "right",
      sortable: false,
      hideable: false,
      csv: () => "",
      render: (r) => <CodeMenu d={r.def} actions={actionsFor(r.def)} />,
    },
  ];

  const takeaway = codesTakeaway(stats, basis);

  return (
    <div className={`space-y-(--adm-gap) ${stale}`}>
      <KpiRow label="Discounts at a glance">
        <KpiTile
          label="Active codes"
          value={String(active.length)}
          status={
            <span className="text-label text-fg-2">
              {[unlisted ? `${unlisted} unlisted` : `${active.length} listed`, paused ? `${paused} paused` : null, scheduled ? `${scheduled} scheduled` : null].filter(Boolean).join(" · ")}
            </span>
          }
          sources={["APP"]}
          definition={{ name: "Active codes", definition: "Codes guests can apply right now (listed in the Offers sheet or typed). Paused, scheduled and ended codes are not counted.", sources: ["APP"] }}
        />
        <KpiTile
          label="Redemptions"
          value={F.count(red.value ?? 0)}
          delta={red.delta}
          period={red.delta && compareLabel ? compareLabel : undefined}
          spark={red.spark}
          sources={["APP"]}
          definition={{ name: "Redemptions", definition: "App orders that used any promo code in the range.", formula: "Σ redemptions over codes", sources: ["APP"] }}
        />
        <MetricTile m={costM} />
        <MetricTile m={rateM} />
        <KpiTile
          label="Incremental contribution"
          value={F.inrCompact(inc.v)}
          delta={hasCompare ? deltaOfInc(inc.v, inc.c) : null}
          period={hasCompare && compareLabel ? compareLabel : undefined}
          estimate
          sources={["APP", "RCP"]}
          definition={{ name: "Incremental contribution (est.)", definition: getMetric("disc_incremental").definition, formula: "Σ over codes", sources: ["APP", "RCP"], note: "Estimate" }}
        />
        <KpiTile
          label="Blended ROI"
          value={roi.value == null ? F.DASH : roiText(roi.value)}
          delta={roi.delta}
          period={roi.delta && compareLabel ? compareLabel : undefined}
          estimate
          sources={["APP", "RCP"]}
          status={roi.value != null ? <span className="text-label text-fg-2">{roi.value >= 1 ? "Codes pay for themselves" : "Codes cost more than they earn"}</span> : undefined}
          definition={{ name: "Blended ROI", definition: "Incremental contribution of every code together, per rupee of discount. 1.0× pays for itself.", formula: "Σ incremental ÷ Σ discount cost", sources: ["APP", "RCP"], note: "Estimate" }}
        />
      </KpiRow>

      <Panel
        title="Codes"
        takeaway={takeaway}
        sources={["APP", "RCP"]}
        flush
        id="codes"
        controls={
          <div className="flex items-center gap-3">
            <Segmented
              label="Figures for"
              hideLabel
              size="sm"
              value={basis}
              onChange={(v) => setBasis(v === "range" ? null : v)}
              options={[
                { value: "range", label: range.label },
                { value: "run", label: "Whole run" },
              ]}
            />
            <Btn variant="primary" icon={Plus} onClick={drawer.openNew}>
              New discount
            </Btn>
          </div>
        }
      >
        <DataTable<CodeStats>
          label="Promo codes"
          rows={stats}
          columns={columns}
          rowKey={(r) => r.def.code}
          onRowClick={(r) => open(r.def.code)}
          activeKey={flash}
          rowDimmed={(r) => r.def.status === "ended"}
          itemLabel={["code", "codes"]}
          totalRow
          search={{ placeholder: "Search codes or offers", match: (r, q) => `${r.def.code} ${r.def.title} ${r.def.terms}`.toLowerCase().includes(q.toLowerCase()) }}
          csvFilename={`discount-codes-${basis}`}
          empty={{ title: "No promo codes yet", body: "Create one to reward guests and track what it earns back.", action: { label: "New discount", onClick: drawer.openNew } }}
        />
        {/* Flush panels pull their body to the card edge, so the note sits inside with the card padding. */}
        <p className="px-(--adm-card-pad) pt-3 pb-(--adm-card-pad) text-caption text-fg-2">
          {basis === "run"
            ? "Whole run: each code from its start to today or its end, whatever the date filter."
            : `Figures for ${range.label.toLowerCase()}; switch to Whole run to judge codes that ran earlier.`}{" "}
          ROI and AOV lift compare redeeming orders with matched app orders of the same day-part, tier and fulfilment, so they are estimates.
        </p>
      </Panel>

      <DiscountDrawer onSaved={setFlash} />
      <ConfirmDialog
        open={ending != null}
        title={`End ${ending?.code ?? ""}?`}
        body={
          <>
            Guests can no longer apply it, listed or typed. Its results stay on this page. An ended code can't be restarted; duplicate it to run the offer again.
          </>
        }
        confirmLabel="End code"
        destructive
        onCancel={() => setEnding(null)}
        onConfirm={() => {
          if (ending) endDiscount(ending.code);
          setEnding(null);
        }}
      />
    </div>
  );
}

function NotRunning({ d }: { d: DiscountDef }) {
  const why = d.status === "scheduled" ? "Not started yet" : d.status === "ended" ? "Ended before this range" : "Not running in this range";
  return (
    <Tooltip content={`${why}. Switch to Whole run to see its results.`}>
      <span tabIndex={0} className="text-label whitespace-nowrap text-fg-2">
        {d.status === "scheduled" ? "Not started" : "Not in range"}
      </span>
    </Tooltip>
  );
}

function deltaOfInc(v: number, c: number | null) {
  const def = getMetric("disc_incremental");
  const abs = c == null ? null : v - c;
  if (abs == null || c == null) return null;
  const noChange = Math.abs(abs) < 1;
  return {
    cur: v,
    prev: c,
    abs,
    rel: c ? abs / Math.abs(c) : null,
    mode: "abs" as const,
    dir: noChange ? ("flat" as const) : abs > 0 ? ("up" as const) : ("down" as const),
    tone: noChange ? ("neutral" as const) : abs > 0 ? ("good" as const) : ("bad" as const),
    noChange,
    text: noChange ? "No change" : `${def.format(abs, { signed: true, compact: Math.abs(abs) >= 1000 })}${c ? ` (${F.pct(abs / Math.abs(c), 1, { signed: true })})` : ""}`,
  };
}

/** "ALLU10 carries 68% of redemptions at 2.4×; INTERVAL50 returns 0.6× per rupee, below break-even." */
function codesTakeaway(stats: CodeStats[], basis: Basis): string {
  const live = stats.filter((s) => s.window && (s.m.redemptions.value ?? 0) > 0);
  if (!live.length) return basis === "range" ? "No code was redeemed in this range. Switch to Whole run to judge past codes." : "No code has been redeemed yet.";
  const total = live.reduce((s, r) => s + (r.m.redemptions.value ?? 0), 0);
  const top = [...live].sort((a, b) => (b.m.redemptions.value ?? 0) - (a.m.redemptions.value ?? 0))[0];
  const share = (top.m.redemptions.value ?? 0) / total;
  const roiTop = top.m.disc_roi.value;
  const first = `${top.def.code} carries ${F.pct(share, 0)} of redemptions${roiTop != null ? ` at ${roiText(roiTop)}` : ""}`;
  const weak = live.filter((s) => s.m.disc_roi.value != null && s.m.disc_roi.value < 1).sort((a, b) => (a.m.disc_roi.value ?? 0) - (b.m.disc_roi.value ?? 0));
  if (weak.length) return `${first}; ${weak[0].def.code} returns ${roiText(weak[0].m.disc_roi.value!)} per rupee, below break-even.`;
  const best = [...live].filter((s) => s.m.disc_roi.value != null).sort((a, b) => (b.m.disc_roi.value ?? 0) - (a.m.disc_roi.value ?? 0))[0];
  return best && best !== top ? `${first}; ${best.def.code} earns the most per rupee (${roiText(best.m.disc_roi.value!)}).` : `${first}; every code with matched orders pays for itself.`;
}

