// Packaged products from Open Food Facts (https://world.openfoodfacts.org).
// © Open Food Facts contributors, Open Database License (ODbL) 1.0.
//
// `scripts/import-off.ts` downloads products and keeps only those that pass `curateProduct`;
// the result is committed as off-tunisia.json. `offSeedFoods` turns it into library foods.
//
// Values are what volunteers typed in from each product's label. They are not checked by
// Open Food Facts or by this app beyond the sanity checks below, so the app labels them
// "Community label values" and links each product page.

import type { BaseUnit } from "@/lib/types";
import type { SeedFood, SeedServing } from "./foods";

/** The subset of an Open Food Facts API product that the import reads. */
export interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_fr?: string;
  product_name_en?: string;
  generic_name?: string;
  brands?: string | string[];
  product_quantity?: number | string;
  product_quantity_unit?: string;
  serving_quantity?: number | string;
  serving_quantity_unit?: string;
  nutriments?: Record<string, unknown>;
  categories_tags?: string[];
}

/** One checked product as stored in off-tunisia.json. */
export interface CuratedProduct {
  code: string;
  name: string;
  brand: string | null;
  baseUnit: BaseUnit;
  /** kcal, protein, carbohydrate, fat per 100 g or 100 ml. */
  per100: [number, number, number, number];
  /** null when the label gives no fibre value. */
  fibre: number | null;
  /** Whole pack, in the base unit. */
  pack: number | null;
  /** The label's serving size, in the base unit. */
  serving: number | null;
  /** Open Food Facts English category tags, without the "en:" prefix. */
  categories: string[];
}

const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const r2 = (n: number) => Math.round(n * 100) / 100;
const cleanText = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");

/** Checks one product; returns the curated record or the reason it was skipped. */
export function curateProduct(p: OffProduct): CuratedProduct | { skip: string } {
  const code = cleanText(p.code);
  if (!/^\d{4,20}$/.test(code)) return { skip: "no valid barcode" };
  const name = (cleanText(p.product_name_fr) || cleanText(p.product_name) || cleanText(p.product_name_en) || cleanText(p.generic_name)).slice(0, 80);
  if (!name) return { skip: "no product name" };

  const n = p.nutriments ?? {};
  const kj = num(n["energy-kj_100g"]) ?? num(n["energy_100g"]);
  const kcal = num(n["energy-kcal_100g"]) ?? (kj !== null ? kj / 4.184 : null);
  const protein = num(n["proteins_100g"]);
  const carbs = num(n["carbohydrates_100g"]);
  const fat = num(n["fat_100g"]);
  const fibre = num(n["fiber_100g"]);
  if (kcal === null || kcal <= 0) return { skip: "no energy value" };
  if (protein === null || carbs === null || fat === null) return { skip: "missing protein, carbohydrate or fat" };
  const values = [kcal, protein, carbs, fat, fibre ?? 0];
  if (values.some((v) => v < 0) || kcal > 900 || protein > 100 || carbs > 100 || fat > 100 || (fibre ?? 0) > 100) {
    return { skip: "impossible values" };
  }
  if (protein + carbs + fat > 105) return { skip: "impossible values" };
  // Labels round, and fibre/polyols/alcohol shift energy a little, so the check is loose:
  // it only catches values typed in the wrong field or per serving instead of per 100.
  const estimate = 4 * protein + 4 * carbs + 9 * fat + 2 * (fibre ?? 0);
  if (Math.abs(kcal - estimate) > 25 && Math.abs(kcal - estimate) / Math.max(kcal, estimate) > 0.35) {
    return { skip: "energy doesn't match protein, carbohydrate and fat" };
  }

  const unit = cleanText(p.product_quantity_unit).toLowerCase();
  const baseUnit: BaseUnit = unit === "ml" ? "ml" : "g";
  const pack = num(p.product_quantity);
  const serving = num(p.serving_quantity);
  const servingUnit = cleanText(p.serving_quantity_unit).toLowerCase();
  const brandList = Array.isArray(p.brands) ? p.brands : cleanText(p.brands).split(",");
  const brand = brandList.map((b) => cleanText(b).replace(/^[a-z]{2}:/, "")).find(Boolean) ?? null;

  return {
    code,
    name,
    brand: brand ? brand.slice(0, 60) : null,
    baseUnit,
    per100: [r2(kcal), r2(protein), r2(carbs), r2(fat)],
    fibre: fibre === null ? null : r2(fibre),
    pack: pack !== null && pack >= 1 && pack <= 5000 ? r2(pack) : null,
    serving: serving !== null && serving >= 1 && serving <= 2000 && (!servingUnit || servingUnit === baseUnit) ? r2(serving) : null,
    categories: (p.categories_tags ?? [])
      .filter((t) => typeof t === "string" && t.startsWith("en:"))
      .map((t) => t.slice(3))
      .slice(0, 15),
  };
}

const has = (cats: string[], ...names: string[]) => names.some((n) => cats.includes(n));

/**
 * Collections for a packaged product. Nutrition-based ones use fixed thresholds per 100
 * (protein ≥ 10 g supplying ≥ 20 % of energy, ≤ 60 kcal, fibre ≥ 6 g); the rest follow the
 * product's Open Food Facts categories.
 */
export function offTags(p: CuratedProduct): string[] {
  const [kcal, protein] = p.per100;
  const c = p.categories;
  const tags: string[] = [];
  if (protein >= 10 && protein * 4 >= 0.2 * kcal) tags.push("protein");
  if (kcal <= 60) tags.push("low-calorie");
  if ((p.fibre ?? 0) >= 6) tags.push("fibre");
  if (has(c, "olive-oils", "nuts", "nut-butters", "avocados")) tags.push("healthy-fats");
  if (has(c, "dairies", "milks", "yogurts", "cheeses", "fermented-milk-products", "dairy-desserts")) tags.push("dairy");
  if (has(c, "breads", "pastas", "rices", "couscous", "semolinas", "breakfast-cereals", "cereal-grains", "flours", "potatoes")) tags.push("carbs");
  return tags;
}

const EMOJI_BY_CATEGORY: [string[], string][] = [
  [["waters", "mineral-waters"], "💧"],
  [["coffees", "coffee-drinks"], "☕"],
  [["teas", "tea-based-beverages"], "🍵"],
  [["fruit-juices", "juices-and-nectars", "fruit-based-beverages"], "🧃"],
  [["sodas", "carbonated-drinks"], "🥤"],
  [["yogurts", "fermented-milk-products"], "🥣"],
  [["cheeses"], "🧀"],
  [["milks"], "🥛"],
  [["chocolates", "cocoa-and-its-products"], "🍫"],
  [["cakes", "pastries", "viennoiseries"], "🍰"],
  [["biscuits", "biscuits-and-cakes", "cookies"], "🍪"],
  [["breads"], "🍞"],
  [["pastas"], "🍝"],
  [["rices"], "🍚"],
  [["breakfast-cereals"], "🥣"],
  [["olive-oils", "vegetable-oils"], "🫒"],
  [["canned-fishes", "tunas", "sardines"], "🐟"],
  [["sauces", "condiments", "harissa", "tomato-pastes"], "🥫"],
  [["jams", "honeys", "spreads"], "🍯"],
  [["chips-and-fries", "crisps", "salty-snacks"], "🥨"],
  [["candies", "confectioneries", "sweets"], "🍬"],
  [["ice-creams"], "🍨"],
  [["meats", "poultries", "sausages"], "🍗"],
];

export function offEmoji(p: CuratedProduct): string {
  for (const [cats, emoji] of EMOJI_BY_CATEGORY) if (has(p.categories, ...cats)) return emoji;
  if (p.baseUnit === "ml") return "🥤";
  return "🛒";
}

export const offProductUrl = (code: string) => `https://world.openfoodfacts.org/product/${code}`;

export function offSeedFood(p: CuratedProduct): SeedFood {
  const unit = p.baseUnit;
  const servings: SeedServing[] = [];
  if (p.serving) servings.push({ name: "serving", amount: p.serving });
  if (p.pack && p.pack !== p.serving) servings.push({ name: "pack", amount: p.pack });
  servings.push({ name: `100 ${unit}`, amount: 100 });
  // Default: the label serving, else a small pack, else 100 g/ml.
  const defIndex = p.serving ? 0 : p.pack && p.pack <= 500 ? 0 : servings.length - 1;
  servings[defIndex] = { ...servings[defIndex], isDefault: true };
  const [kcal, protein, carbs, fat] = p.per100;
  return {
    id: `off-${p.code}`,
    name: p.name,
    brand: p.brand,
    baseUnit: unit,
    emoji: offEmoji(p),
    state: null,
    tags: offTags(p),
    per100: [kcal, protein, carbs, fat, p.fibre ?? 0],
    servings,
    dataSource: `Open Food Facts, barcode ${p.code}: ${offProductUrl(p.code)}`,
    verification: "community-label",
    description:
      "Packaged product. Values were typed in from the label by Open Food Facts contributors, so check them against your pack." +
      (p.fibre === null ? " The label data has no fibre value, so fibre counts as 0 g." : ""),
  };
}

export function offSeedFoods(products: CuratedProduct[]): SeedFood[] {
  return products.map(offSeedFood);
}
