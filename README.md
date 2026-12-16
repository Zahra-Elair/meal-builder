# Food Building Blocks — Meal Builder

Browse individual foods, pick familiar portions (one egg, one apple, one pot of yogurt), combine them into a meal and see **calories, protein, carbohydrates, fat and fibre** update instantly.

**Browse foods → select ingredients → build a meal → see nutritional totals.**

## Quick start

Requirements: **Node.js 22.13 or newer** (uses the built-in `node:sqlite` module; developed on Node 26). No database server, no API keys.

```powershell
npm install
```

```powershell
npm run dev
```

Open http://localhost:3000. On first request the app creates `data/meal-builder.db`, applies the migrations and seeds the food library automatically.

You can browse foods and build meals without an account. Create an account (top-right on mobile, bottom-left on desktop) to log meals to days, save reusable meals, favourite foods, create custom foods and set optional targets.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 3000 |
| `npm run build` / `npm start` | Production build / server |
| `npm test` | Unit and integration tests (Vitest) |
| `npm run typecheck` | Generates Next.js route types and runs `tsc` |
| `npm run lint` | ESLint |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:seed` | Re-apply the public food library (idempotent upsert) |
| `npm run db:reset` | **Deletes** the local database, then migrates and seeds from scratch |

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_PATH` | `./data/meal-builder.db` | SQLite database file |
| `AI_BASE_URL` | _(unset)_ | Optional. OpenAI-compatible endpoint for the "Describe your meal" AI reader |
| `AI_MODEL` | _(unset)_ | Optional. Model name at that provider |
| `AI_API_KEY` | _(unset)_ | Optional. Provider key (not needed for a local Ollama) |

See `.env.example`. Nothing is required: without the `AI_*` settings the app uses its built-in matching.

## Describe your meal (optional AI)

In the meal builder you can type what you ate, for example *"2 boiled eggs, a slice of whole-wheat bread and 150 g skyr"*. The app finds each food in the library with a portion, shows them for review (each with a dropdown to pick a different match), and adds the ticked ones to the meal.

- **Built-in matching (default, no setup):** reads counts (`2`, `a`, `half`, `½`), weights and volumes (`150 g`, `200ml`), portion words (`slice`, `glass`, `handful`) and finds foods with the library search.
- **AI reader (optional, free providers):** set `AI_BASE_URL`, `AI_MODEL` and `AI_API_KEY` in `.env.local` and restart `npm run dev`. Any OpenAI-compatible Chat Completions endpoint works: Google Gemini's free tier, Groq's free tier, or Ollama running locally. `.env.example` has ready-made settings for each. Free hosted tiers have rate limits, and some providers may use free-tier prompts to improve their models; Ollama keeps everything on your computer.

The model only chooses foods and portions from the library catalogue. Every id it returns is checked on the server (`fromAiItems` in `src/lib/meal-text.ts`), unknown foods are shown as "not in your library", and all nutrition comes from the library's stored values, never from the model. If the provider fails, the app falls back to built-in matching. The key stays on the server (`src/server/ai.ts`, route `POST /api/ai/meal-text`).

## Recipes

The Recipes page (`/recipes`) has 15 typical Tunisian dishes (couscous, lablabi, ojja, brik, makarouna, kafteji, chorba frik and more) and lets people describe their own.

- **Tunisian recipes** (`src/data/recipes.ts`) list their ingredients in grams for the whole pot. Nutrition is never typed in: it is calculated from the library values of those ingredients, then divided into portions. Water and salt are left out.
- **Your own recipe**: describe it in words ("fish couscous for 6: 500 g couscous, 1 kg grouper, 2 onions…"). The AI reader (`/api/ai/recipe-text`) matches ingredients to library foods, works out amounts that aren't stated (shown with ≈), and, only for ingredients the library doesn't have, estimates per-100 g values. Those estimates are checked for plausibility and marked "AI estimate" everywhere. The user checks every line before saving; library ingredients are re-valued on the server.
- A recipe is stored as a food (with its ingredient list in `recipe_json`) whose servings are "portion" and "whole recipe", so it works in the meal builder, the library and "Describe your meal" like any other food. Cooking changes the weight but not the calories, so dishes are only offered per portion.
- Without an AI provider, a basic reader matches library ingredients and leaves unknown ones for the user.

## Packaged products (Open Food Facts)

Besides the hand-checked basic foods in `src/data/foods.ts`, the library includes packaged products sold in Tunisia, imported from [Open Food Facts](https://world.openfoodfacts.org), the free, collaborative database of food labels. They live in `src/data/off-tunisia.json` and appear under **Packaged products** in the library and in search, labelled *Community label values* with a link to each product page.

- **Refresh them:** `npm run data:import-off` (about a minute), then restart the app.
- **What's kept:** only products with a name, a barcode, and energy, protein, carbohydrate and fat per 100 g/ml that pass sanity checks (no impossible values; energy within 35% of what protein, carbs and fat imply). The script prints how many were skipped and why. Rules: `curateProduct` in `src/data/off.ts`.
- **Caveats:** values are typed in by volunteers and can contain mistakes, so the app tells users to compare with their pack. A missing fibre value counts as 0 g and the food says so. Collections for these products come from fixed thresholds per 100 (protein ≥ 10 g supplying ≥ 20% of energy, ≤ 60 kcal, fibre ≥ 6 g) and their Open Food Facts categories.
- **Licence:** Open Food Facts data is © Open Food Facts contributors, made available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). `src/data/off-tunisia.json` is a derived database under the same licence; product images are not included.

## Architecture

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript | Suggested stack; client components with SWR for data |
| Styling | Tailwind CSS 4, `lucide-react` icons | Consistent, responsive, mobile-first |
| API | Next.js Route Handlers under `src/app/api` | JSON API, same origin |
| Database | SQLite via Node's built-in `node:sqlite` | Runs anywhere with zero setup or credentials |
| Auth | Email + password (scrypt), opaque session token in an httpOnly SameSite=Lax cookie | Self-contained; no external provider needed |

The spec suggested Supabase. That needs a real project and credentials, so the app ships with a self-contained SQLite backend behind a small repository layer (`src/server/repo.ts`). Moving to Postgres/Supabase means re-implementing that file plus `src/server/db.ts`. The schema in `src/server/migrations.ts` is plain SQL and maps 1:1 to Postgres tables. SQLite on local disk suits a single server; serverless hosts with ephemeral disks (e.g. Vercel) would need the Postgres move first.

```
src/
  app/                 pages (home, foods, build, day, meals, profile, login) + api/ route handlers
  components/          UI: app shell, food library, food card/detail, serving picker, dashboards, forms
  data/                categories.ts (collections) and foods.ts (seed library with sources)
  lib/
    nutrition.ts       calculation engine (pure, fully tested)
    draft.ts           meal-builder state reducer (pure, tested)
    search.ts          forgiving search (partial words, typos, synonyms)
    types.ts           shared domain types
  server/
    db.ts              connection, migrations runner
    migrations.ts      versioned schema
    seed.ts            idempotent seeding of the public library
    repo.ts            data access (every user query scoped by user_id)
    auth.ts            password hashing, sessions
    validate.ts/parse.ts  request validation
scripts/db.ts          migrate / seed / reset CLI
```

### Data model

- **foods**: nutrients per 100 g (or 100 ml for custom foods), `tags_json` (a food can sit in several collections), `state` (raw/cooked/dry/drained), `data_source`, `verification_status`, `owner_id` (NULL = public library, otherwise a user's custom food), soft-delete `deleted_at`.
- **servings**: named portions with their size in the food's base unit (`large egg = 50 g`, `pot = 150 g`, `100 g`) and a default flag.
- **meals / meal_items**: logged meals per user and date. Items store the food and serving, plus a **snapshot** of the food name, serving label and calculated nutrients. Day history stays stable if a custom food is later edited or deleted.
- **saved_meals / saved_meal_items**: reusable templates. Using one copies it into the builder, so the template is unchanged unless you explicitly edit it.
- **favourite_foods**, **profiles** (optional targets, energy unit), **users**, **sessions**.

Recently used foods are derived from logged meals.

### Calculation engine (`src/lib/nutrition.ts`)

- `value = (selected amount / 100) × value per 100`, where selected amount = quantity × serving size.
- Meal total = the sum of each nutrient across all items. Day total = the sum of the meal totals.
- Full precision is kept internally. Calories are rounded to whole numbers and grams to one decimal **only for display**.
- Label conversion: values printed "per 125 g pot" are converted to per 100 g when stored, and reproduce the label exactly for one pot.
- The server recomputes every logged item from the database. Serving sizes for named servings are never taken from the client.

## Food data: sources and assumptions

The basic library (`src/data/foods.ts`, 102 foods) covers the spec's priority list, Tunisian staples (couscous, chickpeas for lablabi, fava beans, Deglet Nour dates, tuna in oil, sardines, olive oil, olives, tomato paste, baguette) and common café items (espresso, cappuccino, tea, croissant, sponge cake, doughnut) and cooking ingredients for the recipes (lamb, beef, chicken thigh, raw potato, pumpkin, peppers, garlic, parsley, harissa, cumin, butter, oils, flour, semolina, bulgur/frik, brik pastry). Harissa uses typical Tunisian "Harissa du Cap Bon" label values; frik uses bulgur and malsouka uses phyllo as the closest USDA matches, as noted on each food. Packaged products come from Open Food Facts (see above).

- **"Reference values"**: per-100 g values transcribed from **USDA FoodData Central (SR Legacy)**. Each food stores the exact FoodData Central description as its source, so it can be looked up and verified at https://fdc.nal.usda.gov/. These are generic values, not label-confirmed values for a specific product. **Please spot-check entries against FDC before relying on them clinically.** A test checks every entry's calories against protein/carb/fat (Atwater factors), which catches transcription mistakes.
- **"Typical label values"** (plain skyr): there is no USDA entry, so typical retail-label values are used, clearly marked as brand-dependent.
- **Package and portion sizes** follow USDA household measures. Pack sizes that vary by brand or country are stated as assumptions in each food's note (yogurt pot 125 g, skyr pot 150 g, drained tuna can ≈112 g, Tunisian baguette ≈220 g). The builder always offers **Custom amount** so users can enter their real package weight.
- Raw, cooked, dry and drained foods are **separate entries** and are never mixed.
- Harissa, malsouka (brik pastry), traditional cheeses and local yogurt brands are **not** seeded: no reliable public source was available. Users can add them as custom foods from the label. To add them to the public library, append entries to `src/data/foods.ts` and run `npm run db:seed`. No other code changes are needed.

## Security notes

- Passwords: scrypt with a per-user salt. Session tokens are random; only their SHA-256 is stored.
- Every user-scoped query filters by `user_id`. Users cannot read or change other users' meals, templates, favourites or custom foods (covered by tests).
- Mutating API calls require a same-origin JSON body. Together with the SameSite=Lax cookie, this blocks cross-site request forgery.
- Not yet implemented, and worth adding before a public launch: login rate limiting, password reset and email verification.

## Acceptance criteria → where it lives

| # | Criterion | Implementation |
|---|---|---|
| 1 | Browse categories | `/foods` collection chips, Home collection tiles |
| 2 | Search foods | `lib/search.ts`: partial words, typo-tolerant, synonyms (courgette → zucchini) |
| 3 | Food in many categories | Tag-driven collections (`tags_json`) |
| 4 | Nutrition per food | Card values per portion; details sheet with per-100 g table and source |
| 5 | Familiar portions | `servings` table + `ServingPicker`, plus a custom weight for packages |
| 6–8, 10 | Add several foods, change quantities, remove; totals update live | `/build`, `lib/draft.ts`, live dashboards, persistent bottom bar |
| 9, 13 | Correct, tested calculations | `lib/nutrition.test.ts`, `lib/draft.test.ts`, `server/repo.test.ts` |
| 11 | Save and reuse meals | My Meals → Use / Edit; "Save as reusable meal" in the builder and day view |
| 12 | Desktop and mobile | Sidebar layout on desktop, bottom navigation and sheets on mobile |
| 14 | Data persists | SQLite; the builder draft persists in localStorage (works for guests) |
| 15 | No fabricated values | Sourced seed data with verification badges; custom foods marked "From your label" |

## Testing

`npm test` runs 57 tests:

- **Calculation engine**: scaling, portion conversions, custom package weights, meal totals, rounding at display only, label → per-100 conversion, energy split.
- **Meal draft**: add/merge, quantity and serving changes, remove, copy vs edit of templates, snapshots of since-deleted foods.
- **Search**: partial and multi-word matching, typos, synonyms, no false matches.
- **Database and API layer** (in-memory SQLite): seed integrity and energy plausibility, auth, per-user isolation, server-side recalculation, edit/delete, history stability, templates, favourites, targets, input validation.

The full flow (browse, add, custom weight, log, edit, save template, reuse, custom food, targets, mobile layout) was also checked manually in the browser.

## Local test account

During development a test account was registered in the local database only (`data/meal-builder.db`, which is git-ignored): `demo@example.test` / `demo-password-123`. It does not exist anywhere else. `npm run db:reset` removes it.

## What's next (Phase 3, intentionally not built)

Weekly summaries and trends, barcode scanning, label import, multilingual food names (French/Arabic), meal suggestions and sharing.
