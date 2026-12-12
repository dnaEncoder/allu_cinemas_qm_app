/* Recipes for the 18 menu items (plan §4.11). Combos are built from component recipes so a kernel
   price change reaches every combo. Option costs are delta lines (may be negative: swapping a
   regular tub for a large one). */
import type { Recipe, RecipeLine } from "./types";

const L = (ingredientId: string, qty: number): RecipeLine => ({ ingredientId, qty });

const POPCORN_LARGE = [L("kernels", 45), L("coconut-oil", 9), L("popcorn-salt", 2), L("tub-large", 1), L("tub-regular", -1)];
const DRINK_LARGE = [L("cola-syrup", 50), L("carbonated-water", 180), L("ice", 60), L("cup-large", 1), L("cup-regular", -1)];
const DRINK_ZERO = [L("cola-zero-syrup", 75), L("cola-syrup", -75)];
const DRINK_WATER = [L("cola-syrup", -75), L("carbonated-water", -300), L("ice", -120), L("cup-regular", -1), L("straw", -1), L("water-bottle", 1)];

export function seedRecipes(): Recipe[] {
  return [
    {
      productId: "classic-popcorn-combo",
      components: [{ productId: "salted-popcorn" }, { productId: "coke" }],
      base: [L("carry-tray", 1)],
      optionCosts: {
        "size:large": [...POPCORN_LARGE, ...DRINK_LARGE],
        "flavour:caramel": [L("caramel-glaze", 50)],
        "flavour:cheese": [L("cheese-powder", 20)],
        "flavour:butter": [L("butter-oil", 12)],
        "drink:coke-zero": DRINK_ZERO,
        "drink:water": DRINK_WATER,
        "extras:extra-cheese": [L("cheese-powder", 22)],
        "extras:upsize-drink": DRINK_LARGE,
      },
      wastagePct: 0.02,
    },
    {
      productId: "interval-combo-for-2",
      components: [
        { productId: "salted-popcorn", optionHint: "size:large" },
        { productId: "salted-popcorn", optionHint: "size:large" },
        { productId: "coke" },
        { productId: "coke" },
      ],
      base: [L("carry-tray", 1), L("napkin-tray", 1)],
      optionCosts: {
        "flavours:caramel": [L("caramel-glaze", 60)],
        "flavours:cheese": [L("cheese-powder", 24)],
        "flavours:butter": [L("butter-oil", 14)],
        "drinks:coke-zero-mix": DRINK_ZERO,
        "drinks:2-coke-zero": [...DRINK_ZERO, ...DRINK_ZERO],
      },
      wastagePct: 0.02,
    },
    {
      productId: "cheese-popcorn-combo",
      components: [{ productId: "salted-popcorn" }, { productId: "coke" }],
      base: [L("cheese-powder", 22), L("carry-tray", 1)],
      optionCosts: { "drink:coke-zero": DRINK_ZERO, "drink:water": DRINK_WATER },
      wastagePct: 0.02,
    },
    {
      productId: "nachos-combo",
      components: [{ productId: "coke" }],
      base: [L("nacho-chips", 100), L("cheese-sauce", 50), L("food-box", 1), L("carry-tray", 1), L("napkin-tray", 1)],
      optionCosts: {
        "drink:coke-zero": DRINK_ZERO,
        "drink:water": DRINK_WATER,
        "dip:cheese-dip": [L("cheese-sauce", 50)],
        "dip:salsa": [L("salsa", 50)],
      },
      wastagePct: 0.03,
    },
    {
      productId: "salted-popcorn",
      base: [L("kernels", 95), L("coconut-oil", 18), L("popcorn-salt", 4), L("butter-oil", 8), L("tub-regular", 1), L("napkin-tray", 1)],
      optionCosts: { "size:large": POPCORN_LARGE },
      wastagePct: 0.04,
    },
    {
      productId: "caramel-popcorn",
      base: [L("kernels", 85), L("coconut-oil", 18), L("caramel-glaze", 50), L("tub-regular", 1), L("napkin-tray", 1)],
      optionCosts: { "size:large": [L("kernels", 40), L("coconut-oil", 8), L("caramel-glaze", 25), L("tub-large", 1), L("tub-regular", -1)] },
      wastagePct: 0.04,
    },
    {
      productId: "peri-peri-popcorn",
      base: [L("kernels", 85), L("coconut-oil", 18), L("peri-peri", 20), L("tub-regular", 1), L("napkin-tray", 1)],
      optionCosts: { "size:large": [L("kernels", 40), L("coconut-oil", 8), L("peri-peri", 9), L("tub-large", 1), L("tub-regular", -1)] },
      wastagePct: 0.04,
    },
    {
      productId: "loaded-cheese-fries",
      base: [L("fries", 200), L("cheese-sauce", 55), L("jalapeno", 10), L("fryer-oil", 30), L("food-box", 1), L("napkin-tray", 1)],
      optionCosts: {},
      wastagePct: 0.02,
    },
    { productId: "veg-puff", base: [L("veg-puff", 1), L("napkin-tray", 1)], optionCosts: {}, wastagePct: 0.05 },
    { productId: "chicken-puff", base: [L("chicken-puff", 1), L("napkin-tray", 1)], optionCosts: {}, wastagePct: 0.05 },
    {
      productId: "chicken-nuggets",
      base: [L("nugget", 6), L("bbq-dip", 1), L("fryer-oil", 20), L("food-box", 1), L("napkin-tray", 1)],
      optionCosts: {},
      wastagePct: 0.03,
    },
    {
      productId: "chicken-hot-dog",
      base: [L("hotdog-bun", 1), L("chicken-sausage", 1), L("mustard-onion", 30), L("cheese-sauce", 25), L("food-box", 1), L("napkin-tray", 1)],
      optionCosts: {},
      wastagePct: 0.05,
    },
    {
      productId: "coke",
      base: [L("cola-syrup", 75), L("carbonated-water", 300), L("ice", 120), L("cup-regular", 1), L("straw", 1)],
      optionCosts: { "size:large": DRINK_LARGE, "variant:coke-zero": DRINK_ZERO },
      wastagePct: 0.02,
    },
    {
      productId: "cold-coffee",
      base: [L("coffee-conc", 25), L("milk", 200), L("sugar-syrup", 20), L("ice", 80), L("cup-regular", 1), L("straw", 1)],
      optionCosts: { "sweetness:less": [L("sugar-syrup", -10)] },
      wastagePct: 0.02,
    },
    {
      productId: "fresh-lime-soda",
      base: [L("lime", 2), L("soda", 250), L("sugar-syrup", 25), L("ice", 100), L("cup-regular", 1), L("straw", 1)],
      optionCosts: { "style:salted": [L("sugar-syrup", -25), L("black-salt", 3)], "style:mixed": [L("sugar-syrup", -12), L("black-salt", 2)] },
      wastagePct: 0.03,
    },
    { productId: "bottled-water", base: [L("water-bottle", 1)], optionCosts: {}, wastagePct: 0 },
    {
      productId: "brownie-sundae",
      base: [L("brownie", 1), L("vanilla-ice-cream", 60), L("choc-sauce", 20), L("food-box", 1), L("napkin-tray", 1)],
      optionCosts: {},
      wastagePct: 0.03,
    },
    { productId: "kulfi-stick", base: [L("kulfi", 1), L("napkin-tray", 1)], optionCosts: {}, wastagePct: 0.02 },
  ];
}
