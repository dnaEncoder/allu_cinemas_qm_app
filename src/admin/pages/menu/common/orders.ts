/* Order-level iteration for Manage views the registry does not cover (option uptake, bought-with,
   basket histograms, ingredient usage). It applies the same slice rules as metrics/aggregate.ts:
   global screen / movie / channel filters, today revealed up to now, cancelled orders skipped, and
   today's orders read through the live overlay (prices, promo codes, substitutions). */
import type { Dataset, OrderFact } from "../../../data/types";
import type { MetricCtx } from "../../../metrics/context";
import type { Filters } from "../../../metrics/types";

export interface OrderView {
  o: OrderFact;
  idx: number;
  net: number;
  gross: number;
  promoDisc: number;
  promo: string | null;
  /** Lines as sold (live-substituted today). qty 0 = dropped. */
  lines: { productIdx: number; qty: number; mask: number; price: number }[];
}

export function forEachOrder(ctx: MetricCtx, f: Filters, fn: (v: OrderView) => void, opts?: { lines?: boolean }): void {
  const ds: Dataset = ctx.ds;
  const live = ctx.live;
  const screens = f.screens.length ? new Set(f.screens) : null;
  const movies = f.movies.length ? new Set(f.movies.map((m) => m ?? "earlier")) : null;
  const channels = f.channels.length ? new Set(f.channels) : null;
  const wantLines = opts?.lines ?? true;
  for (let d = Math.max(0, f.from); d <= Math.min(ds.today, f.to); d++) {
    const cutMs = d === ds.today ? ctx.now : Infinity;
    for (let oi = ds.index.ordersByDayStart[d]; oi < ds.index.ordersByDayStart[d + 1]; oi++) {
      const o = ds.orders[oi];
      if (o.placedAt > cutMs) break;
      if (o.cancelledAt != null && o.cancelledAt <= cutMs) continue;
      const sh = ds.shows[o.showIdx];
      if (screens && !screens.has(sh.screen)) continue;
      if (movies && !movies.has(sh.movieId ?? "earlier")) continue;
      if (channels && !channels.has(o.channel)) continue;
      const isLive = live != null && d === ds.today;
      const li = isLive ? oi - live!.orderFrom : -1;
      const lines: OrderView["lines"] = [];
      if (wantLines)
        for (let k = 0; k < o.lineCount; k++) {
          const lidx = o.lineStart + k;
          const l = ds.lines[lidx];
          if (isLive) {
            const j = lidx - live!.lineFrom;
            lines.push({ productIdx: live!.lineProduct[j], qty: live!.lineQty[j], mask: live!.lineMask[j], price: live!.linePrice[j] });
          } else lines.push({ productIdx: l.productIdx, qty: l.quantity, mask: l.optionMask, price: l.unitPricePaid });
        }
      fn({
        o,
        idx: oi,
        net: isLive ? live!.net[li] : o.net,
        gross: isLive ? live!.gross[li] : o.gross,
        promoDisc: isLive ? live!.promoDisc[li] : o.promoDiscount,
        promo: isLive ? live!.promo[li] : o.promoCode,
        lines,
      });
    }
  }
}
