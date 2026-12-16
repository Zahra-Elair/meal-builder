import { describe, expect, it } from "vitest";
import { curateProduct, offSeedFood, offTags, type CuratedProduct } from "./off";

const yogurt = {
  code: "6194002510040",
  product_name_fr: "  Yaourt  nature ",
  product_name: "Plain yogurt",
  brands: "Délice,Danone",
  product_quantity: "110",
  product_quantity_unit: "g",
  serving_quantity: 110,
  nutriments: { "energy-kcal_100g": 62, proteins_100g: 3.6, carbohydrates_100g: 5.1, fat_100g: 3, fiber_100g: 0 },
  categories_tags: ["en:dairies", "en:yogurts", "fr:yaourts-natures"],
};

describe("Open Food Facts import checks", () => {
  it("keeps a complete product and tidies it", () => {
    const p = curateProduct(yogurt) as CuratedProduct;
    expect(p).toMatchObject({ code: "6194002510040", name: "Yaourt nature", brand: "Délice", baseUnit: "g", per100: [62, 3.6, 5.1, 3], fibre: 0, pack: 110, serving: 110 });
    expect(p.categories).toEqual(["dairies", "yogurts"]);
  });

  it("skips products with missing or impossible values", () => {
    const n = yogurt.nutriments;
    expect(curateProduct({ ...yogurt, nutriments: { ...n, proteins_100g: undefined } })).toEqual({ skip: "missing protein, carbohydrate or fat" });
    expect(curateProduct({ ...yogurt, nutriments: { ...n, "energy-kcal_100g": 0 } })).toEqual({ skip: "no energy value" });
    expect(curateProduct({ ...yogurt, nutriments: { ...n, carbohydrates_100g: 150 } })).toEqual({ skip: "impossible values" });
    // Energy typed per serving instead of per 100 g.
    expect(curateProduct({ ...yogurt, nutriments: { ...n, "energy-kcal_100g": 400 } })).toEqual({ skip: "energy doesn't match protein, carbohydrate and fat" });
    expect(curateProduct({ ...yogurt, product_name_fr: "", product_name: "" })).toEqual({ skip: "no product name" });
    expect(curateProduct({ ...yogurt, code: "abc" })).toEqual({ skip: "no valid barcode" });
  });

  it("uses kJ when kcal is missing and ml for drinks", () => {
    const p = curateProduct({
      ...yogurt,
      product_quantity_unit: "ml",
      serving_quantity_unit: "ml",
      nutriments: { energy_100g: 180, proteins_100g: 0, carbohydrates_100g: 10.6, fat_100g: 0 },
    }) as CuratedProduct;
    expect(p.per100[0]).toBeCloseTo(43.02, 1);
    expect(p.baseUnit).toBe("ml");
    expect(p.fibre).toBeNull();
  });

  it("turns a product into a library food with sourced, labelled values", () => {
    const p = curateProduct(yogurt) as CuratedProduct;
    const food = offSeedFood(p);
    expect(food).toMatchObject({ id: "off-6194002510040", brand: "Délice", verification: "community-label", emoji: "🥣" });
    expect(food.dataSource).toContain("https://world.openfoodfacts.org/product/6194002510040");
    expect(food.servings.map((s) => s.name)).toEqual(["serving", "100 g"]);
    expect(food.servings[0].isDefault).toBe(true);
    expect(offTags(p)).toEqual(["dairy"]);
    const noFibre = offSeedFood({ ...p, fibre: null });
    expect(noFibre.description).toMatch(/no fibre value/);
    expect(offTags({ ...p, per100: [120, 20, 3, 2] })).toContain("protein");
  });
});
