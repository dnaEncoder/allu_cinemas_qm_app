import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { RotateCcw } from "lucide-react";
import type { Order, OrderStatus } from "@/types";
import { formatClock, formatINR, pluralise } from "@/lib/format";
import { useAppStore } from "@/store";
import { ProductImage } from "@/components/ui/ProductImage";
import { OrderStatusChip } from "@/components/ui/StatusChip";
import { Button } from "@/components/ui/Button";
import { itemsSummary } from "./order-copy";

/** Overlapping thumbnails: up to two photos plus a "+N" counter. */
function Thumbs({ order }: { order: Order }) {
  const shown = order.items.slice(0, 2);
  const extra = order.items.length - shown.length;
  return (
    <span aria-hidden className="relative flex h-14 w-18 shrink-0">
      {shown.map((l, i) => (
        <span
          key={l.key}
          className={i === 0 ? "absolute left-0 top-0 size-12 overflow-hidden rounded-xs ring-2 ring-surface" : "absolute bottom-0 right-0 size-10 overflow-hidden rounded-xs ring-2 ring-surface"}
        >
          <ProductImage item={l} radius="xs" className="size-full" />
        </span>
      ))}
      {extra > 0 && (
        <span className="absolute -bottom-1 left-6 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-caption text-on-primary ring-2 ring-surface">
          +{extra}
        </span>
      )}
    </span>
  );
}

/** History row: thumbnails, summary, total, status chip and Reorder. */
export function PastOrderCard({ order, status }: { order: Order; status: OrderStatus }) {
  const navigate = useNavigate();
  const reorder = useAppStore((s) => s.reorder);
  const showToast = useAppStore((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const at = order.collectedAt ?? order.deliveredAt ?? order.cancelledAt ?? order.placedAt;

  const onReorder = () => {
    setBusy(true);
    window.setTimeout(() => {
      const n = reorder(order.id);
      setBusy(false);
      if (n > 0) {
        showToast({
          message: `${pluralise(n, "item")} added to your cart`,
          tone: "success",
          action: { label: "View cart", onAction: () => navigate("/cart") },
        });
      } else {
        showToast({ message: "These items aren't available right now", tone: "error" });
      }
    }, 350);
  };

  return (
    <article className="overflow-hidden rounded-md border border-hairline bg-surface">
      <Link
        to={`/orders/${order.id}`}
        aria-label={`Order ${order.token}, ${itemsSummary(order.items, 3)}, ${formatINR(order.totals.total)}. View details`}
        className="flex items-center gap-3 px-4 pb-3 pt-4 transition-colors duration-(--dur-instant) active:bg-tonal"
      >
        <Thumbs order={order} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-card-title text-fg">{itemsSummary(order.items)}</span>
          <span className="mt-0.5 block text-caption text-fg-2">
            <span className="font-display tracking-wide text-fg">{order.token}</span> · {formatClock(at)} · {order.screen || "Allu Cinemas"}
          </span>
        </span>
        <span className="price shrink-0 self-start text-headline text-fg">{formatINR(order.totals.total)}</span>
      </Link>
      <div className="flex items-center justify-between gap-3 border-t border-hairline py-2 pl-4 pr-2">
        <OrderStatusChip status={status} />
        <Button variant="tonal" size="sm" leadingIcon={RotateCcw} loading={busy} onClick={onReorder} aria-label={`Reorder ${order.token}`}>
          Reorder
        </Button>
      </div>
    </article>
  );
}
