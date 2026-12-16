"use client";

import { ArrowDownUp, Heart, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, CATEGORY_BY_ID } from "@/data/categories";
import { defaultServing, nutrientsForServing } from "@/lib/nutrition";
import { searchFoods } from "@/lib/search";
import type { Food } from "@/lib/types";
import { CustomFoodModal } from "./custom-food-form";
import { FoodCard, type Basis } from "./food-card";
import { FoodDetailModal } from "./food-detail";
import { useAppData } from "./providers";
import { Button, EmptyState, Segmented, Spinner, cx } from "./ui";

type Sort = "name" | "kcal" | "protein" | "fibre";

const SORTS: { value: Sort; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "kcal", label: "Calories (low → high)" },
  { value: "protein", label: "Protein (high → low)" },
  { value: "fibre", label: "Fibre (high → low)" },
];

/** Special filters next to the tag-driven collections. */
const SPECIAL = { all: "All foods", favourites: "Favourites", mine: "My foods", packaged: "Packaged products" } as const;
const PAGE = 60;
const isPackaged = (f: Food) => f.verification === "community-label";

export function FoodLibrary({
  initialCategory = "all",
  category: controlledCategory,
  onCategoryChange,
  compact,
}: {
  initialCategory?: string;
  /** Controlled collection (e.g. from the URL); falls back to internal state. */
  category?: string;
  onCategoryChange?: (cat: string) => void;
  /** Tighter layout for use inside the meal builder's add sheet. */
  compact?: boolean;
}) {
  const { foods, foodsLoading, foodsError, favourites, user } = useAppData();
  const [query, setQuery] = useState("");
  const [internalCategory, setCategory] = useState(initialCategory);
  const category = controlledCategory ?? internalCategory;
  const [sort, setSort] = useState<Sort>("name");
  const [basis, setBasis] = useState<Basis>("serving");
  const [open, setOpen] = useState<Food | null>(null);
  const [editing, setEditing] = useState<{ open: boolean; food: Food | null }>({ open: false, food: null });
  const q = useDeferredValue(query);
  const chipsRef = useRef<HTMLDivElement>(null);

  // Keep the active collection chip visible in the horizontal scroller (mobile).
  useEffect(() => {
    chipsRef.current?.querySelector<HTMLElement>("[aria-selected=true]")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [category]);

  const visible = useMemo(() => {
    let list = foods;
    if (category === "favourites") list = list.filter((f) => favourites.has(f.id));
    else if (category === "mine") list = list.filter((f) => f.isCustom);
    else if (category === "packaged") list = list.filter(isPackaged);
    else if (category !== "all") list = list.filter((f) => f.tags.includes(category));
    list = searchFoods(list, q);
    if (sort !== "name" || !q) {
      const value = (f: Food) => (basis === "100" ? f.per100[sort as Exclude<Sort, "name">] : nutrientsForServing(f, defaultServing(f))[sort as Exclude<Sort, "name">]);
      list = [...list].sort((a, b) => {
        // Basic foods first, then packaged products.
        if (sort === "name") return Number(isPackaged(a)) - Number(isPackaged(b)) || a.name.localeCompare(b.name);
        return sort === "kcal" ? value(a) - value(b) : value(b) - value(a);
      });
    }
    return list;
  }, [foods, category, favourites, q, sort, basis]);

  // Long lists render in pages; the page count resets when the filter changes.
  const filterKey = `${category}|${q}|${sort}|${basis}`;
  const [shown, setShown] = useState({ key: filterKey, count: PAGE });
  const limit = shown.key === filterKey ? shown.count : PAGE;

  const pickCategory = (c: string) => {
    setCategory(c);
    onCategoryChange?.(c);
  };

  const cat = CATEGORY_BY_ID.get(category);
  const chips: { id: string; label: string; icon?: string }[] = [
    { id: "all", label: SPECIAL.all },
    { id: "packaged", label: SPECIAL.packaged, icon: "🛒" },
    ...(user ? [{ id: "favourites", label: SPECIAL.favourites, icon: "♥" }, { id: "mine", label: SPECIAL.mine, icon: "✎" }] : []),
    ...CATEGORIES.map((c) => ({ id: c.id, label: c.name, icon: c.icon })),
  ];

  return (
    <div>
      <div className={cx("sticky z-10 -mx-4 bg-canvas/95 px-4 pb-3 backdrop-blur sm:-mx-0 sm:px-0", compact ? "top-0 bg-surface/95 pt-1" : "top-14 pt-2 lg:top-0")}>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-faint" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search foods — e.g. egg, skyr, courgette"
            aria-label="Search foods"
            autoFocus={compact}
            className="h-12 w-full rounded-2xl bg-surface pr-11 pl-12 text-[15px] shadow-sm ring-1 ring-line outline-none transition placeholder:text-faint focus:ring-2 focus:ring-brand [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-muted hover:bg-soft">
              <X className="size-4" />
            </button>
          )}
        </div>
        <div ref={chipsRef} className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Collections">
          {chips.map((c) => {
            const active = category === c.id;
            const color = CATEGORY_BY_ID.get(c.id);
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => pickCategory(c.id)}
                className={cx(
                  "shrink-0 rounded-full px-3.5 py-2 text-sm whitespace-nowrap transition",
                  active ? "font-medium text-white shadow-sm" : "bg-surface text-muted ring-1 ring-line hover:text-ink",
                )}
                style={active ? { background: color?.color ?? "#1d2320" } : undefined}
              >
                {c.icon && <span className="mr-1">{c.icon}</span>}
                {c.label}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm text-muted">
            <ArrowDownUp className="size-4" />
            <span className="sr-only">Sort by</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-lg bg-transparent py-1 font-medium text-ink outline-none focus:ring-2 focus:ring-brand">
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <Segmented
            label="Show values"
            value={basis}
            onChange={setBasis}
            options={[{ value: "serving", label: "Per portion" }, { value: "100", label: "Per 100 g" }]}
          />
        </div>
      </div>

      {cat && !q && <p className="mb-3 text-sm text-muted">{cat.description}</p>}

      {foodsLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : foodsError ? (
        <EmptyState icon="⚠️" title="Couldn't load the food library">
          {foodsError.message}
        </EmptyState>
      ) : visible.length === 0 ? (
        category === "favourites" && !q ? (
          <EmptyState icon={<Heart className="size-6 text-rose-400" />} title="No favourites yet">
            Open any food and tap “Add to favourites” to keep it one tap away.
          </EmptyState>
        ) : category === "mine" && !q ? (
          <EmptyState
            icon="✎"
            title="No custom foods yet"
            action={
              <Button onClick={() => setEditing({ open: true, food: null })}>
                <Plus className="size-4" /> Create a food
              </Button>
            }
          >
            Add a product from its label — handy when your brand differs from the generic values.
          </EmptyState>
        ) : (
          <EmptyState icon="🔍" title={`No foods match “${query}”`}>
            Try a shorter word or another spelling.{" "}
            {user ? (
              <button type="button" className="font-medium text-brand hover:underline" onClick={() => setEditing({ open: true, food: null })}>
                Create it as a custom food
              </button>
            ) : (
              <Link href="/login" className="font-medium text-brand hover:underline">
                Sign in to add your own foods
              </Link>
            )}
          </EmptyState>
        )
      ) : (
        <>
          <p className="mb-2 text-xs text-muted">
            {visible.length} {visible.length === 1 ? "food" : "foods"}
          </p>
          <div className={cx("grid gap-2", compact ? "sm:grid-cols-2" : "sm:grid-cols-2 xl:grid-cols-3")}>
            {visible.slice(0, limit).map((f) => (
              <FoodCard key={f.id} food={f} basis={basis} onOpen={setOpen} />
            ))}
          </div>
          {visible.length > limit && (
            <div className="mt-4 flex justify-center">
              <Button variant="secondary" onClick={() => setShown({ key: filterKey, count: limit + PAGE * 2 })}>
                Show more · {visible.length - limit} left
              </Button>
            </div>
          )}
          {user && (
            <div className="mt-6 flex justify-center">
              <Button variant="secondary" onClick={() => setEditing({ open: true, food: null })}>
                <Plus className="size-4" /> Can&apos;t find it? Create a custom food
              </Button>
            </div>
          )}
        </>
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
    </div>
  );
}
