import { useNavigate } from "react-router-dom";
import { Clock, FastForward, RotateCcw, Timer, Zap } from "lucide-react";
import type { ThemePreference } from "@/types";
import { formatClock, formatCountdown } from "@/lib/format";
import { useAppStore } from "@/store";
import { useNow, useSessionTimeline } from "@/store/hooks";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { ListGroup, ListRow } from "@/components/ui/ListRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Switch } from "@/components/ui/Switch";
import { StatusChip } from "@/components/ui/StatusChip";

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "lobby", label: "Lobby" },
  { value: "auditorium", label: "Auditorium" },
];

/**
 * Hidden demo controls. Open via ?demo, long-press the Home logo, or the
 * discreet button in You. Clock jumps, force ready, expire QR, payment failure,
 * theme, time scale, reset.
 */
export function DemoPanel() {
  const navigate = useNavigate();
  const open = useAppStore((s) => s.demoOpen);
  const setOpen = useAppStore((s) => s.setDemoOpen);
  const s = useAppStore();
  const now = useNow();
  const timeline = useSessionTimeline();
  const offsetMin = Math.round(s.clockOffsetMs / 60_000);

  return (
    <Sheet open={open} onOpenChange={setOpen} title="Demo controls" description="Prototype only. Not visible to guests." size="full">
      <div className="space-y-6">
        <ListGroup heading="Clock">
          <ListRow
            leading={<Clock size={20} strokeWidth={1.75} />}
            title={formatClock(now)}
            subtitle={offsetMin === 0 ? "Real time" : `Clock ${offsetMin > 0 ? "+" : ""}${offsetMin} min`}
            trailing={timeline ? <StatusChip tone="info">{timeline.phase}</StatusChip> : <StatusChip>No seat</StatusChip>}
          />
          {timeline?.msToInterval != null && (
            <ListRow title="Interval in" trailing={<span className="tnum">{formatCountdown(timeline.msToInterval)}</span>} />
          )}
          <div className="grid grid-cols-2 gap-2 p-3">
            <Button size="md" variant="tonal" leadingIcon={FastForward} onClick={() => s.jumpClock(5 * 60_000)}>
              +5 min
            </Button>
            <Button size="md" variant="tonal" leadingIcon={Timer} onClick={() => s.jumpToInterval()}>
              Jump to interval
            </Button>
            <Button size="md" variant="tonal" onClick={() => s.restartShow()}>
              Restart show
            </Button>
            <Button size="md" variant="tonal" onClick={() => s.resetClock()}>
              Reset clock
            </Button>
          </div>
        </ListGroup>

        <ListGroup heading="Orders">
          <div className="grid grid-cols-2 gap-2 p-3">
            <Button size="md" variant="tonal" leadingIcon={Zap} onClick={() => s.forceOrderReady()}>
              Force ready
            </Button>
            <Button size="md" variant="tonal" onClick={() => s.expireQr()}>
              Expire QR
            </Button>
          </div>
          <ListRow
            title="Force payment failure"
            subtitle="Online payments fail until turned off"
            trailing={<Switch checked={s.forcePaymentFailure} onChange={s.setForcePaymentFailure} label="Force payment failure" />}
          />
          <div className="px-4 py-3">
            <label htmlFor="demo-time-scale" className="flex items-baseline justify-between text-body text-fg">
              Kitchen speed
              <span className="tnum text-caption text-fg-2">
                ×{s.timeScale.toFixed(2)} · 6-min item ≈ {Math.round(6 * 60 * s.timeScale)}s
              </span>
            </label>
            <input
              id="demo-time-scale"
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={s.timeScale}
              onChange={(e) => s.setTimeScale(Number(e.target.value))}
              className="mt-2 h-11 w-full accent-accent"
            />
          </div>
        </ListGroup>

        <section>
          <h3 className="mb-2 px-1 text-overline text-fg-2">Theme</h3>
          <SegmentedControl label="Theme" value={s.themePreference} onChange={s.setThemePreference} options={THEMES} />
        </section>

        <Button
          variant="destructive"
          fullWidth
          leadingIcon={RotateCcw}
          onClick={() => {
            s.resetEverything();
            navigate("/welcome", { replace: true });
          }}
        >
          Reset everything
        </Button>
      </div>
    </Sheet>
  );
}
