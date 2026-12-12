/* Menu edit controls shared by the table and the item drawer: inline price (with a below-cost confirm),
   availability switch with a "Back at" popover, and the archive / restore flow. Every edit goes through a
   store action (silent) and toasts its specific change with Undo. */
import { useRef, useState } from "react";
import { Clock } from "lucide-react";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/cn";
import * as F from "../../metrics/format";
import { useAdminData } from "../../metrics/hooks";
import { ConfirmDialog, InlineEdit, Popover } from "../../ui";
import { Btn, inputCls, type ItemRow } from "./common";
import { applyPrice, archiveItem, setAvailability } from "./actions";

/* ---------------- price ---------------- */

export function PriceCell({ row, align = "right", className }: { row: ItemRow; align?: "left" | "right"; className?: string }) {
  const [pending, setPending] = useState<number | null>(null);
  return (
    <>
      <InlineEdit
        value={row.price}
        label={`Price of ${row.name}`}
        prefix="₹"
        min={1}
        max={9999}
        decimals={0}
        align={align}
        inputWidth="6.5rem"
        edited={row.edited}
        format={(v) => F.inr(Number(v))}
        validate={(v) => (Number.isInteger(Number(v)) ? null : "Whole rupees only")}
        className={className}
        onCommit={(v) => {
          const p = Number(v);
          if (p === row.price) return;
          if (row.cost != null && p <= row.cost) {
            setPending(p);
            return;
          }
          applyPrice(row, p);
        }}
      />
      <ConfirmDialog
        open={pending != null}
        title={`Sell ${row.name} below cost?`}
        body={
          pending != null && row.cost != null ? (
            <>
              {F.inr(pending)} is below its food cost of {F.inr2(row.cost)}, so every one sold loses {F.inr2(row.cost - pending)}. Guests see the new price straight away.
            </>
          ) : null
        }
        confirmLabel={`Set ${pending != null ? F.inr(pending) : ""} anyway`}
        destructive
        onConfirm={() => {
          if (pending != null) applyPrice(row, pending);
          setPending(null);
        }}
        onCancel={() => setPending(null)}
      />
    </>
  );
}

/* ---------------- availability ---------------- */

const BACK_OPTIONS = [
  { key: "none", label: "No time set", mins: null },
  { key: "30", label: "In 30 min", mins: 30 },
  { key: "60", label: "In 1 hour", mins: 60 },
  { key: "120", label: "In 2 hours", mins: 120 },
  { key: "custom", label: "At a time", mins: null },
] as const;
type BackKey = (typeof BACK_OPTIONS)[number]["key"];

export function AvailabilityControl({ row, showText = false }: { row: ItemRow; showText?: boolean }) {
  const { now } = useAdminData();
  const anchor = useRef<HTMLSpanElement | null>(null);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<BackKey>("none");
  const [time, setTime] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const backAt = row.item.soldOutUntil;
  const disabled = row.archived;

  const confirm = (close: () => void) => {
    let until: number | undefined;
    const opt = BACK_OPTIONS.find((o) => o.key === choice)!;
    if (opt.mins != null) until = now + opt.mins * 60_000;
    if (choice === "custom") {
      const m = /^(\d{1,2}):(\d{2})$/.exec(time);
      if (!m) return setErr("Pick a time");
      const d = new Date(now);
      d.setHours(Number(m[1]), Number(m[2]), 0, 0);
      if (d.getTime() <= now) return setErr(`Pick a time after ${F.clock(now)}`);
      until = d.getTime();
    }
    setAvailability(row, false, until);
    close();
  };

  return (
    <span ref={anchor} className="inline-flex items-center gap-2" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <Switch
        checked={row.available}
        disabled={disabled}
        label={`${row.name} available`}
        onChange={(v) => {
          if (v) setAvailability(row, true);
          else {
            setChoice("none");
            setTime("");
            setErr(null);
            setOpen(true);
          }
        }}
      />
      {showText && <span className="text-label text-fg">{row.available ? "Available" : backAt ? `Back at ${F.clock(backAt)}` : "Unavailable"}</span>}
      {!showText && !row.available && backAt && (
        <span className="inline-flex items-center gap-1 text-caption text-fg-2 tnum">
          <Clock size={12} strokeWidth={1.75} aria-hidden />
          {F.clock(backAt)}
        </span>
      )}
      <Popover open={open} onOpenChange={setOpen} anchorRef={anchor} placement="bottom-end" label={`Mark ${row.name} unavailable`} className="w-72 p-4">
        {({ close }) => (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              confirm(close);
            }}
          >
            <p className="text-label font-semibold text-fg">Mark {row.name} unavailable</p>
            <p className="mt-0.5 text-caption text-fg-2">Guests see it as sold out. Back at (optional):</p>
            <fieldset className="mt-3 space-y-1">
              <legend className="sr-only">Back at</legend>
              {BACK_OPTIONS.map((o) => (
                <label key={o.key} className={cn("flex min-h-9 cursor-pointer items-center gap-2.5 rounded-xs px-2 text-label text-fg hover:bg-tonal", choice === o.key && "bg-tonal")}>
                  <input
                    type="radio"
                    name={`back-${row.id}`}
                    value={o.key}
                    checked={choice === o.key}
                    onChange={() => {
                      setChoice(o.key);
                      setErr(null);
                    }}
                    className="accent-primary"
                  />
                  <span className="flex-1">{o.label}</span>
                  {o.mins != null && <span className="text-caption text-fg-2 tnum">{F.clock(now + o.mins * 60_000)}</span>}
                </label>
              ))}
            </fieldset>
            {choice === "custom" && (
              <div className="mt-2 pl-8">
                <label className="sr-only" htmlFor={`back-time-${row.id}`}>
                  Back at time
                </label>
                <input
                  id={`back-time-${row.id}`}
                  type="time"
                  value={time}
                  autoFocus
                  aria-invalid={!!err}
                  aria-describedby={err ? `back-err-${row.id}` : undefined}
                  onChange={(e) => {
                    setTime(e.target.value);
                    setErr(null);
                  }}
                  className={cn(inputCls(err), "h-9 tnum")}
                />
              </div>
            )}
            {err && (
              <p id={`back-err-${row.id}`} role="alert" className="mt-1.5 pl-8 text-caption text-danger">
                {err}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Btn size="sm" variant="text" onClick={close}>
                Cancel
              </Btn>
              <Btn size="sm" variant="primary" type="submit">
                Mark unavailable
              </Btn>
            </div>
          </form>
        )}
      </Popover>
    </span>
  );
}

/* ---------------- archive ---------------- */

export function ArchiveDialog({ row, onClose }: { row: ItemRow | null; onClose: () => void }) {
  return (
    <ConfirmDialog
      open={row != null}
      title={`Archive ${row?.name ?? ""}?`}
      body={
        row ? (
          <>
            It leaves the guest app and the Menu list now. Its {row.units ? `${F.count(row.units)} sales in range stay` : "history stays"} in every report, and you can restore it from Archived.
          </>
        ) : null
      }
      confirmLabel="Archive item"
      destructive
      onConfirm={() => {
        if (row) archiveItem(row, true);
        onClose();
      }}
      onCancel={onClose}
    />
  );
}
