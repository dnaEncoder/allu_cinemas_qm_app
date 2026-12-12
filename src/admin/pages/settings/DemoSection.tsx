/* 7. Demo: dataset seed, clock override, the edit log with per-row Undo, and "Reset demo data"
   (clears every Manage edit, behind a confirm). Seed and clock ride in the URL like every view. */
import { useState } from "react";
import { Clock, FlaskConical, History, RotateCcw, Undo2 } from "lucide-react";
import { cn } from "@/lib/cn";
import * as F from "../../metrics/format";
import { useAppNow, useClock, tradingIsoOf } from "../../state/clock";
import { useGlobalParams } from "../../state/filters";
import { useAdminStore, type RevisionKind } from "../../state/store";
import { Badge, ConfirmDialog, NumberField } from "../../ui";
import { Btn, ToggleChip } from "../menu/common";
import { Card, SettingsSection } from "./kit";

const KIND: Record<RevisionKind, string> = {
  price: "Price",
  availability: "Availability",
  option: "Option",
  prep: "Prep time",
  product: "Item",
  "create-product": "New item",
  "archive-product": "Archive",
  ingredient: "Ingredient",
  recipe: "Recipe",
  discount: "Discount",
  show: "Show",
  settings: "Settings",
};

const pad = (n: number) => String(n).padStart(2, "0");
const toLocalInput = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function Row({ title, detail, children, className }: { title: React.ReactNode; detail: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid grid-cols-[minmax(0,15rem)_minmax(0,1fr)] gap-x-8 px-(--adm-card-pad) py-4", className)}>
      <div className="min-w-0">
        <p className="text-label font-medium text-fg">{title}</p>
        <p className="mt-0.5 text-caption text-fg-2">{detail}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function DemoSection() {
  const [params, update] = useGlobalParams();
  const now = useAppNow();
  const offset = useClock((s) => s.offsetMs);
  const shift = useClock((s) => s.shift);
  const resetOffset = useClock((s) => s.resetOffset);
  const revisions = useAdminStore((s) => s.revisions);
  const undo = useAdminStore((s) => s.undo);
  const resetDemo = useAdminStore((s) => s.resetDemo);
  const [seed, setSeed] = useState<number | null>(params.seed);
  const [seedBase, setSeedBase] = useState(params.seed);
  if (seedBase !== params.seed) {
    setSeedBase(params.seed);
    setSeed(params.seed);
  }
  const [when, setWhen] = useState(() => params.now ?? toLocalInput(now));
  const [whenBase, setWhenBase] = useState(params.now);
  if (whenBase !== params.now) {
    setWhenBase(params.now);
    setWhen(params.now ?? toLocalInput(now));
  }
  const [confirm, setConfirm] = useState(false);

  const seedBad = seed == null || seed < 1 || seed > 9999 || !Number.isInteger(seed);
  const applySeed = () => {
    if (seedBad || seed === params.seed) return;
    update({ seed: seed! });
  };
  const day = tradingIsoOf(now);
  const presets = [
    { label: "Opening, 10:00 AM", v: `${day}T10:00` },
    { label: "Evening rush, 7:42 PM", v: `${day}T19:42` },
    { label: "Late show, 10:30 PM", v: `${day}T22:30` },
  ];
  const frozen = params.now != null;
  const list = [...revisions].reverse();

  return (
    <SettingsSection id="demo" title="Demo" icon={FlaskConical} detail="Controls for demonstrating the back office: which generated dataset you see, what time it is, and every edit made this session.">
      <Card className="divide-y divide-hairline">
        <Row title="Dataset seed" detail="Generates a different 91-day history. Every figure changes; your edits stay.">
          <form
            className="flex flex-wrap items-start gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              applySeed();
            }}
          >
            <NumberField label="Dataset seed" hideLabel value={seed} onChange={setSeed} min={1} max={9999} decimals={0} className="w-32" onEscape={() => setSeed(params.seed)} error={seed != null && !seedBad ? null : seed == null ? "Enter a seed from 1 to 9,999" : null} />
            <Btn type="submit" variant="primary" disabled={seedBad || seed === params.seed}>
              Apply seed
            </Btn>
            <Btn variant="text" disabled={params.seed === 1} onClick={() => update({ seed: 1 })}>
              Use default (1)
            </Btn>
          </form>
        </Row>

        <Row
          title="Clock"
          detail={
            <>
              App time is <span className="font-medium text-fg">{F.dateWithDay(now)}, {F.clock(now)}</span>
              {frozen ? ", fixed by the link." : ", following the wall clock."}
              {offset !== 0 && ` Advanced ${F.hmm(Math.round(offset / 60_000))}.`}
            </>
          }
        >
          <div className="space-y-3">
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (when) update({ now: when });
              }}
            >
              <label className="min-w-0">
                <span className="mb-1 block text-caption text-fg-2">Set the time</span>
                <input
                  type="datetime-local"
                  value={when}
                  onChange={(e) => setWhen(e.target.value)}
                  className="h-9 rounded-xs border border-hairline bg-surface px-2.5 text-label font-medium text-fg tnum outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
                />
              </label>
              <Btn type="submit" variant="primary" icon={Clock} disabled={!when}>
                Set time
              </Btn>
              <Btn variant="text" disabled={!frozen} onClick={() => update({ now: null })}>
                Use wall clock
              </Btn>
            </form>
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-16 shrink-0 text-caption text-fg-2">Jump to</span>
              {presets.map((p) => (
                <ToggleChip
                  key={p.v}
                  pressed={params.now === p.v}
                  onClick={() => {
                    setWhen(p.v);
                    update({ now: p.v });
                  }}
                >
                  {p.label}
                </ToggleChip>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-16 shrink-0 text-caption text-fg-2">Advance</span>
              <Btn size="sm" variant="tonal" onClick={() => shift(15 * 60_000)}>
                +15 min
              </Btn>
              <Btn size="sm" variant="tonal" onClick={() => shift(60 * 60_000)}>
                +1 hour
              </Btn>
              <Btn size="sm" variant="text" disabled={offset === 0} onClick={resetOffset}>
                Back to {frozen ? "the link's time" : "now"}
              </Btn>
            </div>
          </div>
        </Row>

        <Row
          title={
            <span className="inline-flex items-center gap-1.5">
              <History size={16} strokeWidth={1.75} aria-hidden className="text-fg-2" />
              Recent changes
            </span>
          }
          detail="Every Manage edit this session, newest first. Undo removes just that edit; later ones stay."
        >
          {list.length === 0 ? (
            <p className="rounded-xs bg-surface-muted px-3 py-3 text-label text-fg-2">No edits yet. Prices, recipes, discounts, show timings and settings you change appear here.</p>
          ) : (
            <ol className="adm-scroll max-h-80 divide-y divide-hairline overflow-auto rounded-xs border border-hairline" aria-label="Recent changes">
              {list.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-3 py-2">
                  <span className="w-16 shrink-0 text-caption text-fg-2 tnum">{F.clock(r.at)}</span>
                  <Badge tone="neutral" className="shrink-0">
                    {KIND[r.kind]}
                  </Badge>
                  <span className="min-w-0 flex-1 truncate text-label text-fg" title={r.label}>
                    {r.label}
                  </span>
                  <Btn size="sm" variant="text" icon={Undo2} onClick={() => undo(r.id)} aria-label={`Undo: ${r.label}`}>
                    Undo
                  </Btn>
                </li>
              ))}
            </ol>
          )}
        </Row>

        <Row title="Reset demo data" detail="Clears every Manage edit and restores snoozed or dismissed alerts. Seed, clock and appearance stay.">
          <div className="flex flex-wrap items-center gap-3">
            <Btn variant="danger-soft" icon={RotateCcw} onClick={() => setConfirm(true)}>
              Reset demo data…
            </Btn>
            <span className="text-caption text-fg-2">
              {revisions.length ? `${revisions.length} edit${revisions.length === 1 ? "" : "s"} would be cleared` : "Nothing edited yet"}
            </span>
          </div>
        </Row>
      </Card>

      <ConfirmDialog
        open={confirm}
        destructive
        title="Reset demo data?"
        body={
          revisions.length
            ? `This clears the ${revisions.length === 1 ? "1 edit" : `${revisions.length} edits`} made to prices, recipes, discounts, show timings and settings, and restores snoozed alerts. Reports go back to the generated dataset. You can't undo a reset.`
            : "Nothing has been edited yet. Resetting restores any snoozed or dismissed alerts. You can't undo a reset."
        }
        confirmLabel="Reset demo data"
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          resetDemo();
        }}
      />
    </SettingsSection>
  );
}
