import type { Metadata } from "next";
import { Suspense } from "react";
import { MealsView } from "./view";

export const metadata: Metadata = { title: "My meals" };

export default function MealsPage() {
  return (
    <Suspense>
      <MealsView />
    </Suspense>
  );
}
