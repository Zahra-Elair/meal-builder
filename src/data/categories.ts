// Collections are driven by tags: a food can carry many tags and therefore appear in
// several collections at once (e.g. broccoli → vegetables + high-fibre + low-calorie).

export interface Category {
  id: string;
  name: string;
  description: string;
  icon: string;
  /** Tailwind-friendly accent colours used for chips and avatars. */
  color: string;
  tint: string;
}

export const CATEGORIES: Category[] = [
  { id: "protein", name: "High Protein", description: "Protein-rich foods for satiety and recovery.", icon: "💪", color: "#3559C7", tint: "#E8EEFC" },
  { id: "low-calorie", name: "Low Calorie", description: "Low energy density — lots of food for few calories.", icon: "🪶", color: "#0E8A7A", tint: "#E2F5F1" },
  { id: "fibre", name: "High Fibre", description: "Fibre-rich foods that support digestion and fullness.", icon: "🌾", color: "#7A5A12", tint: "#F7EEDA" },
  { id: "healthy-fats", name: "Healthy Fats", description: "Sources of mostly unsaturated fats.", icon: "🫒", color: "#5D7A1F", tint: "#EEF4DF" },
  { id: "fruit", name: "Fruits", description: "Individual fruits.", icon: "🍎", color: "#C2412D", tint: "#FCE9E5" },
  { id: "vegetable", name: "Vegetables", description: "Individual vegetables.", icon: "🥦", color: "#2F8A3B", tint: "#E5F4E6" },
  { id: "dairy", name: "Dairy & Alternatives", description: "Milk, yogurt, skyr, cheese and similar.", icon: "🥛", color: "#5B5FB5", tint: "#ECECFA" },
  { id: "carbs", name: "Carbohydrates", description: "Rice, potatoes, oats, bread, pasta and other starches.", icon: "🍚", color: "#B7791F", tint: "#FBF1DE" },
  { id: "tunisian", name: "Tunisian Staples", description: "Ingredients common in Tunisian cooking.", icon: "🇹🇳", color: "#B42318", tint: "#FDECEA" },
];

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
export const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
