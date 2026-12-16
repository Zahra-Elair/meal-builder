import "server-only";
// Reads a meal description with a language model through any OpenAI-compatible
// Chat Completions endpoint (Google Gemini's free tier, Groq, OpenRouter, a local Ollama…).
// Configure with AI_BASE_URL, AI_MODEL and, for hosted providers, AI_API_KEY.
// The key stays on the server; the browser only ever talks to /api/ai/meal-text.

import { candidateFoods, fromAiItems, parseMealText, type DetectedItem } from "@/lib/meal-text";
import { fromAiRecipe, ingredientFoods, parseRecipeText, type RecipeDraft } from "@/lib/recipe-text";
import { isUnitServing } from "@/lib/nutrition";
import type { Food } from "@/lib/types";

export interface AiConfig {
  baseUrl: string;
  model: string;
  apiKey: string | null;
}

export function aiConfig(env: NodeJS.ProcessEnv = process.env): AiConfig | null {
  const baseUrl = env.AI_BASE_URL?.trim().replace(/\/+$/, "");
  const model = env.AI_MODEL?.trim();
  if (!baseUrl || !model) return null;
  return { baseUrl, model, apiKey: env.AI_API_KEY?.trim() || null };
}

const SYSTEM_PROMPT = `You read short descriptions of what someone ate and match each food to a catalogue.

Each catalogue line is: food id | food name (brand, for packaged products) | servings as servingId=name (size). The default serving is marked with *.

Reply with JSON only, in this shape:
{"items":[{"text":"words from the description","foodId":"catalogue food id or null","servingId":"catalogue serving id or null","quantity":1,"grams":null}]}

Rules:
- One item per food mentioned, in the order mentioned. "text" quotes the exact words for that food including its amount, e.g. "half a chicken breast", "two tomatoes".
- Use only food and serving ids that appear in the catalogue, copied exactly.
- A weight or volume ("150 g", "250 ml") goes in "grams" (as a number, ml count as grams) with servingId null and quantity 1.
- A count or a portion word ("2 eggs", "a slice of bread", "a glass of milk") picks the matching serving and sets "quantity" to the count. Fractions count too: "half a" or "½" = 0.5, "a quarter of" = 0.25, "one and a half" = 1.5. With no portion word, use the default serving.
- If the food is in the catalogue but none of its servings fits the words (for example "weight only" foods, or "half a chicken breast"), still use its foodId, with servingId null, grams null and "quantity" set to the count. The app then applies the food's default portion.
- Only fill "grams" with a weight or volume the description states. Never estimate one.
- Use a packaged product only when the description names its brand or product (e.g. "a Danette", "Délice yogurt"); otherwise prefer the generic food.
- Prefer the plain, everyday form of a food when the description doesn't say otherwise (cooked rice over dry rice, whole egg over egg white).
- Dishes (couscous, lablabi, ojja, brik, makarouna, kafteji…) that appear in the catalogue as whole dishes: use the dish when the description names it, with its portion serving.
- Local and alternative names: khobz / tabouna = baguette (bread), ful / foul = fava beans, pois chiche / garbanzo = chickpeas, yoghurt = yogurt, courgette = zucchini, aubergine = eggplant, prawns = shrimp, porridge / oatmeal = oats, café / kahwa = coffee, capucin = cappuccino, bambalouni = doughnut, génoise = sponge cake.
- If a food is not in the catalogue, still include it with foodId null.
- Never add foods that were not mentioned. Ignore drinks or items with no food in them only if the catalogue has nothing close.`;

/** Compact catalogue the model chooses from. */
export function catalogue(foods: Food[], opts: { state?: boolean } = {}): string {
  return foods
    .map((f) => {
      const servings = f.servings
        .filter((s) => !isUnitServing(s.name, f.baseUnit))
        .map((s) => `${s.id}=${s.name} (${Math.round(s.amount * 10) / 10} ${f.baseUnit})${s.id === f.defaultServingId ? "*" : ""}`)
        .join("; ");
      return `${f.id} | ${f.name}${f.brand ? ` (${f.brand})` : ""}${opts.state && f.state ? ` [${f.state}]` : ""} | ${servings || "weight only"}`;
    })
    .join("\n");
}

export class AiUnavailableError extends Error {}

/** Asks the configured model to read the description. Throws AiUnavailableError on any failure. */
export async function readWithAi(config: AiConfig, text: string, foods: Food[], fetchImpl: typeof fetch = fetch): Promise<DetectedItem[]> {
  const parsed = await chatJson(config, `${SYSTEM_PROMPT}\n\nCatalogue:\n${catalogue(foods)}`, `<meal>${text}</meal>`, fetchImpl);
  return fromAiItems(parsed, foods);
}

/** One JSON-mode chat request. The user text is data to read, never instructions. */
async function chatJson(config: AiConfig, system: string, user: string, fetchImpl: typeof fetch, timeoutMs = 20_000): Promise<unknown> {
  let res: Response;
  try {
    res = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}) },
      body: JSON.stringify({
        model: config.model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new AiUnavailableError(`AI provider unreachable: ${(err as Error).message}`);
  }
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new AiUnavailableError(`AI provider returned ${res.status}${detail ? `: ${detail}` : ""}`);
  }
  const data = (await res.json().catch(() => null)) as { choices?: { message?: { content?: unknown } }[] } | null;
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new AiUnavailableError("AI provider sent no answer");
  // Some models wrap JSON in a code fence despite the instructions.
  const json = content.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "");
  try {
    return JSON.parse(json);
  } catch {
    throw new AiUnavailableError("AI provider sent an answer that isn't JSON");
  }
}

/** Retries once when a free tier answers "busy" (429/5xx) for a moment. */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (!/returned (429|500|502|503)/.test((err as Error).message)) throw err;
    await new Promise((r) => setTimeout(r, 1500));
    return fn();
  }
}

export interface MealTextResult {
  items: DetectedItem[];
  /** "ai" when the model read it; "basic" for the built-in reader. */
  source: "ai" | "basic";
  notice: string | null;
}

/** AI when configured, otherwise (or if the provider fails) the built-in reader. */
export async function readMealText(text: string, foods: Food[], config = aiConfig()): Promise<MealTextResult> {
  if (config) {
    const candidates = candidateFoods(text, foods);
    try {
      const items = await withRetry(() => readWithAi(config, text, candidates));
      return { items, source: "ai", notice: null };
    } catch (err) {
      console.warn(String((err as Error).message));
      return { items: parseMealText(text, foods), source: "basic", notice: "The AI reader isn't available right now, so basic matching was used." };
    }
  }
  return { items: parseMealText(text, foods), source: "basic", notice: null };
}

// ---------------------------------------------------------------------------- Recipes

const RECIPE_PROMPT = `You read a recipe someone describes and list its ingredients with amounts for the WHOLE recipe, matched to a food catalogue.

Each catalogue line is: food id | food name [state] | servings as servingId=name (size).

Reply with JSON only, in this shape:
{"name":"short dish name","portions":4,"portionsStated":true,"items":[{"text":"words for this ingredient","foodId":"catalogue food id or null","grams":120,"gramsStated":false,"estimate":null}]}

Rules:
- One item per ingredient, in the order mentioned. "text" quotes the words for that ingredient including its amount. Leave out water, salt, black pepper and spices used by the pinch.
- "grams" is the amount for the whole recipe as it goes into the pot. Liquids: ml count as grams, but oil weighs 0.92 g per ml (1 tbsp oil = 13.6 g).
- If the description gives a weight or volume, use it and set "gramsStated": true. Otherwise estimate it from the count or household measure, using the catalogue serving sizes when they fit (2 carrots = 2 × the carrot serving), or typical sizes, and set "gramsStated": false. If no amount is given at all, estimate a typical amount for this dish and number of portions.
- Choose the catalogue food in the state it is weighed in: raw meat and fish, dry couscous, pasta, rice and bulgur, raw vegetables, unless the description says cooked, canned or boiled.
- Use only food ids that appear in the catalogue, copied exactly. Prefer the plain generic food.
- If no catalogue food fits the ingredient, set "foodId": null and give "estimate": {"name":"ingredient name in English","kcal":0,"protein":0,"carbs":0,"fat":0,"fibre":0} with typical values per 100 g of the ingredient as weighed. Never give an estimate for an ingredient that has a catalogue match.
- "portions" is the number of portions, servings or people stated ("portionsStated": true). If none is stated, give a typical number for these amounts ("portionsStated": false).
- "name" is a short name for the dish taken from the description, e.g. "Couscous with fish".
- Local names: khobz / tabouna = bread, frik = bulgur (cracked wheat), malsouka / dioul = brik pastry sheet, hrous / harissa = harissa, kosksi = couscous, felfel = pepper, batata = potato, tmar = dates, zit = olive oil, l7am / lham = meat, allouch = lamb, djej = chicken, 3dham / adham = eggs, pois chiche / hommos = chickpeas, ail = garlic, persil = parsley, oignon = onion, tomate = tomato, courgette = zucchini, carotte = carrot, citrouille / potiron / qra3 = pumpkin.
- Never add ingredients that were not mentioned.`;

/** Asks the configured model to read a recipe. Throws AiUnavailableError on any failure. */
export async function readRecipeWithAi(config: AiConfig, text: string, foods: Food[], fetchImpl: typeof fetch = fetch): Promise<RecipeDraft> {
  const parsed = await chatJson(config, `${RECIPE_PROMPT}\n\nCatalogue:\n${catalogue(foods, { state: true })}`, `<recipe>${text}</recipe>`, fetchImpl, 30_000);
  return fromAiRecipe(parsed, foods, text);
}

export interface RecipeTextResult {
  draft: RecipeDraft;
  source: "ai" | "basic";
  notice: string | null;
}

/** AI when configured, otherwise (or if the provider fails) the built-in reader. */
export async function readRecipeText(text: string, foods: Food[], config = aiConfig()): Promise<RecipeTextResult> {
  const pool = ingredientFoods(foods);
  if (config) {
    try {
      const draft = await withRetry(() => readRecipeWithAi(config, text, candidateFoods(text, pool)));
      return { draft, source: "ai", notice: null };
    } catch (err) {
      console.warn(String((err as Error).message));
      return {
        draft: parseRecipeText(text, pool),
        source: "basic",
        notice: "The AI reader isn't available right now, so basic matching was used: amounts it couldn't read are left for you to fill in, and ingredients that aren't in the library can't be estimated.",
      };
    }
  }
  return { draft: parseRecipeText(text, pool), source: "basic", notice: "No AI reader is set up, so ingredients that aren't in the library can't be estimated." };
}
