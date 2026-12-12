import { useEffect } from "react";
import { useAppStore } from "@/store";
import { useNow, useSessionTimeline } from "@/store/hooks";
import { getOrderStatus } from "@/store/selectors";
import { PROMO_CODE, findPromo } from "@/data/session";
import { FEATURED_PRODUCT_ID, getProduct } from "@/data/products";
import { formatINR } from "@/lib/format";
import { useBackInStockWatcher } from "@/features/menu/notify";
import { buzz, playChime, primeAudioOnFirstGesture } from "@/lib/chime";

// The same offer the Home interval-deal card shows: the combo at its menu price + ALLU10.
const INTERVAL_PROMO = findPromo(PROMO_CODE)!;
const DEAL_PRODUCT = getProduct(FEATURED_PRODUCT_ID);

/**
 * Global order watcher (renders nothing). Every second:
 * - ready / on_the_way and not yet announced → ready alert overlay, notification,
 *   Web Audio chime, vibration; marks readyAnnouncedAt (survives reloads).
 * - collected / delivered and not yet settled → settleOrder (points + notification + toast).
 * - interval starts → one "interval deal" offer notification per show.
 * - sold-out items the guest asked about come back → notification + toast.
 */
export function OrderWatcher() {
  const now = useNow();
  const orders = useAppStore((s) => s.orders);
  const timeline = useSessionTimeline();
  const dealSentFor = useAppStore((s) => s.intervalDealSentFor);
  // "Notify me" requests for sold-out items, wherever the guest is in the app.
  useBackInStockWatcher();

  useEffect(() => {
    primeAudioOnFirstGesture();
  }, []);

  useEffect(() => {
    const st = useAppStore.getState();
    for (const o of orders) {
      const status = getOrderStatus(o, now);
      if ((status === "ready" || status === "on_the_way") && !o.readyAnnouncedAt) {
        st.markReadyAnnounced(o.id);
        st.showReadyAlert(o.id);
        st.pushNotification({
          kind: "ready",
          title: status === "ready" ? `Token ${o.token} is ready` : `Token ${o.token} is on the way`,
          body: status === "ready" ? `Collect it at Counter ${o.counter}. Show your token or QR.` : `Heading to seat ${o.seatLabel} now.`,
          href: `/orders/${o.id}`,
        });
        // Honour the You → Order-ready alerts preferences (default on).
        if (st.preferences?.alertSound !== false) playChime();
        if (st.preferences?.alertVibration !== false) buzz();
      }
      if ((status === "collected" || status === "delivered") && !o.settledAt) {
        st.settleOrder(o.id);
      }
    }
  }, [orders, now]);

  useEffect(() => {
    if (timeline?.phase !== "interval" || timeline.showStart === dealSentFor) return;
    const st = useAppStore.getState();
    st.markIntervalDealSent(timeline.showStart);
    st.pushNotification({
      kind: "offer",
      title: "The interval deal is on",
      // Must match real data: the featured product's price and a code in PROMOS.
      body: `${DEAL_PRODUCT ? `${DEAL_PRODUCT.name} for ${formatINR(DEAL_PRODUCT.basePrice)} until the interval ends. ` : ""}Plus ${INTERVAL_PROMO.title} with ${INTERVAL_PROMO.code}.`,
      href: "/menu",
    });
  }, [timeline?.phase, timeline?.showStart, dealSentFor]);

  return null;
}
