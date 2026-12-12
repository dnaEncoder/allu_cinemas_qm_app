/* Tier mix (plan §4.5): active guests by loyalty tier on a tall segmented bar (ordinal ramp, Blue →
   Legacy, because tiers are ordered), then the tier table: guests, share, AOV, orders per guest and
   seat-delivery share. Every figure is a registry metric broken down by the tier grain. */
import { useMemo } from "react";
import { SegmentedBar, ordinalColors } from "../../charts";
import { DeltaText, Panel } from "../../ui";
import { useAdminData, useBreakdown, useMetrics } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { TIER_LABEL } from "../../data/entities";
import type { TierId } from "../../data/types";
import { useAdminHref } from "../overview/common/links";
import { useWalkupEmpty } from "./shared";

const TIERS: TierId[] = ["blue", "gold", "grandeur", "legacy"];

interface TierRow {
  key: TierId;
  label: string;
  guests: number;
  share: number | null;
  shareDelta: number | null;
  aov: number | null;
  opg: number | null;
  seat: number | null;
}

export function TierPanel() {
  const { compareLabel } = useAdminData();
  const href = useAdminHref();
  const walkup = useWalkupEmpty();
  const guests = useBreakdown("active_guests", "tier");
  const aov = useBreakdown("aov", "tier");
  const opg = useBreakdown("gu_orders_per_guest", "tier", { noCompare: true });
  const seat = useBreakdown("seat_share", "tier", { noCompare: true });
  const [total, gap, group, ltv] = useMetrics(["active_guests", "visit_gap", "group_order_share", "ltv_90"], { noSpark: true });
  const colors = ordinalColors(TIERS.length);

  const rows = useMemo<TierRow[]>(() => {
    const by = <T extends { key: string }>(arr: T[]) => new Map(arr.map((r) => [r.key, r]));
    const g = by(guests);
    const a = by(aov);
    const o = by(opg);
    const s = by(seat);
    const sum = TIERS.reduce((x, t) => x + (g.get(t)?.value ?? 0), 0);
    const sumPrev = TIERS.reduce((x, t) => x + (g.get(t)?.compare ?? 0), 0);
    return TIERS.map((t) => {
      const v = g.get(t)?.value ?? 0;
      const pv = g.get(t)?.compare;
      const share = sum ? v / sum : null;
      return {
        key: t,
        label: TIER_LABEL[t],
        guests: v,
        share,
        shareDelta: share != null && pv != null && sumPrev ? share - pv / sumPrev : null,
        aov: a.get(t)?.value ?? null,
        opg: o.get(t)?.value ?? null,
        seat: s.get(t)?.value ?? null,
      };
    });
  }, [guests, aov, opg, seat]);

  const sum = rows.reduce((x, r) => x + r.guests, 0);
  const biggest = [...rows].sort((x, y) => y.guests - x.guests)[0];
  const blue = rows[0];
  const top = [...rows].reverse().find((r) => r.guests >= 20);
  const ratio = (a: number | null, b: number | null) => (a != null && b ? a / b : null);
  const opgLift = top && top.key !== "blue" ? ratio(top.opg, blue.opg) : null;
  const aovLift = top && top.key !== "blue" ? ratio(top.aov, blue.aov) : null;
  const detail =
    opgLift != null && opgLift >= 1.15
      ? `${top!.label} guests order ${opgLift.toFixed(1)}× as often as ${blue.label}`
      : aovLift != null && Math.abs(aovLift - 1) >= 0.08
        ? `${top!.label} orders run ${F.pct(Math.abs(aovLift - 1), 0)} ${aovLift > 1 ? "above" : "below"} ${blue.label}`
        : top && top.key !== "blue"
          ? `tiers spend alike per order (${F.inr(blue.aov ?? 0)} to ${F.inr(top.aov ?? 0)})`
          : "";
  const mover = [...rows].filter((r) => r.shareDelta != null && Math.abs(r.shareDelta) >= 0.01).sort((x, y) => Math.abs(y.shareDelta!) - Math.abs(x.shareDelta!))[0];
  const moveBy = mover ? `${mover.shareDelta! > 0 ? "up" : "down"} ${F.pp(Math.abs(mover.shareDelta!)).replace(/^\+/, "")}` : "";
  const lead = `${biggest.label} is ${F.pct(biggest.share ?? 0, 0)} of active guests${mover && mover.key === biggest.key ? ` (${moveBy})` : ""}`;
  const moverText = mover && mover.key !== biggest.key ? `${mover.label}'s share ${moveBy}` : "";
  const takeaway = !sum ? "No signed-in guests ordered in this range" : [lead, moverText, detail].filter(Boolean).join("; ");

  const cols: { key: string; header: string; title: string; cell: (r: TierRow) => string }[] = [
    { key: "guests", header: "Guests", title: "Active guests in the tier", cell: (r) => F.count(r.guests) },
    { key: "aov", header: "AOV", title: "Average order value (₹)", cell: (r) => (r.aov == null ? F.DASH : F.inr(r.aov)) },
    { key: "opg", header: "Orders per guest", title: "App orders per active guest in the range", cell: (r) => (r.opg == null ? F.DASH : F.dec1(r.opg)) },
    { key: "seat", header: "To seat", title: "Share of app orders delivered to the seat", cell: (r) => (r.seat == null ? F.DASH : F.pct(r.seat, 0)) },
  ];

  return (
    <Panel
      span={5}
      id="guests-tiers"
      title="Tier mix"
      takeaway={takeaway}
      sources={["APP"]}
      exploreHref={href("/admin/explore", { "ex.mode": "break", "ex.y": "aov", "ex.by": "tier" })}
      csv={() => ({ filename: "guests-tier-mix", rows: [["Tier", "Active guests", "Share", "AOV (₹)", "Orders per guest", "Seat-delivery share"], ...rows.map((r) => [r.label, r.guests, r.share, r.aov == null ? null : Math.round(r.aov), r.opg, r.seat])] })}
      footnote={`${F.count(total.value ?? 0)} active guests${compareLabel ? `; share changes in points ${compareLabel}` : ""}. Tiers follow status points earned, never reduced by redemptions.`}
      bodyHeight={340}
      {...walkup}
    >
      {({ tableView }) => (
        <div className="space-y-4">
          <SegmentedBar tableView={tableView} parts={rows.map((r) => ({ key: r.key, label: r.label, value: r.guests }))} variant="tall" ordinal format={(v) => `${F.count(v)} guests`} ariaLabel="Active guests by tier" />
          {/* Four ordered rows and five columns: a fixed-layout table that always fits the card (no sort needed). */}
          <table className="w-full table-fixed border-collapse">
            <caption className="sr-only">Tiers: guests, AOV, orders per guest and seat-delivery share</caption>
            <thead>
              <tr className="border-b border-hairline">
                <th scope="col" className="w-[28%] py-2 pr-2 text-left align-bottom text-overline text-fg-2">
                  Tier
                </th>
                {cols.map((c) => (
                  <th key={c.key} scope="col" title={c.title} className="py-2 pl-2 text-right align-bottom text-overline text-balance text-fg-2">
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key} className="border-b border-hairline last:border-b-0">
                  <th scope="row" className="py-2.5 pr-2 text-left font-[inherit]">
                    <span className="flex min-w-0 items-center gap-2">
                      <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: colors[i] }} />
                      <span className="truncate text-label text-fg">{r.label}</span>
                    </span>
                  </th>
                  {cols.map((c) => (
                    <td key={c.key} className="py-2.5 pl-2 text-right text-label font-medium text-fg tnum">
                      {c.cell(r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="grid grid-cols-3 gap-x-6 gap-y-2 border-t border-hairline pt-4">
            {[
              { label: "Visit gap", m: gap },
              { label: "Group orders", m: group },
              { label: "90-day value", m: ltv },
            ].map(({ label, m }) => (
              <div key={label} className="min-w-0" title={`${m.def.name}: ${m.def.definition}`}>
                <dt className="text-caption text-fg-2">{label}</dt>
                <dd className="mt-0.5 text-headline text-fg tnum">{m.na ?? m.display}</dd>
                <dd className="mt-0.5">
                  <DeltaText delta={m.delta} size="sm" hidePeriod />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </Panel>
  );
}
