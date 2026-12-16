// Forgiving food search: case/accent-insensitive, partial words, any word order,
// matches categories and brands, and tolerates small typos.

import { CATEGORY_BY_ID } from "@/data/categories";
import type { Food } from "./types";

export function normalise(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
}

/** Common alternative names and spellings. */
const SYNONYMS: Record<string, string[]> = {
  fiber: ["fibre"],
  yoghurt: ["yogurt"],
  courgette: ["zucchini"],
  aubergine: ["eggplant"],
  prawn: ["shrimp"],
  prawns: ["shrimp"],
  garbanzo: ["chickpeas"],
  pois: ["chickpeas"],
  chiche: ["chickpeas"],
  oatmeal: ["oats"],
  porridge: ["oats"],
  capsicum: ["pepper"],
  cantaloupe: ["melon"],
  pb: ["peanut"],
  lablabi: ["chickpeas"],
  ful: ["fava"],
  foul: ["fava"],
  khobz: ["baguette", "bread"],
  coffee: ["espresso", "cappuccino", "coffee"],
  cafe: ["coffee", "espresso"],
  capucin: ["cappuccino"],
  cappucino: ["cappuccino"],
  capuccino: ["cappuccino"],
  capucino: ["cappuccino"],
  expresso: ["espresso"],
  bambalouni: ["doughnut"],
  donut: ["doughnut"],
  genoise: ["sponge"],
};

/** Levenshtein distance ≤ 1 (one insert, delete or substitution). */
function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

export function haystack(food: Food): string {
  const cats = food.tags.map((t) => CATEGORY_BY_ID.get(t)?.name ?? t).join(" ");
  return normalise([food.name, food.brand ?? "", food.state ?? "", cats].join(" "));
}

/** Score 0 = no match; higher is better. */
export function scoreFood(food: Food, query: string): number {
  const q = normalise(query);
  if (!q) return 1;
  const name = normalise(food.name);
  const nameWords = name.split(" ");
  // Brand, state and collection names match only from the start of a word, so "aple"
  // doesn't match "Tunisian St-aple-s".
  const otherWords = haystack(food).split(" ").filter(Boolean);
  const fuzzy = (v: string, w: string) => withinOneEdit(v, w) || (w.length > v.length && withinOneEdit(v, w.slice(0, v.length)));
  let score = 0;
  for (const token of q.split(/\s+/)) {
    const variants = [token, ...(SYNONYMS[token] ?? [])];
    let best = 0;
    for (const v of variants) {
      if (name.startsWith(v)) best = Math.max(best, 5);
      else if (nameWords.some((w) => w.startsWith(v))) best = Math.max(best, 4);
      else if (v.length >= 3 && name.includes(v)) best = Math.max(best, 3); // "berr" → strawberries
      else if (otherWords.some((w) => w.startsWith(v))) best = Math.max(best, 2);
      else if (v.length >= 4 && (nameWords.some((w) => fuzzy(v, w)) || otherWords.some((w) => w.length >= 5 && withinOneEdit(v, w)))) {
        best = Math.max(best, 1);
      }
    }
    if (best === 0) return 0; // every word must match something
    score += best;
  }
  return score;
}

/** Sort helper: generic library foods before packaged products. */
export function packagedLast(a: Food, b: Food): number {
  return Number(a.verification === "community-label") - Number(b.verification === "community-label");
}

export function searchFoods(foods: Food[], query: string): Food[] {
  if (!normalise(query)) return foods;
  return foods
    .map((f) => ({ f, s: scoreFood(f, query) }))
    .filter((x) => x.s > 0)
    // Equal matches: basic foods before packaged products, then by name.
    .sort((a, b) => b.s - a.s || packagedLast(a.f, b.f) || a.f.name.localeCompare(b.f.name))
    .map((x) => x.f);
}
