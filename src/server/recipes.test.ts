import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "./db";
import { registerUser } from "./auth";
import * as repo from "./repo";
import * as parse from "./parse";
import { readRecipeWithAi, type AiConfig } from "./ai";
import { SEED_FOODS } from "../data/foods";
import { TUNISIAN_RECIPES } from "../data/recipes";
import { perPortion } from "../lib/recipe";
import { fromAiRecipe, parseRecipeText, portionsInText } from "../lib/recipe-text";
import type { Food } from "../lib/types";

let foods: Food[];
beforeAll(() => {
  foods = repo.listFoods(openDatabase(":memory:"), null);
});
const byId = (id: string) => foods.find((f) => f.id === id)!;

describe("Tunisian recipes", () => {
  it("uses only library ingredients and gives plausible portions", () => {
    const ids = new Set(SEED_FOODS.map((f) => f.id));
    for (const r of TUNISIAN_RECIPES) {
      for (const [id] of r.ingredients) expect(ids.has(id), `${r.id}: ${id}`).toBe(true);
      const food = byId(r.id);
      expect(food.recipe?.ingredients).toHaveLength(r.ingredients.length);
      const kcal = perPortion(food.recipe!).kcal;
      expect(kcal, r.id).toBeGreaterThan(80);
      expect(kcal, r.id).toBeLessThan(1200);
      expect(food.servings[0].isDefault).toBe(true);
    }
  });

  it("stores values that match the sum of the ingredients", () => {
    const couscous = byId("recipe-couscous-lamb");
    const portion = couscous.servings.find((s) => s.id === couscous.defaultServingId)!;
    expect((couscous.per100.kcal * portion.amount) / 100).toBeCloseTo(perPortion(couscous.recipe!).kcal, 0);
  });
});

describe("basic recipe reader", () => {
  it("finds portions in the text", () => {
    expect(portionsInText("couscous for 6: ...")).toBe(6);
    expect(portionsInText("serves 4")).toBe(4);
    expect(portionsInText("3 personnes")).toBe(3);
    expect(portionsInText("500 g couscous")).toBeNull();
  });

  it("matches ingredients and never picks a recipe as an ingredient", () => {
    const draft = parseRecipeText("Lablabi for 2: 400 g chickpeas, 2 tbsp olive oil, 1 garlic clove", foods);
    expect(draft.name).toBe("Lablabi for 2");
    expect(draft.portions).toBe(2);
    expect(draft.lines.map((l) => l.foodId)).toEqual(["chickpeas", "olive-oil", "garlic"]);
    expect(draft.lines[0]).toMatchObject({ amount: 400, amountEstimated: false });
    expect(draft.lines[1].amount).toBeCloseTo(27, 0); // 2 tbsp
  });
});

describe("checking the AI's recipe", () => {
  it("keeps library matches, checks estimates and ignores invented ids", () => {
    const draft = fromAiRecipe(
      {
        name: "Fish couscous",
        portions: 5,
        portionsStated: false,
        items: [
          { text: "500 g couscous", foodId: "couscous-dry", grams: 500, gramsStated: true },
          { text: "1 kg grouper", foodId: null, grams: 1000, gramsStated: true, estimate: { name: "Grouper", kcal: 92, protein: 19.4, carbs: 0, fat: 1 } },
          { text: "a dragon egg", foodId: "dragon-egg", grams: 50 },
          { text: "some lablabi", foodId: "recipe-lablabi", grams: 100 },
          { text: "magic dust", foodId: null, grams: 5, estimate: { name: "Dust", kcal: 5000, protein: 0, carbs: 0, fat: 0 } },
        ],
      },
      foods,
      "fish couscous for 6",
    );
    expect(draft.portions).toBe(6); // a number in the text wins over the model's guess
    expect(draft.portionsEstimated).toBe(false);
    expect(draft.lines.map((l) => l.foodId)).toEqual(["couscous-dry", null, null, null, null]);
    expect(draft.lines[0]).toMatchObject({ amount: 500, amountEstimated: false });
    expect(draft.lines[1].estimate).toEqual({ name: "Grouper", per100: { kcal: 92, protein: 19.4, carbs: 0, fat: 1, fibre: 0 } });
    expect(draft.lines[2].estimate).toBeNull();
    expect(draft.lines[3].estimate).toBeNull();
    expect(draft.lines[4].estimate).toBeNull();
  });

  it("sends a catalogue with states and no dishes", async () => {
    const config: AiConfig = { baseUrl: "https://ai.example.test/v1", model: "test-model", apiKey: null };
    let body: { messages: { content: string }[] } | null = null;
    const fakeFetch = (async (_url: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ name: "Test", portions: 2, items: [{ text: "lamb", foodId: "lamb-shoulder-raw", grams: 300 }] }) } }] }));
    }) as unknown as typeof fetch;
    const draft = await readRecipeWithAi(config, "lamb stew", foods.filter((f) => !f.recipe), fakeFetch);
    expect(draft.lines[0]).toMatchObject({ foodId: "lamb-shoulder-raw", amount: 300, amountEstimated: true });
    expect(body!.messages[0].content).toContain("lamb-shoulder-raw | Lamb shoulder (raw, boneless) [raw]");
    expect(body!.messages[0].content).not.toContain("recipe-couscous-lamb");
    expect(body!.messages[1].content).toBe("<recipe>lamb stew</recipe>");
  });
});

describe("saving a user's recipe", () => {
  let db: DatabaseSync;
  let alice: string;
  let bob: string;
  beforeEach(() => {
    db = openDatabase(":memory:");
    alice = registerUser(db, { email: "alice@example.test", password: "password-a" });
    bob = registerUser(db, { email: "bob@example.test", password: "password-b" });
  });

  const body = {
    name: "Fish couscous",
    portions: 4,
    ingredients: [
      // The browser's numbers for library foods are ignored: values come from the library.
      { foodId: "couscous-dry", amount: 400, nutrients: { kcal: 1 } },
      { name: "Grouper", amount: 800, per100: { kcal: 92, protein: 19.4, carbs: 0, fat: 1, fibre: 0 } },
    ],
  };

  it("revalues library ingredients and keeps estimates marked", () => {
    const input = parse.recipe(body, (id) => repo.getFood(db, alice, id));
    const food = repo.createRecipe(db, alice, input);
    expect(food.isCustom).toBe(true);
    expect(food.verification).toBe("recipe");
    expect(food.recipe!.ingredients[0]).toMatchObject({ foodId: "couscous-dry", estimated: false });
    expect(food.recipe!.ingredients[0].nutrients.kcal).toBeCloseTo(376 * 4);
    expect(food.recipe!.ingredients[1]).toMatchObject({ foodId: null, name: "Grouper", estimated: true });
    expect(food.dataSource).toMatch(/estimated by AI/);
    expect(food.servings.map((s) => s.name)).toEqual(["portion (1/4 of the recipe)", "whole recipe"]);
    const portion = food.servings[0];
    expect((food.per100.kcal * portion.amount) / 100).toBeCloseTo((376 * 4 + 92 * 8) / 4);
  });

  it("is private to its owner and can be updated", () => {
    const food = repo.createRecipe(db, alice, parse.recipe(body, (id) => repo.getFood(db, alice, id)));
    expect(repo.getFood(db, bob, food.id)).toBeNull();
    expect(() => repo.updateRecipe(db, bob, food.id, parse.recipe(body, (id) => repo.getFood(db, bob, id)))).toThrow();
    const updated = repo.updateRecipe(db, alice, food.id, parse.recipe({ ...body, portions: 8 }, (id) => repo.getFood(db, alice, id)));
    expect(updated.recipe!.portions).toBe(8);
  });

  it("rejects unknown foods, nested recipes and implausible estimates", () => {
    const lookup = (id: string) => repo.getFood(db, alice, id);
    expect(() => parse.recipe({ ...body, ingredients: [{ foodId: "nope", amount: 10 }] }, lookup)).toThrow(/not in the food library/);
    expect(() => parse.recipe({ ...body, ingredients: [{ foodId: "recipe-lablabi", amount: 10 }] }, lookup)).toThrow(/itself a recipe/);
    expect(() => parse.recipe({ ...body, ingredients: [{ name: "X", amount: 10, per100: { kcal: 5000, protein: 0, carbs: 0, fat: 0 } }] }, lookup)).toThrow(/don't look right/);
    expect(() => parse.recipe({ ...body, ingredients: [] }, lookup)).toThrow(/at least one/);
  });
});
