import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { MIGRATIONS } from "./migrations";
import { seedFoods } from "./seed";

// One SQLite database file. Node's built-in `node:sqlite` keeps the app free of native
// build steps and external services; see README for moving to Postgres/Supabase.

const DB_PATH = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "meal-builder.db");

declare global {
  var __mealBuilderDb: DatabaseSync | undefined;
}

export function openDatabase(file: string = DB_PATH): DatabaseSync {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  migrate(db);
  seedFoods(db);
  return db;
}

/** Shared connection (cached on globalThis so dev hot-reload doesn't open new handles). */
export function getDb(): DatabaseSync {
  if (!globalThis.__mealBuilderDb) globalThis.__mealBuilderDb = openDatabase();
  return globalThis.__mealBuilderDb;
}

export function migrate(db: DatabaseSync) {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)");
  const applied = new Set(
    (db.prepare("SELECT version FROM schema_migrations").all() as { version: number }[]).map((r) => r.version),
  );
  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue;
    transaction(db, () => {
      db.exec(m.sql);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(m.version, new Date().toISOString());
    });
  }
}

export function transaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
