"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import useSWR, { SWRConfig } from "swr";
import { api, fetcher } from "@/lib/api";
import { today, mealTypeForNow } from "@/lib/dates";
import { draftReducer, draftTotals, emptyDraft, resolveLines, type Draft, type DraftAction, type ResolvedLine } from "@/lib/draft";
import type { Food, Nutrients, Preferences, UserProfile } from "@/lib/types";
import { ToastProvider } from "./toast";

// ---------------------------------------------------------------------------- App data

interface MeResponse {
  user: UserProfile | null;
  favourites: string[];
  recent: string[];
}

interface AppData {
  ready: boolean;
  user: UserProfile | null;
  foods: Food[];
  foodsById: Map<string, Food>;
  foodsLoading: boolean;
  foodsError: Error | undefined;
  favourites: Set<string>;
  recent: string[];
  prefs: Preferences;
  setGuestPrefs: (p: Preferences) => void;
  refreshMe: () => Promise<unknown>;
  refreshFoods: () => Promise<unknown>;
  toggleFavourite: (foodId: string) => Promise<void>;
}

const AppDataContext = createContext<AppData | null>(null);

export function useAppData(): AppData {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error("useAppData must be used inside <Providers>");
  return ctx;
}

const GUEST_PREFS_KEY = "mb:prefs";

function AppDataProvider({ children }: { children: ReactNode }) {
  const me = useSWR<MeResponse>("/api/me", fetcher);
  const foodsRes = useSWR<{ foods: Food[] }>("/api/foods", fetcher, { revalidateOnFocus: false });
  const [guestPrefs, setGuestPrefsState] = useState<Preferences>({ energyUnit: "kcal" });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(GUEST_PREFS_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
      if (raw) setGuestPrefsState({ energyUnit: JSON.parse(raw).energyUnit === "kJ" ? "kJ" : "kcal" });
    } catch {
      /* ignore corrupt storage */
    }
  }, []);

  const setGuestPrefs = useCallback((p: Preferences) => {
    setGuestPrefsState(p);
    localStorage.setItem(GUEST_PREFS_KEY, JSON.stringify(p));
  }, []);

  const foods = useMemo(() => foodsRes.data?.foods ?? [], [foodsRes.data]);
  const foodsById = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);
  const favourites = useMemo(() => new Set(me.data?.favourites ?? []), [me.data]);
  const user = me.data?.user ?? null;
  const { mutate: mutateMe } = me;

  const toggleFavourite = useCallback(
    async (foodId: string) => {
      const on = !favourites.has(foodId);
      // Optimistic update so the heart responds instantly.
      await mutateMe(
        async (current) => {
          const res = await api.post<{ favourites: string[] }>("/api/favourites", { foodId, favourite: on });
          return current ? { ...current, favourites: res.favourites } : current;
        },
        {
          optimisticData: (current) =>
            current
              ? { ...current, favourites: on ? [foodId, ...current.favourites] : current.favourites.filter((id) => id !== foodId) }
              : (current as unknown as MeResponse),
          rollbackOnError: true,
          revalidate: false,
        },
      );
    },
    [favourites, mutateMe],
  );

  const value: AppData = {
    ready: me.data !== undefined,
    user,
    foods,
    foodsById,
    foodsLoading: foodsRes.isLoading,
    foodsError: foodsRes.error,
    favourites,
    recent: me.data?.recent ?? [],
    prefs: user?.preferences ?? guestPrefs,
    setGuestPrefs,
    refreshMe: () => me.mutate(),
    refreshFoods: () => foodsRes.mutate(),
    toggleFavourite,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

// ---------------------------------------------------------------------------- Meal draft

interface DraftContextValue {
  draft: Draft;
  hydrated: boolean;
  dispatch: (a: DraftAction) => void;
  lines: ResolvedLine[];
  totals: Nutrients;
  /** Food id → total quantity in the draft (for "added ×2" badges). */
  countByFood: Map<string, number>;
  reset: () => void;
}

const DraftContext = createContext<DraftContextValue | null>(null);

export function useDraft(): DraftContextValue {
  const ctx = useContext(DraftContext);
  if (!ctx) throw new Error("useDraft must be used inside <Providers>");
  return ctx;
}

const DRAFT_KEY = "mb:draft:v1";

function DraftProvider({ children }: { children: ReactNode }) {
  const { foodsById } = useAppData();
  const [draft, dispatch] = useReducer(draftReducer, undefined, () => emptyDraft("breakfast", "2000-01-01"));
  const [hydrated, setHydrated] = useState(false);
  const first = useRef(true);

  // Restore after mount (avoids server/client markup mismatch), or start a fresh draft.
  useEffect(() => {
    let restored: Draft | null = null;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) restored = JSON.parse(raw) as Draft;
    } catch {
      restored = null;
    }
    if (restored && Array.isArray(restored.items)) {
      // An untouched draft from a previous day moves to today.
      if (restored.items.length === 0 && !restored.editing) restored = emptyDraft(mealTypeForNow(), today());
      dispatch({ type: "replace", draft: restored });
    } else {
      dispatch({ type: "reset", mealType: mealTypeForNow(), date: today() });
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (hydrated) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [draft, hydrated]);

  const lines = useMemo(() => resolveLines(draft.items, foodsById), [draft.items, foodsById]);
  const totals = useMemo(() => draftTotals(lines), [lines]);
  const countByFood = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of draft.items) m.set(i.foodId, (m.get(i.foodId) ?? 0) + i.quantity);
    return m;
  }, [draft.items]);

  const reset = useCallback(() => dispatch({ type: "reset", mealType: mealTypeForNow(), date: today() }), []);

  return (
    <DraftContext.Provider value={{ draft, hydrated, dispatch, lines, totals, countByFood, reset }}>{children}</DraftContext.Provider>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SWRConfig value={{ fetcher, shouldRetryOnError: false }}>
      <ToastProvider>
        <AppDataProvider>
          <DraftProvider>{children}</DraftProvider>
        </AppDataProvider>
      </ToastProvider>
    </SWRConfig>
  );
}
