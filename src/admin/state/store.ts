/* The admin store (plan §6.4). Manage edits are revisions folded over a base state, so any one of them
   can be undone (the toast's Undo removes it and refolds). Every report reads a StoreSnapshot through
   the metric context, keyed by `rev`, so an edit recomputes exactly what it touches.

   Live slice: revisions that change the catalog or discounts are stamped with the app time they were
   made; today's order intents placed after that moment are priced with the new state (data/live.ts). */
import { create, type StoreApi, type UseBoundStore } from "zustand";
import type { OptionGroup, Product } from "@/types";
import { TODAY_IDX } from "../data/calendar";
import { BASE_PRODUCTS, seedDiscounts } from "../data/entities";
import { seedIngredients } from "../data/ingredients.seed";
import { seedRecipes } from "../data/recipes.seed";
import type { CatalogItem, DiscountDef, DiscountStatus, Ingredient, NewProductInput, Recipe, RecipeLine, ShowOverride } from "../data/types";
import type { StoreSnapshot } from "../metrics/context";
import { appNow } from "./clock";
import { DEFAULT_SETTINGS, type AlertRuleId, type AlertRuleSetting, type Settings } from "./settings";
import { showToast } from "./toast";

/* ---------------- base state ---------------- */

export interface Draft {
  catalog: CatalogItem[];
  ingredients: Ingredient[];
  recipes: Recipe[];
  discounts: DiscountDef[];
  showOverrides: Record<string, ShowOverride>;
  settings: Settings;
}

export function optionDeltasOf(groups: OptionGroup[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const g of groups) for (const o of g.options) out[`${g.id}:${o.id}`] = o.priceDelta;
  return out;
}

export function seedCatalog(): CatalogItem[] {
  return BASE_PRODUCTS.map((p) => ({
    product: p,
    price: p.basePrice,
    available: true,
    prepMinutes: p.prepMinutes,
    optionDeltas: optionDeltasOf(p.optionGroups),
    createdInAdmin: false,
    archived: false,
  }));
}

function seedDraft(): Draft {
  return {
    catalog: seedCatalog(),
    ingredients: seedIngredients(),
    recipes: seedRecipes(),
    discounts: seedDiscounts(TODAY_IDX),
    showOverrides: {},
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}

/* ---------------- revisions ---------------- */

export type RevisionKind =
  | "price"
  | "availability"
  | "option"
  | "prep"
  | "product"
  | "create-product"
  | "archive-product"
  | "ingredient"
  | "recipe"
  | "discount"
  | "show"
  | "settings";

/** Kinds that change how today's intents are priced (feed the live slice). */
const LIVE_KINDS = new Set<RevisionKind>(["price", "availability", "option", "create-product", "archive-product", "discount"]);

export interface Revision {
  id: number;
  /** App time the edit was made (ms). */
  at: number;
  kind: RevisionKind;
  /** Past-tense summary for toasts and the change log: "Caramel Popcorn price set to ₹240". */
  label: string;
  apply: (d: Draft) => void;
}

export interface AlertState {
  snoozedUntil?: number;
  dismissedAt?: number;
}

export interface CommitOptions {
  /** No toast (bulk or scripted edits). */
  silent?: boolean;
}

interface AdminStore extends Draft {
  rev: number;
  revisions: Revision[];
  alertsState: Record<string, AlertState>;
  snapshot: StoreSnapshot;

  /* history */
  commit: (kind: RevisionKind, label: string, apply: (d: Draft) => void, opts?: CommitOptions) => number;
  undo: (revId: number) => void;
  undoLast: () => void;
  resetDemo: () => void;

  /* menu */
  setPrice: (productId: string, price: number, opts?: CommitOptions) => number;
  setAvailable: (productId: string, available: boolean, opts?: CommitOptions & { soldOutUntil?: number }) => number;
  setOptionDelta: (productId: string, key: string, delta: number, opts?: CommitOptions) => number;
  setPrepMinutes: (productId: string, minutes: number, opts?: CommitOptions) => number;
  updateProduct: (productId: string, patch: Partial<Pick<Product, "name" | "category" | "description" | "caption" | "veg" | "tags" | "optionGroups">> & { photoUrl?: string }, opts?: CommitOptions) => number;
  /** Returns the new product id (slug of the name, made unique). */
  createProduct: (input: NewProductInput, opts?: CommitOptions) => string;
  archiveProduct: (productId: string, archived?: boolean, opts?: CommitOptions) => number;

  /* costing */
  setIngredientCost: (ingredientId: string, unitCost: number, opts?: CommitOptions) => number;
  updateIngredient: (ingredientId: string, patch: Partial<Omit<Ingredient, "id">>, opts?: CommitOptions) => number;
  addIngredient: (ing: Ingredient, opts?: CommitOptions) => number;
  /** Set a recipe line qty (0 removes it). `optionKey` targets an option-delta list ("size:large"). */
  setRecipeLine: (productId: string, ingredientId: string, qty: number, optionKey?: string, opts?: CommitOptions) => number;
  setWastage: (productId: string, pct: number, opts?: CommitOptions) => number;
  setRecipe: (recipe: Recipe, opts?: CommitOptions) => number;

  /* discounts */
  createDiscount: (def: Omit<DiscountDef, "createdInAdmin" | "createdAt">, opts?: CommitOptions) => number;
  updateDiscount: (code: string, patch: Partial<Omit<DiscountDef, "code">>, opts?: CommitOptions) => number;
  setDiscountStatus: (code: string, status: DiscountStatus, opts?: CommitOptions) => number;

  /* shows */
  setShowOverride: (showId: string, ov: ShowOverride | null, opts?: CommitOptions & { label?: string }) => number;

  /* settings */
  updateSettings: (label: string, fn: (s: Settings) => void, opts?: CommitOptions) => number;
  setAlertRule: (id: AlertRuleId, patch: Partial<AlertRuleSetting>, opts?: CommitOptions) => number;

  /* alerts inbox (not revisioned; reversible from the inbox itself) */
  snoozeAlert: (key: string, untilMs: number) => void;
  dismissAlert: (key: string) => void;
  restoreAlert: (key: string) => void;
}

const BASE = seedDraft();
let nextRevId = 1;

function fold(revisions: Revision[]): { draft: Draft; liveStates: StoreSnapshot["liveStates"] } {
  const draft = structuredClone(BASE);
  // Live states: the catalog and discounts before any live edit, then after each live edit in time order.
  const live = revisions.filter((r) => LIVE_KINDS.has(r.kind)).sort((a, b) => a.at - b.at || a.id - b.id);
  const liveIds = new Set(live.map((r) => r.id));
  for (const r of revisions) if (!liveIds.has(r.id)) r.apply(draft);
  const pre = structuredClone(draft);
  const liveStates: StoreSnapshot["liveStates"] = [{ at: -Infinity, catalog: pre.catalog, discounts: pre.discounts }];
  for (const r of live) {
    r.apply(pre);
    liveStates.push({ at: r.at, catalog: structuredClone(pre.catalog), discounts: structuredClone(pre.discounts) });
  }
  // The current state applies every revision in commit order.
  const cur = structuredClone(BASE);
  for (const r of revisions) r.apply(cur);
  return { draft: cur, liveStates };
}

function snapshotOf(rev: number, d: Draft, liveStates: StoreSnapshot["liveStates"]): StoreSnapshot {
  return { rev, catalog: d.catalog, ingredients: d.ingredients, recipes: d.recipes, discounts: d.discounts, showOverrides: d.showOverrides, settings: d.settings, liveStates };
}

const itemOf = (d: Draft, productId: string) => {
  const it = d.catalog.find((c) => c.product.id === productId);
  if (!it) throw new Error(`Unknown product ${productId}`);
  return it;
};
const nameOf = (productId: string): string => useAdminStore.getState().catalog.find((c: CatalogItem) => c.product.id === productId)?.product.name ?? productId;
const rupees = (v: number) => `₹${Math.round(v * 100) / 100}`;

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "item";
}

export const useAdminStore: UseBoundStore<StoreApi<AdminStore>> = create<AdminStore>((set, get) => {
  const refold = (revisions: Revision[], rev: number) => {
    const { draft, liveStates } = fold(revisions);
    set({ ...draft, revisions, rev, snapshot: snapshotOf(rev, draft, liveStates) });
  };

  const commit: AdminStore["commit"] = (kind, label, apply, opts) => {
    const r: Revision = { id: nextRevId++, at: appNow(), kind, label, apply };
    const s = get();
    refold([...s.revisions, r], s.rev + 1);
    if (!opts?.silent) showToast({ tone: "success", title: label, action: { label: "Undo", onAction: () => get().undo(r.id) }, durationMs: 8000 });
    return r.id;
  };

  const initial = fold([]);
  return {
    ...initial.draft,
    rev: 0,
    revisions: [],
    alertsState: {},
    snapshot: snapshotOf(0, initial.draft, initial.liveStates),

    commit,
    undo: (revId) => {
      const s = get();
      const r = s.revisions.find((x) => x.id === revId);
      if (!r) return;
      refold(
        s.revisions.filter((x) => x.id !== revId),
        s.rev + 1,
      );
      showToast({ tone: "neutral", title: `Undone: ${r.label}` });
    },
    undoLast: () => {
      const s = get();
      const last = s.revisions[s.revisions.length - 1];
      if (last) get().undo(last.id);
    },
    resetDemo: () => {
      refold([], get().rev + 1);
      set({ alertsState: {} });
      showToast({ tone: "neutral", title: "Demo data reset" });
    },

    setPrice: (id, price, opts) =>
      commit("price", `${nameOf(id)} price set to ${rupees(price)}`, (d) => {
        itemOf(d, id).price = price;
      }, opts),
    setAvailable: (id, available, opts) =>
      commit("availability", `${nameOf(id)} marked ${available ? "available" : "unavailable"}`, (d) => {
        const it = itemOf(d, id);
        it.available = available;
        it.soldOutUntil = available ? undefined : opts?.soldOutUntil;
      }, opts),
    setOptionDelta: (id, key, delta, opts) =>
      commit("option", `${nameOf(id)} option ${key.split(":")[1] ?? key} set to ${delta >= 0 ? "+" : "−"}${rupees(Math.abs(delta))}`, (d) => {
        itemOf(d, id).optionDeltas[key] = delta;
      }, opts),
    setPrepMinutes: (id, minutes, opts) =>
      commit("prep", `${nameOf(id)} prep time set to ${minutes} min`, (d) => {
        itemOf(d, id).prepMinutes = minutes;
      }, opts),
    updateProduct: (id, patch, opts) =>
      commit("product", `${nameOf(id)} updated`, (d) => {
        const it = itemOf(d, id);
        const { photoUrl, ...rest } = patch;
        it.product = { ...it.product, ...rest };
        if (rest.optionGroups) it.optionDeltas = { ...optionDeltasOf(rest.optionGroups), ...pick(it.optionDeltas, rest.optionGroups) };
        if (photoUrl !== undefined) it.photoUrl = photoUrl;
      }, opts),
    createProduct: (input, opts) => {
      const taken = new Set(get().catalog.map((c) => c.product.id));
      const base = slugify(input.name);
      let id = base;
      for (let k = 2; taken.has(id); k++) id = `${base}-${k}`;
      const at = appNow();
      commit("create-product", `${input.name} created`, (d) => {
        const groups = input.optionGroups ?? [];
        const product: Product = {
          id,
          name: input.name,
          category: input.category,
          description: input.description,
          caption: input.caption ?? "",
          basePrice: input.price,
          prepMinutes: input.prepMinutes,
          veg: input.veg,
          kcal: 0,
          tags: input.tags ?? [],
          pairsWith: [],
          available: true,
          icon: ICON_BY_CATEGORY[input.category],
          quickAdd: groups.every((g) => !g.required || g.options.some((o) => o.default)),
          optionGroups: groups,
        };
        d.catalog.push({ product, price: input.price, available: true, prepMinutes: input.prepMinutes, optionDeltas: optionDeltasOf(groups), createdInAdmin: true, createdAt: at, archived: false, photoUrl: input.photoUrl });
        if (input.recipe) d.recipes.push({ ...structuredClone(input.recipe), productId: id });
      }, opts);
      return id;
    },
    archiveProduct: (id, archived = true, opts) =>
      commit("archive-product", `${nameOf(id)} ${archived ? "archived" : "restored"}`, (d) => {
        const it = itemOf(d, id);
        it.archived = archived;
        if (archived) it.available = false;
        else it.available = true;
      }, opts),

    setIngredientCost: (iid, unitCost, opts) => {
      const ing = get().ingredients.find((x) => x.id === iid);
      return commit("ingredient", `${ing?.name ?? iid} cost set to ${rupees(unitCost)} per ${ing?.unit ?? "unit"}`, (d) => {
        const x = d.ingredients.find((y) => y.id === iid);
        if (x) x.unitCost = unitCost;
      }, opts);
    },
    updateIngredient: (iid, patch, opts) => {
      const ing = get().ingredients.find((x) => x.id === iid);
      return commit("ingredient", `${ing?.name ?? iid} updated`, (d) => {
        const x = d.ingredients.find((y) => y.id === iid);
        if (x) Object.assign(x, patch);
      }, opts);
    },
    addIngredient: (ing, opts) =>
      commit("ingredient", `${ing.name} added`, (d) => {
        if (!d.ingredients.some((x) => x.id === ing.id)) d.ingredients.push({ ...ing });
      }, opts),
    setRecipeLine: (pid, iid, qty, optionKey, opts) => {
      const ing = get().ingredients.find((x) => x.id === iid);
      const where = optionKey ? ` (${optionKey.split(":")[1] ?? optionKey})` : "";
      return commit("recipe", `${nameOf(pid)} recipe${where}: ${ing?.name ?? iid} ${qty ? `set to ${qty} ${ing?.unit ?? ""}`.trim() : "removed"}`, (d) => {
        let r = d.recipes.find((x) => x.productId === pid);
        if (!r) {
          r = { productId: pid, base: [], optionCosts: {}, wastagePct: 0 };
          d.recipes.push(r);
        }
        const list: RecipeLine[] = optionKey ? (r.optionCosts[optionKey] ??= []) : r.base;
        const i = list.findIndex((l) => l.ingredientId === iid);
        if (qty === 0) {
          if (i >= 0) list.splice(i, 1);
        } else if (i >= 0) list[i].qty = qty;
        else list.push({ ingredientId: iid, qty });
      }, opts);
    },
    setWastage: (pid, pct, opts) =>
      commit("recipe", `${nameOf(pid)} wastage set to ${Math.round(pct * 1000) / 10}%`, (d) => {
        const r = d.recipes.find((x) => x.productId === pid);
        if (r) r.wastagePct = pct;
      }, opts),
    setRecipe: (recipe, opts) =>
      commit("recipe", `${nameOf(recipe.productId)} recipe saved`, (d) => {
        const i = d.recipes.findIndex((x) => x.productId === recipe.productId);
        const copy = structuredClone(recipe);
        if (i >= 0) d.recipes[i] = copy;
        else d.recipes.push(copy);
      }, opts),

    createDiscount: (def, opts) => {
      const at = appNow();
      return commit("discount", `${def.code} created`, (d) => {
        if (d.discounts.some((x) => x.code === def.code)) return;
        d.discounts.push({ ...structuredClone(def), createdInAdmin: true, createdAt: at });
      }, opts);
    },
    updateDiscount: (code, patch, opts) =>
      commit("discount", `${code} updated`, (d) => {
        const x = d.discounts.find((y) => y.code === code);
        if (x) Object.assign(x, structuredClone(patch));
      }, opts),
    setDiscountStatus: (code, status, opts) =>
      commit("discount", `${code} ${status === "active" ? "resumed" : status}`, (d) => {
        const x = d.discounts.find((y) => y.code === code);
        if (!x) return;
        x.status = status;
        if (status === "ended" && x.endDay == null) x.endDay = TODAY_IDX;
      }, opts),

    setShowOverride: (showId, ov, opts) =>
      commit("show", opts?.label ?? (ov ? `Interval moved for ${showId}` : `Interval reset for ${showId}`), (d) => {
        if (ov) d.showOverrides[showId] = { ...ov };
        else delete d.showOverrides[showId];
      }, opts),

    updateSettings: (label, fn, opts) => commit("settings", label, (d) => fn(d.settings), opts),
    setAlertRule: (id, patch, opts) =>
      commit("settings", `Alert rule updated`, (d) => {
        d.settings.alerts[id] = { ...d.settings.alerts[id], ...patch };
      }, opts),

    snoozeAlert: (key, untilMs) => set((s) => ({ alertsState: { ...s.alertsState, [key]: { ...s.alertsState[key], snoozedUntil: untilMs } } })),
    dismissAlert: (key) => set((s) => ({ alertsState: { ...s.alertsState, [key]: { ...s.alertsState[key], dismissedAt: appNow() } } })),
    restoreAlert: (key) =>
      set((s) => {
        const next = { ...s.alertsState };
        delete next[key];
        return { alertsState: next };
      }),
  };
});

function pick(deltas: Record<string, number>, groups: OptionGroup[]): Record<string, number> {
  const keep: Record<string, number> = {};
  for (const g of groups) for (const o of g.options) {
    const k = `${g.id}:${o.id}`;
    if (deltas[k] != null) keep[k] = deltas[k];
  }
  return keep;
}

const ICON_BY_CATEGORY: Record<Product["category"], Product["icon"]> = {
  combos: BASE_PRODUCTS.find((p) => p.category === "combos")!.icon,
  popcorn: BASE_PRODUCTS.find((p) => p.category === "popcorn")!.icon,
  snacks: BASE_PRODUCTS.find((p) => p.category === "snacks")!.icon,
  beverages: BASE_PRODUCTS.find((p) => p.category === "beverages")!.icon,
  desserts: BASE_PRODUCTS.find((p) => p.category === "desserts")!.icon,
};

/** The snapshot reports read (stable per rev). */
export function useStoreSnapshot(): StoreSnapshot {
  return useAdminStore((s) => s.snapshot);
}
