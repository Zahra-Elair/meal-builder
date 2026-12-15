// Database maintenance: `npm run db:migrate`, `npm run db:seed`, `npm run db:reset`.
// The app also migrates and seeds automatically on startup, so these are optional.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "../src/server/db";
import { seedFoods } from "../src/server/seed";

const file = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "meal-builder.db");
const command = process.argv[2];

if (command === "reset") {
  for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(file + suffix, { force: true });
  console.log(`Deleted ${file}`);
}

fs.mkdirSync(path.dirname(file), { recursive: true });
const db = new DatabaseSync(file);
db.exec("PRAGMA foreign_keys = ON;");
migrate(db);
console.log("Migrations applied.");
if (command === "seed" || command === "reset") {
  const res = seedFoods(db, true);
  console.log(`Seeded ${res.count} public foods.`);
}
db.close();
