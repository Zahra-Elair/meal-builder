// Data access layer. Every function takes the database handle explicitly (testable) and
// every user-scoped query filters by user_id so users only ever touch their own data.

import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { describeSelection, nutrientsForSelection, sumNutrients, toPer100 } from "../lib/nutrition";
import type {
  BaseUnit,
  Food,
  LoggedMeal,
  LoggedMealItem,
  MealType,
  Nutrients,
  Preferences,
  SavedMeal,
  Serving,
  Targets,
  UserProfile,
  Recipe,
  VerificationStatus,
} from "../lib/types";
import { recipeFoodValues, recipeNote, RECIPE_STATE } from "../lib/recipe";
import { transaction } from "./db";
import { ValidationError, type ItemInput } from "./validate";

export class NotFoundError extends Error {
  readonly status = 404;
}

const nowIso = () => new Date().toISOString();

// ---------------------------------------------------------------------------- Foods

interface FoodRow {
  id: string;
  owner_id: string | null;
  name: string;
  brand: string | null;
  description: string | null;
  emoji: string;
  image_url: string | null;
  base_unit: BaseUnit;
  kcal_100: number;
  protein_100: number;
  carbs_100: number;
  fat_100: number;
  fibre_100: number;
  tags_json: string;
  state: string | null;
  data_source: string;
  verification_status: VerificationStatus;
  default_serving_id: string | null;
  deleted_at: string | null;
  recipe_json: string | null;
}

interface ServingRow {
  id: string;
  food_id: string;
  name: string;
  amount: number;
  is_default: number;
}

function toFood(row: FoodRow, servings: ServingRow[]): Food {
  const list: Serving[] = servings.map((s) => ({ id: s.id, foodId: s.food_id, name: s.name, amount: s.amount, isDefault: !!s.is_default }));
  return {
    id: row.id,
    name: row.name,
    brand: row.brand,
    description: row.description,
    emoji: row.emoji,
    imageUrl: row.image_url,
    baseUnit: row.base_unit,
    per100: { kcal: row.kcal_100, protein: row.protein_100, carbs: row.carbs_100, fat: row.fat_100, fibre: row.fibre_100 },
    tags: JSON.parse(row.tags_json),
    state: row.state,
    dataSource: row.data_source,
    verification: row.verification_status,
    isCustom: row.owner_id !== null,
    servings: list,
    defaultServingId: row.default_serving_id ?? list[0]?.id ?? "",
    recipe: row.recipe_json ? (JSON.parse(row.recipe_json) as Recipe) : null,
  };
}

/** Public foods plus the user's own custom foods (excluding deleted ones). */
export function listFoods(db: DatabaseSync, userId: string | null): Food[] {
  const rows = db
    .prepare("SELECT * FROM foods WHERE deleted_at IS NULL AND (owner_id IS NULL OR owner_id = ?) ORDER BY name COLLATE NOCASE")
    .all(userId ?? "") as unknown as FoodRow[];
  const servings = db
    .prepare(
      `SELECT s.* FROM servings s JOIN foods f ON f.id = s.food_id
       WHERE f.deleted_at IS NULL AND (f.owner_id IS NULL OR f.owner_id = ?) ORDER BY s.food_id, s.sort_order`,
    )
    .all(userId ?? "") as unknown as ServingRow[];
  const byFood = new Map<string, ServingRow[]>();
  for (const s of servings) byFood.set(s.food_id, [...(byFood.get(s.food_id) ?? []), s]);
  return rows.map((r) => toFood(r, byFood.get(r.id) ?? []));
}

/** A food the user may use: public, or their own custom food. */
export function getFood(db: DatabaseSync, userId: string | null, id: string, opts: { includeDeleted?: boolean } = {}): Food | null {
  const row = db.prepare("SELECT * FROM foods WHERE id = ? AND (owner_id IS NULL OR owner_id = ?)").get(id, userId ?? "") as
    | FoodRow
    | undefined;
  if (!row || (row.deleted_at && !opts.includeDeleted)) return null;
  const servings = db.prepare("SELECT * FROM servings WHERE food_id = ? ORDER BY sort_order").all(id) as unknown as ServingRow[];
  return toFood(row, servings);
}

export interface CustomFoodInput {
  name: string;
  brand: string | null;
  description: string | null;
  emoji: string;
  baseUnit: BaseUnit;
  /** Values as printed on the label for `referenceAmount` (g or ml). */
  nutrients: Nutrients;
  referenceAmount: number;
  tags: string[];
  servings: { name: string; amount: number; isDefault: boolean }[];
  verification: Extract<VerificationStatus, "label" | "user">;
}

function writeServings(db: DatabaseSync, foodId: string, unit: BaseUnit, servings: CustomFoodInput["servings"], add100 = true) {
  db.prepare("DELETE FROM servings WHERE food_id = ?").run(foodId);
  const list = [...servings];
  if (add100 && !list.some((s) => s.name === `100 ${unit}`)) list.push({ name: `100 ${unit}`, amount: 100, isDefault: false });
  const defaultIndex = Math.max(0, list.findIndex((s) => s.isDefault));
  const insert = db.prepare("INSERT INTO servings (id, food_id, name, amount, is_default, sort_order) VALUES (?, ?, ?, ?, ?, ?)");
  let defaultId = "";
  list.forEach((s, i) => {
    const id = randomUUID();
    if (i === defaultIndex) defaultId = id;
    insert.run(id, foodId, s.name, s.amount, i === defaultIndex ? 1 : 0, i);
  });
  db.prepare("UPDATE foods SET default_serving_id = ? WHERE id = ?").run(defaultId, foodId);
}

export function createCustomFood(db: DatabaseSync, userId: string, input: CustomFoodInput): Food {
  const id = randomUUID();
  const per100 = toPer100(input.nutrients, input.referenceAmount);
  const now = nowIso();
  transaction(db, () => {
    db.prepare(
      `INSERT INTO foods (id, owner_id, name, brand, description, emoji, image_url, base_unit, kcal_100, protein_100,
        carbs_100, fat_100, fibre_100, tags_json, state, data_source, verification_status, default_serving_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, NULL, ?, ?)`,
    ).run(id, userId, input.name, input.brand, input.description, input.emoji, input.baseUnit, per100.kcal, per100.protein,
      per100.carbs, per100.fat, per100.fibre, JSON.stringify(input.tags), sourceFor(input.verification), input.verification, now, now);
    writeServings(db, id, input.baseUnit, input.servings);
  });
  return getFood(db, userId, id)!;
}

const sourceFor = (v: CustomFoodInput["verification"]) => (v === "label" ? "Entered by you from the product label" : "Entered by you");

export function updateCustomFood(db: DatabaseSync, userId: string, id: string, input: CustomFoodInput): Food {
  const existing = getFood(db, userId, id);
  if (!existing || !existing.isCustom) throw new NotFoundError("Custom food not found");
  const per100 = toPer100(input.nutrients, input.referenceAmount);
  transaction(db, () => {
    db.prepare(
      `UPDATE foods SET name=?, brand=?, description=?, emoji=?, base_unit=?, kcal_100=?, protein_100=?, carbs_100=?, fat_100=?,
        fibre_100=?, tags_json=?, data_source=?, verification_status=?, updated_at=? WHERE id=? AND owner_id=?`,
    ).run(input.name, input.brand, input.description, input.emoji, input.baseUnit, per100.kcal, per100.protein, per100.carbs,
      per100.fat, per100.fibre, JSON.stringify(input.tags), sourceFor(input.verification), input.verification, nowIso(), id, userId);
    writeServings(db, id, input.baseUnit, input.servings);
  });
  return getFood(db, userId, id)!;
}

// ---------------------------------------------------------------------------- Recipes

export interface RecipeInput {
  name: string;
  emoji: string;
  recipe: Recipe;
}

/** A user's own dish, stored as a custom food whose values come from its ingredients. */
export function createRecipe(db: DatabaseSync, userId: string, input: RecipeInput): Food {
  const id = randomUUID();
  const now = nowIso();
  transaction(db, () => {
    db.prepare(
      `INSERT INTO foods (id, owner_id, name, brand, description, emoji, image_url, base_unit, kcal_100, protein_100,
        carbs_100, fat_100, fibre_100, tags_json, state, data_source, verification_status, default_serving_id, created_at, updated_at, recipe_json)
       VALUES (?, ?, ?, NULL, '', '', NULL, 'g', 0, 0, 0, 0, 0, '[]', ?, '', 'recipe', NULL, ?, ?, NULL)`,
    ).run(id, userId, input.name, RECIPE_STATE, now, now);
    writeRecipe(db, userId, id, input);
  });
  return getFood(db, userId, id)!;
}

export function updateRecipe(db: DatabaseSync, userId: string, id: string, input: RecipeInput): Food {
  const existing = getFood(db, userId, id);
  if (!existing || !existing.isCustom || !existing.recipe) throw new NotFoundError("Recipe not found");
  transaction(db, () => writeRecipe(db, userId, id, input));
  return getFood(db, userId, id)!;
}

function writeRecipe(db: DatabaseSync, userId: string, id: string, input: RecipeInput) {
  const { per100, servings } = recipeFoodValues(input.recipe);
  const estimated = input.recipe.ingredients.some((i) => i.estimated);
  db.prepare(
    `UPDATE foods SET name=?, description=?, emoji=?, kcal_100=?, protein_100=?, carbs_100=?, fat_100=?, fibre_100=?,
      data_source=?, recipe_json=?, updated_at=? WHERE id=? AND owner_id=?`,
  ).run(input.name, recipeNote(input.recipe), input.emoji, per100.kcal, per100.protein, per100.carbs, per100.fat, per100.fibre,
    `Your recipe, calculated from ${input.recipe.ingredients.length} ingredients${estimated ? " (some estimated by AI)" : " in the food library"}`,
    JSON.stringify(input.recipe), nowIso(), id, userId);
  writeServings(db, id, "g", servings, false);
}

/** Soft delete: logged meals keep their snapshot; templates using it become un-reusable lines. */
export function deleteCustomFood(db: DatabaseSync, userId: string, id: string) {
  const res = db.prepare("UPDATE foods SET deleted_at = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").run(nowIso(), id, userId);
  if (res.changes === 0) throw new NotFoundError("Custom food not found");
  db.prepare("DELETE FROM favourite_foods WHERE user_id = ? AND food_id = ?").run(userId, id);
}

// ---------------------------------------------------------------------------- Favourites

export function listFavouriteIds(db: DatabaseSync, userId: string): string[] {
  return (db.prepare("SELECT food_id FROM favourite_foods WHERE user_id = ? ORDER BY created_at DESC").all(userId) as { food_id: string }[]).map(
    (r) => r.food_id,
  );
}

export function setFavourite(db: DatabaseSync, userId: string, foodId: string, on: boolean) {
  if (on) {
    if (!getFood(db, userId, foodId)) throw new NotFoundError("Food not found");
    db.prepare("INSERT OR IGNORE INTO favourite_foods (user_id, food_id, created_at) VALUES (?, ?, ?)").run(userId, foodId, nowIso());
  } else {
    db.prepare("DELETE FROM favourite_foods WHERE user_id = ? AND food_id = ?").run(userId, foodId);
  }
}

/** Distinct foods most recently used in logged meals or saved meals. */
export function recentFoodIds(db: DatabaseSync, userId: string, limit = 12): string[] {
  const rows = db
    .prepare(
      `SELECT mi.food_id, MAX(mi.created_at) AS last_used FROM meal_items mi
       JOIN meals m ON m.id = mi.meal_id
       JOIN foods f ON f.id = mi.food_id AND f.deleted_at IS NULL
       WHERE m.user_id = ? GROUP BY mi.food_id ORDER BY last_used DESC LIMIT ?`,
    )
    .all(userId, limit) as { food_id: string }[];
  return rows.map((r) => r.food_id);
}

// ---------------------------------------------------------------------------- Items

interface ResolvedItem {
  foodId: string;
  servingId: string | null;
  servingAmount: number;
  quantity: number;
  food: Food;
}

/**
 * Validates item input against the database. Serving sizes for named servings always come
 * from the database (never trusted from the client); custom amounts come from the user.
 */
function resolveItems(db: DatabaseSync, userId: string, input: ItemInput[], opts: { allowDeletedIds?: Set<string> } = {}): ResolvedItem[] {
  return input.map((it) => {
    const food = getFood(db, userId, it.foodId, { includeDeleted: opts.allowDeletedIds?.has(it.foodId) });
    if (!food) throw new ValidationError("One of the foods is no longer available. Remove it and try again.");
    if (it.servingId !== null) {
      const serving = food.servings.find((s) => s.id === it.servingId);
      if (!serving) throw new ValidationError(`Unknown serving for ${food.name}`);
      return { foodId: food.id, servingId: serving.id, servingAmount: serving.amount, quantity: it.quantity, food };
    }
    return { foodId: food.id, servingId: null, servingAmount: it.servingAmount!, quantity: it.quantity, food };
  });
}

// ---------------------------------------------------------------------------- Logged meals

interface MealRow {
  id: string;
  name: string;
  meal_type: MealType;
  date: string;
  created_at: string;
  updated_at: string;
}

interface MealItemRow {
  id: string;
  meal_id: string;
  food_id: string;
  serving_id: string | null;
  serving_amount: number;
  quantity: number;
  serving_label: string;
  food_name: string;
  food_emoji: string;
  base_unit: BaseUnit;
  calculated_kcal: number;
  calculated_protein: number;
  calculated_carbs: number;
  calculated_fat: number;
  calculated_fibre: number;
}

function assembleMeals(db: DatabaseSync, rows: MealRow[]): LoggedMeal[] {
  if (rows.length === 0) return [];
  const placeholders = rows.map(() => "?").join(",");
  const items = db
    .prepare(`SELECT * FROM meal_items WHERE meal_id IN (${placeholders}) ORDER BY position`)
    .all(...rows.map((r) => r.id)) as unknown as MealItemRow[];
  return rows.map((m) => {
    const mine: LoggedMealItem[] = items
      .filter((i) => i.meal_id === m.id)
      .map((i) => ({
        id: i.id,
        foodId: i.food_id,
        servingId: i.serving_id,
        servingAmount: i.serving_amount,
        quantity: i.quantity,
        servingLabel: i.serving_label,
        foodName: i.food_name,
        foodEmoji: i.food_emoji,
        baseUnit: i.base_unit,
        nutrients: { kcal: i.calculated_kcal, protein: i.calculated_protein, carbs: i.calculated_carbs, fat: i.calculated_fat, fibre: i.calculated_fibre },
      }));
    return {
      id: m.id,
      name: m.name,
      mealType: m.meal_type,
      date: m.date,
      createdAt: m.created_at,
      updatedAt: m.updated_at,
      items: mine,
      totals: sumNutrients(mine.map((i) => i.nutrients)),
    };
  });
}

const MEAL_ORDER = "CASE meal_type WHEN 'breakfast' THEN 0 WHEN 'lunch' THEN 1 WHEN 'dinner' THEN 2 WHEN 'snack' THEN 3 ELSE 4 END, created_at";

export function listMealsForDate(db: DatabaseSync, userId: string, date: string): LoggedMeal[] {
  const rows = db.prepare(`SELECT * FROM meals WHERE user_id = ? AND date = ? ORDER BY ${MEAL_ORDER}`).all(userId, date) as unknown as MealRow[];
  return assembleMeals(db, rows);
}

export function getMeal(db: DatabaseSync, userId: string, id: string): LoggedMeal {
  const row = db.prepare("SELECT * FROM meals WHERE id = ? AND user_id = ?").get(id, userId) as MealRow | undefined;
  if (!row) throw new NotFoundError("Meal not found");
  return assembleMeals(db, [row])[0];
}

/** Daily calorie/macro totals for a date range (inclusive), for history navigation. */
export function dailyTotals(db: DatabaseSync, userId: string, from: string, to: string): { date: string; totals: Nutrients; meals: number }[] {
  const rows = db
    .prepare(
      `SELECT m.date AS date, COUNT(DISTINCT m.id) AS meals,
         COALESCE(SUM(mi.calculated_kcal),0) AS kcal, COALESCE(SUM(mi.calculated_protein),0) AS protein,
         COALESCE(SUM(mi.calculated_carbs),0) AS carbs, COALESCE(SUM(mi.calculated_fat),0) AS fat,
         COALESCE(SUM(mi.calculated_fibre),0) AS fibre
       FROM meals m LEFT JOIN meal_items mi ON mi.meal_id = m.id
       WHERE m.user_id = ? AND m.date BETWEEN ? AND ? GROUP BY m.date ORDER BY m.date`,
    )
    .all(userId, from, to) as { date: string; meals: number; kcal: number; protein: number; carbs: number; fat: number; fibre: number }[];
  return rows.map((r) => ({ date: r.date, meals: r.meals, totals: { kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat, fibre: r.fibre } }));
}

export interface MealInput {
  name: string;
  mealType: MealType;
  date: string;
  items: ItemInput[];
}

function writeMealItems(db: DatabaseSync, mealId: string, resolved: ResolvedItem[]) {
  db.prepare("DELETE FROM meal_items WHERE meal_id = ?").run(mealId);
  const insert = db.prepare(
    `INSERT INTO meal_items (id, meal_id, food_id, serving_id, serving_amount, quantity, serving_label, food_name, food_emoji, base_unit,
      calculated_kcal, calculated_protein, calculated_carbs, calculated_fat, calculated_fibre, position, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const now = nowIso();
  resolved.forEach((r, i) => {
    const n = nutrientsForSelection(r.food, r);
    insert.run(randomUUID(), mealId, r.foodId, r.servingId, r.servingAmount, r.quantity, describeSelection(r.food, r), r.food.name,
      r.food.emoji, r.food.baseUnit, n.kcal, n.protein, n.carbs, n.fat, n.fibre, i, now);
  });
}

export function createMeal(db: DatabaseSync, userId: string, input: MealInput): LoggedMeal {
  const resolved = resolveItems(db, userId, input.items);
  const id = randomUUID();
  const now = nowIso();
  transaction(db, () => {
    db.prepare("INSERT INTO meals (id, user_id, name, meal_type, date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(id, userId, input.name, input.mealType, input.date, now, now);
    writeMealItems(db, id, resolved);
  });
  return getMeal(db, userId, id);
}

export function updateMeal(db: DatabaseSync, userId: string, id: string, input: MealInput): LoggedMeal {
  const existing = getMeal(db, userId, id);
  // A food deleted after logging may stay in the meal it was already part of.
  const resolved = resolveItems(db, userId, input.items, { allowDeletedIds: new Set(existing.items.map((i) => i.foodId)) });
  transaction(db, () => {
    db.prepare("UPDATE meals SET name = ?, meal_type = ?, date = ?, updated_at = ? WHERE id = ? AND user_id = ?")
      .run(input.name, input.mealType, input.date, nowIso(), id, userId);
    writeMealItems(db, id, resolved);
  });
  return getMeal(db, userId, id);
}

export function deleteMeal(db: DatabaseSync, userId: string, id: string) {
  const res = db.prepare("DELETE FROM meals WHERE id = ? AND user_id = ?").run(id, userId);
  if (res.changes === 0) throw new NotFoundError("Meal not found");
}

// ---------------------------------------------------------------------------- Saved meals

interface SavedRow {
  id: string;
  name: string;
  description: string | null;
  meal_type: MealType;
  created_at: string;
  updated_at: string;
}

function assembleSaved(db: DatabaseSync, rows: SavedRow[]): SavedMeal[] {
  if (rows.length === 0) return [];
  const items = db
    .prepare(`SELECT * FROM saved_meal_items WHERE saved_meal_id IN (${rows.map(() => "?").join(",")}) ORDER BY position`)
    .all(...rows.map((r) => r.id)) as { id: string; saved_meal_id: string; food_id: string; serving_id: string | null; serving_amount: number; quantity: number }[];
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    mealType: r.meal_type,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    items: items
      .filter((i) => i.saved_meal_id === r.id)
      .map((i) => ({ id: i.id, foodId: i.food_id, servingId: i.serving_id, servingAmount: i.serving_amount, quantity: i.quantity })),
  }));
}

export function listSavedMeals(db: DatabaseSync, userId: string): SavedMeal[] {
  const rows = db.prepare("SELECT * FROM saved_meals WHERE user_id = ? ORDER BY updated_at DESC").all(userId) as unknown as SavedRow[];
  return assembleSaved(db, rows);
}

export function getSavedMeal(db: DatabaseSync, userId: string, id: string): SavedMeal {
  const row = db.prepare("SELECT * FROM saved_meals WHERE id = ? AND user_id = ?").get(id, userId) as SavedRow | undefined;
  if (!row) throw new NotFoundError("Saved meal not found");
  return assembleSaved(db, [row])[0];
}

export interface SavedMealInput {
  name: string;
  description: string | null;
  mealType: MealType;
  items: ItemInput[];
}

function writeSavedItems(db: DatabaseSync, savedId: string, resolved: ResolvedItem[]) {
  db.prepare("DELETE FROM saved_meal_items WHERE saved_meal_id = ?").run(savedId);
  const insert = db.prepare(
    "INSERT INTO saved_meal_items (id, saved_meal_id, food_id, serving_id, serving_amount, quantity, position) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  resolved.forEach((r, i) => insert.run(randomUUID(), savedId, r.foodId, r.servingId, r.servingAmount, r.quantity, i));
}

export function createSavedMeal(db: DatabaseSync, userId: string, input: SavedMealInput): SavedMeal {
  const resolved = resolveItems(db, userId, input.items);
  const id = randomUUID();
  const now = nowIso();
  transaction(db, () => {
    db.prepare("INSERT INTO saved_meals (id, user_id, name, description, meal_type, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(id, userId, input.name, input.description, input.mealType, now, now);
    writeSavedItems(db, id, resolved);
  });
  return getSavedMeal(db, userId, id);
}

export function updateSavedMeal(db: DatabaseSync, userId: string, id: string, input: SavedMealInput): SavedMeal {
  getSavedMeal(db, userId, id);
  const resolved = resolveItems(db, userId, input.items);
  transaction(db, () => {
    db.prepare("UPDATE saved_meals SET name = ?, description = ?, meal_type = ?, updated_at = ? WHERE id = ? AND user_id = ?")
      .run(input.name, input.description, input.mealType, nowIso(), id, userId);
    writeSavedItems(db, id, resolved);
  });
  return getSavedMeal(db, userId, id);
}

export function deleteSavedMeal(db: DatabaseSync, userId: string, id: string) {
  const res = db.prepare("DELETE FROM saved_meals WHERE id = ? AND user_id = ?").run(id, userId);
  if (res.changes === 0) throw new NotFoundError("Saved meal not found");
}

// ---------------------------------------------------------------------------- Profile

const DEFAULT_PREFS: Preferences = { energyUnit: "kcal" };

export function getProfile(db: DatabaseSync, userId: string): UserProfile | null {
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.display_name, p.targets_json, p.preferences_json FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id WHERE u.id = ?`,
    )
    .get(userId) as { id: string; email: string; display_name: string | null; targets_json: string | null; preferences_json: string | null } | undefined;
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    targets: JSON.parse(row.targets_json ?? "{}"),
    preferences: { ...DEFAULT_PREFS, ...JSON.parse(row.preferences_json ?? "{}") },
  };
}

export function updateProfile(
  db: DatabaseSync,
  userId: string,
  input: { displayName?: string | null; targets?: Targets; preferences?: Partial<Preferences> },
): UserProfile {
  const current = getProfile(db, userId);
  if (!current) throw new NotFoundError("User not found");
  transaction(db, () => {
    if (input.displayName !== undefined) db.prepare("UPDATE users SET display_name = ? WHERE id = ?").run(input.displayName, userId);
    const targets = input.targets ?? current.targets;
    const preferences = { ...current.preferences, ...(input.preferences ?? {}) };
    db.prepare(
      `INSERT INTO profiles (user_id, targets_json, preferences_json, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET targets_json = excluded.targets_json, preferences_json = excluded.preferences_json, updated_at = excluded.updated_at`,
    ).run(userId, JSON.stringify(targets), JSON.stringify(preferences), nowIso());
  });
  return getProfile(db, userId)!;
}
