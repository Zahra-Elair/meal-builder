"use client";

import { BookmarkPlus, CalendarCheck, Plus, RotateCcw, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { DescribeMeal } from "@/components/describe-meal";
import { FoodLibrary } from "@/components/food-library";
import { Energy, FoodAvatar, MacroPills, NutritionDashboard, useEnergy } from "@/components/nutrition";
import { useAppData, useDraft } from "@/components/providers";
import { ServingPicker } from "@/components/serving-picker";
import { useToast } from "@/components/toast";
import { Button, Card, ConfirmDialog, EmptyState, ErrorText, Field, IconButton, Modal, Spinner, Stepper, cx, inputClass } from "@/components/ui";
import { api } from "@/lib/api";
import { friendlyDate, isValidIsoDate } from "@/lib/dates";
import { itemsPayload, MEAL_LABELS, type ResolvedLine } from "@/lib/draft";
import { describeSelection, formatAmount, selectionAmount } from "@/lib/nutrition";
import { MEAL_TYPES, type LoggedMeal, type SavedMeal } from "@/lib/types";
import { mutate } from "swr";

export function BuilderView() {
  const { draft, lines, totals, hydrated, reset } = useDraft();
  const { user, foodsLoading, refreshMe } = useAppData();
  const router = useRouter();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState<null | "log" | "update">(null);
  const [error, setError] = useState<string | null>(null);

  const empty = draft.items.length === 0;
  const editing = draft.editing;

  async function logMeal() {
    setError(null);
    if (!draft.name.trim()) return setError("Give the meal a name.");
    if (!isValidIsoDate(draft.date)) return setError("Pick a valid date.");
    const body = { name: draft.name.trim(), mealType: draft.mealType, date: draft.date, items: itemsPayload(draft.items) };
    setBusy("log");
    try {
      if (editing?.kind === "meal") {
        await api.put<{ meal: LoggedMeal }>(`/api/meals/${editing.id}`, body);
        toast({ tone: "success", message: "Meal updated", action: { label: "View day", href: `/day?date=${draft.date}` } });
      } else {
        await api.post<{ meal: LoggedMeal }>("/api/meals", body);
        toast({ tone: "success", message: `${draft.name} added to ${friendlyDate(draft.date).toLowerCase()}`, action: { label: "View day", href: `/day?date=${draft.date}` } });
      }
      await Promise.all([mutate((k) => typeof k === "string" && k.startsWith("/api/meals")), refreshMe()]);
      const date = draft.date;
      reset();
      router.push(`/day?date=${date}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function updateSaved() {
    if (editing?.kind !== "saved") return;
    setError(null);
    setBusy("update");
    try {
      await api.put<{ savedMeal: SavedMeal }>(`/api/saved-meals/${editing.id}`, {
        name: draft.name.trim() || editing.name,
        mealType: draft.mealType,
        items: itemsPayload(draft.items),
      });
      await mutate("/api/saved-meals");
      toast({ tone: "success", message: "Saved meal updated", action: { label: "My meals", href: "/meals" } });
      reset();
      router.push("/meals");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (!hydrated || foodsLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-8">
      <div className="min-w-0">
        {editing && (
          <div className="mb-4 flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
            <span className="flex-1">
              {editing.kind === "meal" ? (
                <>Editing a logged meal from <strong>{friendlyDate(draft.date)}</strong>.</>
              ) : (
                <>Editing saved meal <strong>{editing.name}</strong>. Changes update the template.</>
              )}
            </span>
            <Button variant="ghost" size="sm" onClick={reset}>
              <X className="size-4" /> Stop editing
            </Button>
          </div>
        )}

        <MealHeader />
        <DescribeMeal />

        {/* Mobile: compact live totals that stay in view while scrolling */}
        <div className="sticky top-14 z-10 -mx-4 mt-4 bg-canvas/95 px-4 py-2 backdrop-blur sm:mx-0 sm:px-0 lg:top-0 xl:hidden">
          <CompactTotals />
        </div>

        <section className="mt-4" aria-label="Selected ingredients">
          {empty ? (
            <EmptyBuilder onAdd={() => setAdding(true)} />
          ) : (
            <ul className="space-y-2">
              {lines.map((line) => (
                <IngredientRow key={line.item.key} line={line} />
              ))}
            </ul>
          )}

          {!empty && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setAdding(true)}>
                <Plus className="size-4" /> Add food
              </Button>
              <Button variant="ghost" onClick={() => setConfirmClear(true)}>
                <RotateCcw className="size-4" /> Start over
              </Button>
            </div>
          )}
          <QuickAdd />
        </section>
      </div>

      <aside className="mt-6 xl:mt-0">
        <div className="xl:sticky xl:top-10">
          <Card>
            <NutritionDashboard totals={totals} title={draft.name || "This meal"} />
          </Card>

          <Card className="mt-4 space-y-3">
            <ErrorText>{error}</ErrorText>
            {!user ? (
              <div className="space-y-3 text-sm">
                <p className="text-muted">You can build and adjust meals without an account. Sign in to log meals to your day and save favourites.</p>
                <Link href="/login?next=/build" className="flex h-11 items-center justify-center rounded-full bg-brand font-medium text-white hover:bg-brand-strong">
                  Sign in to save this meal
                </Link>
              </div>
            ) : editing?.kind === "saved" ? (
              <>
                <Button size="lg" className="w-full" disabled={empty} loading={busy === "update"} onClick={updateSaved}>
                  <BookmarkPlus className="size-5" /> Update saved meal
                </Button>
                <Button variant="secondary" className="w-full" disabled={empty} onClick={() => setSaveOpen(true)}>
                  Save as a new meal
                </Button>
              </>
            ) : (
              <>
                <Button size="lg" className="w-full" disabled={empty} loading={busy === "log"} onClick={logMeal}>
                  <CalendarCheck className="size-5" />
                  {editing?.kind === "meal" ? "Update logged meal" : `Add to ${friendlyDate(draft.date).toLowerCase()}`}
                </Button>
                <Button variant="secondary" className="w-full" disabled={empty} onClick={() => setSaveOpen(true)}>
                  <BookmarkPlus className="size-4" /> Save as reusable meal
                </Button>
              </>
            )}
            {empty && <p className="text-center text-xs text-muted">Add at least one food to save.</p>}
          </Card>
        </div>
      </aside>

      <AddFoodSheet open={adding} onClose={() => setAdding(false)} />
      <SaveTemplateModal open={saveOpen} onClose={() => setSaveOpen(false)} />
      <ConfirmDialog
        open={confirmClear}
        title="Start over?"
        message={editing ? "This discards your unsaved changes. The original stays as it was." : "This removes all foods from the meal you're building."}
        confirmLabel="Start over"
        onConfirm={() => {
          reset();
          setConfirmClear(false);
        }}
        onClose={() => setConfirmClear(false)}
      />
    </div>
  );

}

function MealHeader() {
  const { draft, dispatch } = useDraft();
  const { user } = useAppData();
  const editing = draft.editing;
  return (
    <Card>
      <label className="block">
        <span className="sr-only">Meal name</span>
        <input
          value={draft.name}
          onChange={(e) => dispatch({ type: "setName", name: e.target.value })}
          maxLength={80}
          placeholder="Name this meal"
          className="w-full rounded-xl bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-faint focus:bg-canvas focus:px-2"
        />
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1" role="radiogroup" aria-label="Meal type">
          {MEAL_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={draft.mealType === t}
              onClick={() => dispatch({ type: "setMealType", mealType: t })}
              className={cx(
                "shrink-0 rounded-full px-3 py-1.5 text-sm transition",
                draft.mealType === t ? "bg-ink font-medium text-white" : "bg-soft text-muted hover:text-ink",
              )}
            >
              {t === "custom" ? "Custom" : MEAL_LABELS[t]}
            </button>
          ))}
        </div>
        {user && editing?.kind !== "saved" && (
          <label className="ml-auto flex items-center gap-2 text-sm text-muted">
            <span>Date</span>
            <input
              type="date"
              value={draft.date}
              onChange={(e) => e.target.value && dispatch({ type: "setDate", date: e.target.value })}
              className="h-9 rounded-xl bg-soft px-2 text-sm text-ink outline-none focus:ring-2 focus:ring-brand"
            />
          </label>
        )}
      </div>
    </Card>
  );
}

function CompactTotals() {
  const { totals, draft } = useDraft();
  const energy = useEnergy();
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-2.5 shadow-sm ring-1 ring-line">
      <div className="shrink-0">
        <p className="text-[11px] text-muted">{draft.items.length} items</p>
        <p className="tabular text-xl leading-tight font-semibold" aria-live="polite">
          {energy.format(totals.kcal)}
        </p>
      </div>
      <MacroPills n={totals} compact className="justify-end" />
    </div>
  );
}

function IngredientRow({ line }: { line: ResolvedLine }) {
  const { dispatch } = useDraft();
  const { item, food } = line;
  return (
    <li className="animate-fade-up rounded-2xl bg-surface p-3 ring-1 ring-line/70">
      <div className="flex items-start gap-3">
        <FoodAvatar food={food} emoji={line.emoji} name={line.name} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{line.name}</p>
              <p className="tabular text-xs text-muted">
                {food ? describeSelection(food, item) : `${formatAmount(selectionAmount(item), line.baseUnit)} · no longer in your library`}
              </p>
            </div>
            <p className="tabular shrink-0 text-right">
              <Energy kcal={line.nutrients.kcal} className="font-semibold" />
            </p>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {food && (
              <ServingPicker
                food={food}
                size="sm"
                servingId={item.servingId}
                servingAmount={item.servingAmount}
                onChange={(servingId, servingAmount) => dispatch({ type: "setServing", key: item.key, servingId, servingAmount })}
                className="min-w-[180px] flex-1"
              />
            )}
            <Stepper size="sm" value={item.quantity} onChange={(q) => dispatch({ type: "setQuantity", key: item.key, quantity: q })} label={`Quantity of ${line.name}`} />
            <IconButton label={`Remove ${line.name}`} onClick={() => dispatch({ type: "remove", key: item.key })} className="hover:text-rose-600">
              <Trash2 className="size-4" />
            </IconButton>
          </div>
          <MacroPills n={line.nutrients} compact className="mt-2" />
        </div>
      </div>
    </li>
  );
}

function EmptyBuilder({ onAdd }: { onAdd: () => void }) {
  return (
    <EmptyState
      icon="🍽️"
      title="Your plate is empty"
      action={
        <Button size="lg" onClick={onAdd}>
          <Plus className="size-5" /> Add foods
        </Button>
      }
    >
      Pick ingredients from the library — eggs, a yogurt, an apple — and watch the totals add up.
    </EmptyState>
  );
}

/** One-tap chips for favourites and recently used foods. */
function QuickAdd() {
  const { favourites, recent, foodsById } = useAppData();
  const { dispatch } = useDraft();
  const ids = [...new Set([...favourites, ...recent])].slice(0, 10);
  const foods = ids.map((id) => foodsById.get(id)).filter((f) => !!f);
  if (foods.length === 0) return null;
  return (
    <div className="mt-6">
      <p className="mb-2 text-xs font-medium tracking-wider text-muted uppercase">Quick add · favourites & recent</p>
      <div className="flex flex-wrap gap-2">
        {foods.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => dispatch({ type: "add", food: f })}
            className="flex items-center gap-1.5 rounded-full bg-surface py-1.5 pr-3 pl-2 text-sm ring-1 ring-line transition hover:ring-brand active:scale-95"
          >
            <span>{f.emoji || "•"}</span>
            {f.name}
            <Plus className="size-3.5 text-brand" />
          </button>
        ))}
      </div>
    </div>
  );
}

function AddFoodSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { totals, draft } = useDraft();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add foods"
      size="lg"
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="tabular text-sm">
            <span className="text-muted">{draft.items.length} items · </span>
            <Energy kcal={totals.kcal} className="font-semibold" />
          </p>
          <Button onClick={onClose}>Done</Button>
        </div>
      }
    >
      <div className="min-h-[60dvh]">
        <FoodLibrary compact />
      </div>
    </Modal>
  );
}

function SaveTemplateModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { draft } = useDraft();
  const toast = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const finalName = (name || draft.name).trim();
    if (!finalName) return setError("Give it a name.");
    setBusy(true);
    try {
      await api.post("/api/saved-meals", { name: finalName, description, mealType: draft.mealType, items: itemsPayload(draft.items) });
      await mutate("/api/saved-meals");
      toast({ tone: "success", message: `Saved “${finalName}”`, action: { label: "My meals", href: "/meals" } });
      setName("");
      setDescription("");
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Save as reusable meal" size="sm">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">Reuse this combination any time from My Meals. Using it later makes a copy, so the saved version stays unchanged.</p>
        <Field label="Name">
          <input className={inputClass} value={name} placeholder={draft.name || "e.g. My usual breakfast"} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
        </Field>
        <Field label="Description (optional)">
          <input className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Save meal
          </Button>
        </div>
      </form>
    </Modal>
  );
}
