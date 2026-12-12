/* 3. Costing assumptions. GST is fixed; labour rates feed labour cost %, counter capacity feeds the
   interval-collision check, the default elasticity seeds What-if pricing, and the point value prices
   the loyalty liability. Each row says where it lands and shows the figure it moves. */
import { Calculator, Lock } from "lucide-react";
import { useAlerts } from "../../metrics/alerts";
import { useMetrics } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import type { Settings } from "../../state/settings";
import { useAdminStore } from "../../state/store";
import { Card, GroupLabel, SectionForm, SettingsSection, UsedBy } from "./kit";
import { isBad, saveSettings, useSectionDraft, type Change, type Num, type NumRule } from "./draft";
import { NumRow } from "./NumRow";

interface Draft {
  labourRateCounter: Num;
  labourRateRunner: Num;
  counterCapacityPerStaff: Num;
  elasticity: Num;
  pointValue: Num;
}
type Key = keyof Draft;

const RULES: Record<Key, NumRule> = {
  labourRateCounter: { min: 50, max: 2_000, range: "Between ₹50 and ₹2,000 an hour" },
  labourRateRunner: { min: 50, max: 2_000, range: "Between ₹50 and ₹2,000 an hour" },
  counterCapacityPerStaff: { min: 0.5, max: 20, range: "Between 0.5 and 20 orders" },
  elasticity: { min: -3, max: 0, range: "Between −3 and 0" },
  pointValue: { min: 0.01, max: 5, range: "Between ₹0.01 and ₹5" },
};
const NAMES: Record<Key, string> = {
  labourRateCounter: "Counter labour rate",
  labourRateRunner: "Runner labour rate",
  counterCapacityPerStaff: "Counter capacity",
  elasticity: "Default price elasticity",
  pointValue: "Point value",
};
const FMT: Record<Key, (v: Num) => string> = {
  labourRateCounter: (v) => (v == null ? "empty" : `₹${v}/h`),
  labourRateRunner: (v) => (v == null ? "empty" : `₹${v}/h`),
  counterCapacityPerStaff: (v) => (v == null ? "empty" : `${v} per 5 min`),
  elasticity: (v) => (v == null ? "empty" : F.dec2(v)),
  pointValue: (v) => (v == null ? "empty" : `₹${v}`),
};
const KEYS = Object.keys(NAMES) as Key[];

const toDraft = (s: Settings): Draft => ({
  labourRateCounter: s.costing.labourRateCounter,
  labourRateRunner: s.costing.labourRateRunner,
  counterCapacityPerStaff: s.costing.counterCapacityPerStaff,
  elasticity: s.costing.elasticity,
  pointValue: s.costing.pointValue,
});
const diff = (d: Draft, s: Draft): Change[] => KEYS.filter((k) => d[k] !== s[k]).map((k) => ({ what: NAMES[k], from: FMT[k](s[k]), to: FMT[k](d[k]) }));

function Now({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <p className="pt-1 text-caption text-fg-2">
      {label} <span className="font-semibold text-fg tnum">{value}</span>
      {note && <span className="block">{note}</span>}
    </p>
  );
}

export function CostingSection() {
  const settings = useAdminStore((s) => s.settings);
  const saved = toDraft(settings);
  const d = useSectionDraft("costing", saved, diff);
  const x = d.draft;
  const [labour, liability] = useMetrics(["labour_pct", "points_liability"], { noCompare: true, noSpark: true });
  const collisions = useAlerts().filter((a) => a.rule === "interval_collision").length;
  const invalid = KEYS.some((k) => isBad(x[k], RULES[k]));

  // Live previews that are pure arithmetic on the draft (no report KPI recomputed inline).
  const rateFactor = (key: "labourRateCounter" | "labourRateRunner") => (x[key] != null && saved[key] ? (x[key] as number) / (saved[key] as number) : 1);
  const elastic = x.elasticity != null ? Math.pow(1.1, x.elasticity) - 1 : null;
  const liabilityDraft = liability.value != null && x.pointValue != null && settings.costing.pointValue ? (liability.value * x.pointValue) / settings.costing.pointValue : null;

  const onSave = () => {
    const v = { ...x };
    saveSettings(
      d.changes,
      "Costing",
      (s) => {
        for (const k of KEYS) s.costing[k] = v[k]!;
      },
      "Labour cost %, interval collisions, What-if pricing and points liability use it now.",
    );
  };

  const row = (k: Key, p: { detail: React.ReactNode; prefix?: string; suffix?: string; decimals: number; step?: number; preview: React.ReactNode }) => (
    <NumRow label={NAMES[k]} value={x[k]} saved={saved[k] as number} onChange={(v) => d.set({ [k]: v } as Partial<Draft>)} rule={RULES[k]} attempted={d.attempted} savedText={FMT[k](saved[k])} {...p} />
  );

  return (
    <SettingsSection id="costing" title="Costing assumptions" icon={Calculator} detail="The rates and constants behind labour cost, capacity checks, pricing what-ifs and loyalty value.">
      <SectionForm label="Costing assumptions" draft={d} invalid={invalid} onSave={onSave} savedNote={{ text: "Labour cost % and interval collisions recompute with the new assumptions.", to: "/admin/operations", cta: "See Operations" }}>
        <Card>
          <GroupLabel>Tax</GroupLabel>
          <div className="grid grid-cols-[minmax(0,1fr)_10rem_minmax(0,16rem)] items-center gap-x-6 border-b border-hairline px-(--adm-card-pad) py-3.5">
            <div>
              <p className="text-label font-medium text-fg">GST on food and beverages</p>
              <p className="mt-0.5 text-caption text-fg-2">Set by law for restaurant service in a cinema; net sales are reported before it.</p>
            </div>
            <p className="flex h-9 items-center gap-2 rounded-xs bg-surface-muted px-2.5 text-label font-medium text-fg tnum" aria-label={`GST rate ${F.pct(settings.costing.gstRate, 0)}, read-only`}>
              <Lock size={16} strokeWidth={1.75} aria-hidden className="text-fg-3" />
              {F.pct(settings.costing.gstRate, 0)}
            </p>
            <p className="text-caption text-fg-2">Read-only</p>
          </div>

          <GroupLabel aside="Preview: what it moves">Labour</GroupLabel>
          {row("labourRateCounter", {
            detail: <UsedBy links={[{ label: "Labour cost %", to: "/admin/operations" }, { label: "Overview", to: "/admin" }]} />,
            prefix: "₹",
            suffix: "/ h",
            decimals: 0,
            step: 5,
            preview: <Now label="Labour cost % now" value={labour.value == null ? F.DASH : F.pct(labour.value, 1)} note={rateFactor("labourRateCounter") !== 1 ? `Counter hours cost ${F.pct(rateFactor("labourRateCounter") - 1, 0, { signed: true })} after saving` : `Target ${F.pct(settings.targets.labourPct, 0)}`} />,
          })}
          {row("labourRateRunner", {
            detail: <UsedBy links={[{ label: "Runner cost per delivery", to: "/admin/operations" }]} />,
            prefix: "₹",
            suffix: "/ h",
            decimals: 0,
            step: 5,
            preview: <Now label="Labour cost % now" value={labour.value == null ? F.DASH : F.pct(labour.value, 1)} note={rateFactor("labourRateRunner") !== 1 ? `Runner hours cost ${F.pct(rateFactor("labourRateRunner") - 1, 0, { signed: true })} after saving` : undefined} />,
          })}

          <GroupLabel>Capacity and pricing</GroupLabel>
          {row("counterCapacityPerStaff", {
            detail: <UsedBy links={[{ label: "Interval collisions", to: "/admin/shows" }, { label: "Alerts", to: "/admin/alerts" }]} />,
            suffix: "orders / 5 min",
            decimals: 1,
            step: 0.1,
            preview: <Now label="Collision alerts now" value={F.count(collisions)} note={x.counterCapacityPerStaff != null ? `A 4-person counter hands over ${Math.round(x.counterCapacityPerStaff * 4 * 3)} orders in a 15-min interval` : undefined} />,
          })}
          {row("elasticity", {
            detail: <UsedBy links={[{ label: "What-if pricing", to: "/admin/recipes" }]} />,
            decimals: 2,
            step: 0.05,
            preview: <Now label="A 10% price rise" value={elastic == null ? F.DASH : `${F.pct(elastic, 1, { signed: true })} units`} note="What-if pricing starts from this response" />,
          })}
          {row("pointValue", {
            detail: <UsedBy links={[{ label: "Points liability", to: "/admin/guests" }]} />,
            prefix: "₹",
            suffix: "/ point",
            decimals: 2,
            step: 0.05,
            preview: <Now label="Points liability" value={liabilityDraft == null ? F.DASH : F.inrCompact(liabilityDraft)} note={x.pointValue !== saved.pointValue && liability.value != null ? `Saved value ${F.inrCompact(liability.value)}` : undefined} />,
          })}
        </Card>
      </SectionForm>
    </SettingsSection>
  );
}
