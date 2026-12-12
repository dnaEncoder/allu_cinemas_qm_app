/* App funnel (plan §4.5): admits → opened the app → viewed menu → added to cart → reached payment →
   paid. Every stage is a registry fn_* metric read through useMetrics, so the numbers here equal the
   Overview journey funnel's app stages for the same filters. Fulfilment is picked at checkout, so the
   toggle splits the paid stage by the fulfilment of the paid orders (a branch), not the stages before. */
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { Funnel, funnelTakeaway, type FunnelStage } from "../../charts";
import { DeltaText, Panel } from "../../ui";
import { useAdminData, useAggregate, useMetrics } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { usePageParam } from "../../state/filters";
import { Segmented } from "../overview/common/Segmented";
import { useAdminHref } from "../overview/common/links";
import { useWalkupEmpty } from "./shared";

const STAGES = [
  { key: "admits", id: "fn_admits", label: "Admits", source: ["BO"] as const },
  { key: "open", id: "fn_app_open", label: "Opened the app", source: ["APP"] as const },
  { key: "menu", id: "fn_menu_view", label: "Viewed menu", source: ["APP"] as const },
  { key: "cart", id: "fn_cart", label: "Added to cart", source: ["APP"] as const },
  { key: "pay", id: "fn_checkout", label: "Reached payment", source: ["APP"] as const },
  { key: "paid", id: "fn_paid", label: "Paid", source: ["APP"] as const },
];

/** Overview's journey stage keys → this funnel's stages. */
const FROM_OVERVIEW: Record<string, { stage: string; note: string }> = {
  admits: { stage: "admits", note: "Admits are the same box-office count on both pages." },
  engaged: { stage: "cart", note: "Overview's “Started buying” is this app stage plus parties who joined the concession queue (CV preview)." },
  ordered: { stage: "paid", note: "Overview's “Ordered” counts app and walk-up orders; this stage is app sessions that paid." },
};

type Ful = "all" | "seat" | "pickup";
const FUL_OPTS: { value: Ful; label: string }[] = [
  { value: "all", label: "All" },
  { value: "seat", label: "Seat" },
  { value: "pickup", label: "Pickup" },
];

export function FunnelPanel() {
  const { filters, compareLabel } = useAdminData();
  const href = useAdminHref();
  const walkup = useWalkupEmpty();
  const ms = useMetrics(STAGES.map((s) => s.id), { noSpark: true });
  const [conv] = useMetrics(["app_conversion"], { noSpark: true });
  // Sessions carry no channel, so the split reads every app order in scope regardless of the channel filter.
  const appAll = useAggregate("total", undefined, { filters: { channels: [] } }).get("all");
  const oneApp = filters.channels.length === 1 && filters.channels[0] !== "walkup" ? (filters.channels[0] === "app-seat" ? "seat" : "pickup") : "all";
  const [fulRaw, setFul] = usePageParam("gu.ful", oneApp);
  const ful: Ful = FUL_OPTS.some((o) => o.value === fulRaw) ? (fulRaw as Ful) : "all";
  const [stageRaw, setStage] = usePageParam("gu.stage", "");
  const fromOv = FROM_OVERVIEW[stageRaw];
  const selKey = fromOv?.stage ?? (STAGES.some((s) => s.key === stageRaw) ? stageRaw : null);

  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Arriving from Overview with a stage: bring the funnel into view once.
    if (stageRaw && ref.current) ref.current.scrollIntoView({ block: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stages: FunnelStage[] = STAGES.map((s, i) => ({
    key: s.key,
    label: s.label,
    value: ms[i].value ?? 0,
    compare: ms[i].compare,
    source: [...s.source],
    note: ms[i].def.definition,
  }));
  const paid = stages[5].value;
  const seatShare = appAll && appAll.appOrders ? appAll.seatOrders / appAll.appOrders : null;
  const share = seatShare == null ? null : ful === "seat" ? seatShare : 1 - seatShare;
  const branch = ful !== "all" && share != null && paid > 0 ? { afterKey: "paid", label: ful === "seat" ? "Seat delivery" : "Pickup at the counter", value: Math.round(paid * share) } : undefined;
  const empty = !stages[0].value;
  const period = compareLabel?.replace(/^vs /, "");

  let takeaway = empty ? "No shows have started in this range yet" : funnelTakeaway(stages);
  if (!empty && branch && share != null) takeaway += `; ${F.pct(share, 0)} of paid sessions chose ${ful === "seat" ? "seat delivery" : "pickup"}`;

  const sel = selKey ? stages.findIndex((s) => s.key === selKey) : -1;
  const sm = sel >= 0 ? ms[sel] : null;

  return (
    <Panel
      span={7}
      id="guests-funnel"
      title="App funnel"
      takeaway={takeaway}
      sources={["BO", "APP"]}
      controls={<Segmented label="Split paid sessions by fulfilment" value={ful} onChange={(v) => setFul(v)} options={FUL_OPTS} />}
      exploreHref={href("/admin/explore", { "ex.mode": "trend", "ex.m": "app_conversion,cart_abandon" })}
      csv={() => ({
        filename: "guests-app-funnel",
        rows: [["Stage", "Sessions", "% of previous", "% of admits", compareLabel ?? "Compare"], ...stages.map((s, i) => [s.label, s.value, i && stages[i - 1].value ? s.value / stages[i - 1].value : null, stages[0].value ? s.value / stages[0].value : null, s.compare ?? null]), ...(branch ? [[`Paid: ${branch.label}`, branch.value, share, stages[0].value ? branch.value / stages[0].value : null, null]] : [])],
      })}
      footnote={
        <>
          Sessions of shows that have started; each stage is a registry metric, so it matches the Overview journey for the same filters. App conversion (opened → paid) {conv.display}.
          {ful !== "all" ? " Fulfilment is chosen at checkout, so only the paid stage splits, by the fulfilment of the paid app orders." : " Sessions aren't tied to a channel until payment, so the channel filter doesn't narrow this funnel; use the toggle to split paid sessions."}
        </>
      }
      bodyHeight={360}
      {...walkup}
    >
      {({ tableView }) => (
        <div ref={ref} className="space-y-3">
          {fromOv && (
            <p className="flex items-start gap-2 rounded-xs bg-accent-soft px-3 py-2 text-caption text-fg">
              <span className="flex-1">
                <span className="font-semibold">From Overview.</span> {fromOv.note}
              </span>
              <button type="button" onClick={() => setStage(null)} aria-label="Dismiss" className="-my-1 -mr-1.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full text-fg-2 hover:bg-tonal">
                <X size={16} strokeWidth={1.75} aria-hidden />
              </button>
            </p>
          )}
          <Funnel tableView={tableView} stages={stages} branch={branch} onSelect={(k) => setStage(k === selKey && !fromOv ? null : k)} compareLabel={period ?? "Compare"} ariaLabel="App funnel from admits to paid sessions" />
          {!tableView && sm && sel >= 0 && (
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-xs border border-hairline px-3 py-2" aria-live="polite">
              <span className="text-label text-fg">{stages[sel].label}</span>
              <span className="text-label font-semibold text-fg tnum">{sm.display}</span>
              {sel > 0 && stages[sel - 1].value > 0 && <span className="text-caption text-fg-2 tnum">{F.pct(stages[sel].value / stages[sel - 1].value, 0)} of {stages[sel - 1].label.toLowerCase()}</span>}
              {stages[0].value > 0 && sel > 0 && <span className="text-caption text-fg-2 tnum">{F.pct(stages[sel].value / stages[0].value, 1)} of admits</span>}
              <DeltaText delta={sm.delta} size="sm" />
              <button type="button" onClick={() => setStage(null)} className="ml-auto text-caption font-semibold text-fg-2 hover:text-fg">
                Clear
              </button>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
