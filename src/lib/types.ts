// Shared domain types used by both the server (API/DB) and the client UI.

export type BaseUnit = "g" | "ml";

/** Nutrient amounts. Stored and computed at full precision; rounded only for display. */
export interface Nutrients {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fibre: number;
}

export const NUTRIENT_KEYS = ["kcal", "protein", "carbs", "fat", "fibre"] as const;
export type NutrientKey = (typeof NUTRIENT_KEYS)[number];

export type VerificationStatus =
  /** Transcribed from a public reference database (e.g. USDA FoodData Central). Generic, approximate. */
  | "reference"
  /** Typical retail label values; brands differ, so users should check their own product. */
  | "typical-label"
  /** Entered by the user from their own product label. */
  | "label"
  /** Entered by the user without a stated source. */
  | "user"
  /** Packaged product label values typed in by Open Food Facts contributors. */
  | "community-label";

export interface Serving {
  id: string;
  foodId: string;
  /** Human label without the leading quantity, e.g. "medium apple", "pot", "slice". */
  name: string;
  /** Size of ONE serving, expressed in the food's base unit (g or ml). */
  amount: number;
  isDefault: boolean;
}

export interface Food {
  id: string;
  name: string;
  brand: string | null;
  description: string | null;
  emoji: string;
  imageUrl: string | null;
  baseUnit: BaseUnit;
  /** Nutrients per 100 of the base unit (100 g or 100 ml). */
  per100: Nutrients;
  tags: string[];
  /** Raw / cooked / drained / dry etc. Helps avoid mixing raw and cooked values. */
  state: string | null;
  dataSource: string;
  verification: VerificationStatus;
  isCustom: boolean;
  servings: Serving[];
  defaultServingId: string;
}

export type MealType = "breakfast" | "lunch" | "dinner" | "snack" | "custom";
export const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack", "custom"];

/** An ingredient line as the user picks it: which food, which portion, how many. */
export interface ItemSelection {
  foodId: string;
  /** null = custom weight/volume entered by the user (e.g. their actual package weight). */
  servingId: string | null;
  /** Size of one portion in base units. For named servings this mirrors the serving's amount. */
  servingAmount: number;
  quantity: number;
}

export interface LoggedMealItem extends ItemSelection {
  id: string;
  foodName: string;
  foodEmoji: string;
  baseUnit: BaseUnit;
  servingLabel: string;
  nutrients: Nutrients;
}

export interface LoggedMeal {
  id: string;
  name: string;
  mealType: MealType;
  date: string; // YYYY-MM-DD (user's local date)
  createdAt: string;
  updatedAt: string;
  items: LoggedMealItem[];
  totals: Nutrients;
}

export interface SavedMealItem extends ItemSelection {
  id: string;
}

export interface SavedMeal {
  id: string;
  name: string;
  description: string | null;
  mealType: MealType;
  createdAt: string;
  updatedAt: string;
  items: SavedMealItem[];
}

export type Targets = Partial<Nutrients>;

export interface Preferences {
  energyUnit: "kcal" | "kJ";
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string | null;
  targets: Targets;
  preferences: Preferences;
}
