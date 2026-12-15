"use client";

import { Heart, History, Pencil, Plus, Trash2, UtensilsCrossed } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import useSWR, { mutate } from "swr";
import { CustomFoodModal } from "@/components/custom-food-form";
import { FoodCard } from "@/components/food-card";
import { FoodDetailModal } from "@/components/food-detail";
import { Energy, MacroPills } from "@/components/nutrition";
import { useAppData, useDraft } from "@/components/providers";
import { SignInPrompt } from "@/components/sign-in-prompt";
import { useToast } from "@/components/toast";
import { Button, ButtonLink, Card, ConfirmDialog, EmptyState, PageHeader, Spinner, cx } from "@/components/ui";
import { api } from "@/lib/api";
import { mealTypeForNow, today } from "@/lib/dates";
import { MEAL_LABELS } from "@/lib/draft";
import { nutrientsForSelection, sumNutrients } from "@/lib/nutrition";
import type { Food, SavedMeal } from "@/lib/types";

const TABS = [
  { id: "saved", label: "Saved meals", icon: UtensilsCrossed },
  { id: "favourites", label: "Favourite foods", icon: Heart },
  { id: "recent", label: "Recently used", icon: History },
  { id: "custom", label: "My custom foods", icon: Pencil },
] as const;
type Tab = (typeof TABS)[number]["id"];

export function MealsView() {
  const { user, ready } = useAppData();
  const params = useSearchParams();
  const router = useRouter();
  const tabParam = params.get("tab");
  const tab: Tab = TABS.some((t) => t.id === tabParam) ? (tabParam as Tab) : "saved";

  if (!ready) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }
  if (!user) {
    return (
      <SignInPrompt title="Your meals and favourites" next="/meals">
        Save meal combinations like “My usual breakfast”, favourite foods and create custom foods from product labels.
      </SignInPrompt>
    );
  }

  return (
    <>
      <PageHeader title="My meals" subtitle="Reusable meals, favourite foods and your own custom foods." />
      <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => router.replace(t.id === "saved" ? "/meals" : `/meals?tab=${t.id}`, { scroll: false })}
            className={cx(
              "flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm whitespace-nowrap transition",
              tab === t.id ? "bg-ink font-medium text-white" : "bg-surface text-muted ring-1 ring-line hover:text-ink",
            )}
          >
            <t.icon className="size-4" /> {t.label}
          </button>
        ))}
      </div>
      {tab === "saved" && <SavedMeals />}
      {tab === "favourites" && <FoodList kind="favourites" />}
      {tab === "recent" && <FoodList kind="recent" />}
      {tab === "custom" && <CustomFoods />}
    </>
  );
}

function SavedMeals() {
  const { data, isLoading, error } = useSWR<{ savedMeals: SavedMeal[] }>("/api/saved-meals");
  const { foodsById } = useAppData();
  const { dispatch, draft } = useDraft();
  const router = useRouter();
  const toast = useToast();
  const [toDelete, setToDelete] = useState<SavedMeal | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingUse, setPendingUse] = useState<{ saved: SavedMeal; mode: "copy" | "edit" } | null>(null);

  function load(saved: SavedMeal, mode: "copy" | "edit") {
    const available = saved.items.filter((i) => foodsById.has(i.foodId));
    if (available.length < saved.items.length) {
      toast({ tone: "error", message: `${saved.items.length - available.length} food(s) in this meal are no longer available and were left out.` });
    }
    dispatch({ type: "loadSaved", saved: { ...saved, items: available }, mode, mealType: mealTypeForNow(), date: today() });
    router.push("/build");
  }

  function use(saved: SavedMeal, mode: "copy" | "edit") {
    // Don't silently throw away a meal the user is in the middle of building.
    if (draft.items.length > 0) setPendingUse({ saved, mode });
    else load(saved, mode);
  }

  async function remove(saved: SavedMeal) {
    setBusy(true);
    try {
      await api.del(`/api/saved-meals/${saved.id}`);
      await mutate("/api/saved-meals");
      toast({ tone: "success", message: `“${saved.name}” deleted` });
    } catch (err) {
      toast({ tone: "error", message: (err as Error).message });
    } finally {
      setBusy(false);
      setToDelete(null);
    }
  }

  if (isLoading) return <Spinner />;
  if (error) return <EmptyState icon="⚠️" title="Couldn't load saved meals">{(error as Error).message}</EmptyState>;
  const saved = data?.savedMeals ?? [];
  if (saved.length === 0) {
    return (
      <EmptyState icon="🍱" title="No saved meals yet" action={<ButtonLink href="/build"><Plus className="size-4" /> Build a meal</ButtonLink>}>
        Build a meal you eat often, then tap “Save as reusable meal”. Next time it&apos;s one tap away.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {saved.map((s) => {
          const lines = s.items.map((i) => ({ item: i, food: foodsById.get(i.foodId) }));
          const totals = sumNutrients(lines.flatMap((l) => (l.food ? [nutrientsForSelection(l.food, l.item)] : [])));
          return (
            <Card key={s.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium tracking-wider text-muted uppercase">{s.mealType === "custom" ? "Meal" : MEAL_LABELS[s.mealType]}</p>
                  <h3 className="truncate text-lg font-semibold">{s.name}</h3>
                  {s.description && <p className="truncate text-sm text-muted">{s.description}</p>}
                </div>
                <Energy kcal={totals.kcal} className="shrink-0 pt-4 font-semibold" />
              </div>
              <p className="mt-2 text-sm text-muted">
                {lines.map((l) => (l.food ? `${l.food.emoji} ${l.food.name}` : "Unavailable food")).join(" · ")}
              </p>
              <MacroPills n={totals} compact className="mt-3" />
              <div className="mt-4 flex flex-wrap gap-2 pt-1">
                <Button size="sm" onClick={() => use(s, "copy")}>
                  Use this meal
                </Button>
                <Button size="sm" variant="secondary" onClick={() => use(s, "edit")}>
                  <Pencil className="size-4" /> Edit
                </Button>
                <Button size="sm" variant="ghost" className="ml-auto text-rose-700" onClick={() => setToDelete(s)} aria-label={`Delete ${s.name}`}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
      <ConfirmDialog
        open={!!toDelete}
        title="Delete saved meal?"
        message={`“${toDelete?.name}” will be removed. Meals you already logged are not affected.`}
        onConfirm={() => toDelete && remove(toDelete)}
        onClose={() => setToDelete(null)}
        busy={busy}
      />
      <ConfirmDialog
        open={!!pendingUse}
        title="Replace the meal you're building?"
        message={`You have ${draft.items.length} food(s) in the meal builder. Loading “${pendingUse?.saved.name}” replaces them.`}
        confirmLabel="Replace"
        onConfirm={() => {
          if (pendingUse) load(pendingUse.saved, pendingUse.mode);
          setPendingUse(null);
        }}
        onClose={() => setPendingUse(null)}
      />
    </>
  );
}

function FoodList({ kind }: { kind: "favourites" | "recent" }) {
  const { favourites, recent, foodsById } = useAppData();
  const [open, setOpen] = useState<Food | null>(null);
  const ids = kind === "favourites" ? [...favourites] : recent;
  const foods = ids.map((id) => foodsById.get(id)).filter((f): f is Food => !!f);

  if (foods.length === 0) {
    return kind === "favourites" ? (
      <EmptyState icon={<Heart className="size-6 text-rose-400" />} title="No favourite foods yet" action={<ButtonLink href="/foods" variant="secondary">Browse foods</ButtonLink>}>
        Open a food in the library and tap “Add to favourites”.
      </EmptyState>
    ) : (
      <EmptyState icon="🕘" title="Nothing used recently" action={<ButtonLink href="/build">Build a meal</ButtonLink>}>
        Foods from meals you log will appear here for quick access.
      </EmptyState>
    );
  }
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {foods.map((f) => (
          <FoodCard key={f.id} food={f} onOpen={setOpen} />
        ))}
      </div>
      <FoodDetailModal food={open} onClose={() => setOpen(null)} />
    </>
  );
}

function CustomFoods() {
  const { foods } = useAppData();
  const [editing, setEditing] = useState<{ open: boolean; food: Food | null }>({ open: false, food: null });
  const [open, setOpen] = useState<Food | null>(null);
  const custom = foods.filter((f) => f.isCustom);

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setEditing({ open: true, food: null })}>
          <Plus className="size-4" /> Create custom food
        </Button>
      </div>
      {custom.length === 0 ? (
        <EmptyState icon="🏷️" title="No custom foods yet">
          Values differ between brands. Copy the nutrition panel from your product&apos;s label to get exact numbers.
        </EmptyState>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {custom.map((f) => (
            <FoodCard key={f.id} food={f} onOpen={setOpen} />
          ))}
        </div>
      )}
      <FoodDetailModal
        food={open}
        onClose={() => setOpen(null)}
        onEdit={(f) => {
          setOpen(null);
          setEditing({ open: true, food: f });
        }}
      />
      <CustomFoodModal open={editing.open} food={editing.food} onClose={() => setEditing({ open: false, food: null })} />
    </>
  );
}
