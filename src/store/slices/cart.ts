import type { CartLine } from "@/types";
import type { CartSlice, SliceCreator } from "../types";
import { getProduct } from "@/data/products";
import { POINTS_STEP } from "@/data/rewards";
import { defaultSelections, lineKeyFor, unitPriceFor } from "@/lib/options";
import { checkPromo, checkVoucher, computeCartTotals } from "../selectors";
import { appNow } from "../clock";

export const cartInitial = () => ({
  cartLines: [] as CartLine[],
  fulfilment: "pickup" as const,
  schedule: "asap" as const,
  appliedVoucherId: null,
  promoCode: null,
  pointsToRedeem: 0,
  paymentMethod: "upi" as const,
});

/** Merge a line into a list (same key → add quantities). */
function mergeLine(lines: CartLine[], line: CartLine): CartLine[] {
  const existing = lines.find((l) => l.key === line.key);
  if (!existing) return [...lines, line];
  return lines.map((l) => (l.key === line.key ? { ...l, quantity: l.quantity + line.quantity } : l));
}

export const createCartSlice: SliceCreator<CartSlice> = (set, get) => ({
  ...cartInitial(),

  addToCart: (productId, selections, quantity = 1) => {
    const product = getProduct(productId);
    if (!product || quantity <= 0) return null;
    const sel = selections ?? defaultSelections(product);
    const line: CartLine = {
      key: lineKeyFor(productId, sel),
      productId,
      selections: sel,
      quantity,
      unitPrice: unitPriceFor(product, sel),
    };
    set((s) => ({ cartLines: mergeLine(s.cartLines, line), cartBump: s.cartBump + 1 }));
    return get().cartLines.find((l) => l.key === line.key) ?? line;
  },

  setLineQuantity: (key, quantity) =>
    set((s) => ({
      cartLines:
        quantity <= 0
          ? s.cartLines.filter((l) => l.key !== key)
          : s.cartLines.map((l) => (l.key === key ? { ...l, quantity: Math.min(quantity, 20) } : l)),
    })),

  incrementLine: (key) => {
    const line = get().cartLines.find((l) => l.key === key);
    if (line) {
      get().setLineQuantity(key, line.quantity + 1);
      set((s) => ({ cartBump: s.cartBump + 1 }));
    }
  },

  decrementLine: (key) => {
    const line = get().cartLines.find((l) => l.key === key);
    if (line) get().setLineQuantity(key, line.quantity - 1);
  },

  removeLine: (key) => {
    const line = get().cartLines.find((l) => l.key === key);
    if (line) set((s) => ({ cartLines: s.cartLines.filter((l) => l.key !== key) }));
    return line;
  },

  restoreLine: (line) => set((s) => ({ cartLines: mergeLine(s.cartLines, line) })),

  updateLineSelections: (key, selections) => {
    const line = get().cartLines.find((l) => l.key === key);
    const product = line ? getProduct(line.productId) : undefined;
    if (!line || !product) return;
    const updated: CartLine = {
      ...line,
      selections,
      key: lineKeyFor(line.productId, selections),
      unitPrice: unitPriceFor(product, selections),
    };
    set((s) => ({ cartLines: mergeLine(s.cartLines.filter((l) => l.key !== key), updated) }));
  },

  clearCart: () => set({ cartLines: [], appliedVoucherId: null, promoCode: null, pointsToRedeem: 0 }),

  setFulfilment: (fulfilment) => set({ fulfilment }),

  setSchedule: (schedule) => set({ schedule }),

  applyVoucher: (voucherId) => {
    if (voucherId == null) {
      set({ appliedVoucherId: null });
      return { ok: true, message: "Voucher removed" };
    }
    const state = get();
    const voucher = state.vouchers.find((v) => v.id === voucherId);
    if (!voucher) return { ok: false, message: "Voucher not found" };
    const check = checkVoucher(voucher, state.cartLines, appNow(state));
    if (!check.ok) return { ok: false, message: check.reason ?? "Voucher can't be used" };
    set({ appliedVoucherId: voucherId });
    return { ok: true, message: `${voucher.title} applied · you save ₹${check.discount}` };
  },

  applyPromo: (code) => {
    const subtotal = get().cartLines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
    const check = checkPromo(code, subtotal);
    if (!check.ok || !check.code) return { ok: false, message: check.reason ?? "That code can't be used" };
    set({ promoCode: check.code });
    const totals = computeCartTotals(get(), appNow(get()));
    return { ok: true, message: `${check.code} applied · you save ₹${totals.promoDiscount}` };
  },

  removePromo: () => set({ promoCode: null }),

  setPointsToRedeem: (points) => {
    const balance = get().points;
    const stepped = Math.max(0, Math.floor(points / POINTS_STEP) * POINTS_STEP);
    set({ pointsToRedeem: Math.min(stepped, Math.floor(balance / POINTS_STEP) * POINTS_STEP) });
  },

  setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
});
