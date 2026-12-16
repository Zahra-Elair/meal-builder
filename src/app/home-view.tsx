"use client";

import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { CATEGORIES } from "@/data/categories";
import { FoodCard } from "@/components/food-card";
import { FoodDetailModal } from "@/components/food-detail";
import { Energy, NutritionDashboard } from "@/components/nutrition";
import { useAppData, useDraft } from "@/components/providers";
import { ButtonLink, Card, Spinner } from "@/components/ui";
import { today } from "@/lib/dates";
import { sumNutrients } from "@/lib/nutrition";
import type { Food, LoggedMeal, SavedMeal } from "@/lib/types";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function HomeView() {
  const { user, ready, foods, foodsById, recent, favourites } = useAppData();
  const { draft, totals: draftTotals } = useDraft();
  const [open, setOpen] = useState<Food | null>(null);
  const date = today();
  const day = useSWR<{ meals: LoggedMeal[] }>(user ? `/api/meals?date=${date}` : null);
  const saved = useSWR<{ savedMeals: SavedMeal[] }>(user ? "/api/saved-meals" : null);

  const meals = day.data?.meals ?? [];
  const dayTotals = sumNutrients(meals.map((m) => m.totals));
  const quickFoods = [...new Set([...recent, ...favourites])].map((id) => foodsById.get(id)).filter((f): f is Food => !!f).slice(0, 6);
  const starter = ["egg-boiled", "skyr-plain", "apple", "tuna-water", "oats", "banana"].map((id) => foodsById.get(id)).filter((f): f is Food => !!f);
  const showcase = quickFoods.length > 0 ? quickFoods : starter;
  const countFor = (tag: string) => foods.filter((f) => f.tags.includes(tag)).length;
  const dishes = ["recipe-couscous-lamb", "recipe-lablabi", "recipe-ojja", "recipe-brik-egg", "recipe-makarouna", "recipe-salade-mechouia"]
    .map((id) => foodsById.get(id))
    .filter((f): f is Food => !!f);

  return (
    <div className="space-y-8">
      <section>
        <p className="text-sm text-muted">{ready ? `${greeting()}${user?.displayName ? `, ${user.displayName}` : ""}` : " "}</p>
        <h1 className="mt-1 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">Build meals from simple foods.</h1>
        <p className="mt-2 max-w-xl text-muted">Pick the ingredients you have, choose familiar portions, and see calories, protein, carbs, fat and fibre add up instantly.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <ButtonLink href="/build" size="lg">
            <Plus className="size-5" /> {draft.items.length > 0 ? "Continue your meal" : "Build a meal"}
          </ButtonLink>
          <ButtonLink href="/foods" size="lg" variant="secondary">
            Browse foods
          </ButtonLink>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {user ? (
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Today</h2>
              <Link href="/day" className="flex items-center gap-1 text-sm font-medium text-brand hover:underline">
                Daily dashboard <ArrowRight className="size-4" />
              </Link>
            </div>
            {day.isLoading ? (
              <Spinner />
            ) : (
              <>
                <NutritionDashboard totals={dayTotals} targets={user.targets} title="Eaten today" compact />
                <ul className="mt-4 space-y-1.5 text-sm">
                  {meals.length === 0 ? (
                    <li className="text-muted">No meals logged yet today.</li>
                  ) : (
                    meals.map((m) => (
                      <li key={m.id} className="flex justify-between">
                        <span className="truncate">{m.name}</span>
                        <Energy kcal={m.totals.kcal} className="font-medium" />
                      </li>
                    ))
                  )}
                </ul>
              </>
            )}
          </Card>
        ) : (
          <Card>
            <h2 className="font-semibold">{draft.items.length > 0 ? "The meal you're building" : "How it works"}</h2>
            {draft.items.length > 0 ? (
              <NutritionDashboard totals={draftTotals} title={draft.name} compact className="mt-4" />
            ) : (
              <ol className="mt-4 space-y-3 text-sm">
                {[
                  ["Browse", "Explore foods by collection — high protein, low calorie, high fibre and more."],
                  ["Select", "Tap + to add a familiar portion: one egg, one apple, one pot of yogurt."],
                  ["See totals", "Calories and macros update as you adjust quantities and portions."],
                ].map(([t, d], i) => (
                  <li key={t} className="flex gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand">{i + 1}</span>
                    <span>
                      <strong className="font-medium">{t}.</strong> <span className="text-muted">{d}</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-5 text-xs text-muted">
              <Link href="/login?mode=register" className="font-medium text-brand hover:underline">
                Create a free account
              </Link>{" "}
              to log meals by day, save favourites and add your own foods.
            </p>
          </Card>
        )}

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">{user ? "Saved meals" : "Popular starting points"}</h2>
            {user && (
              <Link href="/meals" className="flex items-center gap-1 text-sm font-medium text-brand hover:underline">
                All <ArrowRight className="size-4" />
              </Link>
            )}
          </div>
          {user ? (
            saved.data && saved.data.savedMeals.length > 0 ? (
              <ul className="divide-y divide-line">
                {saved.data.savedMeals.slice(0, 4).map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="truncate">
                      <span className="mr-2">{s.items.map((i) => foodsById.get(i.foodId)?.emoji ?? "").join("")}</span>
                      {s.name}
                    </span>
                    <Link href="/meals" className="shrink-0 font-medium text-brand hover:underline">
                      Use
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Save a meal you eat often from the meal builder — it will show up here.</p>
            )
          ) : (
            <p className="text-sm text-muted">Try 2 boiled eggs, a pot of skyr and an apple — a classic high-protein breakfast.</p>
          )}
        </Card>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{quickFoods.length > 0 ? "Your foods" : "Quick picks"}</h2>
          <Link href="/foods" className="flex items-center gap-1 text-sm font-medium text-brand hover:underline">
            Food library <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {showcase.map((f) => (
            <FoodCard key={f.id} food={f} onOpen={setOpen} />
          ))}
        </div>
      </section>

      {dishes.length > 0 && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Tunisian dishes</h2>
            <Link href="/recipes" className="flex items-center gap-1 text-sm font-medium text-brand hover:underline">
              All recipes, or make your own <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {dishes.map((f) => (
              <FoodCard key={f.id} food={f} onOpen={setOpen} />
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">Collections</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {CATEGORIES.map((c) => (
            <Link
              key={c.id}
              href={`/foods?cat=${c.id}`}
              className="group rounded-2xl bg-surface p-4 ring-1 ring-line transition hover:ring-ink/20"
            >
              <span className="text-xl">{c.icon}</span>
              <p className="mt-2 font-medium">
                {c.name}
              </p>
              <p className="text-xs text-muted">{countFor(c.id)} foods</p>
            </Link>
          ))}
        </div>
      </section>

      <FoodDetailModal food={open} onClose={() => setOpen(null)} />
    </div>
  );
}
