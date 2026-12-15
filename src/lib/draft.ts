// The meal being built. Lives on the client (persisted to localStorage) so the builder works
// without an account and without saving first.

import { defaultServing, nutrientsForSelection, sumNutrients, ZERO } from "./nutrition";
import type { BaseUnit, Food, ItemSelection, LoggedMeal, MealType, Nutrients, SavedMeal } from "./types";

export interface DraftItem extends ItemSelection {
  key: string;
  /** Snapshot used when the food is no longer in the library (e.g. a deleted custom food). */
  fallback?: { name: string; emoji: string; baseUnit: BaseUnit; per100: Nutrients };
}

export type Editing = null | { kind: "meal"; id: string } | { kind: "saved"; id: string; name: string };

export interface Draft {
  name: string;
  mealType: MealType;
  date: string;
  items: DraftItem[];
  editing: Editing;
}

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
  custom: "Custom meal",
};

export type DraftAction =
  | { type: "add"; food: Food; servingId?: string | null; servingAmount?: number; quantity?: number }
  | { type: "setQuantity"; key: string; quantity: number }
  | { type: "setServing"; key: string; servingId: string | null; servingAmount: number }
  | { type: "remove"; key: string }
  | { type: "setName"; name: string }
  | { type: "setMealType"; mealType: MealType }
  | { type: "setDate"; date: string }
  | { type: "reset"; mealType: MealType; date: string }
  | { type: "loadMeal"; meal: LoggedMeal; mode?: "edit" | "copy"; date?: string }
  | { type: "loadSaved"; saved: SavedMeal; mode: "copy" | "edit"; mealType: MealType; date: string }
  | { type: "replace"; draft: Draft };

let counter = 0;
const newKey = () => `${Date.now().toString(36)}-${(counter++).toString(36)}`;

export function emptyDraft(mealType: MealType, date: string): Draft {
  return { name: MEAL_LABELS[mealType], mealType, date, items: [], editing: null };
}

export const MAX_QUANTITY = 1000;
const clampQuantity = (q: number) => Math.min(MAX_QUANTITY, Math.max(0.01, q));

export function draftReducer(state: Draft, action: DraftAction): Draft {
  switch (action.type) {
    case "add": {
      const serving = action.servingId === null ? null : action.food.servings.find((s) => s.id === action.servingId) ?? defaultServing(action.food);
      const servingId = serving ? serving.id : null;
      const servingAmount = serving ? serving.amount : action.servingAmount ?? 100;
      const quantity = clampQuantity(action.quantity ?? 1);
      // Adding the same food with the same portion again just increases the quantity.
      const existing = state.items.find((i) => i.foodId === action.food.id && i.servingId === servingId && i.servingAmount === servingAmount);
      if (existing) {
        return { ...state, items: state.items.map((i) => (i === existing ? { ...i, quantity: clampQuantity(i.quantity + quantity) } : i)) };
      }
      return { ...state, items: [...state.items, { key: newKey(), foodId: action.food.id, servingId, servingAmount, quantity }] };
    }
    case "setQuantity":
      if (!Number.isFinite(action.quantity) || action.quantity <= 0) return state;
      return { ...state, items: state.items.map((i) => (i.key === action.key ? { ...i, quantity: clampQuantity(action.quantity) } : i)) };
    case "setServing":
      if (!Number.isFinite(action.servingAmount) || action.servingAmount <= 0) return state;
      return {
        ...state,
        items: state.items.map((i) => (i.key === action.key ? { ...i, servingId: action.servingId, servingAmount: action.servingAmount } : i)),
      };
    case "remove":
      return { ...state, items: state.items.filter((i) => i.key !== action.key) };
    case "setName":
      return { ...state, name: action.name };
    case "setMealType": {
      // Keep a custom name; only follow the type when the name is still a default label.
      const isDefaultName = Object.values(MEAL_LABELS).includes(state.name) || state.name.trim() === "";
      return { ...state, mealType: action.mealType, name: isDefaultName ? MEAL_LABELS[action.mealType] : state.name };
    }
    case "setDate":
      return { ...state, date: action.date };
    case "reset":
      return emptyDraft(action.mealType, action.date);
    case "loadMeal":
      return {
        name: action.meal.name,
        mealType: action.meal.mealType,
        date: action.date ?? action.meal.date,
        editing: action.mode === "copy" ? null : { kind: "meal", id: action.meal.id },
        items: action.meal.items.map((i) => {
          const amount = i.servingAmount * i.quantity;
          const per = (v: number) => (amount > 0 ? (v * 100) / amount : 0);
          return {
            key: newKey(),
            foodId: i.foodId,
            servingId: i.servingId,
            servingAmount: i.servingAmount,
            quantity: i.quantity,
            fallback: {
              name: i.foodName,
              emoji: i.foodEmoji,
              baseUnit: i.baseUnit,
              per100: { kcal: per(i.nutrients.kcal), protein: per(i.nutrients.protein), carbs: per(i.nutrients.carbs), fat: per(i.nutrients.fat), fibre: per(i.nutrients.fibre) },
            },
          };
        }),
      };
    case "loadSaved":
      return {
        name: action.saved.name,
        mealType: action.saved.mealType === "custom" ? action.mealType : action.saved.mealType,
        date: action.date,
        editing: action.mode === "edit" ? { kind: "saved", id: action.saved.id, name: action.saved.name } : null,
        items: action.saved.items.map((i) => ({ key: newKey(), foodId: i.foodId, servingId: i.servingId, servingAmount: i.servingAmount, quantity: i.quantity })),
      };
    case "replace":
      return action.draft;
  }
}

export interface ResolvedLine {
  item: DraftItem;
  food: Food | null;
  name: string;
  emoji: string;
  baseUnit: BaseUnit;
  nutrients: Nutrients;
}

/** Joins draft items with library foods and computes each line's nutrients. */
export function resolveLines(items: DraftItem[], foodsById: Map<string, Food>): ResolvedLine[] {
  return items.map((item) => {
    const food = foodsById.get(item.foodId) ?? null;
    const per100 = food?.per100 ?? item.fallback?.per100;
    return {
      item,
      food,
      name: food?.name ?? item.fallback?.name ?? "Unavailable food",
      emoji: food?.emoji ?? item.fallback?.emoji ?? "",
      baseUnit: food?.baseUnit ?? item.fallback?.baseUnit ?? "g",
      nutrients: per100 ? nutrientsForSelection({ per100 }, item) : { ...ZERO },
    };
  });
}

export function draftTotals(lines: ResolvedLine[]): Nutrients {
  return sumNutrients(lines.map((l) => l.nutrients));
}

/** Payload for the meals / saved-meals API. */
export function itemsPayload(items: DraftItem[]) {
  return items.map((i) => ({ foodId: i.foodId, servingId: i.servingId, servingAmount: i.servingId === null ? i.servingAmount : undefined, quantity: i.quantity }));
}
