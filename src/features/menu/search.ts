/* Menu search: token matching over name, description, caption, tags and category, ranked. */
import type { Product } from "@/types";
import { CATEGORIES, PRODUCTS } from "@/data/products";
import { createLocalList } from "./local-list";

export interface SearchHit {
  product: Product;
  score: number;
  /** Where the best non-name match was found, for the snippet line. */
  field: "name" | "caption" | "description" | "tag" | "category";
}

const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label.toLowerCase()]));

/** A few everyday words people type that the catalogue doesn't use verbatim. */
const SYNONYMS: Record<string, string[]> = {
  drink: ["beverages", "coke", "coffee", "soda", "water"],
  drinks: ["beverages", "coke", "coffee", "soda", "water"],
  sweet: ["caramel", "desserts", "brownie", "kulfi"],
  dessert: ["desserts"],
  spicy: ["peri-peri", "jalapeño"],
  cold: ["chilled", "cold coffee", "kulfi"],
  chicken: ["chicken"],
  snack: ["snacks"],
  icecream: ["ice cream", "kulfi", "sundae"],
  "ice cream": ["sundae", "kulfi"],
};

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function tokenize(q: string): string[] {
  return norm(q)
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function fieldsOf(p: Product) {
  return {
    name: norm(p.name),
    caption: norm(p.caption),
    description: norm(p.description),
    tag: norm(p.tags.join(" ") + (p.veg ? " veg vegetarian" : " non-veg")),
    category: norm(CATEGORY_LABEL[p.category] ?? p.category),
  };
}

function tokenScore(token: string, f: ReturnType<typeof fieldsOf>): { score: number; field: SearchHit["field"] } | null {
  const alts = [token, ...(SYNONYMS[token] ?? []).map(norm)];
  let best: { score: number; field: SearchHit["field"] } | null = null;
  const consider = (score: number, field: SearchHit["field"]) => {
    if (!best || score > best.score) best = { score, field };
  };
  for (const t of alts) {
    const weight = t === token ? 1 : 0.6;
    const words = f.name.split(/[\s-]+/);
    if (f.name.startsWith(t)) consider(100 * weight, "name");
    else if (words.some((w) => w.startsWith(t))) consider(80 * weight, "name");
    else if (f.name.includes(t)) consider(60 * weight, "name");
    if (f.tag.split(/\s+/).some((w) => w.startsWith(t))) consider(45 * weight, "tag");
    if (f.category.includes(t)) consider(40 * weight, "category");
    if (f.caption.includes(t)) consider(35 * weight, "caption");
    if (f.description.includes(t)) consider(25 * weight, "description");
  }
  return best;
}

export function searchProducts(query: string): SearchHit[] {
  const tokens = tokenize(query);
  if (!tokens.length) return [];
  const hits: SearchHit[] = [];
  for (const p of PRODUCTS) {
    const f = fieldsOf(p);
    let total = 0;
    let field: SearchHit["field"] = "name";
    let fieldScore = -1;
    let ok = true;
    for (const t of tokens) {
      const s = tokenScore(t, f);
      if (!s) {
        ok = false;
        break;
      }
      total += s.score;
      if (s.field !== "name" && s.score > fieldScore) {
        field = s.field;
        fieldScore = s.score;
      }
    }
    if (ok) hits.push({ product: p, score: total + (p.tags.includes("Bestseller") ? 3 : 0), field: fieldScore < 0 ? "name" : field });
  }
  return hits.sort((a, b) => b.score - a.score);
}

/** Split `text` into plain and matched parts for every query token (case/accent-insensitive). */
export function highlightParts(text: string, query: string): { text: string; match: boolean }[] {
  const tokens = tokenize(query).filter((t) => t.length > 0);
  if (!tokens.length) return [{ text, match: false }];
  // Lower-case only (no accent folding) so indices line up with `text`.
  const n = text.toLowerCase();
  const marks = new Array<boolean>(text.length).fill(false);
  for (const t of tokens) {
    let i = n.indexOf(t);
    while (i !== -1) {
      for (let k = i; k < i + t.length && k < marks.length; k++) marks[k] = true;
      i = n.indexOf(t, i + t.length);
    }
  }
  const parts: { text: string; match: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.match === marks[i]) last.text += text[i];
    else parts.push({ text: text[i], match: marks[i] });
  }
  return parts;
}

/* ---------- "Did you mean" ---------- */

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

const VOCAB = Array.from(
  new Set(PRODUCTS.flatMap((p) => tokenize(`${p.name} ${p.caption}`)).filter((w) => w.length >= 4 && /^[a-z-]+$/.test(w))),
);

/** Closest catalogue word to a misspelt query ("carmel" → "caramel"), or null. */
export function didYouMean(query: string): string | null {
  const tokens = tokenize(query);
  if (!tokens.length) return null;
  let changed = false;
  const fixed = tokens.map((t) => {
    if (t.length < 3 || searchProducts(t).length) return t;
    let best: string | null = null;
    let bestD = Infinity;
    for (const w of VOCAB) {
      const d = editDistance(t, w.slice(0, Math.max(t.length, Math.min(w.length, t.length + 2))));
      if (d < bestD) {
        bestD = d;
        best = w;
      }
    }
    if (best && bestD <= Math.max(1, Math.floor(t.length / 3))) {
      changed = true;
      return best;
    }
    return t;
  });
  const suggestion = fixed.join(" ");
  return changed && searchProducts(suggestion).length ? suggestion : null;
}

/* ---------- Recent searches ---------- */

export const recentSearches = createLocalList<string>("cineflow:recent-searches", 6);

export function rememberSearch(q: string) {
  const term = q.trim();
  if (term.length < 2) return;
  const lower = term.toLowerCase();
  recentSearches.write([term, ...recentSearches.read().filter((t) => t.toLowerCase() !== lower)]);
}
