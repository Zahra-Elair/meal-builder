// Versioned schema migrations. Applied in order at startup; never edit a shipped migration —
// append a new one instead.

export const MIGRATIONS: { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  display_name  TEXT,
  created_at    TEXT NOT NULL
);

CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,            -- SHA-256 of the cookie token
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE profiles (
  user_id           TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  targets_json      TEXT NOT NULL DEFAULT '{}',
  preferences_json  TEXT NOT NULL DEFAULT '{}',
  updated_at        TEXT NOT NULL
);

-- Public foods have owner_id NULL; custom foods belong to one user.
CREATE TABLE foods (
  id                  TEXT PRIMARY KEY,
  owner_id            TEXT REFERENCES users(id) ON DELETE CASCADE,
  name                TEXT NOT NULL,
  brand               TEXT,
  description         TEXT,
  emoji               TEXT NOT NULL DEFAULT '',
  image_url           TEXT,
  base_unit           TEXT NOT NULL CHECK (base_unit IN ('g','ml')),
  kcal_100            REAL NOT NULL CHECK (kcal_100 >= 0),
  protein_100         REAL NOT NULL CHECK (protein_100 >= 0),
  carbs_100           REAL NOT NULL CHECK (carbs_100 >= 0),
  fat_100             REAL NOT NULL CHECK (fat_100 >= 0),
  fibre_100           REAL NOT NULL CHECK (fibre_100 >= 0),
  tags_json           TEXT NOT NULL DEFAULT '[]',
  state               TEXT,
  data_source         TEXT NOT NULL,
  verification_status TEXT NOT NULL,
  default_serving_id  TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL,
  deleted_at          TEXT
);
CREATE INDEX foods_owner ON foods(owner_id);

CREATE TABLE servings (
  id          TEXT PRIMARY KEY,
  food_id     TEXT NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  amount      REAL NOT NULL CHECK (amount > 0),
  is_default  INTEGER NOT NULL DEFAULT 0,
  sort_order  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX servings_food ON servings(food_id);

CREATE TABLE favourite_foods (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  food_id    TEXT NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, food_id)
);

-- Logged meals (a meal eaten on a given day).
CREATE TABLE meals (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  meal_type  TEXT NOT NULL,
  date       TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX meals_user_date ON meals(user_id, date);

-- Items keep a snapshot of the food and the calculated values, so history stays stable
-- even if a custom food is later edited or deleted.
CREATE TABLE meal_items (
  id              TEXT PRIMARY KEY,
  meal_id         TEXT NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
  food_id         TEXT NOT NULL REFERENCES foods(id),
  serving_id      TEXT,
  serving_amount  REAL NOT NULL CHECK (serving_amount > 0),
  quantity        REAL NOT NULL CHECK (quantity > 0),
  serving_label   TEXT NOT NULL,
  food_name       TEXT NOT NULL,
  food_emoji      TEXT NOT NULL,
  base_unit       TEXT NOT NULL,
  calculated_kcal     REAL NOT NULL,
  calculated_protein  REAL NOT NULL,
  calculated_carbs    REAL NOT NULL,
  calculated_fat      REAL NOT NULL,
  calculated_fibre    REAL NOT NULL,
  position        INTEGER NOT NULL,
  created_at      TEXT NOT NULL
);
CREATE INDEX meal_items_meal ON meal_items(meal_id);

-- Reusable templates.
CREATE TABLE saved_meals (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  description TEXT,
  meal_type   TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX saved_meals_user ON saved_meals(user_id);

CREATE TABLE saved_meal_items (
  id             TEXT PRIMARY KEY,
  saved_meal_id  TEXT NOT NULL REFERENCES saved_meals(id) ON DELETE CASCADE,
  food_id        TEXT NOT NULL REFERENCES foods(id),
  serving_id     TEXT,
  serving_amount REAL NOT NULL CHECK (serving_amount > 0),
  quantity       REAL NOT NULL CHECK (quantity > 0),
  position       INTEGER NOT NULL
);
CREATE INDEX saved_meal_items_meal ON saved_meal_items(saved_meal_id);

CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`,
  },
  {
    // Recipes: foods made of other foods. The ingredient list (with each ingredient's values)
    // is stored as JSON next to the dish's calculated per-100 values.
    version: 2,
    sql: `ALTER TABLE foods ADD COLUMN recipe_json TEXT;`,
  },
];
