import type { Product } from "@/types";
import type { CatalogItem } from "../../../data/types";

/** The product as the guest app sees it, from the admin catalog (current price, deltas, availability, photo). */
export function guestProductOf(it: CatalogItem): Product {
  const p = it.product;
  return {
    ...p,
    basePrice: it.price,
    available: it.available && !it.archived,
    soldOutUntil: it.available ? undefined : p.soldOutUntil,
    image: it.photoUrl ?? p.image,
    imageAlt: p.imageAlt ?? p.name,
    prepMinutes: it.prepMinutes,
    optionGroups: p.optionGroups.map((g) => ({ ...g, options: g.options.map((o) => ({ ...o, priceDelta: it.optionDeltas[`${g.id}:${o.id}`] ?? o.priceDelta })) })),
  };
}
