/* Ingredient library (~40 lines). Unit costs in ₹ per unit; editable in Recipes & Costing. */
import type { Ingredient } from "./types";

type Row = [id: string, name: string, unit: Ingredient["unit"], unitCost: number, supplier: string];

const ROWS: Row[] = [
  ["kernels", "Popcorn kernels", "g", 0.2, "Agro Fresh Foods"],
  ["coconut-oil", "Coconut oil", "ml", 0.19, "KLF Nirmal"],
  ["popcorn-salt", "Flavacol salt", "g", 0.3, "Gold Medal India"],
  ["butter-oil", "Butter-flavour topping", "ml", 0.32, "Gold Medal India"],
  ["caramel-glaze", "Caramel glaze", "g", 0.28, "Sweet Craft"],
  ["cheese-powder", "Cheddar powder", "g", 0.55, "Gold Medal India"],
  ["peri-peri", "Peri-peri seasoning", "g", 0.62, "Spice Route"],
  ["tub-regular", "Popcorn tub, regular", "each", 5.2, "PackRight"],
  ["tub-large", "Popcorn tub, large", "each", 7.4, "PackRight"],
  ["cola-syrup", "Coke syrup", "ml", 0.26, "HCCB"],
  ["cola-zero-syrup", "Coke Zero syrup", "ml", 0.28, "HCCB"],
  ["carbonated-water", "Carbonated water", "ml", 0.012, "HCCB"],
  ["cup-regular", "Cup 450 ml + lid", "each", 3.6, "PackRight"],
  ["cup-large", "Cup 750 ml + lid", "each", 4.8, "PackRight"],
  ["straw", "Paper straw", "each", 0.9, "PackRight"],
  ["ice", "Ice", "g", 0.01, "In-house"],
  ["lime", "Lime", "each", 3.5, "Bowenpally Market"],
  ["soda", "Soda", "ml", 0.03, "Kinley"],
  ["sugar-syrup", "Sugar syrup", "ml", 0.08, "In-house"],
  ["black-salt", "Black salt mix", "g", 0.2, "Spice Route"],
  ["coffee-conc", "Coffee concentrate", "ml", 0.9, "Tata Coffee"],
  ["milk", "Milk", "ml", 0.06, "Heritage"],
  ["vanilla-ice-cream", "Vanilla ice cream", "g", 0.45, "Havmor"],
  ["brownie", "Fudge brownie", "each", 28, "Bakers Circle"],
  ["choc-sauce", "Chocolate sauce", "g", 0.4, "Hershey's"],
  ["kulfi", "Malai kulfi stick", "each", 33, "Pista House"],
  ["water-bottle", "Water 500 ml", "each", 9, "Bisleri"],
  ["fries", "Frozen fries", "g", 0.16, "McCain"],
  ["cheese-sauce", "Cheese sauce", "g", 0.42, "Amul"],
  ["jalapeno", "Pickled jalapeño", "g", 0.5, "Del Monte"],
  ["fryer-oil", "Fryer oil", "ml", 0.12, "Fortune"],
  ["nacho-chips", "Nacho chips", "g", 0.34, "Cornitos"],
  ["salsa", "Salsa", "g", 0.3, "Cornitos"],
  ["veg-puff", "Veg puff", "each", 27, "Bakers Circle"],
  ["chicken-puff", "Chicken puff", "each", 44, "Bakers Circle"],
  ["nugget", "Chicken nugget", "each", 12.5, "Venky's"],
  ["bbq-dip", "BBQ dip cup", "each", 7, "Veeba"],
  ["hotdog-bun", "Hot dog bun", "each", 9, "Bakers Circle"],
  ["chicken-sausage", "Chicken sausage", "each", 62, "Venky's"],
  ["mustard-onion", "Mustard and onions", "g", 0.18, "In-house"],
  ["napkin-tray", "Napkin + tray", "each", 1.2, "PackRight"],
  ["food-box", "Paper food box", "each", 4, "PackRight"],
  ["carry-tray", "Combo carry tray", "each", 6, "PackRight"],
];

export function seedIngredients(): Ingredient[] {
  return ROWS.map(([id, name, unit, unitCost, supplier]) => ({ id, name, unit, unitCost, supplier }));
}
