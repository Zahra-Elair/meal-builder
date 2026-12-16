// Downloads packaged products sold in Tunisia from Open Food Facts and writes the curated,
// checked subset to src/data/off-tunisia.json. Run with `npm run data:import-off`, then restart
// the app (or `npm run db:seed`) to load them.
//
// Data: Open Food Facts (https://world.openfoodfacts.org), © Open Food Facts contributors,
// available under the Open Database License (ODbL) 1.0.
//
// Uses the Open Food Facts search service (search.openfoodfacts.org); the classic search API
// now needs an account past its first 1,000 results. Only products with an energy value are
// requested. Requests are spaced out to be polite; the whole import takes about a minute.

import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { curateProduct, type OffProduct } from "../src/data/off";

const COUNTRY = "tunisia";
const QUERY = `countries:"en:${COUNTRY}" AND nutriments.energy-kcal_100g:>0`;
const PAGE_SIZE = 100;
const FIELDS = [
  "code", "product_name", "product_name_fr", "product_name_en", "generic_name", "brands",
  "product_quantity", "product_quantity_unit", "serving_quantity", "serving_quantity_unit",
  "nutriments", "categories",
].join(",");
const USER_AGENT = "FoodBuildingBlocks/0.1 (open-source meal builder; data import script)";
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "..", "src", "data", "off-tunisia.json");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchPage(page: number): Promise<{ count: number; products: OffProduct[] }> {
  const params = new URLSearchParams({ q: QUERY, page_size: String(PAGE_SIZE), page: String(page), fields: FIELDS, sort_by: "code" });
  const url = `https://search.openfoodfacts.org/search?${params}`;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(120_000) });
      const text = await res.text();
      if (res.ok && text.startsWith("{")) {
        const data = JSON.parse(text) as { count: number; hits: (OffProduct & { categories?: string[] })[] };
        // The search service names the category tags "categories".
        return { count: data.count, products: data.hits.map((h) => ({ ...h, categories_tags: h.categories_tags ?? h.categories })) };
      }
      console.warn(`  page ${page}: HTTP ${res.status}, retrying in ${attempt * 20}s`);
    } catch (err) {
      console.warn(`  page ${page}: ${(err as Error).message}, retrying in ${attempt * 20}s`);
    }
    await sleep(attempt * 20_000);
  }
  throw new Error(`Open Food Facts page ${page} failed after several attempts`);
}

async function main() {
  const first = await fetchPage(1);
  const pages = Math.ceil(first.count / PAGE_SIZE);
  console.log(`${first.count} products with energy values listed for ${COUNTRY}, ${pages} pages`);
  const raw: OffProduct[] = [...first.products];
  for (let page = 2; page <= pages; page++) {
    await sleep(1_500);
    const { products } = await fetchPage(page);
    raw.push(...products);
    console.log(`  page ${page}/${pages}: ${raw.length} products`);
  }

  const reasons = new Map<string, number>();
  const seen = new Set<string>();
  const kept = [];
  for (const p of raw) {
    const result = curateProduct(p);
    if ("skip" in result) {
      reasons.set(result.skip, (reasons.get(result.skip) ?? 0) + 1);
      continue;
    }
    if (seen.has(result.code)) continue;
    seen.add(result.code);
    kept.push(result);
  }
  kept.sort((a, b) => a.code.localeCompare(b.code));

  writeFileSync(
    OUT,
    JSON.stringify(
      {
        source: "Open Food Facts (https://world.openfoodfacts.org), © Open Food Facts contributors, ODbL 1.0",
        country: COUNTRY,
        importedAt: new Date().toISOString().slice(0, 10),
        products: kept,
      },
      null,
      0,
    ).replace(/\},\{/g, "},\n{") + "\n",
  );
  console.log(`\nKept ${kept.length} of ${raw.length} products → ${path.relative(process.cwd(), OUT)}`);
  for (const [reason, n] of [...reasons.entries()].sort((a, b) => b[1] - a[1])) console.log(`  skipped ${n}: ${reason}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
