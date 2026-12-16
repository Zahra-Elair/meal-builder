import { beforeEach, describe, expect, it } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "./db";
import { authenticate, createSession, registerUser, userIdForToken } from "./auth";
import * as repo from "./repo";
import { SEED_FOODS } from "../data/foods";
import { CATEGORY_IDS } from "../data/categories";
import { LIBRARY_FOODS } from "./seed";

let db: DatabaseSync;
let alice: string;
let bob: string;

beforeEach(() => {
  db = openDatabase(":memory:");
  alice = registerUser(db, { email: "alice@example.test", password: "password-a" });
  bob = registerUser(db, { email: "bob@example.test", password: "password-b" });
});

describe("seed data", () => {
  it("loads every seed food with a default serving and a source", () => {
    const foods = repo.listFoods(db, null);
    expect(foods).toHaveLength(LIBRARY_FOODS.length);
    const basic = new Set(SEED_FOODS.map((f) => f.id));
    for (const f of foods) {
      expect(f.servings.length).toBeGreaterThan(0);
      expect(f.servings.some((s) => s.id === f.defaultServingId)).toBe(true);
      expect(f.dataSource.length).toBeGreaterThan(10);
      // Every basic food sits in a collection; packaged products only when their data says so.
      if (basic.has(f.id)) expect(f.tags.length).toBeGreaterThan(0);
      for (const t of f.tags) expect(CATEGORY_IDS.has(t)).toBe(true);
    }
  });

  it("has unique ids and plausible energy (Atwater check within 20% or 15 kcal)", () => {
    expect(new Set(LIBRARY_FOODS.map((f) => f.id)).size).toBe(LIBRARY_FOODS.length);
    for (const f of SEED_FOODS) {
      const [kcal, p, c, fat, fibre] = f.per100;
      // Fibre contributes ~2 kcal/g rather than 4; tolerate that and rounding in reference data.
      const estimate = p * 4 + (c - fibre) * 4 + fibre * 2 + fat * 9;
      expect(Math.abs(estimate - kcal), `${f.id}: ${kcal} vs ${estimate.toFixed(0)}`).toBeLessThan(Math.max(15, kcal * 0.2));
      expect(p + c + fat).toBeLessThanOrEqual(100.5);
    }
  });

  it("lets a food appear in several collections", () => {
    const broccoli = repo.getFood(db, null, "broccoli")!;
    expect(broccoli.tags).toEqual(expect.arrayContaining(["vegetable", "fibre"]));
  });

  it("is idempotent", () => {
    const db2 = openDatabase(":memory:");
    expect(repo.listFoods(db2, null)).toHaveLength(LIBRARY_FOODS.length);
  });
});

describe("auth", () => {
  it("authenticates with the right password only", () => {
    expect(authenticate(db, "ALICE@example.test", "password-a")).toBe(alice);
    expect(() => authenticate(db, "alice@example.test", "wrong")).toThrow();
  });

  it("rejects duplicate emails and short passwords", () => {
    expect(() => registerUser(db, { email: "alice@example.test", password: "whatever123" })).toThrow(/already exists/);
    expect(() => registerUser(db, { email: "c@example.test", password: "short" })).toThrow(/8 characters/);
  });

  it("maps session tokens to users", () => {
    const { token } = createSession(db, alice);
    expect(userIdForToken(db, token)).toBe(alice);
    expect(userIdForToken(db, "nope")).toBeNull();
  });
});

describe("custom foods", () => {
  const yogurt: repo.CustomFoodInput = {
    name: "My yogurt",
    brand: "Brand X",
    description: null,
    emoji: "🥣",
    baseUnit: "g",
    nutrients: { kcal: 120, protein: 5, carbs: 20, fat: 2, fibre: 0 },
    referenceAmount: 125,
    tags: ["dairy"],
    servings: [{ name: "pot", amount: 125, isDefault: true }],
    verification: "label",
  };

  it("stores label values per 100 and keeps them private to their owner", () => {
    const f = repo.createCustomFood(db, alice, yogurt);
    expect(f.per100.kcal).toBeCloseTo(96);
    expect(f.isCustom).toBe(true);
    expect(f.servings.map((s) => s.name)).toEqual(["pot", "100 g"]);
    expect(repo.listFoods(db, alice).some((x) => x.id === f.id)).toBe(true);
    expect(repo.listFoods(db, bob).some((x) => x.id === f.id)).toBe(false);
    expect(repo.getFood(db, bob, f.id)).toBeNull();
    expect(() => repo.updateCustomFood(db, bob, f.id, yogurt)).toThrow(repo.NotFoundError);
    expect(() => repo.deleteCustomFood(db, bob, f.id)).toThrow(repo.NotFoundError);
  });

  it("public foods cannot be edited as custom foods", () => {
    expect(() => repo.updateCustomFood(db, alice, "apple", yogurt)).toThrow(repo.NotFoundError);
  });
});

describe("logged meals", () => {
  const breakfast = (): repo.MealInput => ({
    name: "Breakfast",
    mealType: "breakfast",
    date: "2026-12-15",
    items: [
      { foodId: "egg-boiled", servingId: "egg-boiled:large-egg", servingAmount: null, quantity: 2 },
      { foodId: "skyr-plain", servingId: null, servingAmount: 170, quantity: 1 },
      { foodId: "apple", servingId: "apple:medium-apple", servingAmount: null, quantity: 1 },
    ],
  });

  it("calculates and snapshots item values server-side", () => {
    const meal = repo.createMeal(db, alice, breakfast());
    expect(meal.items).toHaveLength(3);
    expect(meal.items[0].nutrients.kcal).toBeCloseTo(155); // 2 × 50 g × 1.55
    expect(meal.items[1].nutrients.kcal).toBeCloseTo(107.1); // 170 g custom pot
    expect(meal.items[2].nutrients.kcal).toBeCloseTo(94.64);
    expect(meal.totals.kcal).toBeCloseTo(155 + 107.1 + 94.64);
    expect(meal.items[0].servingLabel).toBe("2 × large egg · 100 g");
  });

  it("ignores client-supplied amounts for named servings", () => {
    const input = breakfast();
    input.items[0].servingAmount = 9999;
    const meal = repo.createMeal(db, alice, input);
    expect(meal.items[0].servingAmount).toBe(50);
  });

  it("rejects unknown foods and servings", () => {
    const input = breakfast();
    input.items[0].servingId = "apple:medium-apple";
    expect(() => repo.createMeal(db, alice, input)).toThrow(/Unknown serving/);
    input.items[0] = { foodId: "nope", servingId: null, servingAmount: 1, quantity: 1 };
    expect(() => repo.createMeal(db, alice, input)).toThrow(/no longer available/);
  });

  it("keeps meals private and supports edit + delete", () => {
    const meal = repo.createMeal(db, alice, breakfast());
    expect(repo.listMealsForDate(db, bob, "2026-12-15")).toHaveLength(0);
    expect(() => repo.getMeal(db, bob, meal.id)).toThrow(repo.NotFoundError);

    const edited = repo.updateMeal(db, alice, meal.id, { ...breakfast(), items: breakfast().items.slice(0, 1) });
    expect(edited.items).toHaveLength(1);
    expect(edited.totals.kcal).toBeCloseTo(155);

    const totals = repo.dailyTotals(db, alice, "2026-12-01", "2026-12-31");
    expect(totals).toEqual([expect.objectContaining({ date: "2026-12-15", meals: 1 })]);
    expect(totals[0].totals.kcal).toBeCloseTo(155);

    repo.deleteMeal(db, alice, meal.id);
    expect(repo.listMealsForDate(db, alice, "2026-12-15")).toHaveLength(0);
  });

  it("keeps history stable when a custom food is edited or deleted later", () => {
    const f = repo.createCustomFood(db, alice, {
      name: "Bar", brand: null, description: null, emoji: "🍫", baseUnit: "g",
      nutrients: { kcal: 200, protein: 20, carbs: 20, fat: 5, fibre: 2 }, referenceAmount: 50, tags: [],
      servings: [{ name: "bar", amount: 50, isDefault: true }], verification: "label",
    });
    const meal = repo.createMeal(db, alice, {
      name: "Snack", mealType: "snack", date: "2026-12-15",
      items: [{ foodId: f.id, servingId: f.defaultServingId, servingAmount: null, quantity: 1 }],
    });
    repo.deleteCustomFood(db, alice, f.id);
    const again = repo.getMeal(db, alice, meal.id);
    expect(again.totals.kcal).toBeCloseTo(200);
    expect(repo.recentFoodIds(db, alice)).not.toContain(f.id);
    // Editing the meal (e.g. renaming) still works with the deleted food's existing line.
    const renamed = repo.updateMeal(db, alice, meal.id, {
      name: "Renamed", mealType: "snack", date: "2026-12-15",
      items: [{ foodId: f.id, servingId: null, servingAmount: 50, quantity: 1 }],
    });
    expect(renamed.name).toBe("Renamed");
  });
});

describe("saved meals & favourites", () => {
  it("stores templates per user", () => {
    const saved = repo.createSavedMeal(db, alice, {
      name: "My usual breakfast", description: null, mealType: "breakfast",
      items: [{ foodId: "oats", servingId: "oats:half-cup", servingAmount: null, quantity: 1 }],
    });
    expect(saved.items[0].servingAmount).toBe(40);
    expect(repo.listSavedMeals(db, alice)).toHaveLength(1);
    expect(repo.listSavedMeals(db, bob)).toHaveLength(0);
    expect(() => repo.deleteSavedMeal(db, bob, saved.id)).toThrow(repo.NotFoundError);

    const updated = repo.updateSavedMeal(db, alice, saved.id, {
      name: "Renamed", description: "x", mealType: "breakfast",
      items: [{ foodId: "banana", servingId: null, servingAmount: 120, quantity: 1 }],
    });
    expect(updated.items[0].foodId).toBe("banana");
  });

  it("toggles favourites", () => {
    repo.setFavourite(db, alice, "apple", true);
    repo.setFavourite(db, alice, "apple", true);
    expect(repo.listFavouriteIds(db, alice)).toEqual(["apple"]);
    expect(repo.listFavouriteIds(db, bob)).toEqual([]);
    repo.setFavourite(db, alice, "apple", false);
    expect(repo.listFavouriteIds(db, alice)).toEqual([]);
  });

  it("stores optional targets and preferences", () => {
    const p = repo.updateProfile(db, alice, { targets: { kcal: 2000, protein: 120 }, preferences: { energyUnit: "kJ" } });
    expect(p.targets).toEqual({ kcal: 2000, protein: 120 });
    expect(p.preferences.energyUnit).toBe("kJ");
    expect(repo.getProfile(db, bob)!.targets).toEqual({});
  });
});

describe("input validation", () => {
  it("rejects impossible dates", async () => {
    const v = await import("./validate");
    expect(v.date("2026-12-15")).toBe("2026-12-15");
    expect(() => v.date("2026-02-31")).toThrow();
    expect(() => v.date("2026-13-01")).toThrow();
    expect(() => v.date("15/12/2026")).toThrow();
  });

  it("requires a positive custom amount and quantity", async () => {
    const v = await import("./validate");
    expect(() => v.items([{ foodId: "apple", servingId: null, quantity: 1 }])).toThrow(/Custom amount/);
    expect(() => v.items([{ foodId: "apple", servingId: "apple:medium-apple", quantity: 0 }])).toThrow(/Quantity/);
    expect(() => v.items([])).toThrow(/at least one/);
  });
});
