"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { FoodCard } from "@/components/food-card";
import { FoodDetailModal } from "@/components/food-detail";
import { useAppData } from "@/components/providers";
import { RecipeBuilder } from "@/components/recipe-builder";
import { PageHeader, Spinner } from "@/components/ui";
import type { Food } from "@/lib/types";

export function RecipesView() {
  const { foods, foodsById, foodsLoading } = useAppData();
  const params = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState<Food | null>(null);
  const editId = params.get("edit");
  const editing = editId ? foodsById.get(editId) : undefined;
  const canEdit = !!editing?.isCustom && !!editing.recipe;

  const { mine, tunisian } = useMemo(() => {
    const recipes = foods.filter((f) => f.recipe).sort((a, b) => a.name.localeCompare(b.name));
    return { mine: recipes.filter((f) => f.isCustom), tunisian: recipes.filter((f) => !f.isCustom) };
  }, [foods]);

  return (
    <>
      <PageHeader
        title="Recipes"
        subtitle="Whole dishes, worked out from their ingredients. Add a portion to your meal like any other food."
      />

      {canEdit ? (
        <>
          <h2 className="mb-2 text-lg font-semibold">Edit {editing.name}</h2>
          <RecipeBuilder key={editing.id} editing={editing} onDone={() => router.replace("/recipes")} />
        </>
      ) : (
        <RecipeBuilder />
      )}

      {foodsLoading && foods.length === 0 ? (
        <div className="mt-10 flex justify-center">
          <Spinner />
        </div>
      ) : (
        <>
          {mine.length > 0 && <RecipeGrid title="Your recipes" foods={mine} onOpen={setOpen} />}
          <RecipeGrid
            title="Tunisian recipes"
            subtitle="Typical home recipes. Amounts, and especially oil, vary from house to house: describe yours above to get your own numbers."
            foods={tunisian}
            onOpen={setOpen}
          />
        </>
      )}

      <FoodDetailModal food={open} onClose={() => setOpen(null)} />
    </>
  );
}

function RecipeGrid({ title, subtitle, foods, onOpen }: { title: string; subtitle?: string; foods: Food[]; onOpen: (f: Food) => void }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">{title}</h2>
      {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {foods.map((f) => (
          <FoodCard key={f.id} food={f} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}
