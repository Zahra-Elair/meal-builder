// Nutritional calculation engine.
//
// All values are kept at full floating-point precision. Rounding happens only in the
// display helpers at the bottom of this file, so totals never accumulate rounding error.
//
// Core formula:  value = (selected amount / reference amount) × reference value
// with the reference amount fixed at 100 (g or ml) for every food in the database.

import type { BaseUnit, Food, ItemSelection, Nutrients, Serving } from "./types";
import { NUTRIENT_KEYS } from "./types";

export const REFERENCE_AMOUNT = 100;
export const KJ_PER_KCAL = 4.184;

export const ZERO: Nutrients = Object.freeze({ kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 });

function assertFiniteNonNegative(value: number, label: string) {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a finite, non-negative number (got ${value})`);
  }
}

/** Nutrients contained in `amount` (g or ml) of a food whose values are given per 100 units. */
export function nutrientsForAmount(per100: Nutrients, amount: number): Nutrients {
  assertFiniteNonNegative(amount, "amount");
  const factor = amount / REFERENCE_AMOUNT;
  return {
    kcal: per100.kcal * factor,
    protein: per100.protein * factor,
    carbs: per100.carbs * factor,
    fat: per100.fat * factor,
    fibre: per100.fibre * factor,
  };
}

/** Total base-unit amount of a selection: quantity × size of one portion. */
export function selectionAmount(sel: Pick<ItemSelection, "servingAmount" | "quantity">): number {
  assertFiniteNonNegative(sel.quantity, "quantity");
  assertFiniteNonNegative(sel.servingAmount, "servingAmount");
  return sel.quantity * sel.servingAmount;
}

/** Nutrients for an ingredient line (food + portion + quantity). */
export function nutrientsForSelection(food: Pick<Food, "per100">, sel: Pick<ItemSelection, "servingAmount" | "quantity">): Nutrients {
  return nutrientsForAmount(food.per100, selectionAmount(sel));
}

/** Nutrients for `quantity` × a named serving of a food. */
export function nutrientsForServing(food: Pick<Food, "per100">, serving: Pick<Serving, "amount">, quantity = 1): Nutrients {
  return nutrientsForSelection(food, { servingAmount: serving.amount, quantity });
}

export function addNutrients(a: Nutrients, b: Nutrients): Nutrients {
  return {
    kcal: a.kcal + b.kcal,
    protein: a.protein + b.protein,
    carbs: a.carbs + b.carbs,
    fat: a.fat + b.fat,
    fibre: a.fibre + b.fibre,
  };
}

/** Meal total = sum of each nutrient across all lines. */
export function sumNutrients(list: Iterable<Nutrients>): Nutrients {
  let total: Nutrients = { ...ZERO };
  for (const n of list) total = addNutrients(total, n);
  return total;
}

/**
 * Converts nutrient values printed for a label reference quantity (e.g. "per 125 g pot")
 * to the per-100 basis the database stores.
 */
export function toPer100(values: Nutrients, referenceAmount: number): Nutrients {
  if (!Number.isFinite(referenceAmount) || referenceAmount <= 0) {
    throw new RangeError("referenceAmount must be a positive number");
  }
  const factor = REFERENCE_AMOUNT / referenceAmount;
  const out = { ...ZERO };
  for (const key of NUTRIENT_KEYS) {
    assertFiniteNonNegative(values[key], key);
    out[key] = values[key] * factor;
  }
  return out;
}

/** Share of energy that comes from each macronutrient (Atwater factors 4/4/9 kcal per g). */
export function macroEnergySplit(n: Nutrients): { protein: number; carbs: number; fat: number } {
  const p = n.protein * 4;
  const c = n.carbs * 4;
  const f = n.fat * 9;
  const total = p + c + f;
  if (total <= 0) return { protein: 0, carbs: 0, fat: 0 };
  return { protein: p / total, carbs: c / total, fat: f / total };
}

export function findServing(food: Food, servingId: string | null): Serving | undefined {
  if (servingId === null) return undefined;
  return food.servings.find((s) => s.id === servingId);
}

export function defaultServing(food: Food): Serving {
  return food.servings.find((s) => s.id === food.defaultServingId) ?? food.servings[0];
}

// ---------------------------------------------------------------------------
// Display helpers (rounding happens ONLY here)
// ---------------------------------------------------------------------------

/** Round half away from zero to `decimals` places, tolerant of binary floating error (1.005 → 1.01). */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const scaled = Math.abs(value) * factor;
  const rounded = Math.round(Number((scaled).toPrecision(12)));
  return (Math.sign(value) || 1) * (rounded / factor) + 0; // `+ 0` normalises -0 to 0
}

/** Calories: whole numbers for display. */
export function displayKcal(kcal: number): number {
  return roundTo(kcal, 0);
}

/** Macronutrients and fibre: one decimal place for display. */
export function displayGrams(grams: number): number {
  return roundTo(grams, 1);
}

export function kcalToKj(kcal: number): number {
  return kcal * KJ_PER_KCAL;
}

/** Formats a base-unit amount: 182 → "182 g", 257.5 → "257.5 ml". */
export function formatAmount(amount: number, unit: BaseUnit): string {
  return `${formatNumber(roundTo(amount, 1))} ${unit}`;
}

export function formatNumber(n: number, maxDecimals = 1): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: maxDecimals, minimumFractionDigits: 0 });
}

/** "1 medium apple", "2 slices"… plain pluralisation of the serving name for quantities ≠ 1. */
export function formatQuantity(quantity: number): string {
  const fractions: Record<string, string> = { "0.25": "¼", "0.5": "½", "0.75": "¾" };
  const whole = Math.floor(quantity);
  const frac = roundTo(quantity - whole, 2);
  const fracGlyph = fractions[String(frac)];
  if (fracGlyph) return whole > 0 ? `${whole}${fracGlyph}` : fracGlyph;
  return formatNumber(quantity, 2);
}

/** Label for one line: "2 × large egg (100 g)" or "Custom (125 g)". */
export function describeSelection(
  food: Pick<Food, "baseUnit" | "servings">,
  sel: Pick<ItemSelection, "servingId" | "servingAmount" | "quantity">,
): string {
  const total = formatAmount(selectionAmount(sel), food.baseUnit);
  if (sel.servingId === null) {
    return sel.quantity === 1 ? total : `${formatQuantity(sel.quantity)} × ${formatAmount(sel.servingAmount, food.baseUnit)} (${total})`;
  }
  const serving = food.servings.find((s) => s.id === sel.servingId);
  const name = serving?.name ?? "serving";
  if (isUnitServing(name, food.baseUnit)) return total;
  return sel.quantity === 1 ? `1 ${name} · ${total}` : `${formatQuantity(sel.quantity)} × ${name} · ${total}`;
}

/** Servings like "100 g" or "g" already describe weight, so we avoid "1 100 g (100 g)". */
export function isUnitServing(name: string, unit: BaseUnit): boolean {
  return new RegExp(`^\\d*\\.?\\d*\\s*${unit}$`).test(name.trim());
}

/** True when the serving's name already states its amount, e.g. "100 g" or "handful (28 g)". */
export function namesItsAmount(name: string, unit: BaseUnit): boolean {
  return isUnitServing(name, unit) || /\(\s*\d[^)]*\)\s*$/.test(name);
}

export function servingOptionLabel(serving: Serving, unit: BaseUnit): string {
  if (namesItsAmount(serving.name, unit)) return serving.name;
  return `${serving.name} (${formatAmount(serving.amount, unit)})`;
}
