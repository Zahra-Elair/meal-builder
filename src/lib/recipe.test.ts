import { describe, expect, it } from "vitest";
import { estimatedIngredient, ingredientFromFood, perPortion, plausiblePer100, recipeFoodValues, recipeTotals } from "./recipe";
import type { Recipe } from "./types";

const rice = { id: "rice", name: "Rice, dry", baseUnit: "g" as const, per100: { kcal: 360, protein: 7, carbs: 80, fat: 1, fibre: 1 } };
const oil = { id: "oil", name: "Oil", baseUnit: "g" as const, per100: { kcal: 884, protein: 0, carbs: 0, fat: 100, fibre: 0 } };

describe("recipe maths", () => {
  const recipe: Recipe = { portions: 4, ingredients: [ingredientFromFood(rice, 400), ingredientFromFood(oil, 40)] };

  it("adds the ingredients and divides into portions", () => {
    expect(recipeTotals(recipe).kcal).toBeCloseTo(1440 + 353.6);
    expect(perPortion(recipe).kcal).toBeCloseTo((1440 + 353.6) / 4);
    expect(perPortion(recipe).fat).toBeCloseTo((4 + 40) / 4);
  });

  it("stores per-100 g of ingredients, with a portion serving that gives the same numbers", () => {
    const { per100, servings } = recipeFoodValues(recipe);
    expect(servings[0]).toMatchObject({ name: "portion (1/4 of the recipe)", amount: 110, isDefault: true });
    expect(servings[1]).toMatchObject({ name: "whole recipe", amount: 440 });
    expect((per100.kcal * servings[0].amount) / 100).toBeCloseTo(perPortion(recipe).kcal);
    expect(servings.some((s) => s.name === "100 g")).toBe(false);
  });

  it("keeps a one-portion recipe to a single serving", () => {
    const { servings } = recipeFoodValues({ portions: 1, ingredients: [ingredientFromFood(rice, 80)] });
    expect(servings).toEqual([{ name: "portion (whole recipe)", amount: 80, isDefault: true }]);
  });

  it("scales estimated ingredients the same way", () => {
    expect(estimatedIngredient("Grouper", 500, { kcal: 92, protein: 19, carbs: 0, fat: 1, fibre: 0 }).nutrients.kcal).toBe(460);
  });
});

describe("plausibility checks on estimates", () => {
  it("accepts sensible values and defaults missing fibre to 0", () => {
    expect(plausiblePer100({ kcal: 92, protein: 19.4, carbs: 0, fat: 1 })).toEqual({ kcal: 92, protein: 19.4, carbs: 0, fat: 1, fibre: 0 });
  });

  it("rejects impossible or missing values", () => {
    expect(plausiblePer100({ kcal: 2000, protein: 1, carbs: 1, fat: 1 })).toBeNull();
    expect(plausiblePer100({ kcal: 100, protein: 60, carbs: 60, fat: 1 })).toBeNull();
    expect(plausiblePer100({ kcal: 100, protein: -1, carbs: 1, fat: 1 })).toBeNull();
    expect(plausiblePer100({ kcal: 100, protein: "lots", carbs: 1, fat: 1 })).toBeNull();
  });

  it("trusts the macros when the energy disagrees with them", () => {
    expect(plausiblePer100({ kcal: 500, protein: 20, carbs: 0, fat: 2 })?.kcal).toBe(98);
  });
});
