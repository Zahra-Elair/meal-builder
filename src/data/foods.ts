// Initial public food library.
//
// SOURCES AND ASSUMPTIONS — please read before relying on these values.
// * Values marked "reference" are per-100 g figures transcribed from USDA FoodData Central
//   (SR Legacy dataset). The matching FoodData Central description is stored as the data
//   source so every entry can be looked up and checked at https://fdc.nal.usda.gov/.
//   They are generic reference values, not label-confirmed values for a specific product.
// * Values marked "typical-label" (e.g. skyr) have no USDA entry; they are typical values
//   printed on retail packaging and vary by brand. Users should create a custom food from
//   their own label when precision matters.
// * Raw, cooked, dry and drained states are kept as separate foods and never mixed.
// * Serving weights (e.g. "medium apple = 182 g") follow USDA household measures unless
//   noted. Package sizes (yogurt pots, cans, baguettes) differ by brand and country, so the
//   meal builder always lets the user enter their actual weight.
//
// Adding foods: append an entry here and restart the app (or run `npm run db:seed`).
// No other code changes are needed.

import type { BaseUnit, VerificationStatus } from "@/lib/types";

export interface SeedServing {
  name: string;
  amount: number;
  isDefault?: boolean;
}

export interface SeedFood {
  id: string;
  name: string;
  brand?: string | null;
  /** Defaults to "g". */
  baseUnit?: BaseUnit;
  emoji: string;
  state: string | null;
  tags: string[];
  /** [kcal, protein g, carbohydrate g, fat g, fibre g] per 100 g */
  per100: [number, number, number, number, number];
  servings: SeedServing[];
  dataSource: string;
  verification: VerificationStatus;
  description?: string;
}

const USDA = (description: string) => `USDA FoodData Central (SR Legacy): ${description}`;
const FNDDS = (description: string) => `USDA FoodData Central (FNDDS survey foods): ${description}`;
const TYPICAL_PORTION = "Portion weights are typical sizes, not measured; enter your own weight when it matters.";

/** Every food also gets a plain "100 g" option; first serving is default unless flagged. */
function food(
  id: string,
  name: string,
  emoji: string,
  state: string | null,
  tags: string[],
  per100: SeedFood["per100"],
  servings: SeedServing[],
  dataSource: string,
  extra: { verification?: VerificationStatus; description?: string } = {},
): SeedFood {
  const list = servings.some((s) => s.isDefault) ? servings : servings.map((s, i) => ({ ...s, isDefault: i === 0 }));
  if (!list.some((s) => s.name === "100 g")) list.push({ name: "100 g", amount: 100 });
  return { id, name, emoji, state, tags, per100, servings: list, dataSource, verification: extra.verification ?? "reference", description: extra.description };
}

export const SEED_FOODS: SeedFood[] = [
  // ---------------------------------------------------------------- Eggs, fish, meat
  food("egg-boiled", "Egg, hard-boiled", "🥚", "cooked", ["protein", "tunisian"], [155, 12.58, 1.12, 10.61, 0],
    [{ name: "large egg", amount: 50 }, { name: "medium egg", amount: 44 }, { name: "extra-large egg", amount: 56 }],
    USDA("Egg, whole, cooked, hard-boiled")),
  food("egg-raw", "Egg, whole (raw)", "🍳", "raw", ["protein", "tunisian"], [143, 12.56, 0.72, 9.51, 0],
    [{ name: "large egg", amount: 50 }, { name: "medium egg", amount: 44 }],
    USDA("Egg, whole, raw, fresh"), { description: "Use for eggs cooked without added fat (poached, scrambled dry). Add oil separately." }),
  food("egg-white", "Egg white", "🥚", "raw", ["protein", "low-calorie"], [52, 10.9, 0.73, 0.17, 0],
    [{ name: "large egg white", amount: 33 }],
    USDA("Egg, white, raw, fresh")),
  food("tuna-water", "Tuna in water, drained", "🐟", "canned, drained", ["protein"], [116, 25.51, 0, 0.82, 0],
    [{ name: "drained can", amount: 112 }, { name: "50 g", amount: 50 }, { name: "75 g", amount: 75 }],
    USDA("Fish, tuna, light, canned in water, drained solids"),
    { description: "Drained can assumed ≈112 g (typical 160 g can). Check your can and use a custom weight if it differs." }),
  food("tuna-oil", "Tuna in oil, drained", "🐟", "canned, drained", ["protein", "tunisian"], [198, 29.13, 0, 8.21, 0],
    [{ name: "drained can", amount: 112 }, { name: "50 g", amount: 50 }, { name: "75 g", amount: 75 }],
    USDA("Fish, tuna, light, canned in oil, drained solids"),
    { description: "Drained can assumed ≈112 g (typical 160 g can). Check your can and use a custom weight if it differs." }),
  food("sardines-oil", "Sardines in oil, drained", "🐟", "canned, drained", ["protein", "healthy-fats", "tunisian"], [208, 24.62, 0, 11.45, 0],
    [{ name: "can, drained", amount: 92 }],
    USDA("Fish, sardine, Atlantic, canned in oil, drained solids with bone")),
  food("salmon-raw", "Salmon, Atlantic (raw)", "🍣", "raw", ["protein", "healthy-fats"], [208, 20.42, 0, 13.42, 0],
    [{ name: "fillet portion", amount: 125 }],
    USDA("Fish, salmon, Atlantic, farmed, raw")),
  food("chicken-breast-cooked", "Chicken breast, roasted", "🍗", "cooked", ["protein"], [165, 31.02, 0, 3.57, 0],
    [{ name: "100 g", amount: 100, isDefault: true }, { name: "150 g", amount: 150 }],
    USDA("Chicken, broilers or fryers, breast, meat only, cooked, roasted")),
  food("chicken-breast-raw", "Chicken breast (raw)", "🍗", "raw", ["protein"], [120, 22.5, 0, 2.62, 0],
    [{ name: "100 g", amount: 100, isDefault: true }, { name: "150 g", amount: 150 }],
    USDA("Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw")),
  food("turkey-breast", "Turkey breast, roasted", "🦃", "cooked", ["protein"], [147, 30.13, 0, 2.08, 0],
    [{ name: "100 g", amount: 100, isDefault: true }, { name: "150 g", amount: 150 }],
    USDA("Turkey, retail parts, breast, meat only, cooked, roasted")),
  food("shrimp-cooked", "Shrimp, cooked", "🍤", "cooked", ["protein", "low-calorie"], [99, 23.98, 0.2, 0.28, 0],
    [{ name: "100 g", amount: 100, isDefault: true }, { name: "85 g portion", amount: 85 }],
    USDA("Crustaceans, shrimp, mixed species, cooked, moist heat")),

  // ---------------------------------------------------------------- Dairy
  food("skyr-plain", "Skyr, plain", "🥣", null, ["protein", "dairy", "low-calorie"], [63, 11, 4, 0.2, 0],
    [{ name: "pot", amount: 150 }, { name: "200 g", amount: 200 }],
    "Typical retail label values for plain 0%-fat skyr (no USDA entry). Brands vary.",
    { verification: "typical-label", description: "Pot assumed 150 g. Enter your pot's weight, or add your brand as a custom food." }),
  food("greek-yogurt-0", "Greek yogurt, plain, non-fat", "🥣", null, ["protein", "dairy", "low-calorie"], [59, 10.19, 3.6, 0.39, 0],
    [{ name: "pot", amount: 150 }, { name: "200 g", amount: 200 }],
    USDA("Yogurt, Greek, plain, nonfat"), { description: "Pot assumed 150 g; check your package." }),
  food("greek-yogurt-full", "Greek yogurt, plain, whole milk", "🥣", null, ["protein", "dairy"], [97, 9, 3.98, 5, 0],
    [{ name: "pot", amount: 150 }, { name: "200 g", amount: 200 }],
    USDA("Yogurt, Greek, plain, whole milk"), { description: "Pot assumed 150 g; check your package." }),
  food("yogurt-plain", "Yogurt, plain, whole milk", "🥛", null, ["dairy", "tunisian"], [61, 3.47, 4.66, 3.25, 0],
    [{ name: "pot", amount: 125 }, { name: "150 g", amount: 150 }, { name: "200 g", amount: 200 }],
    USDA("Yogurt, plain, whole milk"), { description: "Pot assumed 125 g. Local pots are often 100–125 g; enter your actual weight." }),
  food("milk-whole", "Milk, whole (3.25%)", "🥛", null, ["dairy", "protein"], [61, 3.15, 4.8, 3.25, 0],
    [{ name: "glass (250 ml)", amount: 258 }, { name: "cup (240 ml)", amount: 244 }],
    USDA("Milk, whole, 3.25% milkfat, with added vitamin D"), { description: "Values per 100 g; 250 ml ≈ 258 g." }),
  food("milk-semi", "Milk, reduced fat (2%)", "🥛", null, ["dairy", "protein"], [50, 3.3, 4.8, 1.98, 0],
    [{ name: "glass (250 ml)", amount: 258 }, { name: "cup (240 ml)", amount: 244 }],
    USDA("Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D"), { description: "Values per 100 g; 250 ml ≈ 258 g." }),
  food("cottage-cheese", "Cottage cheese, low-fat (2%)", "🧀", null, ["protein", "dairy"], [81, 10.45, 4.76, 2.27, 0],
    [{ name: "½ cup", amount: 113 }, { name: "pot (200 g)", amount: 200 }],
    USDA("Cheese, cottage, lowfat, 2% milkfat")),
  food("cheddar", "Cheddar cheese", "🧀", null, ["dairy", "protein"], [403, 24.9, 1.28, 33.14, 0],
    [{ name: "slice", amount: 28 }, { name: "30 g", amount: 30 }],
    USDA("Cheese, cheddar")),
  food("feta", "Feta cheese", "🧀", null, ["dairy", "protein"], [264, 14.21, 4.09, 21.28, 0],
    [{ name: "30 g", amount: 30, isDefault: true }, { name: "cubed, ¼ cup", amount: 38 }],
    USDA("Cheese, feta")),

  // ---------------------------------------------------------------- Fruits
  food("apple", "Apple", "🍎", "raw", ["fruit", "fibre"], [52, 0.26, 13.81, 0.17, 2.4],
    [{ name: "medium apple", amount: 182 }, { name: "small apple", amount: 149 }, { name: "large apple", amount: 223 }],
    USDA("Apples, raw, with skin")),
  food("banana", "Banana", "🍌", "raw", ["fruit", "carbs"], [89, 1.09, 22.84, 0.33, 2.6],
    [{ name: "medium banana", amount: 118 }, { name: "small banana", amount: 101 }, { name: "large banana", amount: 136 }],
    USDA("Bananas, raw")),
  food("orange", "Orange", "🍊", "raw", ["fruit", "low-calorie"], [47, 0.94, 11.75, 0.12, 2.4],
    [{ name: "medium orange", amount: 131 }, { name: "large orange", amount: 184 }],
    USDA("Oranges, raw, all commercial varieties")),
  food("clementine", "Clementine", "🍊", "raw", ["fruit", "low-calorie"], [47, 0.85, 12.02, 0.15, 1.7],
    [{ name: "clementine", amount: 74 }],
    USDA("Clementines, raw")),
  food("strawberries", "Strawberries", "🍓", "raw", ["fruit", "low-calorie"], [32, 0.67, 7.68, 0.3, 2],
    [{ name: "cup, halves", amount: 152 }, { name: "medium strawberry", amount: 12 }],
    USDA("Strawberries, raw")),
  food("watermelon", "Watermelon", "🍉", "raw", ["fruit", "low-calorie"], [30, 0.61, 7.55, 0.15, 0.4],
    [{ name: "slice (wedge)", amount: 286 }, { name: "cup, diced", amount: 152 }],
    USDA("Watermelon, raw"), { description: "Slice = USDA wedge (1/16 of a melon, ≈286 g)." }),
  food("melon", "Melon (cantaloupe)", "🍈", "raw", ["fruit", "low-calorie"], [34, 0.84, 8.16, 0.19, 0.9],
    [{ name: "wedge (⅛ melon)", amount: 69 }, { name: "cup, cubes", amount: 160 }],
    USDA("Melons, cantaloupe, raw")),
  food("pear", "Pear", "🍐", "raw", ["fruit", "fibre"], [57, 0.36, 15.23, 0.14, 3.1],
    [{ name: "medium pear", amount: 178 }],
    USDA("Pears, raw")),
  food("grapes", "Grapes", "🍇", "raw", ["fruit"], [69, 0.72, 18.1, 0.16, 0.9],
    [{ name: "cup", amount: 151 }, { name: "small bunch (100 g)", amount: 100 }],
    USDA("Grapes, red or green (European type, such as Thompson seedless), raw")),
  food("figs", "Figs, fresh", "", "raw", ["fruit", "fibre", "tunisian"], [74, 0.75, 19.18, 0.3, 2.9],
    [{ name: "medium fig", amount: 50 }],
    USDA("Figs, raw")),
  food("pomegranate", "Pomegranate seeds", "", "raw", ["fruit", "fibre"], [83, 1.67, 18.7, 1.17, 4],
    [{ name: "½ cup arils", amount: 87 }],
    USDA("Pomegranates, raw")),
  food("dates", "Dates, Deglet Nour", "🌴", "dried", ["fruit", "fibre", "carbs", "tunisian"], [282, 2.45, 75.03, 0.39, 8],
    [{ name: "date", amount: 7 }, { name: "5 dates", amount: 35 }],
    USDA("Dates, deglet noor")),

  // ---------------------------------------------------------------- Vegetables
  food("cucumber", "Cucumber", "🥒", "raw", ["vegetable", "low-calorie"], [15, 0.65, 3.63, 0.11, 0.5],
    [{ name: "cucumber (≈21 cm)", amount: 301 }, { name: "½ cucumber", amount: 150 }, { name: "cup, sliced", amount: 104 }],
    USDA("Cucumber, with peel, raw")),
  food("tomato", "Tomato", "🍅", "raw", ["vegetable", "low-calorie", "tunisian"], [18, 0.88, 3.89, 0.2, 1.2],
    [{ name: "medium tomato", amount: 123 }, { name: "large tomato", amount: 182 }, { name: "cherry tomato", amount: 17 }],
    USDA("Tomatoes, red, ripe, raw, year round average")),
  food("lettuce", "Lettuce, romaine", "🥬", "raw", ["vegetable", "low-calorie"], [17, 1.23, 3.29, 0.3, 2.1],
    [{ name: "cup, shredded", amount: 47 }, { name: "large leaf", amount: 28 }],
    USDA("Lettuce, cos or romaine, raw")),
  food("zucchini", "Zucchini", "🥒", "raw", ["vegetable", "low-calorie"], [17, 1.21, 3.11, 0.32, 1],
    [{ name: "medium zucchini", amount: 196 }, { name: "cup, sliced", amount: 113 }],
    USDA("Squash, summer, zucchini, includes skin, raw")),
  food("mushrooms", "Mushrooms, white", "🍄", "raw", ["vegetable", "low-calorie"], [22, 3.09, 3.26, 0.34, 1],
    [{ name: "cup, sliced", amount: 70 }, { name: "medium mushroom", amount: 18 }],
    USDA("Mushrooms, white, raw")),
  food("cauliflower", "Cauliflower", "🥦", "raw", ["vegetable", "low-calorie", "fibre"], [25, 1.92, 4.97, 0.28, 2],
    [{ name: "cup, chopped", amount: 107 }],
    USDA("Cauliflower, raw")),
  food("broccoli", "Broccoli", "🥦", "raw", ["vegetable", "low-calorie", "fibre"], [34, 2.82, 6.64, 0.37, 2.6],
    [{ name: "cup, chopped", amount: 91 }, { name: "medium stalk", amount: 148 }],
    USDA("Broccoli, raw")),
  food("carrot", "Carrot", "🥕", "raw", ["vegetable", "low-calorie", "fibre"], [41, 0.93, 9.58, 0.24, 2.8],
    [{ name: "medium carrot", amount: 61 }, { name: "large carrot", amount: 72 }],
    USDA("Carrots, raw")),
  food("radish", "Radishes", "", "raw", ["vegetable", "low-calorie"], [16, 0.68, 3.4, 0.1, 1.6],
    [{ name: "cup, sliced", amount: 116 }, { name: "medium radish", amount: 4.5 }],
    USDA("Radishes, raw")),
  food("bell-pepper", "Bell pepper, red", "🫑", "raw", ["vegetable", "low-calorie", "tunisian"], [31, 0.99, 6.03, 0.3, 2.1],
    [{ name: "medium pepper", amount: 119 }],
    USDA("Peppers, sweet, red, raw")),
  food("onion", "Onion", "🧅", "raw", ["vegetable", "low-calorie", "tunisian"], [40, 1.1, 9.34, 0.1, 1.7],
    [{ name: "medium onion", amount: 110 }],
    USDA("Onions, raw")),
  food("spinach", "Spinach", "🥬", "raw", ["vegetable", "low-calorie", "fibre"], [23, 2.86, 3.63, 0.39, 2.2],
    [{ name: "cup", amount: 30 }],
    USDA("Spinach, raw")),
  food("eggplant", "Eggplant", "🍆", "raw", ["vegetable", "low-calorie", "fibre", "tunisian"], [25, 0.98, 5.88, 0.18, 3],
    [{ name: "cup, cubes", amount: 82 }],
    USDA("Eggplant, raw")),
  food("tomato-paste", "Tomato paste", "🥫", "canned", ["vegetable", "tunisian"], [82, 4.32, 18.91, 0.47, 4.1],
    [{ name: "tbsp", amount: 16 }],
    USDA("Tomato products, canned, paste, without salt added")),
  food("avocado", "Avocado", "🥑", "raw", ["fruit", "healthy-fats", "fibre"], [160, 2, 8.53, 14.66, 6.7],
    [{ name: "½ avocado", amount: 100 }, { name: "avocado", amount: 201 }],
    USDA("Avocados, raw, all commercial varieties")),

  // ---------------------------------------------------------------- Carbohydrates
  food("rice-white-cooked", "White rice, cooked", "🍚", "cooked", ["carbs"], [130, 2.69, 28.17, 0.28, 0.4],
    [{ name: "cup", amount: 158 }, { name: "½ cup", amount: 79 }],
    USDA("Rice, white, long-grain, regular, enriched, cooked")),
  food("rice-white-dry", "White rice, dry", "🍚", "dry", ["carbs"], [365, 7.13, 79.95, 0.66, 1.3],
    [{ name: "portion (75 g)", amount: 75 }],
    USDA("Rice, white, long-grain, regular, raw, enriched")),
  food("pasta-cooked", "Pasta, cooked", "🍝", "cooked", ["carbs"], [158, 5.8, 30.86, 0.93, 1.8],
    [{ name: "cup", amount: 140 }],
    USDA("Pasta, cooked, enriched, without added salt")),
  food("pasta-dry", "Pasta, dry", "🍝", "dry", ["carbs", "tunisian"], [371, 13.04, 74.67, 1.51, 3.2],
    [{ name: "portion (80 g)", amount: 80 }],
    USDA("Pasta, dry, enriched")),
  food("couscous-cooked", "Couscous, cooked", "🥘", "cooked", ["carbs", "tunisian"], [112, 3.79, 23.22, 0.16, 1.4],
    [{ name: "cup", amount: 157 }],
    USDA("Couscous, cooked")),
  food("couscous-dry", "Couscous, dry", "🥘", "dry", ["carbs", "tunisian"], [376, 12.76, 77.43, 0.64, 5],
    [{ name: "portion (75 g)", amount: 75 }],
    USDA("Couscous, dry")),
  food("quinoa-cooked", "Quinoa, cooked", "🥣", "cooked", ["carbs", "fibre"], [120, 4.4, 21.3, 1.92, 2.8],
    [{ name: "cup", amount: 185 }],
    USDA("Quinoa, cooked")),
  food("potato-boiled", "Potato, boiled", "🥔", "cooked", ["carbs"], [86, 1.71, 20.01, 0.1, 2],
    [{ name: "medium potato", amount: 136 }],
    USDA("Potatoes, boiled, cooked without skin, flesh, without salt")),
  food("sweet-potato", "Sweet potato, baked", "🍠", "cooked", ["carbs", "fibre"], [90, 2.01, 20.71, 0.15, 3.3],
    [{ name: "medium sweet potato", amount: 114 }],
    USDA("Sweet potato, cooked, baked in skin, flesh, without salt")),
  food("oats", "Oats, rolled (dry)", "🌾", "dry", ["carbs", "fibre"], [379, 13.15, 67.7, 6.52, 10.1],
    [{ name: "½ cup", amount: 40 }, { name: "30 g", amount: 30 }],
    USDA("Cereals, oats, regular and quick, not fortified, dry")),
  food("bread-white", "Bread, white", "🍞", null, ["carbs"], [266, 7.64, 50.61, 3.29, 2.4],
    [{ name: "slice", amount: 25 }],
    USDA("Bread, white, commercially prepared")),
  food("bread-wholewheat", "Bread, whole-wheat", "🍞", null, ["carbs", "fibre"], [252, 12.45, 42.71, 3.5, 6],
    [{ name: "slice", amount: 32 }],
    USDA("Bread, whole-wheat, commercially prepared")),
  food("baguette", "Baguette (Tunisian / French bread)", "🥖", null, ["carbs", "tunisian"], [272, 10.75, 51.88, 3.03, 2.2],
    [{ name: "¼ baguette", amount: 55 }, { name: "baguette", amount: 220 }],
    USDA("Bread, french or vienna (includes sourdough)"),
    { description: "Approximation using USDA French/Vienna bread. A whole Tunisian baguette is assumed ≈220 g; weigh yours if you can." }),
  food("rice-cake", "Rice cake, plain", "🍘", null, ["carbs"], [387, 8.2, 81.5, 2.8, 4.2],
    [{ name: "rice cake", amount: 9 }],
    USDA("Snacks, rice cakes, brown rice, plain"), { description: "Cakes vary from about 7 to 10 g; check your pack." }),

  // ---------------------------------------------------------------- Legumes
  food("lentils", "Lentils, boiled", "🫘", "cooked", ["fibre", "protein", "carbs"], [116, 9.02, 20.13, 0.38, 7.9],
    [{ name: "cup", amount: 198 }, { name: "½ cup", amount: 99 }],
    USDA("Lentils, mature seeds, cooked, boiled, without salt")),
  food("chickpeas", "Chickpeas, boiled", "🫘", "cooked", ["fibre", "protein", "carbs", "tunisian"], [164, 8.86, 27.42, 2.59, 7.6],
    [{ name: "cup", amount: 164 }, { name: "½ cup", amount: 82 }],
    USDA("Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt"),
    { description: "The base of lablabi." }),
  food("kidney-beans", "Kidney beans, boiled", "🫘", "cooked", ["fibre", "protein", "carbs"], [127, 8.67, 22.8, 0.5, 6.4],
    [{ name: "cup", amount: 177 }, { name: "½ cup", amount: 89 }],
    USDA("Beans, kidney, all types, mature seeds, cooked, boiled, without salt")),
  food("fava-beans", "Fava beans, boiled", "🫘", "cooked", ["fibre", "protein", "carbs", "tunisian"], [110, 7.6, 19.65, 0.4, 5.4],
    [{ name: "cup", amount: 170 }],
    USDA("Broadbeans (fava beans), mature seeds, cooked, boiled, without salt")),

  // ---------------------------------------------------------------- Fats, nuts, seeds
  food("almonds", "Almonds", "🌰", null, ["healthy-fats", "fibre", "protein"], [579, 21.15, 21.55, 49.93, 12.5],
    [{ name: "handful (28 g)", amount: 28 }, { name: "almond", amount: 1.2 }],
    USDA("Nuts, almonds")),
  food("walnuts", "Walnuts", "🌰", null, ["healthy-fats"], [654, 15.23, 13.71, 65.21, 6.7],
    [{ name: "handful (28 g)", amount: 28 }, { name: "half", amount: 2 }],
    USDA("Nuts, walnuts, english")),
  food("peanut-butter", "Peanut butter, smooth", "🥜", null, ["healthy-fats", "protein"], [588, 25.09, 19.56, 50.39, 6],
    [{ name: "tbsp", amount: 16 }],
    USDA("Peanut butter, smooth style, without salt")),
  food("olive-oil", "Olive oil", "🫒", null, ["healthy-fats", "tunisian"], [884, 0, 0, 100, 0],
    [{ name: "tbsp", amount: 13.5 }, { name: "tsp", amount: 4.5 }],
    USDA("Oil, olive, salad or cooking")),
  food("olives-green", "Olives, green", "🫒", "pickled", ["healthy-fats", "tunisian"], [145, 1.03, 3.84, 15.32, 3.3],
    [{ name: "5 olives", amount: 15 }],
    USDA("Olives, pickled, canned or bottled, green"), { description: "5 olives assumed ≈15 g; olive size varies." }),
  food("chia-seeds", "Chia seeds", "🌱", "dry", ["healthy-fats", "fibre"], [486, 16.54, 42.12, 30.74, 34.4],
    [{ name: "tbsp", amount: 12 }],
    USDA("Seeds, chia seeds, dried"), { description: "1 tbsp assumed ≈12 g." }),

  // ---------------------------------------------------------------- Other
  food("honey", "Honey", "🍯", null, ["carbs"], [304, 0.3, 82.4, 0, 0.2],
    [{ name: "tbsp", amount: 21 }, { name: "tsp", amount: 7 }],
    USDA("Honey")),

  // ---------------------------------------------------------------- Café drinks & pastries
  food("espresso", "Espresso", "☕", null, ["low-calorie"], [9, 0.12, 1.67, 0.18, 0],
    [{ name: "single shot (30 ml)", amount: 30 }, { name: "double shot (60 ml)", amount: 60 }],
    USDA("Beverages, coffee, brewed, espresso, restaurant-prepared (FDC 171891)"), { description: TYPICAL_PORTION }),
  food("coffee-brewed", "Coffee, black (filter)", "☕", null, ["low-calorie"], [1, 0.12, 0, 0.02, 0],
    [{ name: "cup (240 ml)", amount: 240 }],
    USDA("Beverages, coffee, brewed, prepared with tap water (FDC 171890)"), { description: TYPICAL_PORTION }),
  food("cappuccino", "Cappuccino", "☕", null, ["low-calorie"], [27, 1.71, 2.75, 0.99, 0],
    [{ name: "cup (180 ml)", amount: 180 }, { name: "large cup (350 ml)", amount: 350 }],
    FNDDS("Coffee, Cappuccino (FDC 2710472), made with whole milk, no sugar"),
    { description: `Made with whole milk and no sugar; add sugar separately. ${TYPICAL_PORTION}` }),
  food("tea-black", "Tea, black (no sugar)", "🍵", null, ["low-calorie"], [1, 0, 0.3, 0, 0],
    [{ name: "cup (240 ml)", amount: 240 }],
    USDA("Beverages, tea, black, brewed, prepared with tap water (FDC 173227)"), { description: TYPICAL_PORTION }),
  food("sponge-cake", "Sponge cake", "🍰", null, ["carbs"], [290, 5.4, 61, 2.7, 0.5],
    [{ name: "slice", amount: 38 }],
    USDA("Cake, sponge, commercially prepared (FDC 172706)"), { description: TYPICAL_PORTION }),
  food("croissant", "Croissant, butter", "🥐", null, ["carbs"], [406, 8.2, 45.8, 21, 2.6],
    [{ name: "medium croissant", amount: 57 }, { name: "small croissant", amount: 42 }],
    USDA("Croissants, butter (FDC 174987)"), { description: TYPICAL_PORTION }),
  food("pain-au-chocolat", "Pain au chocolat (chocolate croissant)", "🥐", null, ["carbs"], [421, 7.4, 49.4, 22.79, 3.3],
    [{ name: "pastry", amount: 60 }],
    FNDDS("Croissant, chocolate (FDC 2707680)"), { description: TYPICAL_PORTION }),
  food("doughnut", "Doughnut, sugared (bambalouni-style)", "🍩", null, ["carbs"], [426, 5.2, 50.8, 22.9, 1.5],
    [{ name: "medium doughnut", amount: 45 }],
    USDA("Doughnuts, cake-type, plain, sugared or glazed (FDC 174992)"),
    { description: `Generic sugared doughnut; homemade bambalouni varies. ${TYPICAL_PORTION}` }),
];
