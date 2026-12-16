"use client";

import { Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { MAX_MEAL_TEXT, type DetectedItem } from "@/lib/meal-text";
import { defaultServing, describeSelection, nutrientsForSelection } from "@/lib/nutrition";
import type { Food } from "@/lib/types";
import { Energy, FoodAvatar } from "./nutrition";
import { useAppData, useDraft } from "./providers";
import { useToast } from "./toast";
import { Button, Card, ErrorText, cx } from "./ui";

interface Result {
  items: DetectedItem[];
  source: "ai" | "basic";
  notice: string | null;
}

interface Row extends DetectedItem {
  key: number;
  checked: boolean;
}

/** "Describe your meal" box: type what you ate, review the matches, add them to the builder. */
export function DescribeMeal() {
  const { foodsById } = useAppData();
  const { dispatch } = useDraft();
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [meta, setMeta] = useState<Pick<Result, "source" | "notice"> | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const result = await api.post<Result>("/api/ai/meal-text", { text });
      setRows(result.items.map((item, i) => ({ ...item, key: i, checked: item.foodId !== null })));
      setMeta({ source: result.source, notice: result.notice });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function update(key: number, patch: Partial<Row>) {
    setRows((rs) => rs?.map((r) => (r.key === key ? { ...r, ...patch } : r)) ?? null);
  }

  /** Swapping the food keeps a typed weight; otherwise it moves to the new food's default portion. */
  function changeFood(row: Row, food: Food) {
    const others = [row.foodId, ...row.alternatives].filter((id): id is string => !!id && id !== food.id);
    if (row.servingId === null && row.foodId !== null) {
      update(row.key, { foodId: food.id, alternatives: others, checked: true });
      return;
    }
    const serving = defaultServing(food);
    update(row.key, { foodId: food.id, servingId: serving.id, servingAmount: serving.amount, quantity: row.quantity || 1, alternatives: others, checked: true });
  }

  function addAll() {
    if (!rows) return;
    let added = 0;
    for (const r of rows) {
      const food = r.checked && r.foodId ? foodsById.get(r.foodId) : undefined;
      if (!food) continue;
      dispatch({ type: "add", food, servingId: r.servingId, servingAmount: r.servingAmount, quantity: r.quantity });
      added++;
    }
    toast({ tone: "success", message: added === 1 ? "1 food added" : `${added} foods added` });
    setRows(null);
    setMeta(null);
    setText("");
  }

  const chosen = rows?.filter((r) => r.checked && r.foodId && foodsById.has(r.foodId)) ?? [];

  return (
    <Card className="mt-4">
      <form onSubmit={submit}>
        <label htmlFor="describe-meal" className="flex items-center gap-2 font-medium">
          <Sparkles className="size-4 text-brand" /> Describe your meal
        </label>
        <p className="mt-0.5 text-sm text-muted">Type what you ate and we&apos;ll find the foods and portions. You can check them before adding.</p>
        <textarea
          id="describe-meal"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          maxLength={MAX_MEAL_TEXT}
          rows={2}
          placeholder="e.g. 2 boiled eggs, a slice of whole-wheat bread and 150 g skyr"
          className="mt-3 w-full resize-none rounded-xl bg-soft px-3 py-2.5 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-brand"
        />
        <div className="mt-2 flex items-center justify-end gap-2">
          <ErrorText>{error}</ErrorText>
          <Button type="submit" size="sm" loading={busy} disabled={!text.trim()}>
            Find foods
          </Button>
        </div>
      </form>

      {rows && (
        <div className="mt-4 border-t border-line pt-4">
          {meta?.notice && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">{meta.notice}</p>}
          {rows.length === 0 ? (
            <p className="text-sm text-muted">No foods found in that description. Try naming them, like “apple” or “200 g chicken breast”.</p>
          ) : (
            <ul className="space-y-2" aria-label="Foods found">
              {rows.map((row) => (
                <DetectedRow key={row.key} row={row} onToggle={(checked) => update(row.key, { checked })} onFood={(f) => changeFood(row, f)} />
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">{meta?.source === "ai" ? "Read by AI · nutrition comes from the food library" : "Basic matching · nutrition comes from the food library"}</p>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setRows(null);
                  setMeta(null);
                }}
              >
                Cancel
              </Button>
              <Button size="sm" disabled={chosen.length === 0} onClick={addAll}>
                Add {chosen.length === 1 ? "1 food" : `${chosen.length} foods`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

function DetectedRow({ row, onToggle, onFood }: { row: Row; onToggle: (checked: boolean) => void; onFood: (food: Food) => void }) {
  const { foodsById } = useAppData();
  const food = row.foodId ? foodsById.get(row.foodId) : undefined;
  const options = [food, ...row.alternatives.map((id) => foodsById.get(id))].filter((f): f is Food => !!f);

  return (
    <li className={cx("flex items-center gap-3 rounded-2xl p-2.5 ring-1", food ? "bg-surface ring-line/70" : "bg-soft ring-transparent")}>
      {food ? (
        <input type="checkbox" checked={row.checked} onChange={(e) => onToggle(e.target.checked)} aria-label={`Add ${food.name}`} className="size-4 accent-brand" />
      ) : (
        <span className="size-4" />
      )}
      <FoodAvatar food={food} name={food ? undefined : "?"} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs text-muted">“{row.text}”</p>
        {options.length > 0 ? (
          <select
            value={food?.id ?? ""}
            onChange={(e) => {
              const next = foodsById.get(e.target.value);
              if (next) onFood(next);
            }}
            aria-label={`Food for “${row.text}”`}
            className="mt-0.5 w-full max-w-full truncate rounded-lg bg-transparent py-0.5 text-sm font-medium outline-none focus:ring-2 focus:ring-brand"
          >
            {!food && <option value="">Not found — pick a food</option>}
            {options.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        ) : (
          <p className="text-sm font-medium text-muted">Not in your library</p>
        )}
        {food && <p className="tabular text-xs text-muted">{describeSelection(food, row)}</p>}
      </div>
      {food && (
        <Energy kcal={nutrientsForSelection(food, row).kcal} className={cx("shrink-0 text-sm font-semibold", !row.checked && "text-faint line-through")} />
      )}
    </li>
  );
}
