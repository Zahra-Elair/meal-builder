"use client";

import { Plus, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { defaultServing, formatNumber, nutrientsForAmount, sumNutrients } from "@/lib/nutrition";
import { MAX_INGREDIENT_AMOUNT, MAX_PORTIONS, MAX_RECIPE_TEXT } from "@/lib/recipe";
import { ingredientFoods, type RecipeDraft, type RecipeLine } from "@/lib/recipe-text";
import { searchFoods } from "@/lib/search";
import type { Food, Nutrients } from "@/lib/types";
import { Energy, FoodAvatar, NutritionDashboard } from "./nutrition";
import { useAppData, useDraft } from "./providers";
import { useToast } from "./toast";
import { Button, Card, ErrorText, Stepper, cx, inputClass } from "./ui";

interface ReadResult {
  draft: RecipeDraft;
  source: "ai" | "basic";
  notice: string | null;
}

interface Line extends RecipeLine {
  key: number;
}

const ESTIMATE = "__estimate__";
let nextKey = 0;

/** Turns a saved recipe back into editable lines. */
function linesFromFood(food: Food): Line[] {
  return (food.recipe?.ingredients ?? []).map((i) => ({
    key: nextKey++,
    text: i.name,
    foodId: i.foodId,
    amount: i.amount,
    amountEstimated: false,
    estimate: i.estimated
      ? {
          name: i.name,
          per100: Object.fromEntries(Object.entries(i.nutrients).map(([k, v]) => [k, (v * 100) / i.amount])) as unknown as Nutrients,
        }
      : null,
    alternatives: [],
  }));
}

/**
 * "Make your own recipe": describe it in words, the AI turns it into ingredient amounts (with
 * estimates for what the library lacks), the user checks every line, then saves it as a food.
 */
export function RecipeBuilder({ editing, onDone }: { editing?: Food | null; onDone?: (food: Food | null) => void }) {
  const { user, foodsById, foods, refreshFoods } = useAppData();
  const { dispatch } = useDraft();
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<Pick<ReadResult, "source" | "notice"> | null>(null);
  const [name, setName] = useState(editing?.name ?? "");
  const [portions, setPortions] = useState(editing?.recipe?.portions ?? 4);
  const [portionsEstimated, setPortionsEstimated] = useState(false);
  const [lines, setLines] = useState<Line[] | null>(editing ? linesFromFood(editing) : null);

  async function read(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const result = await api.post<ReadResult>("/api/ai/recipe-text", { text });
      setLines(result.draft.lines.map((l) => ({ ...l, key: nextKey++ })));
      setName(result.draft.name);
      setPortions(result.draft.portions);
      setPortionsEstimated(result.draft.portionsEstimated);
      setMeta({ source: result.source, notice: result.notice });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls?.map((l) => (l.key === key ? { ...l, ...patch } : l)) ?? null);
  const remove = (key: number) => setLines((ls) => ls?.filter((l) => l.key !== key) ?? null);

  const valued = useMemo(
    () =>
      (lines ?? []).map((l) => {
        const food = l.foodId ? foodsById.get(l.foodId) : undefined;
        const per100 = food?.per100 ?? (l.foodId === null ? l.estimate?.per100 : undefined);
        return { line: l, food, nutrients: per100 && l.amount > 0 ? nutrientsForAmount(per100, l.amount) : null };
      }),
    [lines, foodsById],
  );
  const usable = valued.filter((v) => v.nutrients);
  const total = sumNutrients(usable.map((v) => v.nutrients!));
  const perPortion: Nutrients = { kcal: total.kcal / portions, protein: total.protein / portions, carbs: total.carbs / portions, fat: total.fat / portions, fibre: total.fibre / portions };
  const weight = usable.reduce((s, v) => s + v.line.amount, 0);
  const skipped = valued.length - usable.length;
  const estimatedCount = usable.filter((v) => !v.food).length;

  async function save(addToMeal: boolean) {
    setError(null);
    setSaving(true);
    try {
      const body = {
        name: name.trim() || "My recipe",
        emoji: editing?.emoji || "🍲",
        portions: Math.max(1, Math.round(portions)),
        ingredients: usable.map(({ line, food }) =>
          food ? { foodId: food.id, amount: line.amount } : { name: line.estimate!.name, amount: line.amount, per100: line.estimate!.per100 },
        ),
      };
      const { food } = editing
        ? await api.put<{ food: Food }>(`/api/recipes/${editing.id}`, body)
        : await api.post<{ food: Food }>("/api/recipes", body);
      await refreshFoods();
      if (addToMeal) {
        dispatch({ type: "add", food });
        toast({ tone: "success", message: `Saved ${food.name} and added a portion`, action: { label: "View meal", href: "/build" } });
      } else {
        toast({ tone: "success", message: editing ? `Updated ${food.name}` : `Saved ${food.name}` });
      }
      setLines(null);
      setMeta(null);
      setText("");
      onDone?.(food);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      {!editing && (
        <form onSubmit={read}>
          <label htmlFor="describe-recipe" className="flex items-center gap-2 font-medium">
            <Sparkles className="size-4 text-brand" /> Describe your recipe
          </label>
          <p className="mt-0.5 text-sm text-muted">
            List the ingredients the way you cook it, with amounts if you know them, and how many people it feeds. AI works out the
            amounts and fills in values for anything the food library doesn&apos;t have. You check every line before saving.
          </p>
          <textarea
            id="describe-recipe"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_RECIPE_TEXT}
            rows={4}
            placeholder="e.g. Mum's fish couscous for 6: 500 g couscous, 1 kg grouper, 2 onions, 3 potatoes, 2 carrots, a tomato paste can, 4 tbsp olive oil and a spoon of harissa"
            className="mt-3 w-full resize-y rounded-xl bg-soft px-3 py-2.5 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-brand"
          />
          <div className="mt-2 flex items-center justify-end gap-2">
            <ErrorText>{lines ? null : error}</ErrorText>
            <Button type="submit" size="sm" loading={busy} disabled={!text.trim()}>
              {lines ? "Read again" : "Estimate nutrition"}
            </Button>
          </div>
        </form>
      )}

      {lines && (
        <div className={cx(!editing && "mt-4 border-t border-line pt-4")}>
          {meta?.notice && <p className="mb-3 rounded-xl bg-soft px-3 py-2 text-xs text-muted">{meta.notice}</p>}

          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[200px] flex-1">
              <span className="mb-1.5 block text-sm font-medium">Recipe name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={inputClass} placeholder="My recipe" />
            </label>
            <div>
              <span className="mb-1.5 block text-sm font-medium">
                Portions{portionsEstimated && <span className="ml-1 font-normal text-muted">(guessed)</span>}
              </span>
              <Stepper value={portions} min={1} max={MAX_PORTIONS} label="Portions" onChange={(v) => { setPortions(v); setPortionsEstimated(false); }} />
            </div>
          </div>

          <h3 className="mt-5 text-sm font-medium">Ingredients for the whole recipe</h3>
          <p className="text-xs text-muted">Weighed as they go into the pot: raw meat, dry couscous and pasta. ≈ marks amounts the AI worked out from your words.</p>
          {valued.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No ingredients found. Add them below or describe the recipe again.</p>
          ) : (
            <ul className="mt-2 space-y-2" aria-label="Ingredients">
              {valued.map(({ line, food, nutrients }) => (
                <IngredientRow
                  key={line.key}
                  line={line}
                  food={food}
                  nutrients={nutrients}
                  onAmount={(amount) => update(line.key, { amount, amountEstimated: false })}
                  onPick={(id) =>
                    id === ESTIMATE
                      ? update(line.key, { foodId: null })
                      : update(line.key, {
                          foodId: id,
                          alternatives: [line.foodId, ...line.alternatives].filter((a): a is string => !!a && a !== id),
                          amount: line.amount || defaultServing(foodsById.get(id)!).amount,
                        })
                  }
                  onRemove={() => remove(line.key)}
                />
              ))}
            </ul>
          )}
          <AddIngredient
            foods={foods}
            onAdd={(f) => setLines((ls) => [...(ls ?? []), { key: nextKey++, text: f.name, foodId: f.id, amount: defaultServing(f).amount, amountEstimated: false, estimate: null, alternatives: [] }])}
          />

          <section className="mt-5 rounded-3xl bg-canvas p-4">
            <NutritionDashboard totals={perPortion} title={`Per portion (1 of ${formatNumber(portions, 2)})`} compact />
            <p className="tabular mt-3 text-xs text-muted">
              Whole recipe: <Energy kcal={total.kcal} className="font-medium text-ink" /> from {formatNumber(weight, 0)} g of ingredients
              {estimatedCount > 0 && ` · ${estimatedCount} ${estimatedCount === 1 ? "ingredient" : "ingredients"} estimated by AI`}
              {skipped > 0 && ` · ${skipped} not counted (no food or amount)`}
            </p>
          </section>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">
              {meta ? (meta.source === "ai" ? "Read by AI · library values where possible" : "Basic matching · library values") : "Values come from the food library"}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <ErrorText>{error}</ErrorText>
              <Button variant="ghost" size="sm" onClick={() => { setLines(null); setMeta(null); onDone?.(null); }}>
                Cancel
              </Button>
              {user ? (
                <>
                  <Button variant="secondary" size="sm" loading={saving} disabled={usable.length === 0} onClick={() => save(false)}>
                    {editing ? "Save changes" : "Save recipe"}
                  </Button>
                  <Button size="sm" loading={saving} disabled={usable.length === 0} onClick={() => save(true)}>
                    Save and add a portion
                  </Button>
                </>
              ) : (
                <Link href="/login?next=/recipes" className="text-sm font-medium text-brand hover:underline">
                  Sign in to save this recipe
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

function IngredientRow({
  line,
  food,
  nutrients,
  onAmount,
  onPick,
  onRemove,
}: {
  line: Line;
  food: Food | undefined;
  nutrients: Nutrients | null;
  onAmount: (amount: number) => void;
  onPick: (foodId: string) => void;
  onRemove: () => void;
}) {
  const { foodsById } = useAppData();
  const options = [food, ...line.alternatives.map((id) => foodsById.get(id))].filter((f): f is Food => !!f && !f.recipe);
  const usingEstimate = !food && !!line.estimate;
  const [amountText, setAmountText] = useState<string | null>(null);

  return (
    <li className={cx("flex items-center gap-3 rounded-2xl p-2.5 ring-1", nutrients ? "bg-surface ring-line/70" : "bg-soft ring-transparent")}>
      <FoodAvatar food={food} name={food ? undefined : line.estimate?.name ?? "?"} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs text-muted">“{line.text}”</p>
        <div className="flex flex-wrap items-center gap-x-2">
          {options.length > 0 || line.estimate ? (
            <select
              value={food?.id ?? (usingEstimate ? ESTIMATE : "")}
              onChange={(e) => e.target.value && onPick(e.target.value)}
              aria-label={`Food for “${line.text}”`}
              className="max-w-full min-w-0 truncate rounded-lg bg-transparent py-0.5 text-sm font-medium outline-none focus:ring-2 focus:ring-brand"
            >
              {!food && !line.estimate && <option value="">Not found — pick a food</option>}
              {line.estimate && <option value={ESTIMATE}>{line.estimate.name} (AI estimate)</option>}
              {options.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          ) : (
            <p className="text-sm font-medium text-muted">Not in the library — add it below or remove it</p>
          )}
          {usingEstimate && <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] text-muted">AI estimate</span>}
        </div>
        {usingEstimate && (
          <p className="tabular text-[11px] text-faint">
            per 100 g: {Math.round(line.estimate!.per100.kcal)} kcal · P {formatNumber(line.estimate!.per100.protein)} · C{" "}
            {formatNumber(line.estimate!.per100.carbs)} · F {formatNumber(line.estimate!.per100.fat)}
          </p>
        )}
      </div>
      <label className="flex shrink-0 items-center gap-1 text-sm">
        {line.amountEstimated && <span className="text-muted" title="Amount worked out by the AI">≈</span>}
        <input
          inputMode="decimal"
          aria-label={`Grams of ${food?.name ?? line.estimate?.name ?? line.text}`}
          value={amountText ?? (line.amount ? String(Math.round(line.amount * 10) / 10) : "")}
          placeholder="?"
          onFocus={(e) => {
            setAmountText(line.amount ? String(Math.round(line.amount * 10) / 10) : "");
            e.currentTarget.select();
          }}
          onBlur={() => setAmountText(null)}
          onChange={(e) => {
            setAmountText(e.target.value);
            const n = Number(e.target.value.replace(",", "."));
            if (Number.isFinite(n) && n >= 0) onAmount(Math.min(n, MAX_INGREDIENT_AMOUNT));
          }}
          className="tabular h-8 w-16 rounded-lg bg-soft px-2 text-right outline-none focus:ring-2 focus:ring-brand"
        />
        <span className="text-xs text-muted">{food?.baseUnit ?? "g"}</span>
      </label>
      <span className="tabular w-16 shrink-0 text-right text-sm font-semibold">{nutrients ? <Energy kcal={nutrients.kcal} /> : "–"}</span>
      <button type="button" onClick={onRemove} aria-label={`Remove ${food?.name ?? line.text}`} className="shrink-0 rounded-full p-1 text-faint hover:text-ink">
        <X className="size-4" />
      </button>
    </li>
  );
}

function AddIngredient({ foods, onAdd }: { foods: Food[]; onAdd: (food: Food) => void }) {
  const [q, setQ] = useState("");
  const results = useMemo(() => (q.trim().length >= 2 ? searchFoods(ingredientFoods(foods), q).slice(0, 6) : []), [foods, q]);
  return (
    <div className="mt-3">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add an ingredient from the library…" aria-label="Add an ingredient" className={cx(inputClass, "h-10")} />
      {results.length > 0 && (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {results.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => {
                  onAdd(f);
                  setQ("");
                }}
                className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1.5 text-sm ring-1 ring-line hover:ring-ink/30"
              >
                <Plus className="size-3.5" /> {f.name}
                {f.brand && <span className="text-muted">· {f.brand}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
