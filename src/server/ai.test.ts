import { beforeAll, describe, expect, it } from "vitest";
import { openDatabase } from "./db";
import { listFoods } from "./repo";
import { aiConfig, catalogue, readMealText, readWithAi, type AiConfig } from "./ai";
import { fromAiItems, parseMealText, splitMealText } from "../lib/meal-text";
import type { Food } from "../lib/types";

let foods: Food[];
beforeAll(() => {
  foods = listFoods(openDatabase(":memory:"), null);
});
const byId = (id: string) => foods.find((f) => f.id === id)!;

describe("basic meal text reader", () => {
  it("splits counts, weights and fractions", () => {
    const chunks = splitMealText("2 eggs, a slice of bread and 150g skyr; ½ avocado\n1/2 banana");
    expect(chunks.map((c) => [c.quantity, c.amount])).toEqual([
      [2, null],
      [1, null],
      [null, 150],
      [0.5, null],
      [0.5, null],
    ]);
  });

  it("matches library foods, portions and weights", () => {
    const items = parseMealText("2 eggs, a slice of whole-wheat bread, 150 g skyr, a glass of whole milk", foods);
    expect(items.map((i) => i.foodId)).toEqual(["egg-boiled", "bread-wholewheat", "skyr-plain", "milk-whole"]);
    expect(items[0].quantity).toBe(2);
    expect(byId("bread-wholewheat").servings.find((s) => s.id === items[1].servingId)?.name).toBe("slice");
    expect(items[2]).toMatchObject({ servingId: null, servingAmount: 150, quantity: 1 });
    expect(byId("milk-whole").servings.find((s) => s.id === items[3].servingId)?.name).toMatch(/glass/);
    expect(items[0].alternatives).toContain("egg-raw");
  });

  it("prefers everyday forms for bare words but respects extra words", () => {
    const ids = (t: string) => parseMealText(t, foods).map((i) => i.foodId);
    expect(ids("a bowl of rice, grilled chicken")).toEqual(["rice-white-cooked", "chicken-breast-cooked"]);
    expect(ids("rice cake, dry pasta 80g, egg white")).toEqual(["rice-cake", "pasta-dry", "egg-white"]);
  });

  it("reports foods it can't find instead of guessing", () => {
    const [item] = parseMealText("a bowl of zzqx", foods);
    expect(item.foodId).toBeNull();
  });
});

describe("checking the AI's answer", () => {
  it("drops invented ids and falls back to the default serving", () => {
    const items = fromAiItems(
      {
        items: [
          { text: "an apple", foodId: "apple", servingId: "nope", quantity: 1 },
          { text: "pizza", foodId: "pizza-made-up" },
          { text: "200 g chicken", foodId: "chicken-breast-cooked", grams: 200, quantity: 3 },
          { text: "bananas", foodId: "banana", quantity: 1e9 },
          "junk",
        ],
      },
      foods,
    );
    expect(items[0]).toMatchObject({ foodId: "apple", servingId: byId("apple").defaultServingId, quantity: 1 });
    expect(items[1]).toMatchObject({ text: "pizza", foodId: null });
    expect(items[2]).toMatchObject({ servingId: null, servingAmount: 200, quantity: 1 });
    expect(items[3].quantity).toBe(100);
    expect(items).toHaveLength(4);
    expect(fromAiItems("not an object", foods)).toEqual([]);
  });
});

describe("AI provider call", () => {
  const config: AiConfig = { baseUrl: "https://ai.example.test/v1", model: "test-model", apiKey: "test-key" };

  it("reads configuration from the environment", () => {
    expect(aiConfig({} as NodeJS.ProcessEnv)).toBeNull();
    expect(aiConfig({ AI_BASE_URL: "http://localhost:11434/v1/", AI_MODEL: "m" } as unknown as NodeJS.ProcessEnv)).toEqual({
      baseUrl: "http://localhost:11434/v1",
      model: "m",
      apiKey: null,
    });
  });

  it("sends the catalogue and parses a fenced JSON answer", async () => {
    let sent: { url: string; init: RequestInit } | null = null;
    const fakeFetch = (async (url: string, init: RequestInit) => {
      sent = { url, init };
      const content = '```json\n{"items":[{"text":"2 eggs","foodId":"egg-boiled","servingId":null,"quantity":2,"grams":null}]}\n```';
      return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const items = await readWithAi(config, "2 eggs", foods, fakeFetch);
    expect(items[0]).toMatchObject({ foodId: "egg-boiled", quantity: 2 });
    expect(sent!.url).toBe("https://ai.example.test/v1/chat/completions");
    expect((sent!.init.headers as Record<string, string>).authorization).toBe("Bearer test-key");
    const body = JSON.parse(String(sent!.init.body));
    expect(body.model).toBe("test-model");
    expect(body.messages[0].content).toContain("egg-boiled | Egg, hard-boiled");
    expect(body.messages[1].content).toBe("<meal>2 eggs</meal>");
  });

  it("falls back to basic matching when no provider is configured", async () => {
    const result = await readMealText("an apple", foods, null);
    expect(result).toMatchObject({ source: "basic", notice: null });
    expect(result.items[0].foodId).toBe("apple");
  });

  it("falls back to basic matching with a notice when the provider fails", async () => {
    const down: AiConfig = { baseUrl: "http://127.0.0.1:9/v1", model: "m", apiKey: null };
    const result = await readMealText("an apple", foods, down);
    expect(result.source).toBe("basic");
    expect(result.notice).toMatch(/isn't available/);
    expect(result.items[0].foodId).toBe("apple");
  });

  it("keeps what is sent to the AI compact, even with ~2,000 packaged products", async () => {
    const { candidateFoods } = await import("../lib/meal-text");
    expect(foods.length).toBeGreaterThan(1000);
    const sent = catalogue(candidateFoods("2 eggs, a danette, a cappuccino and some milk", foods));
    expect(sent.length).toBeLessThan(25_000);
    expect(sent).toContain("cappuccino | Cappuccino");
  });
});

describe("misspellings", () => {
  it("finds the café drink, not a biscuit named after it", () => {
    expect(parseMealText("cappucino and spong cake", foods).map((i) => i.foodId)).toEqual(["cappuccino", "sponge-cake"]);
  });
});

describe("AI catalogue", () => {
  it("sends every basic food plus only matching packaged products", async () => {
    const { candidateFoods } = await import("../lib/meal-text");
    const packaged = (id: string, name: string, brand: string): Food => ({
      ...byId("yogurt-plain"),
      id,
      name,
      brand,
      verification: "community-label",
    });
    const library = [...foods, packaged("off-1", "Danette chocolat", "Danone"), packaged("off-2", "Jus d'orange", "Vitalait")];
    const picked = candidateFoods("a danette and an apple", library).map((f) => f.id);
    expect(picked).toContain("off-1");
    expect(picked).not.toContain("off-2");
    expect(picked).toContain("apple");
  });
});
