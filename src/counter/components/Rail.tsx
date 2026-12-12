import { useMemo, useState } from "react";
import { BadgeCheck, ChevronRight, CircleAlert, Coffee, PersonStanding, TriangleAlert } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { ProductImage } from "@/components/ui/ProductImage";
import { Switch } from "@/components/ui/Switch";
import { getProduct } from "@/data/products";
import { cn } from "@/lib/cn";
import { useCounter } from "../store";
import { attentionList, batchPrep, formatTimer } from "../selectors";
import { SectionTitle } from "./bits";

/** Right rail: what needs a human now, what to cook in bulk, who can run, what's out. */
export function Rail({ now }: { now: number }) {
  return (
    <aside className="flex w-[20rem] shrink-0 flex-col gap-3 overflow-y-auto border-l border-hairline bg-surface px-4 py-4 no-scrollbar" aria-label="Counter tools">
      <AttentionSection now={now} />
      <BatchSection />
      <RunnersSection now={now} />
      <StockSection />
    </aside>
  );
}

function AttentionSection({ now }: { now: number }) {
  const orders = useCounter((s) => s.orders);
  const select = useCounter((s) => s.select);
  const list = attentionList(orders, now);

  return (
    <section>
      <SectionTitle count={list.length}>Needs attention</SectionTitle>
      {list.length === 0 ? (
        <div className="flex items-center gap-2.5 rounded-md bg-success-soft px-3.5 py-3">
          <BadgeCheck size={20} strokeWidth={1.75} className="shrink-0 text-success" aria-hidden />
          <p className="text-label text-fg">Everything is on time.</p>
        </div>
      ) : (
        <ul className="space-y-1.5">
          {list.slice(0, 6).map(({ order: o, urgency, reason }) => (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => select(o.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-sm px-3 py-2.5 text-left transition-colors",
                  urgency === "late" ? "bg-danger-soft" : "bg-warning-soft",
                )}
              >
                {urgency === "late" ? (
                  <CircleAlert size={20} strokeWidth={1.75} className="shrink-0 text-danger" aria-hidden />
                ) : (
                  <TriangleAlert size={20} strokeWidth={1.75} className="shrink-0 text-warning" aria-hidden />
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="text-label text-fg">{o.token}</span>
                    <span className="truncate text-caption text-fg-2">
                      {o.fulfilment === "seat" ? `Seat ${o.seat}` : "Pickup"} · {o.screen}
                    </span>
                  </span>
                  <span className={cn("block truncate text-caption", urgency === "late" ? "text-danger" : "text-fg")}>{reason}</span>
                </span>
                <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-fg-3" aria-hidden />
              </button>
            </li>
          ))}
          {list.length > 6 && <li className="px-1 text-caption text-fg-2">+{list.length - 6} more on the board</li>}
        </ul>
      )}
    </section>
  );
}

function BatchSection() {
  const orders = useCounter((s) => s.orders);
  const lines = useMemo(() => batchPrep(orders), [orders]);
  const units = lines.reduce((n, l) => n + l.quantity, 0);

  return (
    <section className="rounded-md border border-hairline p-3.5">
      <SectionTitle count={units}>Make now</SectionTitle>
      <p className="-mt-1 mb-2.5 text-caption text-fg-2">Unpacked items across Incoming and Preparing, grouped so you can batch them.</p>
      {lines.length === 0 ? (
        <p className="text-label text-fg-2">Nothing to make. Nice.</p>
      ) : (
        <ul className="divide-y divide-hairline">
          {lines.slice(0, 7).map((l) => (
            <li key={l.key} className="flex items-center gap-3 py-2">
              <span className="w-8 shrink-0 text-right text-headline tnum text-fg">{l.quantity}</span>
              <ProductImage item={{ name: l.name, icon: l.icon, image: getProduct(l.productId)?.image }} size={36} radius="xs" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-label text-fg">{l.name}</span>
                <span className="block truncate text-caption text-fg-2">{l.summary || l.tokens.join(", ")}</span>
              </span>
              <span className="shrink-0 text-caption tnum text-fg-3" title={l.tokens.join(", ")}>
                {l.tokens.length} {l.tokens.length === 1 ? "order" : "orders"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RunnersSection({ now }: { now: number }) {
  const { runners, orders, setRunnerStatus } = useCounter(useShallow((s) => ({ runners: s.runners, orders: s.orders, setRunnerStatus: s.setRunnerStatus })));
  const waiting = orders.filter((o) => o.stage === "ready" && o.fulfilment === "seat").length;

  return (
    <section className="rounded-md border border-hairline p-3.5">
      <SectionTitle
        action={waiting > 0 ? <span className="text-caption text-fg-2">{waiting} waiting for a runner</span> : undefined}
      >
        Runners
      </SectionTitle>
      <ul className="space-y-1.5">
        {runners.map((r) => {
          const o = orders.find((x) => x.id === r.orderId);
          return (
            <li key={r.id} className="flex items-center gap-3 rounded-sm bg-surface-muted px-3 py-2">
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-full",
                  r.status === "free" ? "bg-success-soft text-success" : r.status === "delivering" ? "bg-accent-soft text-mark" : "bg-tonal text-fg-3",
                )}
                aria-hidden
              >
                {r.status === "break" ? <Coffee size={16} strokeWidth={1.75} /> : <PersonStanding size={16} strokeWidth={1.75} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-label text-fg">{r.name}</span>
                <span className="block truncate text-caption text-fg-2">
                  {r.status === "free" && "Free · at the counter"}
                  {r.status === "break" && "On break"}
                  {r.status === "delivering" && o && (
                    <>
                      {o.token} → Seat {o.seat} · <span className="tnum">{formatTimer(now - (o.outAt ?? now))}</span>
                    </>
                  )}
                </span>
              </span>
              {r.status !== "delivering" && (
                <button
                  type="button"
                  onClick={() => setRunnerStatus(r.id, r.status === "break" ? "free" : "break")}
                  className="shrink-0 rounded-full px-2.5 py-1 text-caption text-fg-2 hover:bg-tonal"
                >
                  {r.status === "break" ? "Back on" : "Break"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function StockSection() {
  const { stock, toggleStock } = useCounter(useShallow((s) => ({ stock: s.stock, toggleStock: s.toggleStock })));
  const [open, setOpen] = useState(false);
  const ids = Object.keys(stock);
  const out = ids.filter((id) => !stock[id]);
  const shown = open ? ids : ids.filter((id) => !stock[id]).concat(ids.filter((id) => stock[id]).slice(0, Math.max(0, 3 - out.length)));

  return (
    <section className="rounded-md border border-hairline p-3.5">
      <SectionTitle action={<span className="text-caption text-fg-2">{out.length} sold out</span>}>Menu stock</SectionTitle>
      <p className="-mt-1 mb-1.5 text-caption text-fg-2">Switching an item off hides it in the app straight away.</p>
      <ul>
        {shown.map((id) => {
          const p = getProduct(id);
          if (!p) return null;
          return (
            <li key={id} className="flex items-center gap-3">
              <span className={cn("min-w-0 flex-1 truncate text-label", stock[id] ? "text-fg" : "text-fg-3 line-through")}>{p.name}</span>
              <Switch checked={stock[id]} onChange={() => toggleStock(id)} label={`${p.name} available`} />
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1 text-label text-fg underline-offset-2 hover:underline">
        {open ? "Show less" : `All ${ids.length} items`}
      </button>
    </section>
  );
}
