/* 2. Alert thresholds. One row per rule: on/off, its threshold (and secondary parameter), and how
   many alerts it raises right now in the range, so a saved edit visibly moves the inbox count. */
import { Bell } from "lucide-react";
import { Link } from "react-router-dom";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/cn";
import { useAlerts } from "../../metrics/alerts";
import { ALERT_RULE_META, type AlertRuleId, type Settings } from "../../state/settings";
import { useGlobalSearch } from "../../state/filters";
import { useAdminStore } from "../../state/store";
import { NumberField, StatusLabel } from "../../ui";
import type { Severity } from "../../ui/meta";
import { Card, DirtyDot, GroupLabel, SectionForm, SettingsSection } from "./kit";
import { isBad, numError, round, saveSettings, useSectionDraft, type Change, type Num, type NumRule } from "./draft";

interface FieldSpec {
  label: string;
  scale: number;
  decimals: number;
  suffix: string;
  rule: NumRule;
}

const SPEC: Record<AlertRuleId, { t: FieldSpec; p?: FieldSpec }> = {
  interval_service: { t: { label: "Below", scale: 100, decimals: 1, suffix: "%", rule: { min: 50, max: 100, range: "50–100%" } }, p: { label: "Min. orders", scale: 1, decimals: 0, suffix: "orders", rule: { min: 1, max: 500, range: "1–500 orders" } } },
  queue_length: { t: { label: "Above", scale: 1, decimals: 0, suffix: "people", rule: { min: 1, max: 100, range: "1–100 people" } }, p: { label: "For at least", scale: 1, decimals: 0, suffix: "min", rule: { min: 1, max: 60, range: "1–60 min" } } },
  queue_abandon: { t: { label: "Above", scale: 100, decimals: 1, suffix: "%", rule: { min: 1, max: 100, range: "1–100%" } } },
  interval_collision: { t: { label: "Above", scale: 1, decimals: 2, suffix: "×", rule: { min: 0.5, max: 3, range: "0.5–3×" } } },
  stockout: { t: { label: "After", scale: 1, decimals: 1, suffix: "h", rule: { min: 0.5, max: 72, range: "0.5–72 h" } } },
  food_cost: { t: { label: "Tolerance", scale: 100, decimals: 1, suffix: "pp", rule: { min: 0, max: 20, range: "0–20 pp" } } },
  labour_pct: { t: { label: "Tolerance", scale: 100, decimals: 1, suffix: "pp", rule: { min: 0, max: 20, range: "0–20 pp" } } },
  discount_roi: { t: { label: "ROI below", scale: 1, decimals: 2, suffix: "×", rule: { min: 0, max: 10, range: "0–10×" } } },
  low_rating: { t: { label: "Below", scale: 1, decimals: 2, suffix: "★", rule: { min: 1, max: 5, range: "1–5 ★" } }, p: { label: "Min. ratings", scale: 1, decimals: 0, suffix: "", rule: { min: 1, max: 1000, range: "1–1,000" } } },
  reconciliation: { t: { label: "Low", scale: 1, decimals: 2, suffix: "×", rule: { min: 0.5, max: 2, range: "0.5–2×" } }, p: { label: "High", scale: 1, decimals: 2, suffix: "×", rule: { min: 0.5, max: 3, range: "0.5–3×" } } },
};

const DESCRIBE: Record<AlertRuleId, string> = {
  interval_service: "Raises when fewer interval orders than this are served before the interval ends, on shows with at least the minimum orders.",
  queue_length: "Raises when the concession queue stays longer than this for the set time (CV preview).",
  queue_abandon: "Raises when more than this share of people leave the queue in a day (CV preview).",
  interval_collision: "Raises when overlapping intervals expect more orders than the counter can hand over, by this factor.",
  stockout: "Raises when an item has been unavailable for longer than this.",
  food_cost: "Raises when an item's food cost runs over its category target by more than this.",
  labour_pct: "Raises when labour cost % runs over its target by more than this.",
  discount_roi: "Raises when a discount returns less than this per rupee given over the range.",
  low_rating: "Raises when the average app rating drops below this, once there are enough ratings.",
  reconciliation: "Raises when CV entries per admit leave this band: a sign a camera or the box-office feed is off (CV preview).",
};

const GROUPS: { label: string; rules: AlertRuleId[] }[] = [
  { label: "Service and queue", rules: ["interval_service", "queue_length", "queue_abandon", "interval_collision", "stockout"] },
  { label: "Money", rules: ["food_cost", "labour_pct", "discount_roi"] },
  { label: "Guests and data", rules: ["low_rating", "reconciliation"] },
];
const IDS = GROUPS.flatMap((g) => g.rules);

type Row = { enabled: boolean; t: Num; p: Num };
type Draft = Record<AlertRuleId, Row>;

function toDraft(s: Settings): Draft {
  return Object.fromEntries(
    IDS.map((id) => {
      const r = s.alerts[id];
      const sp = SPEC[id];
      return [id, { enabled: r.enabled, t: round(r.threshold * sp.t.scale, sp.t.decimals), p: sp.p && r.param != null ? round(r.param * sp.p.scale, sp.p.decimals) : null }];
    }),
  ) as Draft;
}

const show = (v: Num, f: FieldSpec) => (v == null ? "empty" : `${v}${f.suffix === "%" || f.suffix === "×" || f.suffix === "★" ? "" : " "}${f.suffix}`.trim());

function diff(d: Draft, s: Draft): Change[] {
  const out: Change[] = [];
  for (const id of IDS) {
    const name = ALERT_RULE_META[id].name;
    const sp = SPEC[id];
    if (d[id].enabled !== s[id].enabled) out.push({ what: name, from: s[id].enabled ? "on" : "off", to: d[id].enabled ? "on" : "off" });
    if (d[id].t !== s[id].t) out.push({ what: `${name} ${sp.t.label.toLowerCase()}`, from: show(s[id].t, sp.t), to: show(d[id].t, sp.t) });
    if (sp.p && d[id].p !== s[id].p) out.push({ what: `${name} ${sp.p.label.toLowerCase()}`, from: show(s[id].p, sp.p), to: show(d[id].p, sp.p) });
  }
  return out;
}

const crossError = (id: AlertRuleId, r: Row): string | null => (id === "reconciliation" && r.t != null && r.p != null && r.p <= r.t ? "High must be above low" : null);

function Field({ id, which, row, saved, attempted, onChange }: { id: AlertRuleId; which: "t" | "p"; row: Row; saved: Row; attempted: boolean; onChange: (v: Num) => void }) {
  const sp = SPEC[id][which]!;
  const v = row[which];
  const err = which === "p" ? (crossError(id, row) ?? numError(v, sp.rule, attempted)) : numError(v, sp.rule, attempted);
  const meta = ALERT_RULE_META[id];
  return (
    <div className="min-w-0">
      <p aria-hidden className="mb-1 flex items-center gap-1 text-caption text-fg-2">
        {sp.label}
        <DirtyDot on={v !== saved[which]} />
      </p>
      <NumberField
        label={`${meta.name}: ${which === "t" ? meta.thresholdLabel : (meta.paramLabel ?? sp.label)}`}
        hideLabel
        size="sm"
        value={v}
        onChange={onChange}
        suffix={sp.suffix || undefined}
        decimals={sp.decimals}
        step={sp.decimals ? 10 ** -Math.min(sp.decimals, 1) : 1}
        min={sp.rule.min}
        max={sp.rule.max}
        error={err}
        disabled={!row.enabled}
        onEscape={() => onChange(saved[which])}
      />
    </div>
  );
}

export function AlertsSection() {
  const settings = useAdminStore((s) => s.settings);
  const saved = toDraft(settings);
  const d = useSectionDraft("alerts", saved, diff);
  const alerts = useAlerts();
  const search = useGlobalSearch();
  const byRule = new Map<AlertRuleId, { n: number; worst: Severity }>();
  const rank = { critical: 0, serious: 1, warning: 2 } as const;
  for (const a of alerts) {
    const cur = byRule.get(a.rule);
    if (!cur) byRule.set(a.rule, { n: 1, worst: a.severity });
    else byRule.set(a.rule, { n: cur.n + 1, worst: rank[a.severity] < rank[cur.worst as keyof typeof rank] ? a.severity : cur.worst });
  }
  const firing = alerts.length;
  const x = d.draft;

  const invalid = IDS.some((id) => {
    const r = x[id];
    if (!r.enabled) return false;
    const sp = SPEC[id];
    return isBad(r.t, sp.t.rule) || (sp.p ? isBad(r.p, sp.p.rule) : false) || crossError(id, r) != null;
  });

  const onSave = () => {
    const v = structuredClone(x);
    const savedRows = toDraft(settings);
    saveSettings(
      d.changes,
      "Alert thresholds",
      (s) => {
        for (const id of IDS) {
          const r = v[id];
          const sp = SPEC[id];
          const cur = s.alerts[id];
          // A switched-off rule keeps its last valid numbers.
          const t = r.t != null && !isBad(r.t, sp.t.rule) ? r.t : savedRows[id].t!;
          const p = sp.p && r.p != null && !isBad(r.p, sp.p.rule) ? r.p : savedRows[id].p;
          s.alerts[id] = { ...cur, enabled: r.enabled, threshold: round(t / sp.t.scale, 4), ...(sp.p && p != null ? { param: round(p / sp.p.scale, 4) } : {}) };
        }
      },
      "The Alerts inbox and its sidebar count use the new rules now.",
    );
  };

  return (
    <SettingsSection
      id="alerts"
      title="Alert thresholds"
      icon={Bell}
      detail="When each rule raises an alert. Counts show what fires now in the selected range with the saved rules; they update as soon as you save."
      aside={
        <Link to={`/admin/alerts${search}`} className="inline-flex h-8 items-center rounded-full px-3 text-label text-fg hover:bg-tonal">
          {firing} alert{firing === 1 ? "" : "s"} in the inbox
        </Link>
      }
    >
      <SectionForm label="Alert thresholds" draft={d} invalid={invalid} onSave={onSave} savedNote={{ text: "The inbox recounts with the new rules.", to: "/admin/alerts", cta: "Open Alerts" }}>
        <Card>
          {GROUPS.map((g) => (
            <div key={g.label}>
              <GroupLabel aside={g.label === GROUPS[0].label ? "Firing now" : undefined}>{g.label}</GroupLabel>
              {g.rules.map((id) => {
                const meta = ALERT_RULE_META[id];
                const r = x[id];
                const sr = saved[id];
                const f = byRule.get(id);
                const sp = SPEC[id];
                const set = (patch: Partial<Row>) => d.set((p) => ({ ...p, [id]: { ...p[id], ...patch } }));
                return (
                  <div key={id} className="grid grid-cols-[3.25rem_minmax(0,1fr)_8rem_8rem_7rem] items-center gap-x-4 border-b border-hairline px-(--adm-card-pad) py-2.5 last:border-b-0">
                    <Switch checked={r.enabled} onChange={(v) => set({ enabled: v })} label={`${meta.name} alerts`} />
                    <div className={cn("min-w-0", !r.enabled && "opacity-70")}>
                      <p className="flex items-center gap-1.5 text-label font-medium text-fg">
                        {meta.name}
                        <DirtyDot on={r.enabled !== sr.enabled} />
                        {!r.enabled && <span className="text-caption font-normal text-fg-2">Off</span>}
                      </p>
                      <p className="text-caption text-fg-2">{DESCRIBE[id]}</p>
                    </div>
                    <Field id={id} which="t" row={r} saved={sr} attempted={d.attempted} onChange={(v) => set({ t: v })} />
                    {sp.p ? <Field id={id} which="p" row={r} saved={sr} attempted={d.attempted} onChange={(v) => set({ p: v })} /> : <span />}
                    <div className="justify-self-end text-right">
                      {!settings.alerts[id].enabled ? (
                        <StatusLabel severity="info" size="sm">
                          Off
                        </StatusLabel>
                      ) : f ? (
                        <StatusLabel severity={f.worst} size="sm">
                          {f.n} firing
                        </StatusLabel>
                      ) : (
                        <StatusLabel severity="ok" size="sm">
                          Quiet
                        </StatusLabel>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </Card>
      </SectionForm>
    </SettingsSection>
  );
}
