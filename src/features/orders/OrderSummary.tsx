import { useId, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, CreditCard, ReceiptText, Smartphone, Store, Wallet, type LucideIcon } from "lucide-react";
import type { Order, OrderStatus, PaymentMethod } from "@/types";
import { cn } from "@/lib/cn";
import { formatClock, formatINR, pluralise } from "@/lib/format";
import { standard } from "@/lib/motion";
import { THEATRE } from "@/data/session";
import { useAppStore } from "@/store";
import { ProductImage } from "@/components/ui/ProductImage";
import { VegMark } from "@/components/ui/VegMark";
import { PAYMENT_LABEL, wasCharged } from "./order-copy";

const PAYMENT_ICON: Record<PaymentMethod, LucideIcon> = {
  upi: Smartphone,
  card: CreditCard,
  wallet: Wallet,
  counter: Store,
};

function Row({ label, value, strong, muted }: { label: ReactNode; value: ReactNode; strong?: boolean; muted?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", strong ? "text-headline text-fg" : "text-body", muted ? "text-fg-2" : "text-fg")}>
      <dt>{label}</dt>
      <dd className={cn("price", strong ? "text-headline" : "text-body")}>{value}</dd>
    </div>
  );
}

function paymentLine(order: Order, status: OrderStatus): string {
  const method = PAYMENT_LABEL[order.paymentMethod];
  if (status === "cancelled") return wasCharged(order) ? `Paid by ${method} · refund started` : "Not charged";
  if (status === "expired") return "Not paid · nothing charged";
  if (!order.paidAt) return `Pay at Counter ${order.counter}`;
  if (order.paymentMethod === "counter") return `Paid at Counter ${order.counter} · ${formatClock(order.paidAt)}`;
  return `Paid by ${method} · ${formatClock(order.paidAt)}`;
}

/** Items, bill, payment method and an expandable invoice-style receipt. */
export function OrderSummary({ order, status }: { order: Order; status: OrderStatus }) {
  const t = order.totals;
  const PayIcon = PAYMENT_ICON[order.paymentMethod];

  return (
    <section aria-labelledby="order-items-heading" className="space-y-3">
      <h2 id="order-items-heading" className="text-title-3 text-fg">
        Your order
      </h2>
      <div className="overflow-hidden rounded-md border border-hairline bg-surface">
        <ul className="divide-y divide-hairline">
          {order.items.map((line) => (
            <li key={line.key} className="flex items-center gap-3 px-4 py-3">
              <ProductImage item={line} radius="xs" size={48} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-card-title text-fg">
                  <VegMark veg={line.veg} size="sm" />
                  <span className="line-clamp-2">
                    {line.quantity > 1 && <span className="tnum">{line.quantity} × </span>}
                    {line.name}
                  </span>
                </p>
                {line.summary && <p className="mt-0.5 truncate text-caption text-fg-2">{line.summary}</p>}
              </div>
              <span className="price shrink-0 text-body text-fg">{formatINR(line.unitPrice * line.quantity)}</span>
            </li>
          ))}
        </ul>

        <dl className="space-y-1.5 border-t border-hairline px-4 py-3">
          <Row label="Item total" value={formatINR(t.subtotal)} muted />
          <Row label="GST (5%)" value={formatINR(t.tax)} muted />
          {order.fulfilment === "seat" && <Row label="Seat delivery" value={t.deliveryFee > 0 ? formatINR(t.deliveryFee) : "Free"} muted />}
          {t.voucherDiscount > 0 && <Row label="Voucher" value={formatINR(-t.voucherDiscount)} muted />}
          {t.promoDiscount > 0 && <Row label="Promo code" value={formatINR(-t.promoDiscount)} muted />}
          {t.pointsDiscount > 0 && <Row label={`Points (${order.pointsRedeemed})`} value={formatINR(-t.pointsDiscount)} muted />}
          <div className="pt-1.5">
            <Row label="Total" value={formatINR(t.total)} strong />
          </div>
        </dl>

        <div className="flex items-center gap-3 border-t border-hairline px-4 py-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-tonal text-fg">
            <PayIcon size={16} strokeWidth={1.75} aria-hidden />
          </span>
          <p className="min-w-0 flex-1 text-body text-fg">{paymentLine(order, status)}</p>
        </div>

        <Receipt order={order} status={status} />
      </div>
    </section>
  );
}

/** Invoice-style breakdown, collapsed by default. */
function Receipt({ order, status }: { order: Order; status: OrderStatus }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const phone = useAppStore((s) => s.user.phone);
  const t = order.totals;
  const cgst = Math.floor(t.tax / 2);
  const sgst = t.tax - cgst;
  const issuedAt = order.paidAt ?? order.placedAt;
  const date = new Date(issuedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="border-t border-hairline">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-14 w-full items-center gap-3 px-4 text-left transition-colors duration-(--dur-instant) active:bg-tonal"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-tonal text-fg">
          <ReceiptText size={16} strokeWidth={1.75} aria-hidden />
        </span>
        <span className="flex-1 text-body font-medium text-fg">Receipt</span>
        <span className="text-caption text-fg-2">{open ? "Hide" : "Tax invoice"}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={standard} className="flex text-fg-3">
          <ChevronDown size={20} strokeWidth={1.75} aria-hidden />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={standard}
            className="overflow-hidden"
          >
            <div className="mx-4 mb-4 rounded-sm bg-surface-muted p-4">
              <div className="text-center">
                <p className="text-overline text-fg-2">Tax invoice</p>
                <p className="mt-1 text-headline text-fg">
                  {THEATRE.name} · {THEATRE.location.split(",")[0]}
                </p>
                <p className="text-caption text-fg-2">{THEATRE.location}</p>
                <p className="tnum text-caption text-fg-2">GSTIN 36AAHCA4127K1ZQ</p>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 border-y border-dashed border-hairline py-3 text-caption">
                <dt className="text-fg-2">Invoice no.</dt>
                <dd className="tnum text-right text-fg">INV-{order.id.slice(2)}</dd>
                <dt className="text-fg-2">Order · token</dt>
                <dd className="tnum text-right text-fg">
                  {order.id} · {order.token}
                </dd>
                <dt className="text-fg-2">Date</dt>
                <dd className="tnum text-right text-fg">
                  {date}, {formatClock(issuedAt)}
                </dd>
                <dt className="text-fg-2">{order.fulfilment === "seat" ? "Deliver to" : "Pickup"}</dt>
                <dd className="text-right text-fg">
                  {order.fulfilment === "seat" ? `${order.screen} · Seat ${order.seatLabel}` : `Counter ${order.counter}`}
                </dd>
                {phone && (
                  <>
                    <dt className="text-fg-2">Billed to</dt>
                    <dd className="tnum text-right text-fg">+91 {phone}</dd>
                  </>
                )}
              </dl>

              <table className="mt-3 w-full text-caption">
                <caption className="sr-only">Line items</caption>
                <thead>
                  <tr className="text-fg-2">
                    <th scope="col" className="pb-1 text-left font-medium">
                      Item
                    </th>
                    <th scope="col" className="pb-1 text-right font-medium">
                      Qty × rate
                    </th>
                    <th scope="col" className="pb-1 text-right font-medium">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((l) => (
                    <tr key={l.key} className="align-top text-fg">
                      <td className="py-0.5 pr-2">{l.name}</td>
                      <td className="tnum whitespace-nowrap py-0.5 text-right text-fg-2">
                        {l.quantity} × {formatINR(l.unitPrice)}
                      </td>
                      <td className="tnum py-0.5 pl-2 text-right">{formatINR(l.unitPrice * l.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <dl className="mt-3 space-y-1 border-t border-dashed border-hairline pt-3 text-caption">
                <div className="flex justify-between text-fg-2">
                  <dt>Subtotal</dt>
                  <dd className="tnum">{formatINR(t.subtotal)}</dd>
                </div>
                <div className="flex justify-between text-fg-2">
                  <dt>CGST 2.5%</dt>
                  <dd className="tnum">{formatINR(cgst)}</dd>
                </div>
                <div className="flex justify-between text-fg-2">
                  <dt>SGST 2.5%</dt>
                  <dd className="tnum">{formatINR(sgst)}</dd>
                </div>
                {t.deliveryFee > 0 && (
                  <div className="flex justify-between text-fg-2">
                    <dt>Seat delivery</dt>
                    <dd className="tnum">{formatINR(t.deliveryFee)}</dd>
                  </div>
                )}
                {t.discount > 0 && (
                  <div className="flex justify-between text-fg-2">
                    <dt>Discounts</dt>
                    <dd className="tnum">{formatINR(-t.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between pt-1 text-label text-fg">
                  <dt>Total · {pluralise(t.itemCount, "item")}</dt>
                  <dd className="price">{formatINR(t.total)}</dd>
                </div>
              </dl>
              <p className="mt-3 text-center text-caption text-fg-2">
                <span className="block">
                  {status === "expired" || (status === "cancelled" && !wasCharged(order))
                  ? "Not charged"
                  : order.paidAt
                    ? `${PAYMENT_LABEL[order.paymentMethod]} · paid ${formatClock(order.paidAt)}`
                    : "Payment due at counter"}
                </span>
                <span className="block">Restaurant service · SAC 996331</span>
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
