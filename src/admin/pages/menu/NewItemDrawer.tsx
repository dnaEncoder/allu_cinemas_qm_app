/* New item flow (640px drawer, mn.new=1): Details → Options → Recipe → Review → createProduct.
   The item goes live in the guest app with zero history and a "New" badge, and appears in Menu,
   Recipes and every report item picker. */
import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, ChevronLeft, ChevronRight, CircleAlert } from "lucide-react";
import type { Product, ProductCategory, ProductTag } from "@/types";
import { cn } from "@/lib/cn";
import { CATEGORY_IDS, CATEGORY_LABEL } from "../../data/entities";
import * as F from "../../metrics/format";
import { useAdminData } from "../../metrics/hooks";
import { usePageParam } from "../../state/filters";
import { useAdminStore } from "../../state/store";
import { ConfirmDialog, Drawer, NumberField, Select } from "../../ui";
import { Btn, SILENT, Segmented, TextArea, TextInput, ToggleChip, focusFirstInvalid, store, withUndo } from "./common";
import { GuestPreview } from "./GuestPreview";
import { DEFAULT_PREP, ICON_BY_CATEGORY, toOptionGroups, validateGroups, type DraftGroup } from "./model";
import { OptionGroupsEditor } from "./OptionGroupsEditor";
import { PhotoField } from "./PhotoField";
import { RecipeBuilder } from "./RecipeBuilder";
import { emptyRecipe, recipeCost, toRecipe, validateRecipe, type RecipeDraft } from "./recipeDraft";

const STEPS = ["Details", "Options", "Recipe", "Review"] as const;
const TAGS: ProductTag[] = ["Bestseller", "New", "Quick"];

interface Details {
  name: string;
  category: ProductCategory | null;
  price: number | null;
  veg: boolean;
  description: string;
  caption: string;
  tags: ProductTag[];
  prep: number | null;
  prepTouched: boolean;
  photo: string | undefined;
}
const emptyDetails = (): Details => ({ name: "", category: null, price: null, veg: true, description: "", caption: "", tags: ["New"], prep: null, prepTouched: false, photo: undefined });

export function NewItemDrawer() {
  const [isOpen] = usePageParam("mn.new", "");
  const [, setSp] = useSearchParams();
  const { ctx } = useAdminData();
  const catalog = useAdminStore((s) => s.catalog);
  const ingredients = useAdminStore((s) => s.ingredients);
  const [step, setStep] = useState(0);
  const [det, setDet] = useState<Details>(emptyDetails);
  const [groups, setGroups] = useState<DraftGroup[]>([]);
  const [recipe, setRecipe] = useState<RecipeDraft>(emptyRecipe);
  const [tried, setTried] = useState<boolean[]>([false, false, false]);
  const [confirmClose, setConfirmClose] = useState(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const nameRef = useRef<HTMLDivElement | null>(null);
  const catRef = useRef<HTMLDivElement | null>(null);
  // The drawer focuses this on open: the Name input inside the wrapper.
  const nameInput = useMemo(() => ({ get current() { return nameRef.current?.querySelector("input") ?? null; } }) as React.RefObject<HTMLElement | null>, []);

  const reset = () => {
    setStep(0);
    setDet(emptyDetails());
    setGroups([]);
    setRecipe(emptyRecipe());
    setTried([false, false, false]);
  };
  const dirty = det.name !== "" || det.category != null || det.price != null || det.description !== "" || det.caption !== "" || det.photo != null || groups.length > 0 || recipe.mode !== "later";
  const closeNow = (patch: Record<string, string | null> = {}) => {
    setSp(
      (prev) => {
        const out = new URLSearchParams(prev);
        out.delete("mn.new");
        for (const [k, v] of Object.entries(patch)) {
          if (v == null) out.delete(k);
          else out.set(k, v);
        }
        return out;
      },
      { replace: true },
    );
    reset();
  };
  const requestClose = () => (dirty ? setConfirmClose(true) : closeNow());

  /* ---------- validation ---------- */
  const names = useMemo(() => new Set(catalog.map((c) => c.product.name.trim().toLowerCase())), [catalog]);
  const detErr = {
    name: det.name.trim().length < 2 ? "At least 2 characters" : names.has(det.name.trim().toLowerCase()) ? "An item with this name exists" : null,
    category: det.category == null ? "Choose a category" : null,
    price: det.price == null ? "Enter a price" : det.price < 1 ? "At least ₹1" : det.price > 9999 ? "Up to ₹9,999" : !Number.isInteger(det.price) ? "Whole rupees" : null,
    description: det.description.trim().length < 10 ? "At least 10 characters, so guests know what they get" : null,
    caption: det.caption.trim().length > 40 ? "Up to 40 characters" : null,
    prep: det.prep == null ? "Enter prep minutes" : det.prep < 1 || det.prep > 30 ? "Between 1 and 30 minutes" : null,
  };
  const groupErr = validateGroups(groups, det.price);
  const recipeErr = validateRecipe(recipe);
  const stepValid = [!Object.values(detErr).some(Boolean), Object.keys(groupErr).length === 0, recipeErr == null];

  const optionGroups = useMemo(() => toOptionGroups(groups), [groups]);
  const preview: Product = {
    id: "new-item-preview",
    name: det.name.trim() || "New item",
    category: det.category ?? "snacks",
    description: det.description.trim(),
    caption: det.caption.trim(),
    basePrice: det.price ?? 0,
    prepMinutes: det.prep ?? 3,
    veg: det.veg,
    kcal: 0,
    tags: det.tags,
    pairsWith: [],
    available: true,
    icon: ICON_BY_CATEGORY[det.category ?? "snacks"],
    quickAdd: optionGroups.every((g) => !g.required || g.options.some((o) => o.default)),
    optionGroups,
    image: det.photo,
  };
  const cost = recipeCost(recipe, ingredients);

  const goTo = (n: number) => {
    // Forward moves validate every step in between.
    for (let k = step; k < n; k++) {
      if (!stepValid[k]) {
        setTried((t) => t.map((x, i) => (i === k ? true : x)));
        setStep(k);
        requestAnimationFrame(() => {
          if (k === 0 && !detErr.name && detErr.category) catRef.current?.querySelector("button")?.focus();
          else focusFirstInvalid(bodyRef.current);
        });
        return;
      }
    }
    setStep(n);
    requestAnimationFrame(() => bodyRef.current?.parentElement?.scrollTo({ top: 0 }));
  };

  const create = () => {
    if (!stepValid.every(Boolean)) return goTo(3);
    let id = "";
    const name = det.name.trim();
    withUndo(
      () => {
        id = store().createProduct(
          {
            name,
            category: det.category!,
            price: det.price!,
            veg: det.veg,
            description: det.description.trim(),
            caption: det.caption.trim() || undefined,
            tags: det.tags,
            prepMinutes: det.prep!,
            optionGroups,
            photoUrl: det.photo,
            recipe: toRecipe(recipe),
          },
          SILENT,
        );
        return store().revisions.at(-1)?.id ?? 0;
      },
      `${name} created`,
      `Live in the guest app under ${CATEGORY_LABEL[det.category!]} at ${F.inr(det.price!)}${recipe.mode === "build" && cost != null ? ` · food cost ${F.pct(cost / det.price!, 1)}` : " · recipe to add"}`,
    );
    closeNow({ "mn.item": id, "mn.tab": null, "mn.view": null, "mn.cat": null, "mn.class": null });
  };

  const d = det;
  const set = <K extends keyof Details>(k: K, v: Details[K]) => setDet((x) => ({ ...x, [k]: v }));
  const show = tried[step] ?? false;

  return (
    <>
      <Drawer
        open={isOpen === "1"}
        onClose={requestClose}
        width={640}
        title="New item"
        subtitle={`Step ${step + 1} of 4 · ${STEPS[step]}`}
        initialFocusRef={nameInput}
        headerExtra={
          <ol className="flex items-center gap-1" aria-label="Steps">
            {STEPS.map((s, i) => {
              const done = i < step;
              const current = i === step;
              return (
                <li key={s} className="flex items-center gap-1">
                  {i > 0 && <span className={cn("h-px w-6", i <= step ? "bg-fg-3" : "bg-hairline")} aria-hidden />}
                  <button
                    type="button"
                    aria-current={current ? "step" : undefined}
                    onClick={() => goTo(i)}
                    className={cn("inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-label", current ? "bg-primary text-on-primary" : "text-fg hover:bg-tonal")}
                  >
                    <span className={cn("grid size-5 place-items-center rounded-full text-caption font-semibold tnum", current ? "bg-surface text-fg" : done ? "bg-success text-on-primary" : "bg-tonal text-fg-2")}>{done ? <Check size={12} strokeWidth={2.5} aria-label="done" /> : i + 1}</span>
                    {s}
                  </button>
                </li>
              );
            })}
          </ol>
        }
        footer={
          <div className="flex items-center justify-between gap-3">
            <Btn variant="text" onClick={requestClose}>
              Cancel
            </Btn>
            <div className="flex items-center gap-2">
              {step > 0 && (
                <Btn variant="outline" icon={ChevronLeft} onClick={() => setStep(step - 1)}>
                  Back
                </Btn>
              )}
              {step < 3 ? (
                <Btn variant="primary" trailingIcon={ChevronRight} onClick={() => goTo(step + 1)}>
                  {step === 2 ? "Review" : "Next"}
                </Btn>
              ) : (
                <Btn variant="primary" icon={Check} onClick={create}>
                  Create item
                </Btn>
              )}
            </div>
          </div>
        }
      >
        <div
          ref={bodyRef}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              if (step < 3) goTo(step + 1);
              else create();
            }
          }}
        >
          {step === 0 && (
            <div className="space-y-6">
              <div ref={nameRef}>
                <TextInput label="Name" required value={d.name} onChange={(v) => set("name", v)} maxLength={40} counter placeholder="e.g. Masala Corn Cup" error={show || (d.name && names.has(d.name.trim().toLowerCase())) ? detErr.name : null} />
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-5">
                <div ref={catRef} role="group" aria-labelledby="new-item-cat">
                  <p id="new-item-cat" className="mb-1 text-label text-fg">
                    Category<span className="sr-only"> (required)</span>
                  </p>
                  <Select<string>
                    label="Category"
                    showLabel={false}
                    value={d.category ?? "__none"}
                    onChange={(v) =>
                      setDet((x) => {
                        const c = v as ProductCategory;
                        return { ...x, category: c, prep: x.prepTouched ? x.prep : DEFAULT_PREP[c] };
                      })
                    }
                    options={[...(d.category ? [] : [{ value: "__none", label: "Choose a category" }]), ...CATEGORY_IDS.map((c) => ({ value: c as string, label: CATEGORY_LABEL[c as ProductCategory] }))]}
                    className={cn("w-full", show && detErr.category && "outline-2 outline-danger")}
                  />
                  {show && detErr.category && (
                    <p role="alert" className="mt-1 text-caption text-danger">
                      {detErr.category}
                    </p>
                  )}
                </div>
                <NumberField label="Price before GST" prefix="₹" value={d.price} onChange={(v) => set("price", v)} min={1} max={9999} decimals={0} error={show ? detErr.price : null} hint={d.price ? `Guests pay ${F.inr(Math.round(d.price * (1 + ctx.settings.costing.gstRate)))} with ${F.pct(ctx.settings.costing.gstRate, 0)} GST` : undefined} />
                <Segmented
                  label="Diet"
                  value={d.veg ? "veg" : "nonveg"}
                  onChange={(v) => set("veg", v === "veg")}
                  options={[
                    { value: "veg", label: "Veg" },
                    { value: "nonveg", label: "Non-veg" },
                  ]}
                />
                <NumberField label="Prep time" suffix="min" value={d.prep} onChange={(v) => setDet((x) => ({ ...x, prep: v, prepTouched: true }))} min={1} max={30} decimals={0} error={show ? detErr.prep : null} hint={d.category && !d.prepTouched ? `${CATEGORY_LABEL[d.category]} default` : "Feeds interval fit and kitchen targets"} />
              </div>
              <TextArea label="Description" required value={d.description} onChange={(v) => set("description", v)} maxLength={160} rows={3} placeholder="What's in it, how it's served" hint="Shown on the customise sheet" error={show ? detErr.description : null} />
              <TextInput label="Caption" value={d.caption} onChange={(v) => set("caption", v)} maxLength={40} counter placeholder="e.g. Butter · Chaat masala" hint="One line on the card (optional)" error={detErr.caption} />
              <div>
                <p className="mb-1 text-label text-fg">Tags</p>
                <div className="flex gap-1.5" role="group" aria-label="Tags">
                  {TAGS.map((tg) => (
                    <ToggleChip key={tg} pressed={d.tags.includes(tg)} onClick={() => set("tags", d.tags.includes(tg) ? d.tags.filter((x) => x !== tg) : [...d.tags, tg])}>
                      {tg}
                    </ToggleChip>
                  ))}
                </div>
              </div>
              <PhotoField value={d.photo} name={d.name} icon={ICON_BY_CATEGORY[d.category ?? "snacks"]} onChange={(u) => set("photo", u)} />
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <p className="text-label text-fg-2">Sizes, flavours and add-ons, exactly as the customise sheet shows them. Price changes add to the base price of {d.price ? F.inr(d.price) : "the item"}.</p>
              <OptionGroupsEditor groups={groups} onChange={setGroups} errors={groupErr} show={show} basePrice={d.price} />
            </div>
          )}

          {step === 2 && <RecipeBuilder value={recipe} onChange={setRecipe} errors={recipeErr} show={show} price={d.price} category={d.category} />}

          {step === 3 && (
            <div className="space-y-6">
              <GuestPreview product={preview} note="How it will look in the menu" />
              <dl className="divide-y divide-hairline rounded-sm border border-hairline">
                <ReviewRow label="Item" onEdit={() => setStep(0)}>
                  {d.name.trim()} · {CATEGORY_LABEL[d.category!]} · {F.inr(d.price!)} before GST · {d.veg ? "Veg" : "Non-veg"} · {d.prep} min prep
                  {d.tags.length > 0 && <> · {d.tags.join(", ")}</>}
                  {!d.photo && <span className="block text-caption text-fg-2">No photo: guests see the designed {CATEGORY_LABEL[d.category!].toLowerCase()} tile.</span>}
                </ReviewRow>
                <ReviewRow label="Options" onEdit={() => setStep(1)}>
                  {optionGroups.length ? optionGroups.map((g) => `${g.name} (${g.options.map((o) => o.name).join(", ")})`).join(" · ") : "None. Added as it is."}
                </ReviewRow>
                <ReviewRow label="Recipe" onEdit={() => setStep(2)}>
                  {recipe.mode === "later" ? (
                    "Add later. Shows No recipe until then."
                  ) : (
                    <>
                      {recipe.lines.length} ingredient{recipe.lines.length === 1 ? "" : "s"} · food cost {cost != null ? F.inr2(cost) : F.DASH}
                      {cost != null && d.price ? ` (${F.pct(cost / d.price, 1)}, target ${F.pct(ctx.settings.targets.foodCostPct[d.category!], 0)}) · margin ${F.inr2(d.price - cost)}` : ""}
                    </>
                  )}
                </ReviewRow>
              </dl>
              {cost != null && d.price != null && d.category != null && cost / d.price > ctx.settings.targets.foodCostPct[d.category] && (
                <p role="status" className="flex items-start gap-2 rounded-sm bg-warning-soft px-4 py-3 text-label text-fg">
                  <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-warning" />
                  <span>
                    Food cost is {F.pct(cost / d.price, 1)}, above the {CATEGORY_LABEL[d.category].toLowerCase()} target of {F.pct(ctx.settings.targets.foodCostPct[d.category], 0)}. A price of {F.inr(Math.ceil(cost / ctx.settings.targets.foodCostPct[d.category] / 5) * 5)} would meet it. You can still create it.
                  </span>
                </p>
              )}
              <div className="rounded-sm bg-tonal px-4 py-3 text-label text-fg">
                <p className="font-semibold">When you create it</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-fg">
                  <li>Guests can order it straight away; it carries a New badge in Menu.</li>
                  <li>It joins Recipes, What-if and every report's item picker with no history. Figures start from its first order.</li>
                  <li>Undo from the toast removes it again.</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </Drawer>
      <ConfirmDialog
        open={confirmClose}
        title="Discard this new item?"
        body="What you've entered on every step will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={() => {
          setConfirmClose(false);
          closeNow();
        }}
        onCancel={() => setConfirmClose(false)}
      />
    </>
  );
}

function ReviewRow({ label, onEdit, children }: { label: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-4 px-4 py-3">
      <dt className="w-20 shrink-0 text-label text-fg-2">{label}</dt>
      <dd className="min-w-0 flex-1 text-label text-fg">{children}</dd>
      <Btn size="sm" variant="text" onClick={onEdit} aria-label={`Edit ${label.toLowerCase()}`}>
        Edit
      </Btn>
    </div>
  );
}
