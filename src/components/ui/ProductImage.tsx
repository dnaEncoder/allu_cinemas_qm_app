import { useState } from "react";
import {
  Citrus,
  Coffee,
  Cookie,
  Croissant,
  CupSoda,
  Drumstick,
  GlassWater,
  IceCreamCone,
  Popcorn,
  Sandwich,
  Users,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import type { ProductIconKey } from "@/types";
import { cn } from "@/lib/cn";

const ICONS: Record<ProductIconKey, LucideIcon> = {
  popcorn: Popcorn,
  cup: CupSoda,
  coffee: Coffee,
  water: GlassWater,
  citrus: Citrus,
  cookie: Cookie,
  "ice-cream": IceCreamCone,
  sandwich: Sandwich,
  drumstick: Drumstick,
  croissant: Croissant,
  fries: UtensilsCrossed,
  group: Users,
};

export interface ProductImageProps {
  /** Anything with a name, optional image, alt and fallback icon (Product or OrderLine). */
  item: { name: string; image?: string; imageAlt?: string; icon: ProductIconKey };
  /** Radius: xs 8 (thumbnails, inside cards) · sm 12 · md 16 · lg 24 */
  radius?: "xs" | "sm" | "md" | "lg";
  /** Sold out: image at 40%. */
  dimmed?: boolean;
  /** Load immediately (above-the-fold hero). Default lazy. */
  eager?: boolean;
  /** Fixed square size in px (thumbnails in rows). Omit to fill the parent's width. */
  size?: number;
  className?: string;
}

const RADIUS = { xs: "rounded-xs", sm: "rounded-sm", md: "rounded-md", lg: "rounded-lg" };

/**
 * 1:1 image well. Photos are 800×800 studio shots on a cream backdrop, so they
 * fill the well (rounded tile, no seam) in both themes. No photo → designed
 * fallback: warm gold-tinted well with a lucide icon (never a navy slab).
 */
export function ProductImage({ item, radius = "sm", dimmed, eager, size, className }: ProductImageProps) {
  const [failed, setFailed] = useState(false);
  const Icon = ICONS[item.icon] ?? Popcorn;
  const showPhoto = !!item.image && !failed;
  return (
    <div
      className={cn("relative aspect-square overflow-hidden bg-surface-muted", size == null ? "w-full" : "shrink-0", RADIUS[radius], className)}
      style={size == null ? undefined : { width: size, height: size }}
    >
      {showPhoto ? (
        <img
          src={item.image}
          alt={item.imageAlt ?? item.name}
          width={800}
          height={800}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
          className={cn("absolute inset-0 size-full object-cover transition-opacity duration-(--dur-standard)", dimmed && "opacity-40")}
        />
      ) : (
        <div
          role="img"
          aria-label={item.name}
          className={cn("absolute inset-0 flex items-center justify-center image-well-fallback", dimmed && "opacity-40")}
        >
          <Icon aria-hidden strokeWidth={1.25} className="size-[38%] text-mark" />
        </div>
      )}
    </div>
  );
}
