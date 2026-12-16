// Turning a described recipe ("my couscous: 500 g lamb, 2 carrots… for 6") into ingredient
// amounts for the whole pot.
//
// The AI reader (src/server/ai.ts) matches ingredients to library foods and estimates amounts
// that aren't stated. For an ingredient the library doesn't have, it also estimates per-100 g
// values; those are checked for plausibility and always shown to the user as "AI estimate".
// The basic reader (`parseRecipeText`) works without AI using library search only.

import { parseMealText, rankFoods } from "./meal-text";
import { MAX_INGREDIENT_AMOUNT, MAX_PORTIONS, MAX_RECIPE_INGREDIENTS, plausiblePer100 } from "./recipe";
import type { Food, Nutrients } from "./types";

export interface RecipeLine {
  /** Words from the description this ingredient came from. */
  text: string;
  /** Library food, or null for an estimated or unmatched ingredient. */
  foodId: string | null;
  /** Grams (or ml) for the whole recipe; 0 when unknown. */
  amount: number;
  /** True when the amount was estimated rather than stated. */
  amountEstimated: boolean;
  /** AI-estimated values for an ingredient the library doesn't have. */
  estimate: { name: string; per100: Nutrients } | null;
  /** Other likely library foods, best first. */
  alternatives: string[];
}

export interface RecipeDraft {
  name: string;
  portions: number;
  portionsEstimated: boolean;
  lines: RecipeLine[];
}

const DEFAULT_PORTIONS = 4;

/** Ingredients may be any food except another recipe. */
export const ingredientFoods = (foods: Food[]) => foods.filter((f) => !f.recipe);

const PORTIONS_RE = /\b(?:serves|for|feeds|makes)\s+(\d{1,2})\b|\b(\d{1,2})\s*(?:portions?|servings?|people|persons?|personnes?|parts?|plates?)\b/i;

export function portionsInText(text: string): number | null {
  const m = PORTIONS_RE.exec(text);
  const n = m ? Number(m[1] ?? m[2]) : NaN;
  return n >= 1 && n <= MAX_PORTIONS ? n : null;
}

function nameFromText(text: string): string {
  const head = text.split(/[:\n]/)[0].trim();
  const name = head.length > 0 && head.length <= 60 && head !== text.trim() ? head : "My recipe";
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Without AI: library search over each listed ingredient; counts use the food's default portion. */
export function parseRecipeText(text: string, foods: Food[]): RecipeDraft {
  const pool = ingredientFoods(foods);
  const body = text.includes(":") ? text.slice(text.indexOf(":") + 1) : text;
  const cleaned = body.replace(PORTIONS_RE, " ");
  const lines = parseMealText(cleaned, pool)
    .slice(0, MAX_RECIPE_INGREDIENTS)
    .map(
      (item): RecipeLine => ({
        text: item.text,
        foodId: item.foodId,
        amount: item.foodId ? Math.round(item.servingAmount * item.quantity * 10) / 10 : 0,
        amountEstimated: item.servingId !== null,
        estimate: null,
        alternatives: item.alternatives,
      }),
    );
  const portions = portionsInText(text);
  return { name: nameFromText(text), portions: portions ?? DEFAULT_PORTIONS, portionsEstimated: portions === null, lines };
}

// ---------------------------------------------------------------------------- AI reader output

const positive = (v: unknown, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.min(v, max) : null;

/**
 * Checks the model's answer: food ids must exist (and not be recipes), amounts are clamped,
 * estimates must pass the plausibility checks, alternatives come from the app's own search.
 */
export function fromAiRecipe(raw: unknown, foods: Food[], text: string): RecipeDraft {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const pool = ingredientFoods(foods);
  const byId = new Map(pool.map((f) => [f.id, f]));
  const items = Array.isArray(o.items) ? o.items.slice(0, MAX_RECIPE_INGREDIENTS) : [];

  const lines = items.flatMap((item): RecipeLine[] => {
    if (!item || typeof item !== "object") return [];
    const it = item as Record<string, unknown>;
    const label = typeof it.text === "string" ? it.text.trim().slice(0, 120) : "";
    const food = typeof it.foodId === "string" ? byId.get(it.foodId) : undefined;
    const grams = positive(it.grams, MAX_INGREDIENT_AMOUNT);
    const ranked = label ? rankFoods(pool, label) : [];
    const amountEstimated = it.gramsStated !== true;
    if (food) {
      const amount = grams ?? food.servings.find((s) => s.id === food.defaultServingId)?.amount ?? 100;
      return [{ text: label || food.name, foodId: food.id, amount, amountEstimated: grams === null || amountEstimated, estimate: null, alternatives: ranked.filter((f) => f.id !== food.id).slice(0, 4).map((f) => f.id) }];
    }
    const est = it.estimate && typeof it.estimate === "object" ? (it.estimate as Record<string, unknown>) : null;
    const per100 = est ? plausiblePer100(est) : null;
    const rawName = est && typeof est.name === "string" && est.name.trim() ? est.name.trim().slice(0, 80) : label;
    const estName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
    if (!label && !estName) return [];
    return [
      {
        text: label || estName,
        foodId: null,
        amount: grams ?? 0,
        amountEstimated,
        estimate: per100 && estName ? { name: estName, per100 } : null,
        alternatives: ranked.slice(0, 4).map((f) => f.id),
      },
    ];
  });

  const stated = portionsInText(text);
  const aiPortions = positive(o.portions, MAX_PORTIONS);
  const portions = stated ?? (aiPortions ? Math.max(1, Math.round(aiPortions)) : DEFAULT_PORTIONS);
  const name = typeof o.name === "string" && o.name.trim() ? o.name.trim().slice(0, 80) : nameFromText(text);
  return { name, portions, portionsEstimated: stated === null && o.portionsStated !== true, lines };
}
