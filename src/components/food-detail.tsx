"use client";

import { Heart, Info, Pencil } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CATEGORY_BY_ID } from "@/data/categories";
import { defaultServing, describeSelection, displayGrams, formatNumber, nutrientsForAmount, nutrientsForSelection } from "@/lib/nutrition";
import type { Food } from "@/lib/types";
import { Energy, FoodAvatar, NutritionDashboard, VERIFICATION_LABEL, useEnergy } from "./nutrition";
import { useAppData, useDraft } from "./providers";
import { ServingPicker } from "./serving-picker";
import { useToast } from "./toast";
import { Button, IconButton, Modal, Stepper, cx } from "./ui";

/** Food details: portion selector, live values, per-100 table, source and favourite toggle. */
export function FoodDetailModal({ food, onClose, onEdit }: { food: Food | null; onClose: () => void; onEdit?: (food: Food) => void }) {
  return (
    <Modal open={!!food} onClose={onClose} title={food?.name ?? "Food"} hideTitle size="md">
      {food && <FoodDetailBody key={food.id} food={food} onClose={onClose} onEdit={onEdit} />}
    </Modal>
  );
}

function FoodDetailBody({ food, onClose, onEdit }: { food: Food; onClose: () => void; onEdit?: (food: Food) => void }) {
  const { user, favourites, toggleFavourite } = useAppData();
  const { dispatch } = useDraft();
  const toast = useToast();
  const energy = useEnergy();
  const def = defaultServing(food);
  const [servingId, setServingId] = useState<string | null>(def.id);
  const [servingAmount, setServingAmount] = useState(def.amount);
  const [quantity, setQuantity] = useState(1);
  const sel = { servingId, servingAmount, quantity };
  const n = nutrientsForSelection(food, sel);
  const per100 = nutrientsForAmount(food.per100, 100);
  const isFav = favourites.has(food.id);
  const verification = VERIFICATION_LABEL[food.verification];

  return (
    <div className="pt-4">
      <div className="flex items-start gap-4 pr-10">
        <FoodAvatar food={food} size="lg" />
        <div className="min-w-0 flex-1 pt-1">
          <h3 className="text-xl font-semibold tracking-tight">{food.name}</h3>
          {food.brand && <p className="text-sm text-muted">{food.brand}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {food.state && <span className="rounded-full bg-soft px-2 py-0.5 text-xs text-muted">{food.state}</span>}
            {food.tags.map((t) => {
              const c = CATEGORY_BY_ID.get(t);
              return c ? (
                <Link
                  key={t}
                  href={`/foods?cat=${t}`}
                  onClick={onClose}
                  className="rounded-full bg-soft px-2 py-0.5 text-xs text-muted hover:text-ink"
                >
                  {c.name}
                </Link>
              ) : null;
            })}
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2">
        {user ? (
          <Button variant="secondary" size="sm" onClick={() => toggleFavourite(food.id)} aria-pressed={isFav}>
            <Heart className={cx("size-4", isFav && "fill-rose-500 text-rose-500")} />
            {isFav ? "Favourite" : "Add to favourites"}
          </Button>
        ) : (
          <Link href="/login" className="text-xs text-muted underline-offset-2 hover:underline" onClick={onClose}>
            Sign in to save favourites
          </Link>
        )}
        {food.isCustom && food.recipe && (
          <Link href={`/recipes?edit=${food.id}`} onClick={onClose} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted hover:bg-soft hover:text-ink">
            <Pencil className="size-4" /> Edit recipe
          </Link>
        )}
        {food.isCustom && !food.recipe && onEdit && (
          <Button variant="ghost" size="sm" onClick={() => onEdit(food)}>
            <Pencil className="size-4" /> Edit food
          </Button>
        )}
      </div>

      <section className="mt-5 rounded-3xl bg-canvas p-4">
        <p className="mb-2 text-sm font-medium">Portion</p>
        <div className="flex flex-wrap items-center gap-2">
          <ServingPicker
            food={food}
            servingId={servingId}
            servingAmount={servingAmount}
            onChange={(id, amt) => {
              setServingId(id);
              setServingAmount(amt);
            }}
            className="min-w-[200px] flex-1"
          />
          <Stepper value={quantity} onChange={setQuantity} />
        </div>
        <p className="mt-2 text-xs text-muted">{describeSelection(food, sel)}</p>
        <NutritionDashboard totals={n} title="This portion" compact className="mt-4" />
      </section>

      {food.description && (
        <p className="mt-4 flex gap-2 rounded-2xl bg-soft/70 p-3 text-sm text-muted">
          <Info className="mt-0.5 size-4 shrink-0" />
          {food.description}
        </p>
      )}

      {food.recipe && <RecipeIngredients food={food} />}

      <section className={cx("mt-5", food.recipe && "hidden")}>
        <h4 className="text-sm font-medium">Per 100 {food.baseUnit}</h4>
        <dl className="mt-2 divide-y divide-line rounded-2xl ring-1 ring-line">
          {[
            ["Energy", energy.unit === "kJ" ? `${energy.format(per100.kcal)} (${formatNumber(Math.round(per100.kcal), 0)} kcal)` : energy.format(per100.kcal)],
            ["Protein", `${formatNumber(displayGrams(per100.protein))} g`],
            ["Carbohydrates", `${formatNumber(displayGrams(per100.carbs))} g`],
            ["Fat", `${formatNumber(displayGrams(per100.fat))} g`],
            ["Fibre", `${formatNumber(displayGrams(per100.fibre))} g`],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between px-4 py-2.5 text-sm">
              <dt className="text-muted">{k}</dt>
              <dd className="tabular font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 text-xs text-muted">
          <span className={cx("mr-2 inline-block rounded-full px-2 py-0.5 font-medium", verification.tone)}>{verification.label}</span>
          Source:{" "}
          {food.dataSource.split(/(https:\/\/\S+)/).map((part, i) =>
            part.startsWith("https://") ? (
              <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="font-medium text-brand underline-offset-2 hover:underline">
                product page
              </a>
            ) : (
              part
            ),
          )}
          {food.verification === "reference" && ". Generic values — packaged products may differ; check the label."}
          {food.verification === "community-label" && ". Typed in by volunteers from the label — compare with your pack."}
        </div>
      </section>

      <div className="sticky bottom-0 -mx-5 mt-5 bg-gradient-to-t from-surface via-surface to-surface/0 px-5 pt-4 pb-1">
        <Button
          size="lg"
          className="w-full"
          onClick={() => {
            dispatch({ type: "add", food, servingId, servingAmount, quantity });
            toast({ tone: "success", message: `Added ${food.name}`, action: { label: "View meal", href: "/build" } });
            onClose();
          }}
        >
          Add to meal · <Energy kcal={n.kcal} />
        </Button>
      </div>
    </div>
  );
}

function RecipeIngredients({ food }: { food: Food }) {
  const recipe = food.recipe!;
  const verification = VERIFICATION_LABEL[food.verification];
  return (
    <section className="mt-5">
      <h4 className="text-sm font-medium">
        Ingredients <span className="font-normal text-muted">· whole recipe, {recipe.portions} {recipe.portions === 1 ? "portion" : "portions"}</span>
      </h4>
      <ul className="mt-2 divide-y divide-line rounded-2xl ring-1 ring-line">
        {recipe.ingredients.map((i, idx) => (
          <li key={idx} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
            <span className="min-w-0">
              <span className="tabular text-muted">{formatNumber(i.amount, 0)} {i.unit}</span> {i.name}
              {i.estimated && <span className="ml-1.5 rounded-full bg-soft px-1.5 py-0.5 text-[11px] text-muted">AI estimate</span>}
            </span>
            <Energy kcal={i.nutrients.kcal} className="tabular shrink-0 text-muted" />
          </li>
        ))}
      </ul>
      <div className="mt-3 text-xs text-muted">
        <span className={cx("mr-2 inline-block rounded-full px-2 py-0.5 font-medium", verification.tone)}>{verification.label}</span>
        {food.dataSource}.
      </div>
    </section>
  );
}

export function FavouriteButton({ foodId }: { foodId: string }) {
  const { user, favourites, toggleFavourite } = useAppData();
  if (!user) return null;
  const on = favourites.has(foodId);
  return (
    <IconButton label={on ? "Remove from favourites" : "Add to favourites"} onClick={() => toggleFavourite(foodId)} aria-pressed={on}>
      <Heart className={cx("size-4", on && "fill-rose-500 text-rose-500")} />
    </IconButton>
  );
}
