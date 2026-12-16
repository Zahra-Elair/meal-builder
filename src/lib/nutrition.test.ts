import { describe, expect, it } from "vitest";
import {
  servingOptionLabel,
  describeSelection,
  displayGrams,
  displayKcal,
  formatQuantity,
  macroEnergySplit,
  nutrientsForAmount,
  nutrientsForSelection,
  nutrientsForServing,
  roundTo,
  selectionAmount,
  sumNutrients,
  toPer100,
} from "./nutrition";
import type { Food, Nutrients } from "./types";

const egg: Food = {
  id: "egg",
  name: "Egg, hard-boiled",
  brand: null,
  description: null,
  emoji: "🥚",
  imageUrl: null,
  baseUnit: "g",
  per100: { kcal: 155, protein: 12.58, carbs: 1.12, fat: 10.61, fibre: 0 },
  tags: ["protein"],
  state: "cooked",
  dataSource: "test",
  verification: "reference",
  isCustom: false,
  servings: [
    { id: "egg:large", foodId: "egg", name: "large egg", amount: 50, isDefault: true },
    { id: "egg:100g", foodId: "egg", name: "100 g", amount: 100, isDefault: false },
  ],
  defaultServingId: "egg:large",
};

const skyr = { per100: { kcal: 63, protein: 11, carbs: 4, fat: 0.2, fibre: 0 } };
const apple = { per100: { kcal: 52, protein: 0.26, carbs: 13.81, fat: 0.17, fibre: 2.4 } };

function expectClose(actual: Nutrients, expected: Nutrients, digits = 9) {
  for (const k of Object.keys(expected) as (keyof Nutrients)[]) expect(actual[k]).toBeCloseTo(expected[k], digits);
}

describe("nutrientsForAmount", () => {
  it("returns the per-100 values for exactly 100 units", () => {
    expectClose(nutrientsForAmount(egg.per100, 100), egg.per100);
  });

  it("scales linearly: value = amount / 100 × per100", () => {
    expectClose(nutrientsForAmount(egg.per100, 50), { kcal: 77.5, protein: 6.29, carbs: 0.56, fat: 5.305, fibre: 0 });
    expectClose(nutrientsForAmount(apple.per100, 182), { kcal: 94.64, protein: 0.4732, carbs: 25.1342, fat: 0.3094, fibre: 4.368 });
  });

  it("returns zero for zero amount", () => {
    expectClose(nutrientsForAmount(egg.per100, 0), { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 });
  });

  it("rejects negative or non-finite amounts", () => {
    expect(() => nutrientsForAmount(egg.per100, -1)).toThrow(RangeError);
    expect(() => nutrientsForAmount(egg.per100, Number.NaN)).toThrow(RangeError);
    expect(() => nutrientsForAmount(egg.per100, Infinity)).toThrow(RangeError);
  });
});

describe("portion conversions", () => {
  it("2 large eggs of 50 g = 100 g worth of egg", () => {
    const two = nutrientsForServing(egg, egg.servings[0], 2);
    expectClose(two, egg.per100);
    expect(selectionAmount({ servingAmount: 50, quantity: 2 })).toBe(100);
  });

  it("supports fractional quantities (½ pot)", () => {
    const halfPot = nutrientsForSelection(skyr, { servingAmount: 150, quantity: 0.5 });
    expect(halfPot.kcal).toBeCloseTo(47.25, 10);
    expect(halfPot.protein).toBeCloseTo(8.25, 10);
  });

  it("uses the actual package weight for custom servings", () => {
    // A 170 g pot instead of the assumed 150 g one.
    const pot = nutrientsForSelection(skyr, { servingAmount: 170, quantity: 1 });
    expect(pot.kcal).toBeCloseTo(107.1, 10);
    expect(pot.protein).toBeCloseTo(18.7, 10);
  });

  it("quantity × serving equals the same total weight entered directly", () => {
    const viaServing = nutrientsForSelection(apple, { servingAmount: 182, quantity: 3 });
    const viaGrams = nutrientsForSelection(apple, { servingAmount: 1, quantity: 546 });
    expectClose(viaServing, viaGrams);
  });
});

describe("meal totals", () => {
  it("sums every nutrient across items (spec example: 2 eggs + 1 skyr + 1 apple)", () => {
    const items = [
      nutrientsForServing(egg, { amount: 50 }, 2),
      nutrientsForSelection(skyr, { servingAmount: 150, quantity: 1 }),
      nutrientsForSelection(apple, { servingAmount: 182, quantity: 1 }),
    ];
    const total = sumNutrients(items);
    // 155 + 94.5 + 94.64
    expect(total.kcal).toBeCloseTo(344.14, 9);
    // 12.58 + 16.5 + 0.4732
    expect(total.protein).toBeCloseTo(29.5532, 9);
    expect(total.carbs).toBeCloseTo(1.12 + 6 + 25.1342, 9);
    expect(total.fat).toBeCloseTo(10.61 + 0.3 + 0.3094, 9);
    expect(total.fibre).toBeCloseTo(4.368, 9);
    expect(displayKcal(total.kcal)).toBe(344);
    expect(displayGrams(total.protein)).toBe(29.6);
  });

  it("an empty meal is all zeros", () => {
    expectClose(sumNutrients([]), { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 });
  });

  it("keeps full precision internally so rounding errors don't accumulate", () => {
    // 10 items of 0.04 g protein each: rounding each to 0.0 first would give 0, the truth is 0.4.
    const tiny = Array.from({ length: 10 }, () => ({ kcal: 0.4, protein: 0.04, carbs: 0, fat: 0, fibre: 0 }));
    const total = sumNutrients(tiny);
    expect(displayGrams(total.protein)).toBe(0.4);
    expect(displayKcal(total.kcal)).toBe(4);
  });

  it("removing an item reduces the total by exactly that item", () => {
    const a = nutrientsForServing(egg, { amount: 50 }, 1);
    const b = nutrientsForSelection(apple, { servingAmount: 182, quantity: 1 });
    expect(sumNutrients([a, b]).kcal - sumNutrients([a]).kcal).toBeCloseTo(b.kcal, 10);
  });
});

describe("toPer100 (label conversion)", () => {
  it("converts per-serving label values to per 100", () => {
    // Spec example: a yogurt with 120 kcal, 5 g protein, 20 g carbs, 2 g fat per 125 g pot.
    const per100 = toPer100({ kcal: 120, protein: 5, carbs: 20, fat: 2, fibre: 0 }, 125);
    expectClose(per100, { kcal: 96, protein: 4, carbs: 16, fat: 1.6, fibre: 0 });
    // …and back again: one 125 g pot reproduces the label exactly.
    expectClose(nutrientsForAmount(per100, 125), { kcal: 120, protein: 5, carbs: 20, fat: 2, fibre: 0 });
  });

  it("is the identity for a 100 reference", () => {
    expectClose(toPer100(egg.per100, 100), egg.per100);
  });

  it("rejects invalid reference amounts and negative values", () => {
    expect(() => toPer100(egg.per100, 0)).toThrow(RangeError);
    expect(() => toPer100({ ...egg.per100, fat: -1 }, 100)).toThrow(RangeError);
  });
});

describe("display rounding", () => {
  it("calories are whole numbers", () => {
    expect(displayKcal(77.5)).toBe(78);
    expect(displayKcal(77.49)).toBe(77);
    expect(displayKcal(0.4)).toBe(0);
  });

  it("grams have one decimal place", () => {
    expect(displayGrams(6.29)).toBe(6.3);
    expect(displayGrams(5.305)).toBe(5.3);
    expect(displayGrams(0.05)).toBe(0.1);
  });

  it("handles binary floating point edge cases", () => {
    expect(roundTo(1.005, 2)).toBe(1.01);
    expect(roundTo(2.675, 2)).toBe(2.68);
    expect(roundTo(0.1 + 0.2, 1)).toBe(0.3);
    expect(Object.is(roundTo(-0.01, 1), 0)).toBe(true);
  });
});

describe("macroEnergySplit", () => {
  it("splits energy using 4/4/9 kcal per gram", () => {
    const s = macroEnergySplit({ kcal: 0, protein: 10, carbs: 10, fat: 0, fibre: 0 });
    expect(s.protein).toBeCloseTo(0.5);
    expect(s.carbs).toBeCloseTo(0.5);
    expect(s.fat).toBe(0);
  });

  it("returns zeros when there are no macros", () => {
    expect(macroEnergySplit({ kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 })).toEqual({ protein: 0, carbs: 0, fat: 0 });
  });
});

describe("labels", () => {
  it("describes named servings and custom weights", () => {
    expect(describeSelection(egg, { servingId: "egg:large", servingAmount: 50, quantity: 2 })).toBe("2 × large egg · 100 g");
    expect(describeSelection(egg, { servingId: "egg:100g", servingAmount: 100, quantity: 1.5 })).toBe("150 g");
    expect(describeSelection(egg, { servingId: null, servingAmount: 125, quantity: 1 })).toBe("125 g");
    expect(describeSelection(egg, { servingId: null, servingAmount: 125, quantity: 2 })).toBe("2 × 125 g (250 g)");
  });

  it("formats common fractions", () => {
    expect(formatQuantity(0.5)).toBe("½");
    expect(formatQuantity(1.5)).toBe("1½");
    expect(formatQuantity(2)).toBe("2");
    expect(formatQuantity(1.3)).toBe("1.3");
  });
});

describe("servingOptionLabel", () => {
  it("does not repeat an amount the name already gives", () => {
    expect(servingOptionLabel({ id: "h", foodId: "x", name: "handful (28 g)", amount: 28, isDefault: true }, "g")).toBe("handful (28 g)");
    expect(servingOptionLabel({ id: "e", foodId: "x", name: "large egg", amount: 50, isDefault: false }, "g")).toBe("large egg (50 g)");
  });
});
