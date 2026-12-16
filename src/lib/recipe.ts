// Recipes are foods made of other foods. Their nutrition is the sum of the ingredients,
// weighed as they go into the pot, and one portion is the whole recipe divided by the number
// of portions. Cooking changes the weight (water evaporates or is absorbed) but not the
// energy or macros, so portions are exact while "100 g" of the cooked dish would not be:
// recipe foods therefore offer portions only.

import { nutrientsForAmount, roundTo, sumNutrients } from "./nutrition";
import type { BaseUnit, Food, Nutrients, Recipe, RecipeIngredient } from "./types";

export const MAX_RECIPE_TEXT = 2000;
export const MAX_RECIPE_INGREDIENTS = 40;
export const MAX_PORTIONS = 50;
export const MAX_INGREDIENT_AMOUNT = 10_000;

export function ingredientFromFood(food: Pick<Food, "id" | "name" | "baseUnit" | "per100">, amount: number): RecipeIngredient {
  return { foodId: food.id, name: food.name, amount, unit: food.baseUnit, nutrients: nutrientsForAmount(food.per100, amount), estimated: false };
}

export function estimatedIngredient(name: string, amount: number, per100: Nutrients, unit: BaseUnit = "g"): RecipeIngredient {
  return { foodId: null, name, amount, unit, nutrients: nutrientsForAmount(per100, amount), estimated: true };
}

export const recipeWeight = (r: Pick<Recipe, "ingredients">) => r.ingredients.reduce((sum, i) => sum + i.amount, 0);
export const recipeTotals = (r: Pick<Recipe, "ingredients">): Nutrients => sumNutrients(r.ingredients.map((i) => i.nutrients));

export function perPortion(r: Recipe): Nutrients {
  const t = recipeTotals(r);
  const n = Math.max(1, r.portions);
  return { kcal: t.kcal / n, protein: t.protein / n, carbs: t.carbs / n, fat: t.fat / n, fibre: t.fibre / n };
}

/** Values per 100 g of ingredients (what the library stores), and the two ways to serve it. */
export function recipeFoodValues(r: Recipe): { per100: Nutrients; servings: { name: string; amount: number; isDefault: boolean }[] } {
  const weight = recipeWeight(r);
  if (weight <= 0) throw new Error("A recipe needs at least one ingredient with an amount");
  const t = recipeTotals(r);
  const f = 100 / weight;
  const per100 = { kcal: t.kcal * f, protein: t.protein * f, carbs: t.carbs * f, fat: t.fat * f, fibre: t.fibre * f };
  const portion = roundTo(weight / r.portions, 1);
  return {
    per100,
    servings: [
      { name: r.portions === 1 ? "portion (whole recipe)" : `portion (1/${r.portions} of the recipe)`, amount: portion, isDefault: true },
      ...(r.portions > 1 ? [{ name: "whole recipe", amount: roundTo(weight, 1), isDefault: false }] : []),
    ],
  };
}

export const RECIPE_STATE = "recipe";

export function recipeNote(r: Recipe): string {
  const estimated = r.ingredients.filter((i) => i.estimated).length;
  return [
    `Makes ${r.portions} ${r.portions === 1 ? "portion" : "portions"}. Values are the sum of the ingredients as they go into the pot, divided by the number of portions; cooking changes the weight, not the calories.`,
    estimated ? `${estimated} ${estimated === 1 ? "ingredient was" : "ingredients were"} estimated by AI because the library doesn't have ${estimated === 1 ? "it" : "them"}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Plausibility checks for per-100 g values (used on AI estimates). Returns cleaned values or null. */
export function plausiblePer100(raw: Partial<Record<keyof Nutrients, unknown>>): Nutrients | null {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
  const kcal = num(raw.kcal), protein = num(raw.protein), carbs = num(raw.carbs), fat = num(raw.fat);
  const fibre = num(raw.fibre) ?? 0;
  if (kcal === null || protein === null || carbs === null || fat === null) return null;
  if (kcal > 900 || protein > 100 || carbs > 100 || fat > 100 || fibre > 100 || protein + carbs + fat > 105) return null;
  // Energy must agree with the macros; if the model's kcal is off, trust the macros.
  const fromMacros = 4 * protein + 4 * carbs + 9 * fat + 2 * fibre;
  const off = Math.abs(kcal - fromMacros);
  return { kcal: off > 25 && off > fromMacros * 0.3 ? fromMacros : kcal, protein, carbs, fat, fibre };
}
