/* Offers & rewards logic for checkout: one offer (voucher or promo code) per order, points stack on top. */
import type { CartLine, RewardDef, Voucher } from "@/types";
import { PROMOS, type PromoDef } from "@/data/session";
import { REWARDS } from "@/data/rewards";
import { checkPromo, checkVoucher, getUsableVouchers } from "@/store/selectors";
import { useAppStore } from "@/store";

export type OfferRef = { kind: "voucher"; id: string } | { kind: "promo"; code: string };

export interface OfferOption {
  ref: OfferRef;
  title: string;
  terms: string;
  /** Code chip text. */
  code: string;
  ok: boolean;
  discount: number;
  reason?: string;
}

const subtotalOf = (lines: CartLine[]) => lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);

export function voucherOptions(vouchers: Voucher[], lines: CartLine[], now: number): OfferOption[] {
  return getUsableVouchers(vouchers, now)
    .filter((v) => v.benefit.kind !== "perk")
    .map((v) => {
      const c = checkVoucher(v, lines, now);
      return {
        ref: { kind: "voucher", id: v.id },
        title: v.title,
        terms: termsForBenefit(v.benefit),
        code: v.code,
        ok: c.ok,
        discount: c.discount,
        reason: c.reason,
      };
    });
}

export function promoOptions(lines: CartLine[], promos: PromoDef[] = PROMOS.filter((p) => p.listed)): OfferOption[] {
  const subtotal = subtotalOf(lines);
  return promos.map((p) => {
    const c = checkPromo(p.code, subtotal);
    return { ref: { kind: "promo", code: p.code }, title: p.title, terms: p.terms, code: p.code, ok: c.ok, discount: c.discount, reason: c.reason };
  });
}

/** The single best applicable offer (largest discount), or null. */
export function bestOffer(vouchers: Voucher[], lines: CartLine[], now: number): OfferOption | null {
  const all = [...voucherOptions(vouchers, lines, now), ...promoOptions(lines)].filter((o) => o.ok && o.discount > 0);
  return all.reduce<OfferOption | null>((best, o) => (!best || o.discount > best.discount ? o : best), null);
}

function termsForBenefit(b: Voucher["benefit"]): string {
  if (b.kind === "free-item") return "Free with this order";
  if (b.kind === "perk") return "Use at the box office";
  const parts: string[] = [];
  if (b.category) parts.push(`On ${b.category}`);
  if (b.minSpend) parts.push(`above ₹${b.minSpend}`);
  return parts.length ? parts.join(" ") : "On any order";
}

/** Rewards that would discount this cart (perks excluded), with affordability. */
export interface RewardOption {
  reward: RewardDef;
  affordable: boolean;
  /** Would apply to the current cart. */
  applies: boolean;
  discount: number;
  reason?: string;
}

export function rewardOptions(points: number, lines: CartLine[], now: number): RewardOption[] {
  return REWARDS.filter((r) => r.benefit.kind !== "perk").map((reward) => {
    const probe: Voucher = { id: "probe", rewardId: reward.id, title: reward.name, code: "", benefit: reward.benefit, createdAt: now, expiresAt: now + 1 };
    const c = checkVoucher(probe, lines, now);
    return { reward, affordable: points >= reward.points, applies: c.ok, discount: c.discount, reason: c.reason };
  });
}

/* ---------- Apply helpers (enforce one offer per order) ---------- */

/** The offer the app picked for the user ("Best offer applied"), until they change it. */
let autoApplied: OfferRef | null = null;
let autoPicked = false;

function apply(ref: OfferRef): { ok: boolean; message: string } {
  const s = useAppStore.getState();
  if (ref.kind === "voucher") {
    const r = s.applyVoucher(ref.id);
    if (r.ok) s.removePromo();
    return r;
  }
  const r = s.applyPromo(ref.code);
  if (r.ok) s.applyVoucher(null);
  return r;
}

/** User-initiated apply. */
export function applyOffer(ref: OfferRef): { ok: boolean; message: string } {
  const r = apply(ref);
  if (r.ok) autoApplied = null;
  return r;
}

export function removeOffer(): void {
  const s = useAppStore.getState();
  s.applyVoucher(null);
  s.removePromo();
  autoApplied = null;
}

// A new cart (after an order or after emptying it) gets its own best-offer pick.
useAppStore.subscribe((state, prev) => {
  if (prev.cartLines.length > 0 && state.cartLines.length === 0) {
    autoPicked = false;
    autoApplied = null;
  }
});

/** Call when the Offers sheet is opened from checkout: the first time per cart, apply the best offer if none is applied. */
export function autoPickBestOffer(now: number): void {
  if (autoPicked) return;
  autoPicked = true;
  const s = useAppStore.getState();
  if (s.appliedVoucherId || s.promoCode || s.cartLines.length === 0) return;
  const best = bestOffer(s.vouchers, s.cartLines, now);
  if (best && apply(best.ref).ok) autoApplied = best.ref;
}

/** Whether the currently applied offer is the one the app picked. */
export function isAutoApplied(voucherId: string | null, promoCode: string | null): boolean {
  if (!autoApplied) return false;
  return autoApplied.kind === "voucher" ? autoApplied.id === voucherId : autoApplied.code === promoCode;
}
