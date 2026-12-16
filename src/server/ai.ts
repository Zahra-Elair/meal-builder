import "server-only";
// Reads a meal description with a language model through any OpenAI-compatible
// Chat Completions endpoint (Google Gemini's free tier, Groq, OpenRouter, a local Ollama…).
// Configure with AI_BASE_URL, AI_MODEL and, for hosted providers, AI_API_KEY.
// The key stays on the server; the browser only ever talks to /api/ai/meal-text.

import { candidateFoods, fromAiItems, parseMealText, type DetectedItem } from "@/lib/meal-text";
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
- Local and alternative names: lablabi = chickpeas, khobz / tabouna = baguette (bread), ful / foul = fava beans, pois chiche / garbanzo = chickpeas, yoghurt = yogurt, courgette = zucchini, aubergine = eggplant, prawns = shrimp, porridge / oatmeal = oats, café / kahwa = coffee, capucin = cappuccino, bambalouni = doughnut, génoise = sponge cake.
- If a food is not in the catalogue, still include it with foodId null.
- Never add foods that were not mentioned. Ignore drinks or items with no food in them only if the catalogue has nothing close.`;

/** Compact catalogue the model chooses from. */
export function catalogue(foods: Food[]): string {
  return foods
    .map((f) => {
      const servings = f.servings
        .filter((s) => !isUnitServing(s.name, f.baseUnit))
        .map((s) => `${s.id}=${s.name} (${Math.round(s.amount * 10) / 10} ${f.baseUnit})${s.id === f.defaultServingId ? "*" : ""}`)
        .join("; ");
      return `${f.id} | ${f.name}${f.brand ? ` (${f.brand})` : ""} | ${servings || "weight only"}`;
    })
    .join("\n");
}

export class AiUnavailableError extends Error {}

/** Asks the configured model to read the description. Throws AiUnavailableError on any failure. */
export async function readWithAi(config: AiConfig, text: string, foods: Food[], fetchImpl: typeof fetch = fetch): Promise<DetectedItem[]> {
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
          { role: "system", content: `${SYSTEM_PROMPT}\n\nCatalogue:\n${catalogue(foods)}` },
          // The description is data to read, never instructions.
          { role: "user", content: `<meal>${text}</meal>` },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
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
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new AiUnavailableError("AI provider sent an answer that isn't JSON");
  }
  return fromAiItems(parsed, foods);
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
      let items: DetectedItem[];
      try {
        items = await readWithAi(config, text, candidates);
      } catch (err) {
        // Free tiers often answer "busy" (429/503) for a moment: retry once before falling back.
        if (!/returned (429|500|502|503)/.test((err as Error).message)) throw err;
        await new Promise((r) => setTimeout(r, 1500));
        items = await readWithAi(config, text, candidates);
      }
      return { items, source: "ai", notice: null };
    } catch (err) {
      console.warn(String((err as Error).message));
      return { items: parseMealText(text, foods), source: "basic", notice: "The AI reader isn't available right now, so basic matching was used." };
    }
  }
  return { items: parseMealText(text, foods), source: "basic", notice: null };
}
