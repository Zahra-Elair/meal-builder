"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FoodLibrary } from "@/components/food-library";
import { PageHeader } from "@/components/ui";

export function FoodsView() {
  const params = useSearchParams();
  const router = useRouter();
  const cat = params.get("cat") ?? "all";

  return (
    <>
      <PageHeader title="Food library" subtitle="Browse individual ingredients, tap + to add a familiar portion to your meal." />
      <FoodLibrary
        category={cat}
        onCategoryChange={(c) => router.replace(c === "all" ? "/foods" : `/foods?cat=${c}`, { scroll: false })}
      />
    </>
  );
}
