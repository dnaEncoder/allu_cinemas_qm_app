/* /admin/guests · Guests & Loyalty (plan §4.5): who buys, how often, at which tier, and how happy.
   KPI row → app funnel and tier mix → retention cohorts and new vs returning → ratings and the
   loyalty economy → behavioural segments. Guest identity exists only on app orders: with the channel
   filter at walk-up only, the page says so and every guest card offers the way back. */
import { Link } from "react-router-dom";
import { ChevronRight, UserX } from "lucide-react";
import { Banner, EmptyState, KpiRow, KpiTile, PanelGrid, StatusLabel } from "../../ui";
import { useAdminHref } from "../overview/common/links";
import { useAdminData, useMetrics } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { useGlobalParams } from "../../state/filters";
import { MetricKpi } from "../overview/common/MetricKpi";
import "./metrics";
import { FunnelPanel } from "./FunnelPanel";
import { LoyaltyPanel } from "./LoyaltyPanel";
import { RatingsPanel } from "./RatingsPanel";
import { CohortPanel, NewReturningPanel } from "./RetentionPanels";
import { SegmentsPanel } from "./SegmentsPanel";
import { TierPanel } from "./TierPanel";
import { useWalkupOnly } from "./shared";

/** App conversion comes from sessions, which carry no channel: under walk-up only it reads n/a like its siblings. */
function ConversionKpi() {
  const walkup = useWalkupOnly();
  const [m] = useMetrics(["app_conversion"]);
  if (!walkup) return <MetricKpi id="app_conversion" />;
  const d = m.def;
  return <KpiTile label={d.name} value="n/a" na="n/a for walk-up" sources={["APP"]} definition={{ name: d.name, definition: d.definition, formula: d.formula, sources: d.sources }} />;
}

export default function GuestsPage() {
  const { ctx } = useAdminData();
  const [, update] = useGlobalParams();
  const href = useAdminHref();
  const walkup = useWalkupOnly();
  const ratingTarget = ctx.settings.targets.rating;
  return (
    <div className="space-y-(--adm-gap)">
      {walkup && (
        <Banner tone="info" title="Walk-up only.">
          Guest metrics come from the app; walk-up sales have no guest identity.
        </Banner>
      )}
      <KpiRow label="Guest health">
        <MetricKpi id="active_guests" />
        <MetricKpi id="new_guests" />
        <MetricKpi id="repeat_rate" />
        <ConversionKpi />
        <MetricKpi
          id="rating"
          status={(m) => (m.value != null ? <StatusLabel severity={m.value >= ratingTarget ? "ok" : "warning"} variant="chip" size="sm">{m.value >= ratingTarget ? "On target" : `Below ${F.rating(ratingTarget)}`}</StatusLabel> : null)}
        />
        <MetricKpi id="points_liability" />
      </KpiRow>
      {walkup ? (
        <section aria-label="Guest analysis" className="rounded-md border border-hairline bg-surface shadow-raised">
          <EmptyState
            icon={UserX}
            title="Walk-up guests are anonymous."
            body="Counter sales carry no guest identity, so there are no tiers, cohorts, ratings or points to show. Walk-up spend lives on Sales, and the queue on Footfall."
            action={{ label: "Add app channels", onClick: () => update({ ch: [] }) }}
          />
          <div className="flex justify-center gap-2 border-t border-hairline px-5 py-3">
            <Link to={href("/admin/sales")} className="inline-flex h-8 items-center gap-0.5 rounded-full px-3 text-label font-semibold text-fg hover:bg-tonal">
              Walk-up sales
              <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
            </Link>
            <Link to={href("/admin/footfall")} className="inline-flex h-8 items-center gap-0.5 rounded-full px-3 text-label font-semibold text-fg hover:bg-tonal">
              Queue and capture
              <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
            </Link>
          </div>
        </section>
      ) : (
        <PanelGrid>
          <FunnelPanel />
          <TierPanel />
          <CohortPanel />
          <NewReturningPanel />
          <RatingsPanel />
          <LoyaltyPanel />
          <SegmentsPanel />
        </PanelGrid>
      )}
    </div>
  );
}
