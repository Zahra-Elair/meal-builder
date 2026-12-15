"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { CATEGORIES } from "@/data/categories";
import { api } from "@/lib/api";
import { displayGrams, formatNumber, nutrientsForAmount, toPer100 } from "@/lib/nutrition";
import type { BaseUnit, Food, Nutrients } from "@/lib/types";
import { useAppData } from "./providers";
import { useToast } from "./toast";
import { Button, ConfirmDialog, ErrorText, Field, IconButton, Modal, Segmented, cx, inputClass } from "./ui";

const EMOJIS = ["🍽️", "🥣", "🥛", "🧀", "🍫", "🥜", "🍪", "🥤", "🍞", "🥗", "🍲", "🌶️", "🫙", "🥫", "🍖", "🐟", "🍎", "🥚"];

type Basis = "100" | "serving";

interface FormState {
  name: string;
  brand: string;
  emoji: string;
  baseUnit: BaseUnit;
  basis: Basis;
  /** Label values as text so partially typed decimals aren't lost. */
  values: Record<keyof Nutrients, string>;
  servingName: string;
  servingAmount: string;
  extraServings: { name: string; amount: string }[];
  tags: string[];
  description: string;
}

function initialState(food: Food | null): FormState {
  if (!food) {
    return {
      name: "", brand: "", emoji: "🍽️", baseUnit: "g", basis: "100",
      values: { kcal: "", protein: "", carbs: "", fat: "", fibre: "" },
      servingName: "", servingAmount: "", extraServings: [], tags: [], description: "",
    };
  }
  const named = food.servings.filter((s) => s.name !== `100 ${food.baseUnit}`);
  const def = named.find((s) => s.isDefault) ?? named[0];
  const fmt = (v: number) => String(Number(v.toFixed(2)));
  return {
    name: food.name,
    brand: food.brand ?? "",
    emoji: food.emoji || "🍽️",
    baseUnit: food.baseUnit,
    basis: "100",
    values: { kcal: fmt(food.per100.kcal), protein: fmt(food.per100.protein), carbs: fmt(food.per100.carbs), fat: fmt(food.per100.fat), fibre: fmt(food.per100.fibre) },
    servingName: def?.name ?? "",
    servingAmount: def ? String(def.amount) : "",
    extraServings: named.filter((s) => s !== def).map((s) => ({ name: s.name, amount: String(s.amount) })),
    tags: food.tags,
    description: food.description ?? "",
  };
}

const parseNum = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(",", ".")));

/** Create or edit a custom food from a product label (per 100 g/ml or per serving). */
export function CustomFoodModal({ open, food, onClose, onSaved }: { open: boolean; food: Food | null; onClose: () => void; onSaved?: (f: Food) => void }) {
  return (
    <Modal open={open} onClose={onClose} title={food ? "Edit custom food" : "Create a custom food"} size="md">
      {open && <CustomFoodForm key={food?.id ?? "new"} food={food} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function CustomFoodForm({ food, onClose, onSaved }: { food: Food | null; onClose: () => void; onSaved?: (f: Food) => void }) {
  const { refreshFoods, refreshMe } = useAppData();
  const toast = useToast();
  const [s, setS] = useState<FormState>(() => initialState(food));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setS((p) => ({ ...p, [k]: v }));
  const unit = s.baseUnit;

  const servingAmountNum = parseNum(s.servingAmount);
  const referenceAmount = s.basis === "100" ? 100 : servingAmountNum;
  const valueNums = Object.fromEntries(Object.entries(s.values).map(([k, v]) => [k, k === "fibre" && v.trim() === "" ? 0 : parseNum(v)])) as unknown as Nutrients;
  const valid = Object.values(valueNums).every((v) => Number.isFinite(v) && v >= 0) && Number.isFinite(referenceAmount) && referenceAmount > 0;
  const preview = valid ? toPer100(valueNums, referenceAmount) : null;
  const previewServing = preview && Number.isFinite(servingAmountNum) && servingAmountNum > 0 && s.basis === "100" ? nutrientsForAmount(preview, servingAmountNum) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!s.name.trim()) return setError("Please give the food a name.");
    if (!valid) {
      return setError(s.basis === "serving" ? "Enter the serving size and all nutrition values (fibre can be left empty)." : "Enter calories, protein, carbohydrates and fat (fibre can be left empty).");
    }
    const servings: { name: string; amount: number; isDefault: boolean }[] = [];
    if (s.servingName.trim() && servingAmountNum > 0) servings.push({ name: s.servingName.trim(), amount: servingAmountNum, isDefault: true });
    else if (s.basis === "serving") return setError("Give the serving a name, e.g. “pot” or “bar”.");
    for (const x of s.extraServings) {
      const amt = parseNum(x.amount);
      if (x.name.trim() && amt > 0) servings.push({ name: x.name.trim(), amount: amt, isDefault: false });
    }
    setBusy(true);
    try {
      const body = {
        name: s.name, brand: s.brand, emoji: s.emoji, baseUnit: unit, nutrients: valueNums, referenceAmount,
        tags: s.tags, servings, description: s.description, verification: "label",
      };
      const res = food ? await api.put<{ food: Food }>(`/api/foods/${food.id}`, body) : await api.post<{ food: Food }>("/api/foods", body);
      await refreshFoods();
      toast({ tone: "success", message: food ? "Food updated" : `${res.food.name} added to your library` });
      onSaved?.(res.food);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!food) return;
    setBusy(true);
    try {
      await api.del(`/api/foods/${food.id}`);
      await Promise.all([refreshFoods(), refreshMe()]);
      toast({ tone: "success", message: "Food deleted. Meals already logged keep their values." });
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  const nutrientFields: [keyof Nutrients, string, string][] = [
    ["kcal", "Calories", "kcal"],
    ["protein", "Protein", "g"],
    ["carbs", "Carbohydrates", "g"],
    ["fat", "Fat", "g"],
    ["fibre", "Fibre (optional)", "g"],
  ];

  return (
    <form onSubmit={submit} className="space-y-5 pt-1" noValidate>
      <div className="flex gap-3">
        <Field label="Icon" className="w-20 shrink-0">
          <select value={s.emoji} onChange={(e) => set("emoji", e.target.value)} className={cx(inputClass, "text-center text-xl")}>
            {EMOJIS.map((e) => (
              <option key={e}>{e}</option>
            ))}
          </select>
        </Field>
        <Field label="Name" className="flex-1">
          <input className={inputClass} value={s.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Strawberry yogurt" maxLength={80} required />
        </Field>
      </div>
      <Field label="Brand (optional)">
        <input className={inputClass} value={s.brand} onChange={(e) => set("brand", e.target.value)} placeholder="e.g. the brand on the pack" maxLength={80} />
      </Field>

      <div className="rounded-3xl bg-canvas p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">Nutrition from the label</p>
          <Segmented
            label="Measured in"
            value={unit}
            onChange={(v) => set("baseUnit", v)}
            options={[{ value: "g", label: "grams" }, { value: "ml", label: "millilitres" }]}
          />
        </div>
        <Segmented
          label="Values are given"
          className="mt-3"
          value={s.basis}
          onChange={(v) => set("basis", v)}
          options={[{ value: "100", label: `Per 100 ${unit}` }, { value: "serving", label: "Per serving" }]}
        />
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label="Serving name" hint={s.basis === "serving" ? "Required — the values below are for this serving" : "Optional, e.g. pot, bar, slice"}>
            <input className={inputClass} value={s.servingName} onChange={(e) => set("servingName", e.target.value)} placeholder="pot" maxLength={60} />
          </Field>
          <Field label={`Serving size (${unit})`} hint="The actual package weight">
            <input className={inputClass} inputMode="decimal" value={s.servingAmount} onChange={(e) => set("servingAmount", e.target.value)} placeholder="125" />
          </Field>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {nutrientFields.map(([k, label, u]) => (
            <Field key={k} label={label}>
              <div className="relative">
                <input
                  className={cx(inputClass, "pr-12")}
                  inputMode="decimal"
                  value={s.values[k]}
                  onChange={(e) => set("values", { ...s.values, [k]: e.target.value })}
                  placeholder="0"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">{u}</span>
              </div>
            </Field>
          ))}
        </div>
        {preview && (
          <p className="tabular mt-3 text-xs text-muted">
            Stored as per 100 {unit}: {formatNumber(Math.round(preview.kcal), 0)} kcal · P {formatNumber(displayGrams(preview.protein))} g · C{" "}
            {formatNumber(displayGrams(preview.carbs))} g · F {formatNumber(displayGrams(preview.fat))} g · Fibre {formatNumber(displayGrams(preview.fibre))} g
            {previewServing && ` — one ${s.servingName || "serving"}: ${Math.round(previewServing.kcal)} kcal`}
          </p>
        )}
      </div>

      <div>
        <p className="mb-2 text-sm font-medium">More portion sizes (optional)</p>
        <div className="space-y-2">
          {s.extraServings.map((x, i) => (
            <div key={i} className="flex gap-2">
              <input
                aria-label="Portion name"
                className={inputClass}
                value={x.name}
                placeholder="e.g. large pot"
                onChange={(e) => set("extraServings", s.extraServings.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))}
              />
              <input
                aria-label={`Portion size in ${unit}`}
                className={cx(inputClass, "w-28")}
                inputMode="decimal"
                value={x.amount}
                placeholder={unit}
                onChange={(e) => set("extraServings", s.extraServings.map((y, j) => (j === i ? { ...y, amount: e.target.value } : y)))}
              />
              <IconButton label="Remove portion" onClick={() => set("extraServings", s.extraServings.filter((_, j) => j !== i))} className="mt-1">
                <Trash2 className="size-4" />
              </IconButton>
            </div>
          ))}
          {s.extraServings.length < 6 && (
            <Button variant="ghost" size="sm" onClick={() => set("extraServings", [...s.extraServings, { name: "", amount: "" }])}>
              <Plus className="size-4" /> Add a portion size
            </Button>
          )}
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium">Collections</p>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => {
            const on = s.tags.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                onClick={() => set("tags", on ? s.tags.filter((t) => t !== c.id) : [...s.tags, c.id])}
                className={cx("rounded-full px-3 py-1.5 text-sm ring-1 transition", on ? "font-medium ring-transparent" : "text-muted ring-line hover:text-ink")}
                style={on ? { background: c.tint, color: c.color } : undefined}
              >
                {c.icon} {c.name}
              </button>
            );
          })}
        </div>
      </div>

      <Field label="Notes (optional)">
        <textarea className={cx(inputClass, "h-20 py-2")} value={s.description} onChange={(e) => set("description", e.target.value)} maxLength={500} />
      </Field>

      <ErrorText>{error}</ErrorText>

      <div className="flex flex-wrap justify-between gap-2">
        {food ? (
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="size-4" /> Delete
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {food ? "Save changes" : "Create food"}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this food?"
        message="It will disappear from your library and saved meals can no longer reuse it. Meals you already logged keep their recorded values."
        onConfirm={remove}
        onClose={() => setConfirmDelete(false)}
        busy={busy}
      />
    </form>
  );
}
