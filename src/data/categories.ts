// Collections are driven by tags: a food can carry many tags and therefore appear in
// several collections at once (e.g. broccoli → vegetables + high-fibre + low-calorie).

export interface Category {
  id: string;
  name: string;
  description: string;
  icon: string;
}

export const CATEGORIES: Category[] = [
  { id: "protein", name: "High Protein", description: "Protein-rich foods for satiety and recovery.", icon: "💪" },
  { id: "low-calorie", name: "Low Calorie", description: "Low energy density — lots of food for few calories.", icon: "🪶" },
  { id: "fibre", name: "High Fibre", description: "Fibre-rich foods that support digestion and fullness.", icon: "🌾" },
  { id: "healthy-fats", name: "Healthy Fats", description: "Sources of mostly unsaturated fats.", icon: "🫒" },
  { id: "fruit", name: "Fruits", description: "Individual fruits.", icon: "🍎" },
  { id: "vegetable", name: "Vegetables", description: "Individual vegetables.", icon: "🥦" },
  { id: "dairy", name: "Dairy & Alternatives", description: "Milk, yogurt, skyr, cheese and similar.", icon: "🥛" },
  { id: "carbs", name: "Carbohydrates", description: "Rice, potatoes, oats, bread, pasta and other starches.", icon: "🍚" },
  { id: "tunisian", name: "Tunisian Staples", description: "Ingredients common in Tunisian cooking.", icon: "🇹🇳" },
];

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
export const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
