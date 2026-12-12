import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ReceiptText } from "lucide-react";
import type { Order, OrderStatus } from "@/types";
import { useAppStore } from "@/store";
import { useNow } from "@/store/hooks";
import { getOrderStatus, isActiveStatus } from "@/store/selectors";
import { fakeFetch } from "@/lib/fakeFetch";
import { formatDay, pluralise } from "@/lib/format";
import { standard } from "@/lib/motion";
import { Screen } from "@/components/ui/Screen";
import { NavBar } from "@/components/ui/NavBar";
import { Ticket } from "@/components/ui/Ticket";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton";
import { PastOrderCard } from "@/features/orders/PastOrderCard";
import { PullToRefresh } from "@/features/orders/PullToRefresh";

/** Skeleton only on the first visit of a session; tab switches after that are instant. */
let loadedOnce = false;

interface DayGroup {
  label: string;
  items: { order: Order; status: OrderStatus }[];
}

function groupByDay(orders: Order[], now: number): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const order of orders) {
    const at = order.collectedAt ?? order.deliveredAt ?? order.cancelledAt ?? order.placedAt;
    const label = formatDay(at, now);
    const status = getOrderStatus(order, now);
    const g = groups.find((x) => x.label === label);
    if (g) g.items.push({ order, status });
    else groups.push({ label, items: [{ order, status }] });
  }
  return groups;
}

export function OrdersScreen() {
  const now = useNow();
  const orders = useAppStore((s) => s.orders);
  const [loading, setLoading] = useState(!loadedOnce);

  useEffect(() => {
    if (loadedOnce) return;
    let alive = true;
    fakeFetch(650).then(() => {
      loadedOnce = true;
      if (alive) setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const { active, past } = useMemo(() => {
    const a: Order[] = [];
    const p: Order[] = [];
    for (const o of orders) (isActiveStatus(getOrderStatus(o, now)) ? a : p).push(o);
    p.sort((x, y) => y.placedAt - x.placedAt);
    return { active: a, past: groupByDay(p, now) };
  }, [orders, now]);

  const refresh = () => fakeFetch(900);
  const pastCount = past.reduce((n, g) => n + g.items.length, 0);

  return (
    <Screen>
      <NavBar
        title="Orders"
        variant="large"
        subtitle={
          !loading && orders.length > 0 ? (
            <p className="text-body text-fg-2">
              {active.length > 0 ? `${active.length} active · ` : ""}
              {pluralise(pastCount, "past order")}
            </p>
          ) : undefined
        }
      />

      {loading ? (
        <OrdersSkeleton />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title="No orders yet"
          body="Order from your seat and skip the interval queue. Your tickets will live here."
          action={{ label: "Browse menu", to: "/menu" }}
          className="pt-16"
        />
      ) : (
        <PullToRefresh onRefresh={refresh} doneLabel="Orders updated at">
          <div className="space-y-8 px-5 pt-3">
            {active.length > 0 && (
              <section aria-labelledby="active-heading">
                <h2 id="active-heading" className="mb-3 flex items-center gap-2 text-title-3 text-fg">
                  Active
                  <span aria-hidden className="relative flex size-2">
                    <span className="absolute inset-0 rounded-full bg-mark animate-pulse-ring" />
                    <span className="relative size-2 rounded-full bg-mark" />
                  </span>
                </h2>
                <ul className="space-y-3">
                  <AnimatePresence initial={false}>
                    {active.map((o) => (
                      <motion.li
                        key={o.id}
                        layout
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.98 }}
                        transition={standard}
                      >
                        <Ticket order={o} variant="compact" to={`/orders/${o.id}`} />
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              </section>
            )}

            {past.length > 0 && (
              <section aria-labelledby="past-heading">
                <h2 id="past-heading" className="mb-3 text-title-3 text-fg">
                  Past orders
                </h2>
                <div className="space-y-6">
                  {past.map((g) => (
                    <div key={g.label}>
                      <h3 className="mb-2 px-1 text-overline text-fg-2">{g.label}</h3>
                      <ul className="space-y-3">
                        <AnimatePresence initial={false}>
                          {g.items.map(({ order, status }) => (
                            <motion.li
                              key={order.id}
                              layout
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={standard}
                            >
                              <PastOrderCard order={order} status={status} />
                            </motion.li>
                          ))}
                        </AnimatePresence>
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {past.length === 0 && (
              <p className="px-1 text-center text-caption text-fg-2">Finished orders will show up here with a one-tap reorder.</p>
            )}
          </div>
        </PullToRefresh>
      )}
    </Screen>
  );
}

function OrdersSkeleton() {
  return (
    <SkeletonGroup label="Loading your orders" className="space-y-8 px-5 pt-3">
      <div className="space-y-3">
        <Skeleton shape="line" className="h-5 w-24" />
        <Skeleton className="h-16 w-full rounded-md" />
      </div>
      <div className="space-y-3">
        <Skeleton shape="line" className="h-5 w-32" />
        <Skeleton shape="line" className="h-3 w-16" />
        {[0, 1].map((i) => (
          <div key={i} className="rounded-md border border-hairline bg-surface">
            <div className="flex items-center gap-3 px-4 pb-3 pt-4">
              <Skeleton className="size-12 rounded-xs" />
              <div className="flex-1 space-y-2">
                <Skeleton shape="line" className="w-4/5" />
                <Skeleton shape="line" className="h-3 w-1/2" />
              </div>
              <Skeleton shape="line" className="h-4 w-12" />
            </div>
            <div className="flex items-center justify-between border-t border-hairline px-4 py-3">
              <Skeleton shape="line" className="h-6 w-24" />
              <Skeleton className="h-9 w-24 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonGroup>
  );
}
