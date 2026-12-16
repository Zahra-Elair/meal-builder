// Tunisian dishes, built from foods in the library.
//
// Each recipe lists its ingredients as they go into the pot (raw meat, dry couscous, raw
// vegetables), in grams, for the whole recipe. Nutrition is never typed in here: it is
// calculated from the library values of those ingredients, so every number can be traced back
// to its source. Water and salt are left out (no calories).
//
// These are typical home recipes. Amounts, and especially oil, vary from house to house, so
// people can make their own version on the Recipes page.
//
// Adding a recipe: append an entry; every ingredient id must exist in SEED_FOODS (a test checks).

import { ingredientFromFood, recipeFoodValues, recipeNote, RECIPE_STATE } from "@/lib/recipe";
import type { Recipe } from "@/lib/types";
import type { SeedFood } from "./foods";

export interface SeedRecipe {
  id: string;
  name: string;
  emoji: string;
  portions: number;
  /** [library food id, grams for the whole recipe] */
  ingredients: [string, number][];
  /** Extra notes shown before the standard recipe note. */
  note?: string;
}

const FRYING = "Frying oil is an estimate of what the food soaks up; it changes a lot with the pan and the cook.";

export const TUNISIAN_RECIPES: SeedRecipe[] = [
  {
    id: "recipe-couscous-lamb", name: "Couscous with lamb and vegetables", emoji: "🍲", portions: 6,
    ingredients: [
      ["couscous-dry", 500], ["lamb-shoulder-raw", 600], ["olive-oil", 60], ["butter", 20], ["onion", 150], ["tomato-paste", 70],
      ["harissa", 15], ["chickpeas", 200], ["carrot", 300], ["potato-raw", 400], ["zucchini", 300], ["pumpkin", 300], ["chili-green", 90],
    ],
  },
  {
    id: "recipe-lablabi", name: "Lablabi (chickpea soup with bread)", emoji: "🥣", portions: 4,
    ingredients: [
      ["chickpeas", 600], ["baguette", 160], ["egg-raw", 200], ["tuna-oil", 80], ["olive-oil", 40], ["garlic", 15], ["harissa", 20],
      ["cumin", 4], ["lemon-juice", 30],
    ],
    note: "Served with an egg and tuna per bowl; leave them out for the plain version.",
  },
  {
    id: "recipe-ojja", name: "Ojja (eggs in spicy tomato sauce)", emoji: "🍳", portions: 2,
    ingredients: [
      ["egg-raw", 200], ["tomato", 400], ["bell-pepper-green", 120], ["chili-green", 45], ["olive-oil", 40], ["tomato-paste", 30],
      ["garlic", 10], ["harissa", 15],
    ],
    note: "Plain version, without merguez or seafood.",
  },
  {
    id: "recipe-chakchouka", name: "Chakchouka (peppers, tomato and egg)", emoji: "🫑", portions: 3,
    ingredients: [
      ["bell-pepper-green", 300], ["chili-green", 45], ["tomato", 500], ["onion", 150], ["olive-oil", 45], ["garlic", 10], ["egg-raw", 150],
    ],
  },
  {
    id: "recipe-brik-egg", name: "Brik with egg and tuna", emoji: "🥟", portions: 1,
    ingredients: [["brik-sheet", 20], ["egg-raw", 50], ["tuna-oil", 20], ["onion", 10], ["parsley", 5], ["sunflower-oil", 12]],
    note: FRYING,
  },
  {
    id: "recipe-salade-mechouia", name: "Salade méchouia (grilled pepper salad)", emoji: "🥗", portions: 4,
    ingredients: [
      ["bell-pepper-green", 400], ["chili-green", 90], ["tomato", 400], ["onion", 60], ["garlic", 10], ["olive-oil", 40],
      ["lemon-juice", 15], ["tuna-oil", 80], ["egg-boiled", 100],
    ],
  },
  {
    id: "recipe-salade-tunisienne", name: "Salade tunisienne", emoji: "🥗", portions: 3,
    ingredients: [
      ["tomato", 300], ["cucumber", 200], ["onion", 80], ["bell-pepper-green", 100], ["olive-oil", 30], ["lemon-juice", 15],
      ["tuna-oil", 80], ["egg-boiled", 100], ["olives-green", 30],
    ],
  },
  {
    id: "recipe-kafteji", name: "Kafteji (fried vegetables with egg)", emoji: "🍳", portions: 3,
    ingredients: [
      ["potato-raw", 300], ["pumpkin", 200], ["bell-pepper-green", 200], ["chili-green", 45], ["tomato", 150], ["egg-raw", 100],
      ["sunflower-oil", 60], ["harissa", 10],
    ],
    note: FRYING,
  },
  {
    id: "recipe-chorba-frik", name: "Chorba frik (lamb and frik soup)", emoji: "🍜", portions: 4,
    ingredients: [
      ["lamb-shoulder-raw", 250], ["bulgur-dry", 120], ["chickpeas", 80], ["onion", 100], ["tomato-paste", 40], ["olive-oil", 40],
      ["parsley", 15], ["harissa", 10], ["lemon-juice", 15],
    ],
  },
  {
    id: "recipe-makarouna", name: "Makarouna (pasta with chicken in spicy sauce)", emoji: "🍝", portions: 5,
    ingredients: [
      ["pasta-dry", 500], ["chicken-thigh-raw", 500], ["tomato-paste", 80], ["olive-oil", 60], ["onion", 100], ["garlic", 10],
      ["harissa", 20], ["chili-green", 45],
    ],
  },
  {
    id: "recipe-tajine", name: "Tunisian tajine (baked eggs with chicken and cheese)", emoji: "🥧", portions: 8,
    ingredients: [
      ["egg-raw", 400], ["chicken-breast-raw", 300], ["swiss-cheese", 100], ["potato-raw", 250], ["onion", 100], ["parsley", 20],
      ["olive-oil", 40],
    ],
    note: "Version with boiled potatoes; fried potatoes add oil.",
  },
  {
    id: "recipe-kammounia", name: "Kammounia (beef in cumin sauce)", emoji: "🍖", portions: 4,
    ingredients: [["beef-stew-raw", 600], ["olive-oil", 50], ["garlic", 20], ["cumin", 10], ["tomato-paste", 30], ["harissa", 10]],
  },
  {
    id: "recipe-riz-djerbi", name: "Riz djerbien (steamed rice with lamb and vegetables)", emoji: "🍚", portions: 6,
    ingredients: [
      ["rice-white-dry", 400], ["lamb-shoulder-raw", 300], ["spinach", 200], ["chickpeas", 150], ["onion", 150], ["carrot", 100],
      ["peas-green", 100], ["parsley", 30], ["olive-oil", 60], ["tomato-paste", 30], ["harissa", 10], ["chili-green", 45],
    ],
  },
  {
    id: "recipe-mesfouf", name: "Mesfouf (sweet couscous with dates)", emoji: "🍯", portions: 4,
    ingredients: [["couscous-dry", 250], ["butter", 30], ["dates", 100], ["sugar", 30], ["almonds", 30]],
  },
  {
    id: "recipe-fricasse", name: "Fricassé (fried sandwich with tuna)", emoji: "🥪", portions: 1,
    ingredients: [
      ["flour-white", 70], ["sunflower-oil", 12], ["tuna-oil", 25], ["potato-raw", 30], ["egg-boiled", 15], ["olives-green", 10],
      ["harissa", 5],
    ],
    note: `The bread is counted as its flour (about 70 g for one roll). ${FRYING}`,
  },
];

/** Turns recipes into library foods, computing their values from the ingredient foods. */
export function recipeSeedFoods(recipes: SeedRecipe[], foods: SeedFood[]): SeedFood[] {
  const byId = new Map(foods.map((f) => [f.id, f]));
  return recipes.map((r) => {
    const recipe: Recipe = {
      portions: r.portions,
      ingredients: r.ingredients.map(([id, grams]) => {
        const f = byId.get(id);
        if (!f) throw new Error(`Recipe ${r.id}: unknown ingredient ${id}`);
        const [kcal, protein, carbs, fat, fibre] = f.per100;
        return ingredientFromFood({ id: f.id, name: f.name, baseUnit: f.baseUnit ?? "g", per100: { kcal, protein, carbs, fat, fibre } }, grams);
      }),
    };
    const { per100, servings } = recipeFoodValues(recipe);
    const round = (n: number) => Math.round(n * 100) / 100;
    return {
      id: r.id,
      name: r.name,
      emoji: r.emoji,
      state: RECIPE_STATE,
      tags: ["tunisian"],
      per100: [round(per100.kcal), round(per100.protein), round(per100.carbs), round(per100.fat), round(per100.fibre)],
      servings,
      dataSource: `Typical Tunisian home recipe, calculated from ${recipe.ingredients.length} ingredients in the food library`,
      verification: "recipe",
      description: [r.note, recipeNote(recipe)].filter(Boolean).join(" "),
      recipe,
    };
  });
}
