// Turning a typed meal description ("2 eggs, a slice of bread and 150 g skyr") into builder lines.
//
// Two ways to read the text, both ending in the same `DetectedItem` shape:
// * the AI reader (src/server/ai.ts) — a language model picks foods and portions from the
//   library catalogue, and `fromAiItems` checks every id it returns;
// * the basic reader (`parseMealText`) — no model and no network, used when no AI provider is
//   configured or the provider fails.
// Either way only foods from the library are used, so nutrition always comes from its stored
// per-100 values; the model never supplies numbers that end up in the totals except portions.

import { defaultServing } from "./nutrition";
import { normalise, packagedLast, scoreFood } from "./search";
import type { Food } from "./types";

export interface DetectedItem {
  /** The words from the description this line came from. */
  text: string;
  /** null when nothing in the library matches. */
  foodId: string | null;
  servingId: string | null;
  servingAmount: number;
  quantity: number;
  /** Other likely foods, best first, so the user can correct a wrong match. */
  alternatives: string[];
}

export const MAX_MEAL_TEXT = 500;
export const MAX_DETECTED_ITEMS = 20;
const MAX_QUANTITY = 100;
const MAX_AMOUNT = 5000;

// ---------------------------------------------------------------------------- matching

const STOP_WORDS = new Set(["a", "an", "the", "of", "some", "my", "fresh", "plain", "bit", "little", "few"]);
/** Portion and container words: they pick a serving, never a food ("bowl" must not match "boiled"). */
const PORTION_WORDS = new Set([
  "bowl", "plate", "cup", "glass", "mug", "slice", "piece", "handful", "portion", "serving", "spoon", "spoonful",
  "tbsp", "tablespoon", "tsp", "teaspoon", "can", "tin", "pot", "jar", "pinch", "medium", "large", "small", "big",
]);

/**
 * The everyday form people usually mean by a bare word: "rice" is cooked rice, not a rice cake
 * or dry rice. A small bonus: an extra matching word ("rice cake", "dry pasta") still wins.
 */
const EVERYDAY_FORM: Record<string, string> = {
  rice: "rice-white-cooked",
  pasta: "pasta-cooked",
  couscous: "couscous-cooked",
  quinoa: "quinoa-cooked",
  chicken: "chicken-breast-cooked",
  egg: "egg-boiled",
  milk: "milk-semi",
  yogurt: "yogurt-plain",
  bread: "bread-white",
  potato: "potato-boiled",
  tuna: "tuna-water",
};

function singular(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(oes|ches|shes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/** Library foods ranked for a short phrase, best first. Tries the whole phrase, then each word. */
export function rankFoods(foods: Food[], phrase: string): Food[] {
  const words = normalise(phrase)
    .split(" ")
    .filter((w) => w && !STOP_WORDS.has(w) && !PORTION_WORDS.has(singular(w)));
  if (words.length === 0) return [];
  const scores = new Map<string, number>();
  const bump = (food: Food, s: number) => scores.set(food.id, Math.max(scores.get(food.id) ?? 0, s));
  const queries = [words.join(" "), words.map(singular).join(" ")];
  for (const q of queries) {
    for (const f of foods) {
      const s = scoreFood(f, q);
      // Whole-phrase matches outrank single-word ones.
      if (s > 0) bump(f, 100 + s);
    }
  }
  if (scores.size === 0) {
    // No food matches every word ("whole-wheat toast"): add up the words each food matches.
    // Typo-level matches (score 1) are too loose here, so only clear word matches count.
    for (const f of foods) {
      let total = 0;
      for (const w of words) {
        let best = 0;
        for (const q of new Set([w, singular(w)])) if (q.length >= 3) best = Math.max(best, scoreFood(f, q));
        if (best >= 2) total += best;
      }
      if (total > 0) bump(f, total);
    }
  }
  for (const w of words) {
    const id = EVERYDAY_FORM[singular(w)];
    if (id && scores.has(id)) scores.set(id, scores.get(id)! + 1.5);
  }
  const byId = new Map(foods.map((f) => [f.id, f]));
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || packagedLast(byId.get(a[0])!, byId.get(b[0])!) || normalise(byId.get(a[0])!.name).localeCompare(normalise(byId.get(b[0])!.name)))
    .map(([id]) => byId.get(id)!);
}

/** The food's serving whose name shares a word with the phrase ("slice", "glass", "pot"…). */
export function servingForWords(food: Food, phrase: string) {
  const words = new Set(normalise(phrase).split(" ").map(singular));
  return food.servings.find((s) =>
    normalise(s.name)
      .split(" ")
      .some((w) => w.length > 2 && !/^\d/.test(w) && words.has(singular(w))),
  );
}

// ---------------------------------------------------------------------------- basic reader

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, single: 1, two: 2, couple: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  half: 0.5, quarter: 0.25, dozen: 12,
};
const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };
const UNIT_FACTORS: Record<string, number> = { g: 1, gr: 1, gram: 1, grams: 1, kg: 1000, ml: 1, l: 1000, cl: 10 };

interface Chunk {
  text: string;
  quantity: number | null;
  /** Weight or volume the user typed (g or ml). */
  amount: number | null;
  rest: string;
}

/** Splits a description into chunks with an optional count or weight each. Pure; exported for tests. */
export function splitMealText(text: string): Chunk[] {
  return text
    .slice(0, MAX_MEAL_TEXT)
    .split(/[,;\n+&]|\band\b|\bwith\b|\bplus\b/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_DETECTED_ITEMS)
    .map((original) => {
      let s = original.toLowerCase();
      for (const [glyph, value] of Object.entries(FRACTIONS)) s = s.replace(glyph, ` ${value} `);
      let quantity: number | null = null;
      let amount: number | null = null;
      // "150 g", "150g", "0.5 l"
      const weight = s.match(/(\d+(?:[.,]\d+)?)\s*(kg|grams?|gr|g|ml|cl|l)\b/);
      if (weight) {
        amount = Number(weight[1].replace(",", ".")) * UNIT_FACTORS[weight[2]];
        s = s.replace(weight[0], " ");
      }
      // "2", "1.5", "1/2"
      const fraction = s.match(/\b(\d+)\s*\/\s*(\d+)\b/);
      const plain = s.match(/(?:^|\s)(\d+(?:[.,]\d+)?)(?=\s|$|x\b)/);
      if (fraction && Number(fraction[2]) > 0) {
        quantity = Number(fraction[1]) / Number(fraction[2]);
        s = s.replace(fraction[0], " ");
      } else if (plain) {
        quantity = Number(plain[1].replace(",", "."));
        s = s.replace(plain[0], " ");
      } else {
        const word = s.match(/\b(a|an|one|single|two|couple|three|four|five|six|seven|eight|nine|ten|half|quarter|dozen)\b/);
        if (word) {
          quantity = NUMBER_WORDS[word[1]];
          s = s.replace(word[0], " ");
        }
      }
      const rest = normalise(s.replace(/\bx\b/g, " "));
      return { text: original, quantity, amount, rest };
    })
    .filter((c) => c.rest.length > 0);
}

function clamp(n: number, max: number) {
  return Math.min(max, Math.max(0.01, n));
}

function lineFor(food: Food, opts: { text: string; quantity: number | null; amount: number | null; servingHint?: string; ranked: Food[] }): DetectedItem {
  const alternatives = opts.ranked.filter((f) => f.id !== food.id).slice(0, 4).map((f) => f.id);
  if (opts.amount && opts.amount > 0) {
    return { text: opts.text, foodId: food.id, servingId: null, servingAmount: clamp(opts.amount, MAX_AMOUNT), quantity: 1, alternatives };
  }
  const serving = (opts.servingHint ? servingForWords(food, opts.servingHint) : undefined) ?? defaultServing(food);
  return { text: opts.text, foodId: food.id, servingId: serving.id, servingAmount: serving.amount, quantity: clamp(opts.quantity ?? 1, MAX_QUANTITY), alternatives };
}

/** Reads a description without any AI: counts, weights, serving words and library search. */
export function parseMealText(text: string, foods: Food[]): DetectedItem[] {
  return splitMealText(text).map((chunk) => {
    const ranked = rankFoods(foods, chunk.rest);
    const best = ranked[0];
    if (!best) return { text: chunk.text, foodId: null, servingId: null, servingAmount: 0, quantity: 0, alternatives: [] };
    return lineFor(best, { text: chunk.text, quantity: chunk.quantity, amount: chunk.amount, servingHint: chunk.rest, ranked });
  });
}

// ---------------------------------------------------------------------------- AI reader output

/** What the model is asked to return for each food it finds. */
export interface AiItem {
  text?: unknown;
  foodId?: unknown;
  servingId?: unknown;
  quantity?: unknown;
  grams?: unknown;
}

const positive = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

/**
 * Checks the model's answer against the library: unknown food or serving ids are never trusted,
 * numbers are clamped, and alternatives come from the app's own search.
 */
export function fromAiItems(raw: unknown, foods: Food[]): DetectedItem[] {
  const list = raw && typeof raw === "object" && Array.isArray((raw as { items?: unknown }).items) ? (raw as { items: AiItem[] }).items : [];
  const byId = new Map(foods.map((f) => [f.id, f]));
  return list.slice(0, MAX_DETECTED_ITEMS).flatMap((item): DetectedItem[] => {
    if (!item || typeof item !== "object") return [];
    const text = typeof item.text === "string" ? item.text.trim().slice(0, 120) : "";
    const food = typeof item.foodId === "string" ? byId.get(item.foodId) : undefined;
    const ranked = text ? rankFoods(foods, text) : [];
    if (!food) {
      if (!text) return [];
      return [{ text, foodId: null, servingId: null, servingAmount: 0, quantity: 0, alternatives: ranked.slice(0, 4).map((f) => f.id) }];
    }
    const label = text || food.name;
    const grams = positive(item.grams);
    if (grams) return [lineFor(food, { text: label, quantity: 1, amount: grams, ranked })];
    const serving = typeof item.servingId === "string" ? food.servings.find((s) => s.id === item.servingId) : undefined;
    const base = lineFor(food, { text: label, quantity: positive(item.quantity), amount: null, ranked });
    return [serving ? { ...base, servingId: serving.id, servingAmount: serving.amount } : base];
  });
}

// ---------------------------------------------------------------------------- AI catalogue

/**
 * The foods worth showing the AI for this description: every basic and custom food, plus the
 * packaged products that best match its words. Keeps requests small with thousands of products.
 */
export function candidateFoods(text: string, foods: Food[], maxPackaged = 60): Food[] {
  const words = [...new Set(normalise(text).split(" "))].filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !PORTION_WORDS.has(singular(w)));
  const basic: Food[] = [];
  const scored: { food: Food; score: number }[] = [];
  for (const f of foods) {
    if (f.verification !== "community-label") {
      basic.push(f);
      continue;
    }
    let score = 0;
    for (const w of words) score += Math.max(scoreFood(f, w), w === singular(w) ? 0 : scoreFood(f, singular(w)));
    if (score > 0) scored.push({ food: f, score });
  }
  scored.sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name));
  return [...basic, ...scored.slice(0, maxPackaged).map((s) => s.food)];
}
