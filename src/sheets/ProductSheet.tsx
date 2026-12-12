import { useRef, useState } from "react";
import { motion, useAnimate, useReducedMotion } from "motion/react";
import { Bell, BellRing, Clock, Flame, Heart, Info, Users } from "lucide-react";
import type { CartLine, Product, Selections } from "@/types";
import type { SheetComponentProps } from "./types";
import { getProduct } from "@/data/products";
import { cn } from "@/lib/cn";
import { formatClock } from "@/lib/format";
import { backInStockAt, defaultSelections, isProductAvailable, lineKeyFor, unitPriceFor, validateSelections } from "@/lib/options";
import { useAppStore } from "@/store";
import { useIsFavourite, useNow } from "@/store/hooks";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { ProductImage } from "@/components/ui/ProductImage";
import { Stepper } from "@/components/ui/Stepper";
import { Tag } from "@/components/ui/Chip";
import { VegMark } from "@/components/ui/VegMark";
import { AnimatedPrice } from "@/components/ui/NumberRoll";
import { PairingRail } from "@/features/menu/PairingRail";
import { useAddToOrder } from "@/features/menu/add-to-order";
import { useNotifyMe } from "@/features/menu/notify";
import { DIM_PHOTOS_IN_DARK } from "@/features/menu/section-id";

interface FormState {
  key: string;
  selections: Selections;
  qty: number;
  showErrors: boolean;
  /** Opened to edit a cart line (kept so the label doesn't flip while the sheet closes). */
  editing: boolean;
}

function specKey(spec: SheetComponentProps<"product">["spec"]) {
  return `${spec.productId}|${spec.lineKey ?? ""}|${spec.target ?? ""}`;
}

function initialForm(spec: SheetComponentProps<"product">["spec"], existing: CartLine | undefined): FormState {
  const product = getProduct(spec.productId);
  return {
    key: specKey(spec),
    selections: existing ? existing.selections : product ? defaultSelections(product) : {},
    qty: existing ? existing.quantity : 1,
    showErrors: false,
    editing: !!existing,
  };
}

/**
 * Customise sheet. Image hero + favourite, Fraunces title, meta, allergens,
 * option groups with requirement badges and validation (scroll + shake to the
 * first missing group), live price, "Goes well with", and a sticky
 * Stepper + "Add to order · ₹X" footer. Edits a cart line when `lineKey` is
 * given; adds to the group order when `target === "group"`.
 */
export function ProductSheet({ spec, open, onOpenChange, close }: SheetComponentProps<"product">) {
  const product = getProduct(spec.productId);
  const existing = useAppStore((s) => (spec.lineKey ? s.cartLines.find((l) => l.key === spec.lineKey) : undefined));
  const groupOpen = useAppStore((s) => s.group?.status === "open");
  const openSheet = useAppStore((s) => s.openSheet);
  const showToast = useAppStore((s) => s.showToast);
  const addGroupItem = useAppStore((s) => s.addGroupItem);
  const removeGroupItem = useAppStore((s) => s.removeGroupItem);
  const updateLineSelections = useAppStore((s) => s.updateLineSelections);
  const setLineQuantity = useAppStore((s) => s.setLineQuantity);
  const removeLine = useAppStore((s) => s.removeLine);
  const restoreLine = useAppStore((s) => s.restoreLine);
  const toggleFavourite = useAppStore((s) => s.toggleFavourite);
  const anchor = useAppStore((s) => s.sessionAnchor);
  const now = useNow(30_000);
  const fav = useIsFavourite(spec.productId);
  const addToOrder = useAddToOrder();
  const notify = useNotifyMe();
  const reduce = useReducedMotion();
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const groupRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Reset local state whenever a different product / line / target is opened
  // (the sheet stays mounted, so pairings can swap the product in place).
  const [form, setForm] = useState<FormState>(() => initialForm(spec, existing));
  if (form.key !== specKey(spec)) setForm(initialForm(spec, existing));

  if (!product) return null;

  const editing = form.editing;
  const toGroup = spec.target === "group" && groupOpen;
  const available = isProductAvailable(product, now, anchor);
  const backAt = backInStockAt(product, anchor);
  const errors = validateSelections(product, form.selections);
  const unit = unitPriceFor(product, form.selections);
  const total = unit * form.qty;
  const tag = product.tags[0];

  const scrollBodyToTop = () => {
    const body = scope.current?.closest<HTMLElement>(".overflow-y-auto");
    body?.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  const openOther = (p: Product) => {
    openSheet({ type: "product", productId: p.id, target: spec.target });
    scrollBodyToTop();
  };

  const revealError = (groupId: string) => {
    const el = groupRefs.current[groupId];
    const body = scope.current?.closest<HTMLElement>(".overflow-y-auto");
    if (!el || !body) return;
    const delta = el.getBoundingClientRect().top - body.getBoundingClientRect().top;
    body.scrollTo({ top: body.scrollTop + delta - 24, behavior: reduce ? "auto" : "smooth" });
    if (!reduce) animate(el, { x: [0, -10, 9, -6, 4, -2, 0] }, { duration: 0.5, delay: 0.15 });
    el.querySelector<HTMLElement>('[role="radio"], [role="checkbox"]')?.focus({ preventScroll: true });
  };

  const submit = () => {
    const firstError = product.optionGroups.find((g) => errors[g.id]);
    if (firstError) {
      setForm((f) => ({ ...f, showErrors: true }));
      revealError(firstError.id);
      return;
    }

    if (existing) {
      const prev = existing;
      const newKey = lineKeyFor(product.id, form.selections);
      const other = newKey !== prev.key ? useAppStore.getState().cartLines.find((l) => l.key === newKey) : undefined;
      updateLineSelections(prev.key, form.selections);
      setLineQuantity(newKey, (other?.quantity ?? 0) + form.qty);
      close();
      showToast({
        message: "Item updated",
        tone: "success",
        action: {
          label: "Undo",
          onAction: () => {
            removeLine(newKey);
            restoreLine(prev);
            if (other) restoreLine(other);
          },
        },
      });
      return;
    }

    if (toGroup) {
      addGroupItem(product.id, form.selections, form.qty);
      const added = useAppStore.getState().group?.items.at(-1);
      close();
      showToast({
        message: `Added to the group order`,
        tone: "success",
        action: added ? { label: "Undo", onAction: () => removeGroupItem(added.id) } : undefined,
      });
      return;
    }

    addToOrder(product, form.selections, form.qty);
    close();
  };

  const ctaLabel = editing ? "Update item" : toGroup ? "Add to group" : "Add to order";

  const footer = available ? (
    <div className="flex items-center gap-3">
      <Stepper
        value={form.qty}
        onChange={(n) => setForm((f) => ({ ...f, qty: n }))}
        min={1}
        label={product.name}
        showRemove={false}
      />
      <Button variant="accent" className="min-w-0 flex-1 px-5" amount={total} onClick={submit}>
        {ctaLabel}
      </Button>
    </div>
  ) : (
    <div className="flex items-center gap-3">
      <p className="min-w-0 flex-1 text-label text-fg-2">
        Sold out right now.
        {backAt && (
          <>
            {" "}
            Back at <span className="tnum text-fg">{formatClock(backAt)}</span>.
          </>
        )}
      </p>
      <Button
        variant={notify.isNotifying(product.id) ? "tonal" : "primary"}
        size="md"
        leadingIcon={notify.isNotifying(product.id) ? BellRing : Bell}
        aria-pressed={notify.isNotifying(product.id)}
        onClick={() => notify.toggle(product)}
      >
        {notify.isNotifying(product.id) ? "Notifying you" : "Notify me"}
      </Button>
    </div>
  );

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={product.name}
      description={product.description}
      footer={footer}
      hero={
        <div className={cn("px-5 pt-1", DIM_PHOTOS_IN_DARK)}>
          <div className="relative flex aspect-[4/3] items-center overflow-hidden rounded-lg bg-surface-muted">
            <ProductImage item={product} radius="lg" eager dimmed={!available} className="shrink-0" />
            <div className="absolute left-3 top-3 flex gap-1.5">
              {!available ? (
                <Tag>{backAt ? `Back at ${formatClock(backAt)}` : "Sold out"}</Tag>
              ) : (
                tag && <Tag tone={tag === "Bestseller" ? "accent" : "neutral"}>{tag === "Quick" ? `${product.prepMinutes} min` : tag}</Tag>
              )}
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.85 }}
              onClick={() => toggleFavourite(product.id)}
              aria-pressed={fav}
              aria-label={fav ? `Remove ${product.name} from favourites` : `Save ${product.name} to favourites`}
              className={cn("absolute right-3 top-3 flex size-11 items-center justify-center rounded-full glass", fav ? "text-danger" : "text-fg")}
            >
              <motion.span key={fav ? "on" : "off"} initial={reduce ? false : { scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}>
                <Heart size={22} strokeWidth={1.75} fill={fav ? "currentColor" : "none"} aria-hidden />
              </motion.span>
            </motion.button>
          </div>
        </div>
      }
    >
      <div ref={scope} className={DIM_PHOTOS_IN_DARK}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <AnimatedPrice amount={unit} className="price text-title-3 text-fg" />
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-fg-2">
            <span className="inline-flex items-center gap-1">
              <Clock size={16} strokeWidth={1.75} aria-hidden />
              {product.prepMinutes} min
            </span>
            <span className="inline-flex items-center gap-1.5">
              <VegMark veg={product.veg} />
              {product.veg ? "Veg" : "Non-veg"}
            </span>
            {product.kcal > 0 && (
              <span className="inline-flex items-center gap-1">
                <Flame size={16} strokeWidth={1.75} aria-hidden />
                {product.kcal} kcal
              </span>
            )}
            {product.serves && (
              <span className="inline-flex items-center gap-1">
                <Users size={16} strokeWidth={1.75} aria-hidden />
                Serves {product.serves}
              </span>
            )}
          </p>
        </div>
        {product.allergens?.length ? (
          <p className="mt-3 flex items-start gap-2 rounded-sm bg-surface-muted px-3 py-2.5 text-caption text-fg-2">
            <Info size={16} strokeWidth={1.75} aria-hidden className="mt-px shrink-0" />
            <span>
              Contains <span className="font-semibold text-fg">{product.allergens.join(", ").toLowerCase()}</span>. Ask at the counter if you have an allergy.
            </span>
          </p>
        ) : null}

        {toGroup && (
          <p className="mt-3 flex items-center gap-2 rounded-sm bg-accent-soft px-3 py-2.5 text-caption text-fg">
            <Users size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-mark" />
            Adding to your group order. Everyone pays in one go.
          </p>
        )}

        {product.optionGroups.length > 0 && (
          <div className="mt-2 divide-y divide-hairline">
            {product.optionGroups.map((g) => (
              <div
                key={g.id}
                ref={(el) => {
                  groupRefs.current[g.id] = el;
                }}
              >
                <OptionGroup
                  group={g}
                  value={form.selections[g.id] ?? []}
                  onChange={(next) => setForm((f) => ({ ...f, selections: { ...f.selections, [g.id]: next } }))}
                  basePrice={g.display === "tiles" ? product.basePrice : undefined}
                  error={form.showErrors ? errors[g.id] : undefined}
                />
              </div>
            ))}
          </div>
        )}

        {!editing && (
          <div className={cn(product.optionGroups.length ? "mt-2" : "mt-6")}>
            <PairingRail product={product} onOpen={openOther} quickAdd={!toGroup} />
          </div>
        )}
      </div>
    </Sheet>
  );
}
