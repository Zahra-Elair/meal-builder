// Minimal runtime validation for API input. Throws ValidationError with a user-facing message.
import { CATEGORY_IDS } from "../data/categories";
import { MEAL_TYPES, type BaseUnit, type MealType, type Nutrients } from "../lib/types";

export class ValidationError extends Error {
  readonly status = 400;
}

type Obj = Record<string, unknown>;

export function obj(v: unknown, label = "body"): Obj {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new ValidationError(`${label} must be an object`);
  return v as Obj;
}

export function str(v: unknown, label: string, opts: { max?: number; optional?: boolean } = {}): string | null {
  if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) {
    if (opts.optional) return null;
    throw new ValidationError(`${label} is required`);
  }
  if (typeof v !== "string") throw new ValidationError(`${label} must be text`);
  const s = v.trim();
  if (s.length > (opts.max ?? 200)) throw new ValidationError(`${label} is too long`);
  return s;
}

export function reqStr(v: unknown, label: string, max = 200): string {
  return str(v, label, { max }) as string;
}

export function num(v: unknown, label: string, opts: { min?: number; max?: number; positive?: boolean } = {}): number {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n)) throw new ValidationError(`${label} must be a number`);
  if (opts.positive && n <= 0) throw new ValidationError(`${label} must be greater than 0`);
  if (opts.min !== undefined && n < opts.min) throw new ValidationError(`${label} must be at least ${opts.min}`);
  if (opts.max !== undefined && n > opts.max) throw new ValidationError(`${label} must be at most ${opts.max}`);
  return n;
}

export function date(v: unknown, label = "date"): string {
  const s = reqStr(v, label, 10);
  const d = new Date(`${s}T00:00:00Z`);
  // Round-trip check rejects impossible dates such as 2026-02-31.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
    throw new ValidationError(`${label} must be a date (YYYY-MM-DD)`);
  }
  return s;
}

export function mealType(v: unknown): MealType {
  if (typeof v !== "string" || !MEAL_TYPES.includes(v as MealType)) throw new ValidationError("mealType is invalid");
  return v as MealType;
}

export function baseUnit(v: unknown): BaseUnit {
  if (v !== "g" && v !== "ml") throw new ValidationError("baseUnit must be g or ml");
  return v;
}

export function nutrients(v: unknown, label = "nutrients"): Nutrients {
  const o = obj(v, label);
  return {
    kcal: num(o.kcal, "Calories", { min: 0, max: 100_000 }),
    protein: num(o.protein, "Protein", { min: 0, max: 10_000 }),
    carbs: num(o.carbs, "Carbohydrates", { min: 0, max: 10_000 }),
    fat: num(o.fat, "Fat", { min: 0, max: 10_000 }),
    fibre: num(o.fibre ?? 0, "Fibre", { min: 0, max: 10_000 }),
  };
}

export function tags(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new ValidationError("tags must be a list");
  return [...new Set(v.filter((t): t is string => typeof t === "string" && CATEGORY_IDS.has(t)))];
}

export interface ItemInput {
  foodId: string;
  servingId: string | null;
  servingAmount: number | null;
  quantity: number;
}

export function items(v: unknown): ItemInput[] {
  if (!Array.isArray(v)) throw new ValidationError("items must be a list");
  if (v.length === 0) throw new ValidationError("Add at least one food");
  if (v.length > 100) throw new ValidationError("Too many items");
  return v.map((raw, i) => {
    const o = obj(raw, `item ${i + 1}`);
    const servingId = str(o.servingId, "servingId", { optional: true });
    return {
      foodId: reqStr(o.foodId, "foodId"),
      servingId,
      servingAmount: servingId === null ? num(o.servingAmount, "Custom amount", { positive: true, max: 10_000 }) : null,
      quantity: num(o.quantity, "Quantity", { positive: true, max: 1_000 }),
    };
  });
}
