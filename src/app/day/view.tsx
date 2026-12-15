"use client";

import { BookmarkPlus, ChevronLeft, ChevronRight, Copy, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import useSWR, { mutate } from "swr";
import { Energy, MacroPills, NutritionDashboard, useEnergy } from "@/components/nutrition";
import { useAppData, useDraft } from "@/components/providers";
import { useToast } from "@/components/toast";
import { Button, Card, ConfirmDialog, EmptyState, IconButton, Spinner, cx } from "@/components/ui";
import { api } from "@/lib/api";
import { addDays, friendlyDate, isValidIsoDate, longDate, today, weekdayShort } from "@/lib/dates";
import { MEAL_LABELS } from "@/lib/draft";
import { formatNumber, sumNutrients } from "@/lib/nutrition";
import type { LoggedMeal, Nutrients } from "@/lib/types";
import { SignInPrompt } from "@/components/sign-in-prompt";

export function DayView() {
  const { user, ready } = useAppData();
  const params = useSearchParams();
  const raw = params.get("date");
  const date = isValidIsoDate(raw) ? raw : today();

  if (!ready) return <Loading />;
  if (!user) {
    return (
      <SignInPrompt title="Your daily dashboard" next="/day">
        Sign in to log meals to a day, see your daily totals and look back at previous days.
      </SignInPrompt>
    );
  }
  return <Day date={date} />;
}

function Loading() {
  return (
    <div className="flex justify-center py-24">
      <Spinner />
    </div>
  );
}

function Day({ date }: { date: string }) {
  const router = useRouter();
  const { user } = useAppData();
  const { dispatch, draft } = useDraft();
  const toast = useToast();
  const { data, isLoading, error } = useSWR<{ meals: LoggedMeal[] }>(`/api/meals?date=${date}`);
  const weekStart = addDays(date, -6);
  const week = useSWR<{ days: { date: string; totals: Nutrients; meals: number }[] }>(`/api/meals/summary?from=${weekStart}&to=${date}`);
  const [toDelete, setToDelete] = useState<LoggedMeal | null>(null);
  const [busy, setBusy] = useState(false);

  const meals = data?.meals ?? [];
  const totals = sumNutrients(meals.map((m) => m.totals));
  const go = (d: string) => router.replace(`/day?date=${d}`, { scroll: false });

  async function remove(meal: LoggedMeal) {
    setBusy(true);
    try {
      await api.del(`/api/meals/${meal.id}`);
      await mutate((k) => typeof k === "string" && k.startsWith("/api/meals"));
      toast({ tone: "success", message: `${meal.name} deleted` });
    } catch (err) {
      toast({ tone: "error", message: (err as Error).message });
    } finally {
      setBusy(false);
      setToDelete(null);
    }
  }

  async function saveAsTemplate(meal: LoggedMeal) {
    try {
      await api.post("/api/saved-meals", {
        name: meal.name,
        mealType: meal.mealType,
        items: meal.items.map((i) => ({ foodId: i.foodId, servingId: i.servingId, servingAmount: i.servingId === null ? i.servingAmount : undefined, quantity: i.quantity })),
      });
      await mutate("/api/saved-meals");
      toast({ tone: "success", message: `Saved “${meal.name}” for reuse`, action: { label: "My meals", href: "/meals" } });
    } catch (err) {
      toast({ tone: "error", message: (err as Error).message });
    }
  }

  function edit(meal: LoggedMeal) {
    dispatch({ type: "loadMeal", meal });
    router.push("/build");
  }

  function logAgainToday(meal: LoggedMeal) {
    dispatch({ type: "loadMeal", meal, mode: "copy", date: today() });
    router.push("/build");
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{longDate(date)}</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{friendlyDate(date)}</h1>
        </div>
        <div className="flex items-center gap-1">
          <IconButton label="Previous day" onClick={() => go(addDays(date, -1))} className="bg-surface ring-1 ring-line">
            <ChevronLeft className="size-5" />
          </IconButton>
          <label className="sr-only" htmlFor="day-picker">
            Choose a date
          </label>
          <input
            id="day-picker"
            type="date"
            value={date}
            onChange={(e) => isValidIsoDate(e.target.value) && go(e.target.value)}
            className="h-9 rounded-full bg-surface px-3 text-sm ring-1 ring-line outline-none focus:ring-2 focus:ring-brand"
          />
          <IconButton label="Next day" onClick={() => go(addDays(date, 1))} className="bg-surface ring-1 ring-line">
            <ChevronRight className="size-5" />
          </IconButton>
          {date !== today() && (
            <Button variant="ghost" size="sm" onClick={() => go(today())}>
              Today
            </Button>
          )}
        </div>
      </div>

      <WeekStrip date={date} days={week.data?.days ?? []} onPick={go} />

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Card className="self-start">
          <NutritionDashboard totals={totals} targets={user?.targets} title="Day total" />
          {!user?.targets || Object.keys(user.targets).length === 0 ? (
            <p className="mt-4 text-xs text-muted">
              Want to track against your own goals?{" "}
              <Link href="/profile#targets" className="font-medium text-brand hover:underline">
                Set optional daily targets
              </Link>
            </p>
          ) : null}
        </Card>

        <section aria-label="Meals" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Meals</h2>
            <Button
              size="sm"
              onClick={() => {
                if (draft.items.length === 0 && !draft.editing) dispatch({ type: "setDate", date });
                router.push("/build");
              }}
            >
              <Plus className="size-4" /> Add meal
            </Button>
          </div>
          {isLoading ? (
            <Loading />
          ) : error ? (
            <EmptyState icon="⚠️" title="Couldn't load this day">
              {(error as Error).message}
            </EmptyState>
          ) : meals.length === 0 ? (
            <EmptyState icon="🗓️" title={`Nothing logged ${date === today() ? "yet today" : "on this day"}`}>
              Build a meal and tap “Add to {friendlyDate(date).toLowerCase()}” — it will show up here with its totals.
            </EmptyState>
          ) : (
            meals.map((m) => (
              <MealCard key={m.id} meal={m} onEdit={() => edit(m)} onDelete={() => setToDelete(m)} onSave={() => saveAsTemplate(m)} onRepeat={() => logAgainToday(m)} />
            ))
          )}
          {meals.length > 1 && <Breakdown meals={meals} total={totals.kcal} />}
        </section>
      </div>

      <ConfirmDialog
        open={!!toDelete}
        title="Delete this meal?"
        message={`“${toDelete?.name}” will be removed from ${friendlyDate(date).toLowerCase()}. This can't be undone.`}
        onConfirm={() => toDelete && remove(toDelete)}
        onClose={() => setToDelete(null)}
        busy={busy}
      />
    </>
  );
}

function WeekStrip({ date, days, onPick }: { date: string; days: { date: string; totals: Nutrients }[]; onPick: (d: string) => void }) {
  const energy = useEnergy();
  const byDate = new Map(days.map((d) => [d.date, d.totals.kcal]));
  const range = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));
  const max = Math.max(1, ...range.map((d) => byDate.get(d) ?? 0));
  return (
    <div className="grid grid-cols-7 gap-1.5 rounded-3xl bg-surface p-2 ring-1 ring-line/70" aria-label="Last 7 days">
      {range.map((d) => {
        const kcal = byDate.get(d) ?? 0;
        const active = d === date;
        return (
          <button
            key={d}
            type="button"
            onClick={() => onPick(d)}
            aria-label={`${friendlyDate(d)}: ${energy.format(kcal)}`}
            aria-current={active ? "date" : undefined}
            className={cx("flex flex-col items-center gap-1 rounded-2xl px-1 py-2 transition", active ? "bg-ink text-white" : "hover:bg-soft")}
          >
            <span className={cx("text-[11px]", active ? "text-white/70" : "text-muted")}>{weekdayShort(d)}</span>
            <span className="flex h-10 w-2 items-end overflow-hidden rounded-full bg-soft/70" aria-hidden>
              <span className={cx("w-full rounded-full", active ? "bg-emerald-300" : "bg-brand/70")} style={{ height: `${(kcal / max) * 100}%` }} />
            </span>
            <span className="tabular text-[11px] font-medium">{kcal ? formatNumber(energy.value(kcal), 0) : "–"}</span>
          </button>
        );
      })}
    </div>
  );
}

function Breakdown({ meals, total }: { meals: LoggedMeal[]; total: number }) {
  return (
    <Card>
      <h3 className="text-sm font-semibold">Breakdown by meal</h3>
      <ul className="mt-3 space-y-2">
        {meals.map((m) => (
          <li key={m.id} className="text-sm">
            <div className="flex justify-between">
              <span>{m.name}</span>
              <Energy kcal={m.totals.kcal} className="font-medium" />
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-soft">
              <div className="h-full rounded-full bg-brand/70" style={{ width: `${total > 0 ? (m.totals.kcal / total) * 100 : 0}%` }} />
            </div>
          </li>
        ))}
        <li className="flex justify-between border-t border-line pt-2 text-sm font-semibold">
          <span>Daily total</span>
          <Energy kcal={total} />
        </li>
      </ul>
    </Card>
  );
}

function MealCard({
  meal,
  onEdit,
  onDelete,
  onSave,
  onRepeat,
}: {
  meal: LoggedMeal;
  onEdit: () => void;
  onDelete: () => void;
  onSave: () => void;
  onRepeat: () => void;
}) {
  const [menu, setMenu] = useState(false);
  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium tracking-wider text-muted uppercase">{MEAL_LABELS[meal.mealType]}</p>
          <h3 className="truncate text-lg font-semibold">{meal.name}</h3>
        </div>
        <Energy kcal={meal.totals.kcal} className="pt-4 text-lg font-semibold" />
        <div className="relative pt-3">
          <IconButton label="Meal actions" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            <MoreHorizontal className="size-5" />
          </IconButton>
          {menu && (
            <>
              <button type="button" aria-label="Close menu" className="fixed inset-0 z-10 cursor-default" onClick={() => setMenu(false)} />
              <div className="animate-fade-up absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-2xl bg-surface py-1 text-sm shadow-xl ring-1 ring-line" role="menu">
                {[
                  { label: "Edit meal", icon: Pencil, fn: onEdit },
                  { label: "Log again today", icon: Copy, fn: onRepeat },
                  { label: "Save as reusable meal", icon: BookmarkPlus, fn: onSave },
                  { label: "Delete", icon: Trash2, fn: onDelete, danger: true },
                ].map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(false);
                      a.fn();
                    }}
                    className={cx("flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-soft", a.danger && "text-rose-700")}
                  >
                    <a.icon className="size-4" /> {a.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      <MacroPills n={meal.totals} className="mt-2" />
      <ul className="mt-3 divide-y divide-line/70 border-t border-line/70">
        {meal.items.map((i) => (
          <li key={i.id} className="flex items-center gap-3 py-2 text-sm">
            <span className="w-6 text-center text-lg">{i.foodEmoji || "•"}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate">{i.foodName}</p>
              <p className="truncate text-xs text-muted">{i.servingLabel}</p>
            </div>
            <Energy kcal={i.nutrients.kcal} className="text-muted" />
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <Button variant="secondary" size="sm" onClick={onEdit}>
          <Pencil className="size-4" /> Edit
        </Button>
      </div>
    </Card>
  );
}
