import type { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { SEED_FOODS } from "../data/foods";

const FRACTIONS: Record<string, string> = { "½": " half ", "¼": " quarter ", "¾": " three-quarter ", "⅛": " eighth " };

/** Stable, readable serving ids, e.g. "½ cup" → "half-cup". */
export function slug(s: string) {
  return s
    .replace(/[½¼¾⅛]/g, (c) => FRACTIONS[c])
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function uniqueIds(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const base = slug(n) || "serving";
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  });
}

/**
 * Idempotent upsert of the public food library. Runs at startup but only does work when the
 * seed data changed (tracked by a hash in `meta`). Pass force=true to re-apply regardless.
 */
export function seedFoods(db: DatabaseSync, force = false): { applied: boolean; count: number } {
  const hash = createHash("sha256").update(JSON.stringify(SEED_FOODS)).digest("hex");
  const current = db.prepare("SELECT value FROM meta WHERE key = 'seed_hash'").get() as { value: string } | undefined;
  if (!force && current?.value === hash) return { applied: false, count: SEED_FOODS.length };

  const now = new Date().toISOString();
  const upsertFood = db.prepare(`
    INSERT INTO foods (id, owner_id, name, brand, description, emoji, image_url, base_unit,
      kcal_100, protein_100, carbs_100, fat_100, fibre_100, tags_json, state, data_source,
      verification_status, default_serving_id, created_at, updated_at, deleted_at)
    VALUES (?, NULL, ?, NULL, ?, ?, NULL, 'g', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, description=excluded.description, emoji=excluded.emoji,
      kcal_100=excluded.kcal_100, protein_100=excluded.protein_100, carbs_100=excluded.carbs_100,
      fat_100=excluded.fat_100, fibre_100=excluded.fibre_100, tags_json=excluded.tags_json,
      state=excluded.state, data_source=excluded.data_source,
      verification_status=excluded.verification_status, default_serving_id=excluded.default_serving_id,
      updated_at=excluded.updated_at, deleted_at=NULL`);
  const deleteServings = db.prepare("DELETE FROM servings WHERE food_id = ?");
  const insertServing = db.prepare(
    "INSERT INTO servings (id, food_id, name, amount, is_default, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
  );

  db.exec("BEGIN");
  try {
    for (const f of SEED_FOODS) {
      const ids = uniqueIds(f.servings.map((s) => s.name));
      const servings = f.servings.map((s, i) => ({ ...s, id: `${f.id}:${ids[i]}`, order: i }));
      const def = servings.find((s) => s.isDefault) ?? servings[0];
      const [kcal, protein, carbs, fat, fibre] = f.per100;
      upsertFood.run(f.id, f.name, f.description ?? null, f.emoji, kcal, protein, carbs, fat, fibre,
        JSON.stringify(f.tags), f.state, f.dataSource, f.verification, def.id, now, now);
      // Meal items snapshot serving sizes, so replacing serving rows never alters history.
      deleteServings.run(f.id);
      for (const s of servings) insertServing.run(s.id, f.id, s.name, s.amount, s.id === def.id ? 1 : 0, s.order);
    }
    db.prepare("INSERT INTO meta (key, value) VALUES ('seed_hash', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(hash);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return { applied: true, count: SEED_FOODS.length };
}
