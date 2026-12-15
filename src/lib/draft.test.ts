import { describe, expect, it } from "vitest";
import { draftReducer, draftTotals, emptyDraft, itemsPayload, resolveLines } from "./draft";
import type { Food, LoggedMeal } from "./types";

function makeFood(id: string, per100: Food["per100"], servings: [string, number][]): Food {
  return {
    id, name: id, brand: null, description: null, emoji: "", imageUrl: null, baseUnit: "g", per100, tags: [], state: null,
    dataSource: "test", verification: "reference", isCustom: false,
    servings: servings.map(([name, amount], i) => ({ id: `${id}:${i}`, foodId: id, name, amount, isDefault: i === 0 })),
    defaultServingId: `${id}:0`,
  };
}

const egg = makeFood("egg", { kcal: 155, protein: 12.58, carbs: 1.12, fat: 10.61, fibre: 0 }, [["large egg", 50], ["100 g", 100]]);
const skyr = makeFood("skyr", { kcal: 63, protein: 11, carbs: 4, fat: 0.2, fibre: 0 }, [["pot", 150]]);
const foods = new Map([egg, skyr].map((f) => [f.id, f]));

describe("draft reducer", () => {
  it("adds foods with their default serving and merges repeated adds", () => {
    let d = emptyDraft("breakfast", "2026-12-15");
    d = draftReducer(d, { type: "add", food: egg });
    d = draftReducer(d, { type: "add", food: egg });
    d = draftReducer(d, { type: "add", food: skyr });
    expect(d.items).toHaveLength(2);
    expect(d.items[0]).toMatchObject({ foodId: "egg", servingId: "egg:0", servingAmount: 50, quantity: 2 });
    const totals = draftTotals(resolveLines(d.items, foods));
    expect(totals.kcal).toBeCloseTo(155 + 94.5);
  });

  it("updates totals immediately when quantity, serving or items change", () => {
    let d = draftReducer(emptyDraft("lunch", "2026-12-15"), { type: "add", food: egg });
    const key = d.items[0].key;
    d = draftReducer(d, { type: "setQuantity", key, quantity: 3 });
    expect(draftTotals(resolveLines(d.items, foods)).kcal).toBeCloseTo(232.5);
    d = draftReducer(d, { type: "setServing", key, servingId: null, servingAmount: 60 });
    expect(draftTotals(resolveLines(d.items, foods)).kcal).toBeCloseTo(279); // 3 × 60 g
    d = draftReducer(d, { type: "remove", key });
    expect(draftTotals(resolveLines(d.items, foods)).kcal).toBe(0);
  });

  it("ignores invalid quantities", () => {
    let d = draftReducer(emptyDraft("lunch", "2026-12-15"), { type: "add", food: egg });
    const before = d;
    d = draftReducer(d, { type: "setQuantity", key: d.items[0].key, quantity: 0 });
    d = draftReducer(d, { type: "setQuantity", key: d.items[0].key, quantity: Number.NaN });
    expect(d).toBe(before);
  });

  it("renames with the meal type only while the name is a default", () => {
    let d = emptyDraft("breakfast", "2026-12-15");
    d = draftReducer(d, { type: "setMealType", mealType: "dinner" });
    expect(d.name).toBe("Dinner");
    d = draftReducer(d, { type: "setName", name: "Tuna and eggs" });
    d = draftReducer(d, { type: "setMealType", mealType: "lunch" });
    expect(d.name).toBe("Tuna and eggs");
  });

  it("loading a saved meal as a copy does not mark it for editing", () => {
    const saved = { id: "s1", name: "My usual", description: null, mealType: "custom" as const, createdAt: "", updatedAt: "",
      items: [{ id: "i", foodId: "egg", servingId: "egg:0", servingAmount: 50, quantity: 2 }] };
    const copy = draftReducer(emptyDraft("lunch", "2026-12-15"), { type: "loadSaved", saved, mode: "copy", mealType: "lunch", date: "2026-12-15" });
    expect(copy.editing).toBeNull();
    expect(copy.mealType).toBe("lunch");
    const edit = draftReducer(copy, { type: "loadSaved", saved, mode: "edit", mealType: "lunch", date: "2026-12-15" });
    expect(edit.editing).toEqual({ kind: "saved", id: "s1", name: "My usual" });
  });

  it("keeps a snapshot so meals with since-deleted foods still total correctly", () => {
    const meal: LoggedMeal = {
      id: "m1", name: "Snack", mealType: "snack", date: "2026-12-15", createdAt: "", updatedAt: "",
      totals: { kcal: 200, protein: 20, carbs: 20, fat: 5, fibre: 2 },
      items: [{ id: "x", foodId: "gone", servingId: null, servingAmount: 50, quantity: 1, foodName: "Bar", foodEmoji: "🍫", baseUnit: "g",
        servingLabel: "50 g", nutrients: { kcal: 200, protein: 20, carbs: 20, fat: 5, fibre: 2 } }],
    };
    const d = draftReducer(emptyDraft("snack", "2026-12-15"), { type: "loadMeal", meal });
    const lines = resolveLines(d.items, foods);
    expect(lines[0].name).toBe("Bar");
    expect(draftTotals(lines).kcal).toBeCloseTo(200);
    const doubled = draftReducer(d, { type: "setQuantity", key: d.items[0].key, quantity: 2 });
    expect(draftTotals(resolveLines(doubled.items, foods)).protein).toBeCloseTo(40);
  });

  it("only sends custom amounts to the API", () => {
    let d = draftReducer(emptyDraft("lunch", "2026-12-15"), { type: "add", food: egg });
    d = draftReducer(d, { type: "add", food: skyr, servingId: null, servingAmount: 170 });
    expect(itemsPayload(d.items)).toEqual([
      { foodId: "egg", servingId: "egg:0", servingAmount: undefined, quantity: 1 },
      { foodId: "skyr", servingId: null, servingAmount: 170, quantity: 1 },
    ]);
  });
});
