"use client";

import { Check, Heart, Plus } from "lucide-react";
import { useState } from "react";
import { defaultServing, formatAmount, namesItsAmount, nutrientsForAmount, nutrientsForServing } from "@/lib/nutrition";
import type { Food } from "@/lib/types";
import { Energy, FoodAvatar, MacroPills } from "./nutrition";
import { useAppData, useDraft } from "./providers";
import { cx } from "./ui";

export type Basis = "serving" | "100";

export function portionCaption(food: Food, basis: Basis): string {
  if (food.recipe) return "per portion";
  if (basis === "100") return `per 100 ${food.baseUnit}`;
  const s = defaultServing(food);
  return namesItsAmount(s.name, food.baseUnit) ? `per ${s.name}` : `per ${s.name} (${formatAmount(s.amount, food.baseUnit)})`;
}

export function FoodCard({ food, basis = "serving", onOpen }: { food: Food; basis?: Basis; onOpen: (food: Food) => void }) {
  const { dispatch, countByFood } = useDraft();
  const { favourites } = useAppData();
  const [pulse, setPulse] = useState(0);
  // Dishes are always shown per portion: their weight changes with cooking.
  if (food.recipe) basis = "serving";
  const n = basis === "100" ? nutrientsForAmount(food.per100, 100) : nutrientsForServing(food, defaultServing(food));
  const inMeal = countByFood.get(food.id);

  return (
    <div className="group relative flex items-center gap-3 rounded-2xl bg-surface p-3 ring-1 ring-line/70 transition hover:ring-line hover:shadow-sm">
      <button
        type="button"
        onClick={() => onOpen(food)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none"
        aria-label={`${food.name}: open details`}
      >
        <FoodAvatar food={food} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate font-medium">{food.name}</p>
            {favourites.has(food.id) && <Heart className="size-3.5 shrink-0 fill-rose-400 text-rose-400" aria-label="Favourite" />}
          </div>
          <p className="truncate text-xs text-muted">
            {food.brand ? `${food.brand} · ` : ""}
            <Energy kcal={n.kcal} className="font-semibold text-ink" /> {portionCaption(food, basis)}
          </p>
          <MacroPills n={n} compact className="mt-1.5" />
        </div>
      </button>
      <button
        type="button"
        onClick={() => {
          dispatch({ type: "add", food });
          setPulse((p) => p + 1);
        }}
        aria-label={`Add ${food.name} to meal`}
        className={cx(
          "relative flex size-11 shrink-0 items-center justify-center rounded-full transition active:scale-90",
          inMeal ? "bg-brand text-white" : "bg-brand-soft text-brand hover:bg-brand hover:text-white",
        )}
      >
        <span key={pulse} className={pulse ? "animate-pop" : undefined}>
          {inMeal ? <Check className="size-5" /> : <Plus className="size-5" />}
        </span>
        {inMeal ? (
          <span className="tabular absolute -top-1 -right-1 min-w-5 rounded-full bg-ink px-1 text-[11px] font-semibold leading-5 text-white">
            {Number(inMeal.toFixed(2))}
          </span>
        ) : null}
      </button>
    </div>
  );
}
