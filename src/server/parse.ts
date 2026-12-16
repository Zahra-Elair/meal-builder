// Converts raw JSON bodies into validated repository inputs.
import type { CustomFoodInput, MealInput, RecipeInput, SavedMealInput } from "./repo";
import * as v from "./validate";
import { estimatedIngredient, ingredientFromFood, MAX_INGREDIENT_AMOUNT, MAX_PORTIONS, MAX_RECIPE_INGREDIENTS, plausiblePer100 } from "../lib/recipe";
import type { Food, Targets } from "../lib/types";

export function customFood(body: unknown): CustomFoodInput {
  const o = v.obj(body);
  const baseUnit = v.baseUnit(o.baseUnit ?? "g");
  const servingsRaw = Array.isArray(o.servings) ? o.servings : [];
  if (servingsRaw.length > 10) throw new v.ValidationError("Too many servings");
  const servings = servingsRaw.map((s, i) => {
    const so = v.obj(s, `serving ${i + 1}`);
    return {
      name: v.reqStr(so.name, "Serving name", 60),
      amount: v.num(so.amount, "Serving size", { positive: true, max: 10_000 }),
      isDefault: so.isDefault === true,
    };
  });
  const verification = o.verification === "user" ? "user" : "label";
  return {
    name: v.reqStr(o.name, "Name", 80),
    brand: v.str(o.brand, "Brand", { max: 80, optional: true }),
    description: v.str(o.description, "Notes", { max: 500, optional: true }),
    emoji: (v.str(o.emoji, "Icon", { max: 16, optional: true }) ?? "🍽️"),
    baseUnit,
    nutrients: v.nutrients(o.nutrients),
    referenceAmount: v.num(o.referenceAmount ?? 100, "Reference quantity", { positive: true, max: 10_000 }),
    tags: v.tags(o.tags),
    servings,
    verification,
  };
}

export function meal(body: unknown): MealInput {
  const o = v.obj(body);
  return {
    name: v.reqStr(o.name, "Meal name", 80),
    mealType: v.mealType(o.mealType),
    date: v.date(o.date),
    items: v.items(o.items),
  };
}

export function savedMeal(body: unknown): SavedMealInput {
  const o = v.obj(body);
  return {
    name: v.reqStr(o.name, "Name", 80),
    description: v.str(o.description, "Description", { max: 300, optional: true }),
    mealType: v.mealType(o.mealType ?? "custom"),
    items: v.items(o.items),
  };
}

export function targets(raw: unknown): Targets {
  const o = v.obj(raw, "targets");
  const out: Targets = {};
  const limits = { kcal: 20_000, protein: 1_000, carbs: 2_000, fat: 1_000, fibre: 500 } as const;
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const val = o[key];
    if (val === undefined || val === null || val === "") continue;
    out[key] = v.num(val, `${key} target`, { positive: true, max: limits[key] });
  }
  return out;
}

/**
 * A user's recipe. Library ingredients are re-valued here from the library (the browser only
 * sends ids and amounts); estimated ingredients must carry plausible per-100 g values.
 */
export function recipe(body: unknown, lookup: (id: string) => Food | null): RecipeInput {
  const o = v.obj(body);
  const raw = Array.isArray(o.ingredients) ? o.ingredients : [];
  if (raw.length === 0) throw new v.ValidationError("Add at least one ingredient");
  if (raw.length > MAX_RECIPE_INGREDIENTS) throw new v.ValidationError("Too many ingredients");
  const ingredients = raw.map((r, i) => {
    const io = v.obj(r, `ingredient ${i + 1}`);
    const amount = v.num(io.amount, `Amount of ingredient ${i + 1}`, { positive: true, max: MAX_INGREDIENT_AMOUNT });
    if (typeof io.foodId === "string" && io.foodId) {
      const food = lookup(io.foodId);
      if (!food) throw new v.ValidationError(`Ingredient ${i + 1} is not in the food library`);
      if (food.recipe) throw new v.ValidationError(`${food.name} is itself a recipe; add its ingredients instead`);
      return ingredientFromFood(food, amount);
    }
    const name = v.reqStr(io.name, `Name of ingredient ${i + 1}`, 80);
    const per100 = plausiblePer100(v.obj(io.per100, `values of ${name}`) as Record<string, unknown>);
    if (!per100) throw new v.ValidationError(`The values for ${name} don't look right`);
    return estimatedIngredient(name, amount, per100);
  });
  return {
    name: v.reqStr(o.name, "Recipe name", 80),
    emoji: v.str(o.emoji, "Icon", { max: 16, optional: true }) ?? "🍲",
    recipe: { portions: Math.round(v.num(o.portions, "Portions", { positive: true, max: MAX_PORTIONS })) || 1, ingredients },
  };
}
