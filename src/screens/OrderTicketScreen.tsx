import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, LifeBuoy, Plus, QrCode as QrIcon, RotateCcw, SearchX } from "lucide-react";
import type { Order, OrderStatus } from "@/types";
import { useAppStore } from "@/store";
import { useNow, useOrder } from "@/store/hooks";
import { getOrderStatus } from "@/store/selectors";
import { formatPoints } from "@/lib/format";
import { standard } from "@/lib/motion";
import { pointsForOrder } from "@/data/rewards";
import { Screen } from "@/components/ui/Screen";
import { NavBar } from "@/components/ui/NavBar";
import { OrderTimeline } from "@/components/ui/OrderProgress";
import { Button } from "@/components/ui/Button";
import { buttonClasses } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/EmptyState";
import { Card } from "@/components/ui/Card";
import { NumberRoll } from "@/components/ui/NumberRoll";
import { Countdown } from "@/components/ui/Countdown";
import { TicketHero } from "@/features/orders/TicketHero";
import { QrLightbox } from "@/features/orders/QrLightbox";
import { RatingCard } from "@/features/orders/RatingCard";
import { OrderSummary } from "@/features/orders/OrderSummary";
import { StatusBrief } from "@/features/orders/StatusBrief";
import { statusAnnouncement } from "@/features/orders/order-copy";

export function OrderTicketScreen() {
  const { orderId } = useParams();
  const order = useOrder(orderId);

  if (!order) {
    return (
      <Screen>
        <NavBar title="Order" close="/home" />
        <EmptyState
          icon={SearchX}
          title="Order not found"
          body="It may have been cleared from this device."
          action={{ label: "See your orders", to: "/orders" }}
        />
      </Screen>
    );
  }
  return <TicketView order={order} />;
}

function TicketView({ order }: { order: Order }) {
  const navigate = useNavigate();
  const now = useNow();
  const status = getOrderStatus(order, now);
  const markCollected = useAppStore((s) => s.markCollected);
  const openSheet = useAppStore((s) => s.openSheet);
  const refreshQr = useAppStore((s) => s.refreshQr);
  const reorder = useAppStore((s) => s.reorder);
  const showToast = useAppStore((s) => s.showToast);
  const [qrOpen, setQrOpen] = useState(false);
  const closeQr = useCallback(() => setQrOpen(false), []);

  // Close the enlarged QR if the order moves past the point where it's useful.
  const qrUseful = status === "ready" || status === "on_the_way" || status === "preparing" || status === "placed" || status === "scheduled";
  const showQr = qrOpen && qrUseful;

  const help = () => openSheet({ type: "help", orderId: order.id });
  const onQrTap = () => {
    if (status === "awaiting_payment") navigate(`/orders/${order.id}/qr`);
    else setQrOpen(true);
  };
  const doReorder = () => {
    const n = reorder(order.id);
    if (n > 0) {
      showToast({ message: `Added ${n === 1 ? "1 item" : `${n} items`} to your cart`, tone: "success", action: { label: "View cart", onAction: () => navigate("/cart") } });
    } else {
      showToast({ message: "These items aren't available right now", tone: "error" });
    }
  };

  const footer = footerFor(status, order, {
    collected: () => markCollected(order.id),
    freshQr: () => {
      refreshQr(order.id);
      navigate(`/orders/${order.id}/qr`);
    },
    reorder: doReorder,
  });

  const done = status === "collected" || status === "delivered";

  return (
    <Screen footer={footer}>
      <NavBar
        title={`Order ${order.token}`}
        hideTitle
        close="/home"
        trailing={
          <Button variant="text" size="sm" chevron={false} leadingIcon={LifeBuoy} onClick={help} className="mr-1">
            Help
          </Button>
        }
      />
      <span className="sr-only" aria-live="polite" aria-atomic>
        <Announcer order={order} status={status} />
      </span>

      <div className="space-y-8 px-5 pt-1">
        <div className="space-y-5">
          <TicketHero order={order} status={status} now={now} onQrTap={onQrTap} qrHidden={showQr} />
          <StatusBrief order={order} status={status} now={now} />
        </div>

        <AnimatePresence initial={false}>
          {done && (
            <motion.div
              key="after"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...standard, delay: 0.5 }}
              className="space-y-3"
            >
              <PointsEarned order={order} />
              <RatingCard order={order} />
            </motion.div>
          )}
        </AnimatePresence>

        {status !== "expired" && status !== "cancelled" && (
          <section aria-labelledby="timeline-heading">
            <h2 id="timeline-heading" className="mb-3 text-title-3 text-fg">
              Timeline
            </h2>
            <Card padding="md">
              <OrderTimeline order={order} />
            </Card>
          </section>
        )}

        <OrderSummary order={order} status={status} />

        <div className="grid grid-cols-2 gap-3">
          <Link to="/menu" className={buttonClasses({ variant: "tonal", size: "md", fullWidth: true })}>
            <Plus size={20} strokeWidth={1.75} aria-hidden />
            Add more items
          </Link>
          <Button variant="outline" size="md" fullWidth leadingIcon={LifeBuoy} onClick={help}>
            Need help
          </Button>
        </div>
      </div>

      <QrLightbox order={order} open={showQr} onClose={closeQr} />
    </Screen>
  );
}

/** Announces only real status changes, not the first render. */
function Announcer({ order, status }: { order: Order; status: OrderStatus }) {
  const [last, setLast] = useState<OrderStatus>(status);
  const [text, setText] = useState("");
  if (status !== last) {
    setLast(status);
    setText(statusAnnouncement(order, status));
  }
  return <>{text}</>;
}

function footerFor(
  status: OrderStatus,
  order: Order,
  act: { collected: () => void; freshQr: () => void; reorder: () => void },
) {
  switch (status) {
    case "ready":
      return (
        <Button variant="accent" fullWidth onClick={act.collected}>
          I've collected it
        </Button>
      );
    case "on_the_way":
      return (
        <Button variant="accent" fullWidth onClick={act.collected}>
          I've got it
        </Button>
      );
    case "awaiting_payment":
      return (
        <Link to={`/orders/${order.id}/qr`} className={buttonClasses({ variant: "primary", fullWidth: true })}>
          <QrIcon size={20} strokeWidth={1.75} aria-hidden />
          Show payment QR
          {order.expiresAt && (
            <span className="font-normal opacity-80">
              · <Countdown to={order.expiresAt} label="left to pay" />
            </span>
          )}
        </Link>
      );
    case "expired":
      return (
        <Button variant="primary" fullWidth leadingIcon={QrIcon} onClick={act.freshQr}>
          Get a fresh QR
        </Button>
      );
    case "cancelled":
      return (
        <Button variant="primary" fullWidth leadingIcon={RotateCcw} onClick={act.reorder}>
          Reorder these items
        </Button>
      );
    default:
      return undefined;
  }
}

/** "+N points earned" with a rolling number once the order is settled. */
function PointsEarned({ order }: { order: Order }) {
  const earned = order.pointsEarned ?? pointsForOrder(order.totals.total);
  const balance = useAppStore((s) => s.points);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => setShown(earned), 450);
    return () => window.clearTimeout(t);
  }, [earned]);
  return (
    <Card padding="md" className="flex items-center gap-4">
      <div className="min-w-0 flex-1">
        <p className="text-title-3 text-highlight">
          +<NumberRoll value={shown} /> points earned
        </p>
        <p className="mt-0.5 text-caption text-fg-2">Balance {formatPoints(balance)} points</p>
      </div>
      <Link to="/rewards" className={buttonClasses({ variant: "text", size: "sm" })}>
        Rewards
        <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
      </Link>
    </Card>
  );
}
