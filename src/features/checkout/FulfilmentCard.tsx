import { Armchair, Clock3, Store, Zap } from "lucide-react";
import type { Fulfilment, Schedule } from "@/types";
import { formatClock } from "@/lib/format";
import { useAppStore } from "@/store";
import { useNow, useSessionTimeline, useTierInfo } from "@/store/hooks";
import { THEATRE, SEAT_DELIVERY_FEE, seatLabel } from "@/data/session";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Card } from "@/components/ui/Card";

const MIN = 60_000;

/** Kitchen estimate for an ASAP order placed now (mirrors the order engine's timing). */
function useAsapEta(prepMinutes: number, fulfilment: Fulfilment): number {
  const now = useNow(15_000);
  const scale = useAppStore((s) => s.timeScale);
  const minutes = (1 + Math.max(1, prepMinutes) + (fulfilment === "seat" ? 4 : 0)) * scale;
  return now + Math.max(1, Math.round(minutes)) * MIN;
}

/** Seat context, fulfilment and timing. */
export function FulfilmentCard({ prepMinutes }: { prepMinutes: number }) {
  const timeline = useSessionTimeline();
  const fulfilment = useAppStore((s) => s.fulfilment);
  const setFulfilment = useAppStore((s) => s.setFulfilment);
  const schedule = useAppStore((s) => s.schedule);
  const setSchedule = useAppStore((s) => s.setSchedule);
  const openSheet = useAppStore((s) => s.openSheet);
  const { tier } = useTierInfo();
  const eta = useAsapEta(prepMinutes, fulfilment);

  const session = timeline?.session ?? null;
  const seat = session ? seatLabel(session) : null;
  const feeWaived = tier.id === "grandeur" || tier.id === "legacy";
  const canSchedule = !!timeline?.canScheduleForInterval;
  const effectiveSchedule: Schedule = canSchedule ? schedule : "asap";
  const intervalAt = timeline?.intervalStart;
  const where = fulfilment === "seat" && seat ? `to ${seat}` : `at Counter ${THEATRE.counter}`;

  let explainer: string;
  if (effectiveSchedule === "interval" && intervalAt) {
    explainer = `We'll time it to be ready ${where} as the interval starts at ${formatClock(intervalAt)}.`;
  } else if (fulfilment === "seat") {
    explainer = `The kitchen starts now. Staff bring it ${where}, about ${formatClock(eta)}.`;
  } else {
    explainer = `The kitchen starts now. Ready ${where} at about ${formatClock(eta)}.`;
  }

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex items-center gap-3 px-4 pt-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-tonal text-fg">
          <Armchair size={20} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-headline text-fg">{session ? `Seat ${seat}` : "No seat linked"}</p>
          <p className="truncate text-caption text-fg-2">
            {session ? `${session.screen}${timeline?.movie ? ` · ${timeline.movie.title}` : ""}` : "Link your seat for delivery and interval timing"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openSheet({ type: "seat" })}
          className="-mr-2 inline-flex h-11 shrink-0 items-center rounded-sm px-2 text-label text-fg active:bg-tonal"
        >
          {session ? "Change" : "Link seat"}
        </button>
      </div>

      <div className="space-y-4 p-4">
        <fieldset>
          <legend className="mb-2 text-overline text-fg-2">Get it</legend>
          <SegmentedControl<Fulfilment>
            label="How you'll get your order"
            value={fulfilment}
            onChange={setFulfilment}
            options={[
              { value: "pickup", label: "Pickup", icon: Store, detail: `Counter ${THEATRE.counter}` },
              {
                value: "seat",
                label: "To my seat",
                icon: Armchair,
                detail: !seat ? "Link a seat" : feeWaived ? `${seat} · Free` : `${seat} · +₹${SEAT_DELIVERY_FEE}`,
                disabled: !seat,
              },
            ]}
          />
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-overline text-fg-2">When</legend>
          <SegmentedControl<Schedule>
            label="When it should be ready"
            value={effectiveSchedule}
            onChange={setSchedule}
            options={[
              { value: "asap", label: "Right away", icon: Zap, detail: `By ${formatClock(eta)}` },
              {
                value: "interval",
                label: "At interval",
                icon: Clock3,
                detail: canSchedule && intervalAt ? formatClock(intervalAt) : "Too late now",
                disabled: !canSchedule,
              },
            ]}
          />
        </fieldset>
        <p aria-live="polite" className="text-caption text-fg-2">
          {explainer}
          {fulfilment === "seat" && feeWaived && " Delivery is free for Grandeur members."}
        </p>
      </div>
    </Card>
  );
}
