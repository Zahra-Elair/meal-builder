import { describe, expect, it } from "vitest";
import { searchFoods } from "./search";
import { SEED_FOODS } from "@/data/foods";
import type { Food } from "./types";

const foods: Food[] = SEED_FOODS.map((s) => ({
  id: s.id, name: s.name, brand: null, description: null, emoji: s.emoji, imageUrl: null, baseUnit: "g",
  per100: { kcal: s.per100[0], protein: s.per100[1], carbs: s.per100[2], fat: s.per100[3], fibre: s.per100[4] },
  tags: s.tags, state: s.state, dataSource: s.dataSource, verification: s.verification, isCustom: false, servings: [], defaultServingId: "",
}));

const ids = (q: string) => searchFoods(foods, q).map((f) => f.id);

describe("food search", () => {
  it("matches partial words, any case", () => {
    expect(ids("chick")).toEqual(expect.arrayContaining(["chicken-breast-cooked", "chickpeas"]));
    expect(ids("BROC")[0]).toBe("broccoli");
  });

  it("ranks name-prefix matches first", () => {
    expect(ids("egg")[0]).toMatch(/^egg/);
  });

  it("supports multiple words in any order", () => {
    expect(ids("breast roasted")).toEqual(expect.arrayContaining(["chicken-breast-cooked", "turkey-breast"]));
    expect(ids("roasted breast chicken")).toEqual(["chicken-breast-cooked"]);
  });

  it("tolerates a small typo", () => {
    expect(ids("brocoli")).toContain("broccoli");
    expect(ids("yoghurt")).toEqual(expect.arrayContaining(["yogurt-plain", "greek-yogurt-0"]));
  });

  it("does not match inside unrelated collection names", () => {
    const res = ids("aple");
    expect(res[0]).toBe("apple");
    expect(res).not.toContain("eggplant");
    expect(res).not.toContain("olive-oil");
  });

  it("matches inside food names", () => {
    expect(ids("berr")).toContain("strawberries");
  });

  it("knows common synonyms", () => {
    expect(ids("courgette")).toContain("zucchini");
    expect(ids("prawns")).toContain("shrimp-cooked");
  });

  it("matches category names", () => {
    expect(ids("healthy fats")).toContain("olive-oil");
  });

  it("returns nothing for nonsense", () => {
    expect(ids("xqzv")).toEqual([]);
  });
});
