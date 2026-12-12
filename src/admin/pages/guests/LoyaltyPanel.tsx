/* Loyalty economy (plan §4.5): points issued vs redeemed (two direct-labelled lines), the outstanding
   liability, and reward redemptions ranked by reward. Lines and figures are registry metrics; the
   per-reward split comes from the guest pass and sums to `reward_redemptions`. */
import { REWARDS } from "@/data/rewards";
import { BarChart, LineChart } from "../../charts";
import { DeltaText, Panel } from "../../ui";
import { useAdminData, useMetrics, useSeries } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { useAdminHref } from "../overview/common/links";
import { useSliceScan } from "./model";
import { useWalkupEmpty, vsText } from "./shared";

export function LoyaltyPanel() {
  const { grain, compare, compareLabel } = useAdminData();
  const href = useAdminHref();
  const walkup = useWalkupEmpty();
  const issued = useSeries("points_issued", grain, { noCompare: true });
  const redeemed = useSeries("points_redeemed", grain, { noCompare: true });
  const [liab, iss, red, rew] = useMetrics(["points_liability", "points_issued", "points_redeemed", "reward_redemptions"], { noSpark: true });
  const scan = useSliceScan();
  const prev = useSliceScan(true);
  const n = compare?.stackDays?.length ?? 1;

  const known = new Set(REWARDS.map((r) => r.id));
  const extra = scan ? [...scan.rewards.keys()].filter((k) => !known.has(k)) : [];
  const bars = [
    ...REWARDS.map((r) => ({
      key: r.id,
      label: r.name,
      value: scan?.rewards.get(r.id) ?? 0,
      compare: prev && compare ? Math.round((prev.rewards.get(r.id) ?? 0) / n) : undefined,
      note: `${F.count(r.points)} points each`,
    })),
    ...extra.map((k) => ({ key: k, label: k, value: scan?.rewards.get(k) ?? 0, compare: undefined, note: undefined })),
  ];
  const totalRewards = bars.reduce((a, b) => a + b.value, 0);
  const topReward = [...bars].sort((a, b) => b.value - a.value)[0];
  const burn = iss.value && red.value != null ? red.value / iss.value : null;

  const takeaway =
    !iss.value && !red.value
      ? "No points moved in this range"
      : `Guests redeemed ${burn != null ? F.pct(burn, 0) : F.DASH} as many points as they earned; outstanding liability ${liab.display}${vsText(liab, compareLabel)}`;
  const per = grain === "hour" ? "hour" : grain === "day" ? "day" : "week";

  const stats = [
    { label: "Points liability", m: liab, note: "Outstanding at ₹0.25 a point" },
    { label: "Points earned", m: iss },
    { label: "Points redeemed", m: red },
    { label: "Rewards used", m: rew },
  ];

  return (
    <Panel
      span={6}
      id="guests-loyalty"
      title="Loyalty economy"
      takeaway={takeaway}
      sources={["APP"]}
      exploreHref={href("/admin/explore", { "ex.mode": "trend", "ex.m": "points_issued,points_redeemed" })}
      csv={() => ({
        filename: "guests-loyalty",
        rows: [["Period start", "Points earned", "Points redeemed"], ...issued.points.map((p, i) => [new Date(p.t).toISOString().slice(0, grain === "hour" ? 16 : 10), p.v, redeemed.points[i]?.v ?? null]), [], ["Reward", "Redemptions"], ...bars.map((b) => [b.label, b.value])],
      })}
      footnote={`Points earned per ${per}: max(20, order total ÷ 15) per app order. Liability is the balance at the end of the range. ${totalRewards ? `${topReward.label} is the most used reward (${F.pct(topReward.value / totalRewards, 0)} of ${F.count(totalRewards)}).` : "No rewards were used in this range."}`}
      bodyHeight={420}
      {...walkup}
    >
      {({ tableView }) => (
        <div className="space-y-5">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
            {stats.map(({ label, m, note }) => (
              <div key={label} className="min-w-0" title={note}>
                <dt className="text-caption text-fg-2">{label}</dt>
                <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                  <span className="text-headline text-fg tnum">{m.na ?? m.display}</span>
                  <DeltaText delta={m.delta} size="sm" hidePeriod />
                </dd>
              </div>
            ))}
          </dl>
          <LineChart
            tableView={tableView}
            height={180}
            series={[
              { key: "issued", label: "Earned", points: issued.points, color: "var(--viz-1)" },
              { key: "redeemed", label: "Redeemed", points: redeemed.points, color: "var(--viz-2)" },
            ]}
            endLabels
            zero
            yFormat={(v) => F.countCompact(v)}
            ariaLabel={`Loyalty points earned and redeemed per ${per}`}
          />
          <div>
            <p className="mb-2 text-label text-fg-2">
              Reward redemptions <span className="tnum">({F.count(totalRewards)})</span>
            </p>
            <BarChart tableView={tableView} data={bars} valueFormat={(v) => F.count(v)} sort="desc" valueLabel="Redemptions" compareLabel={compareLabel?.replace(/^vs /, "")} height={bars.length * 30 + 8} ariaLabel="Reward redemptions by reward" />
          </div>
        </div>
      )}
    </Panel>
  );
}
