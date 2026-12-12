/* "Notify me" for sold-out items: remembers the request, writes an inbox entry, and
   announces the item once it is back (checked app-wide by the shell's OrderWatcher). */
import { useCallback, useEffect } from "react";
import type { Product } from "@/types";
import { getProduct } from "@/data/products";
import { THEATRE } from "@/data/session";
import { formatClock } from "@/lib/format";
import { backInStockAt, isProductAvailable } from "@/lib/options";
import { getNow, useAppStore } from "@/store";
import { useNow } from "@/store/hooks";
import { createLocalList } from "./local-list";

interface NotifyRequest {
  productId: string;
  at: number;
}

const requests = createLocalList<NotifyRequest>("cineflow:notify-me", 20);

export function useNotifyMe() {
  const list = requests.useList();
  const anchor = useAppStore((s) => s.sessionAnchor);
  const pushNotification = useAppStore((s) => s.pushNotification);
  const showToast = useAppStore((s) => s.showToast);

  const isNotifying = useCallback((id: string) => list.some((r) => r.productId === id), [list]);

  const toggle = useCallback(
    (product: Product) => {
      const current = requests.read();
      if (current.some((r) => r.productId === product.id)) {
        requests.write(current.filter((r) => r.productId !== product.id));
        showToast({ message: `Alert for ${product.name} turned off` });
        return;
      }
      const backAt = backInStockAt(product, anchor);
      const when = backAt ? `around ${formatClock(backAt)}` : "as soon as it's back";
      requests.write([{ productId: product.id, at: getNow() }, ...current]);
      pushNotification({
        kind: "system",
        title: `We'll tell you when ${product.name} is back`,
        body: `It's expected back ${when}. We'll ping you here the moment the kitchen has it.`,
        href: "/menu",
      });
      showToast({
        message: `We'll notify you ${when}`,
        tone: "success",
        action: {
          label: "Undo",
          onAction: () => requests.write(requests.read().filter((r) => r.productId !== product.id)),
        },
      });
    },
    [anchor, pushNotification, showToast],
  );

  return { isNotifying, toggle };
}

/** Fires a "back in stock" notification + toast for requested items that are available again.
 * Mounted once, globally, by the shell's OrderWatcher. */
export function useBackInStockWatcher() {
  const list = requests.useList();
  const now = useNow(15_000);
  const anchor = useAppStore((s) => s.sessionAnchor);
  const pushNotification = useAppStore((s) => s.pushNotification);
  const showToast = useAppStore((s) => s.showToast);

  useEffect(() => {
    const back = list.filter((r) => {
      const p = getProduct(r.productId);
      return p && isProductAvailable(p, now, anchor);
    });
    if (!back.length) return;
    requests.write(requests.read().filter((r) => !back.some((b) => b.productId === r.productId)));
    for (const r of back) {
      const p = getProduct(r.productId);
      if (!p) continue;
      pushNotification({
        kind: "offer",
        title: `${p.name} is back`,
        body: `Fresh at Counter ${THEATRE.counter}. Add it before the interval rush.`,
        href: "/menu",
      });
      showToast({ message: `${p.name} is back on the menu`, tone: "success" });
    }
  }, [list, now, anchor, pushNotification, showToast]);
}
