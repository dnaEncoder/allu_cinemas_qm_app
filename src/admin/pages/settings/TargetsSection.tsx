/* 1. Targets. Each row previews the current figure (registry metric, saved range) against the draft
   target, so the bullet tick and the status move as you type; saving moves Overview's bullets,
   diverging midpoints and the target-based alerts. */
import { Target } from "lucide-react";
import type { ProductCategory } from "@/types";
import { Bullet } from "../../charts";
import { CATEGORY_IDS, CATEGORY_LABEL } from "../../data/entities";
import { useBreakdown, useFilters, useMetrics } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import type { Settings } from "../../state/settings";
import { useAdminStore } from "../../state/store";
import { StatusLabel } from "../../ui";
import { Card, GroupLabel, SectionForm, SettingsSection, UsedBy } from "./kit";
import { isBad, round, saveSettings, useSectionDraft, type Change, type Num, type NumRule } from "./draft";
import { NumRow } from "./NumRow";

interface Draft {
  monthlyNetSales: Num;
  sph: Num;
  servedInInterval: Num;
  labourPct: Num;
  rating: Num;
  contributionPct: Num;
  foodCostPct: Record<ProductCategory, Num>;
}

const PCT: NumRule = { min: 1, max: 100, range: "Between 1% and 100%" };
const RULES = {
  monthlyNetSales: { min: 10_000, max: 100_000_000, range: "Between ₹10,000 and ₹10 Cr" },
  sph: { min: 1, max: 2_000, range: "Between ₹1 and ₹2,000" },
  servedInInterval: PCT,
  labourPct: PCT,
  rating: { min: 1, max: 5, range: "Between 1 and 5 stars" },
  contributionPct: PCT,
} satisfies Record<string, NumRule>;

function toDraft(s: Settings): Draft {
  const t = s.targets;
  return {
    monthlyNetSales: t.monthlyNetSales,
    sph: t.sph,
    servedInInterval: round(t.servedInInterval * 100, 1),
    labourPct: round(t.labourPct * 100, 1),
    rating: t.rating,
    contributionPct: round(t.contributionPct * 100, 1),
    foodCostPct: Object.fromEntries(CATEGORY_IDS.map((c) => [c, round(t.foodCostPct[c] * 100, 1)])) as Record<ProductCategory, Num>,
  };
}

const fmtPct = (v: Num) => (v == null ? "empty" : `${v}%`);
const fmt = {
  monthlyNetSales: (v: Num) => (v == null ? "empty" : F.inrCompact(v)),
  sph: (v: Num) => (v == null ? "empty" : F.inr(v)),
  servedInInterval: fmtPct,
  labourPct: fmtPct,
  rating: (v: Num) => (v == null ? "empty" : `${v} ★`),
  contributionPct: fmtPct,
};
const NAMES = {
  monthlyNetSales: "Monthly net-sales target",
  sph: "SPH target",
  servedInInterval: "Served-in-interval target",
  labourPct: "Labour cost target",
  rating: "Rating target",
  contributionPct: "Contribution margin target",
};
type ScalarKey = keyof typeof NAMES;
const SCALARS = Object.keys(NAMES) as ScalarKey[];

function diff(d: Draft, s: Draft): Change[] {
  const out: Change[] = [];
  for (const k of SCALARS) if (d[k] !== s[k]) out.push({ what: NAMES[k], from: fmt[k](s[k]), to: fmt[k](d[k]) });
  for (const c of CATEGORY_IDS) if (d.foodCostPct[c] !== s.foodCostPct[c]) out.push({ what: `${CATEGORY_LABEL[c]} food-cost target`, from: fmtPct(s.foodCostPct[c]), to: fmtPct(d.foodCostPct[c]) });
  return out;
}

/** Current figure against the (draft) target: a bullet plus a worded status. */
function TargetPreview({ value, target, format, direction = "up", max, unit = "target" }: { value: number | null; target: number | null; format: (v: number) => string; direction?: "up" | "down"; max?: number; unit?: string }) {
  if (value == null) return <p className="pt-1 text-caption text-fg-2">No data in this range</p>;
  if (target == null || !(target > 0)) return <p className="pt-1 text-caption text-fg-2">Now {format(value)}</p>;
  const met = direction === "up" ? value >= target : value <= target;
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-caption text-fg-2">
          Now <span className="font-semibold text-fg tnum">{format(value)}</span>
        </span>
        <StatusLabel severity={met ? "ok" : "warning"} size="sm">
          {met ? `On ${unit}` : direction === "up" ? "Below" : "Over"}
        </StatusLabel>
      </div>
      <Bullet value={value} target={target} max={max} direction={direction} format={format} label="Now" height={16} className="mt-1" />
    </div>
  );
}

export function TargetsSection() {
  const settings = useAdminStore((s) => s.settings);
  const saved = toDraft(settings);
  const d = useSectionDraft("targets", saved, diff);
  const { range } = useFilters();
  const [net, svt, sph, sii, labour, rating, contrib] = useMetrics(["net_sales", "sales_vs_target", "sph", "served_in_interval", "labour_pct", "rating", "contribution_pct"], { noCompare: true, noSpark: true });
  const food = useBreakdown("food_cost_pct", "category", { noCompare: true });
  const x = d.draft;

  // Pro-rated period target, derived from the registry's own ratio so the two never disagree.
  const savedPeriodTarget = net.value != null && svt.value ? net.value / svt.value : null;
  const periodTarget = savedPeriodTarget != null && x.monthlyNetSales != null ? (savedPeriodTarget * x.monthlyNetSales) / settings.targets.monthlyNetSales : null;
  const frac = (v: Num) => (v == null ? null : v / 100);

  const invalid = SCALARS.some((k) => isBad(x[k], RULES[k])) || CATEGORY_IDS.some((c) => isBad(x.foodCostPct[c], PCT));

  const onSave = () => {
    const v = { ...x, foodCostPct: { ...x.foodCostPct } };
    saveSettings(
      d.changes,
      "Targets",
      (s) => {
        s.targets.monthlyNetSales = v.monthlyNetSales!;
        s.targets.sph = v.sph!;
        s.targets.servedInInterval = round(v.servedInInterval! / 100, 4);
        s.targets.labourPct = round(v.labourPct! / 100, 4);
        s.targets.rating = v.rating!;
        s.targets.contributionPct = round(v.contributionPct! / 100, 4);
        for (const c of CATEGORY_IDS) s.targets.foodCostPct[c] = round(v.foodCostPct[c]! / 100, 4);
      },
      "Overview bullets, Recipes cost bands and target-based alerts use it now.",
    );
  };

  const row = (k: ScalarKey, props: { detail: React.ReactNode; prefix?: string; suffix?: string; decimals: number; preview: React.ReactNode }) => (
    <NumRow
      label={NAMES[k].replace(" target", "")}
      value={x[k]}
      saved={saved[k] as number}
      onChange={(v) => d.set({ [k]: v } as Partial<Draft>)}
      rule={RULES[k]}
      attempted={d.attempted}
      savedText={fmt[k](saved[k])}
      {...props}
    />
  );

  return (
    <SettingsSection
      id="targets"
      title="Targets"
      icon={Target}
      detail={
        <>
          What good looks like. Previews show {range.label.toLowerCase()} for the whole venue against the value you type; saving moves every bullet, midpoint and alert that uses it.
        </>
      }
    >
      <SectionForm label="Targets" draft={d} invalid={invalid} onSave={onSave} savedNote={{ text: "Overview's bullets and the Alerts inbox use the new targets.", to: "/admin", cta: "See Overview" }}>
        <Card>
          <GroupLabel aside="Preview: now vs target">Sales and service</GroupLabel>
          {row("monthlyNetSales", {
            detail: (
              <>
                {x.monthlyNetSales != null && periodTarget != null && (
                  <span className="block tnum">
                    {F.inrCompact(x.monthlyNetSales)} a month, pro-rated by day to {F.inrCompact(periodTarget)} for {range.label.toLowerCase()}
                  </span>
                )}
                <UsedBy links={[{ label: "Overview", to: "/admin" }, { label: "Sales", to: "/admin/sales" }]} />
              </>
            ),
            prefix: "₹",
            decimals: 0,
            preview: <TargetPreview value={net.value} target={periodTarget} format={(v) => F.inrCompact(v)} unit="pace" />,
          })}
          {row("sph", {
            detail: <UsedBy links={[{ label: "Overview", to: "/admin" }, { label: "Sales", to: "/admin/sales" }]} />,
            prefix: "₹",
            decimals: 0,
            preview: <TargetPreview value={sph.value} target={x.sph} format={(v) => F.inr(v)} />,
          })}
          {row("servedInInterval", {
            detail: <UsedBy links={[{ label: "Operations", to: "/admin/operations" }, { label: "Alerts", to: "/admin/alerts" }]} />,
            suffix: "%",
            decimals: 1,
            preview: <TargetPreview value={sii.value} target={frac(x.servedInInterval)} format={(v) => F.pct(v, 1)} max={1} />,
          })}
          {row("rating", {
            detail: <UsedBy links={[{ label: "Overview", to: "/admin" }, { label: "Guests", to: "/admin/guests" }]} />,
            suffix: "★",
            decimals: 2,
            preview: <TargetPreview value={rating.value} target={x.rating} format={(v) => v.toFixed(2)} max={5} />,
          })}

          <GroupLabel>Cost and margin</GroupLabel>
          {row("labourPct", {
            detail: <UsedBy links={[{ label: "Overview", to: "/admin" }, { label: "Operations", to: "/admin/operations" }]} />,
            suffix: "%",
            decimals: 1,
            preview: <TargetPreview value={labour.value} target={frac(x.labourPct)} format={(v) => F.pct(v, 1)} direction="down" />,
          })}
          {row("contributionPct", {
            detail: <UsedBy links={[{ label: "Overview", to: "/admin" }, { label: "Recipes", to: "/admin/recipes" }]} />,
            suffix: "%",
            decimals: 1,
            preview: <TargetPreview value={contrib.value} target={frac(x.contributionPct)} format={(v) => F.pct(v, 1)} max={1} />,
          })}

          <GroupLabel aside="Lower is better">Food cost by category</GroupLabel>
          {CATEGORY_IDS.map((c) => {
            const cur = food.find((r) => r.key === c)?.value ?? null;
            return (
              <NumRow
                key={c}
                label={CATEGORY_LABEL[c]}
                detail={c === "combos" ? <UsedBy links={[{ label: "Recipes", to: "/admin/recipes" }, { label: "Menu", to: "/admin/menu" }, { label: "Alerts", to: "/admin/alerts" }]} /> : undefined}
                value={x.foodCostPct[c]}
                saved={saved.foodCostPct[c] as number}
                onChange={(v) => d.set((p) => ({ ...p, foodCostPct: { ...p.foodCostPct, [c]: v } }))}
                rule={PCT}
                attempted={d.attempted}
                suffix="%"
                decimals={1}
                savedText={fmtPct(saved.foodCostPct[c])}
                preview={<TargetPreview value={cur} target={frac(x.foodCostPct[c])} format={(v) => F.pct(v, 1)} direction="down" />}
              />
            );
          })}
        </Card>
      </SectionForm>
    </SettingsSection>
  );
}
