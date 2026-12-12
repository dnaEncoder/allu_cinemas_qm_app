import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence } from "motion/react";
import { ShoppingBag } from "lucide-react";
import type { CartLine, CartTotals } from "@/types";
import { getProduct } from "@/data/products";
import { formatINR } from "@/lib/format";
import { useAppStore } from "@/store";
import { useCartTotals, useSessionTimeline } from "@/store/hooks";
import { Screen } from "@/components/ui/Screen";
import { NavBar } from "@/components/ui/NavBar";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { CartLineItem } from "@/features/checkout/CartLineItem";
import { FulfilmentCard } from "@/features/checkout/FulfilmentCard";
import { GroupRow } from "@/features/checkout/GroupRow";
import { BillDetails } from "@/features/checkout/BillDetails";
import { ComboPrompt, OffersRow, UpsellRail } from "@/features/checkout/CartExtras";
import { COMBO_PRODUCT_ID, comboLineKey, findComboSwap } from "@/features/checkout/combo";

/** While the payment sheet is finishing, keep showing the cart it was paying for (placeOrder empties it). */
function useCartSnapshot(lines: CartLine[], totals: CartTotals) {
  const paying = useAppStore((s) => s.sheet?.type === "payment");
  // During the exit transition after paying, this screen is still on screen but the route has moved on.
  const leaving = useLocation().pathname !== "/cart";
  const [snap, setSnap] = useState({ lines, totals });
  const live = lines.length > 0 || !(paying || leaving);
  if (live && (snap.lines !== lines || snap.totals !== totals)) setSnap({ lines, totals });
  return live ? { lines, totals } : snap;
}

export function CartScreen() {
  const navigate = useNavigate();
  const storeLines = useAppStore((s) => s.cartLines);
  const storeTotals = useCartTotals();
  const { lines, totals } = useCartSnapshot(storeLines, storeTotals);
  const setQty = useAppStore((s) => s.setLineQuantity);
  const removeLine = useAppStore((s) => s.removeLine);
  const restoreLine = useAppStore((s) => s.restoreLine);
  const addToCart = useAppStore((s) => s.addToCart);
  const showToast = useAppStore((s) => s.showToast);
  const openSheet = useAppStore((s) => s.openSheet);
  const fulfilment = useAppStore((s) => s.fulfilment);
  const vouchers = useAppStore((s) => s.vouchers);
  const voucherId = useAppStore((s) => s.appliedVoucherId);
  const promoCode = useAppStore((s) => s.promoCode);
  const timeline = useSessionTimeline();
  const [dismissedCombo, setDismissedCombo] = useState<string | null>(null);

  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate("/menu");
  };

  const remove = (key: string) => {
    const line = removeLine(key);
    if (!line) return;
    const name = getProduct(line.productId)?.name ?? "Item";
    showToast({ message: `${name} removed`, action: { label: "Undo", onAction: () => restoreLine(line) } });
  };

  const swap = findComboSwap(lines);
  const visibleSwap = swap && swap.id !== dismissedCombo ? swap : null;
  const doSwap = () => {
    if (!swap) return;
    const { popcorn, drink, pairs, selections, saving } = swap;
    setQty(popcorn.key, popcorn.quantity - pairs);
    setQty(drink.key, drink.quantity - pairs);
    addToCart(COMBO_PRODUCT_ID, selections, pairs);
    const key = comboLineKey(swap);
    showToast({
      message: `Swapped for a combo · saving ${formatINR(saving)}`,
      tone: "success",
      action: {
        label: "Undo",
        onAction: () => {
          const s = useAppStore.getState();
          const combo = s.cartLines.find((l) => l.key === key);
          if (combo) s.setLineQuantity(key, combo.quantity - pairs);
          s.restoreLine({ ...popcorn, quantity: pairs });
          s.restoreLine({ ...drink, quantity: pairs });
        },
      },
    });
  };

  if (lines.length === 0) {
    const mins = timeline?.msToInterval != null ? Math.ceil(timeline.msToInterval / 60_000) : null;
    return (
      <Screen>
        <NavBar title="Your order" close="/menu" onBack={goBack} />
        <EmptyState
          icon={ShoppingBag}
          title="Your order is empty"
          body={
            mins != null && mins > 0
              ? `The interval starts in ${mins} min. Order now and skip the queue at the counter.`
              : "Popcorn, nachos, cold coffee. Pick something and we'll have it ready for you."
          }
          action={{ label: "Browse menu", to: "/menu" }}
          className="pt-20"
        />
      </Screen>
    );
  }

  const voucher = vouchers.find((v) => v.id === voucherId);

  return (
    <Screen
      background="grouped"
      footer={
        <Button variant="accent" amount={totals.total} onClick={() => openSheet({ type: "payment" })}>
          Pay
        </Button>
      }
    >
      <NavBar title="Your order" close="/menu" onBack={goBack} />
      <div className="space-y-8 pt-2">
        <div className="space-y-3 px-5">
          <FulfilmentCard prepMinutes={totals.prepMinutes} />
          <GroupRow total={totals.total} />
        </div>

        <section aria-labelledby="items-heading" className="px-5">
          <SectionHeader id="items-heading" title="Items" subtitle={`${totals.itemCount} ${totals.itemCount === 1 ? "item" : "items"} · swipe left to remove`} to="/menu" actionLabel="Add more" />
          <div className="space-y-3">
            <ul className="divide-y divide-hairline overflow-hidden rounded-md border border-hairline bg-surface">
              <AnimatePresence initial={false}>
                {lines.map((l) => {
                  const product = getProduct(l.productId);
                  return (
                    <CartLineItem
                      key={l.key}
                      line={l}
                      onQuantity={(n) => (n <= 0 ? remove(l.key) : setQty(l.key, n))}
                      onRemove={() => remove(l.key)}
                      onEdit={
                        product && product.optionGroups.length > 0
                          ? () => openSheet({ type: "product", productId: l.productId, lineKey: l.key })
                          : undefined
                      }
                    />
                  );
                })}
              </AnimatePresence>
            </ul>
            <ComboPrompt swap={visibleSwap} onSwap={doSwap} onDismiss={() => swap && setDismissedCombo(swap.id)} />
          </div>
        </section>

        <UpsellRail lines={lines} />

        <div className="px-5">
          <OffersRow totals={totals} />
        </div>

        <div className="px-5">
          <BillDetails totals={totals} seatDelivery={fulfilment === "seat"} voucherTitle={voucher?.title} promoCode={promoCode} />
        </div>
      </div>
    </Screen>
  );
}
