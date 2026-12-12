import { motion, useMotionValue, useTransform, type PanInfo } from "motion/react";
import { Trash2 } from "lucide-react";
import type { CartLine } from "@/types";
import { getProduct } from "@/data/products";
import { describeSelections } from "@/lib/options";
import { formatINR } from "@/lib/format";
import { standard } from "@/lib/motion";
import { Button } from "@/components/ui/Button";
import { ProductImage } from "@/components/ui/ProductImage";
import { Stepper } from "@/components/ui/Stepper";
import { VegMark } from "@/components/ui/VegMark";

const REMOVE_AT = -96;

export interface CartLineItemProps {
  line: CartLine;
  onQuantity: (n: number) => void;
  onRemove: () => void;
  onEdit?: () => void;
}

/** One cart line: thumb, name, options, Edit, price, stepper. Swipe left to remove. */
export function CartLineItem({ line, onQuantity, onRemove, onEdit }: CartLineItemProps) {
  const product = getProduct(line.productId);
  const x = useMotionValue(0);
  const revealOpacity = useTransform(x, [-12, -64], [0, 1]);
  const iconScale = useTransform(x, [-40, REMOVE_AT], [0.7, 1]);
  if (!product) return null;
  const summary = describeSelections(product, line.selections);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < REMOVE_AT || info.velocity.x < -600) onRemove();
  };

  return (
    <motion.li
      layout
      initial={false}
      exit={{ opacity: 0, height: 0, transition: standard }}
      transition={standard}
      className="relative overflow-hidden"
    >
      {/* Swipe reveal */}
      <motion.div
        aria-hidden
        style={{ opacity: revealOpacity }}
        className="absolute inset-0 flex items-center justify-end bg-danger-500 pr-6 text-white"
      >
        <motion.span style={{ scale: iconScale }} className="flex flex-col items-center gap-1 text-caption">
          <Trash2 size={20} strokeWidth={1.75} />
          Remove
        </motion.span>
      </motion.div>

      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.7, right: 0 }}
        dragSnapToOrigin
        style={{ x }}
        onDragEnd={onDragEnd}
        className="relative flex gap-3 bg-surface p-4"
      >
        <ProductImage item={product} radius="xs" size={64} />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-start gap-1.5 text-card-title text-fg">
                <VegMark veg={product.veg} size="sm" className="mt-1 shrink-0" />
                <span className="line-clamp-2">{product.name}</span>
              </p>
              {summary && <p className="mt-0.5 text-caption text-fg-2">{summary}</p>}
            </div>
            <p className="price shrink-0 text-body text-fg">{formatINR(line.unitPrice * line.quantity)}</p>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            {onEdit ? (
              <Button
                variant="tonal"
                size="sm"
                onClick={onEdit}
                aria-label={`Edit ${product.name}`}
                className="px-3.5 before:absolute before:-inset-1 before:content-['']"
              >
                Edit
              </Button>
            ) : (
              <span className="text-caption text-fg-2 tnum">{line.quantity > 1 ? `${formatINR(line.unitPrice)} each` : ""}</span>
            )}
            <Stepper value={line.quantity} onChange={onQuantity} label={product.name} size="sm" />
          </div>
        </div>
      </motion.div>
    </motion.li>
  );
}
