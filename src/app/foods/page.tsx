import type { Metadata } from "next";
import { Suspense } from "react";
import { FoodsView } from "./view";

export const metadata: Metadata = { title: "Food Library" };

export default function FoodsPage() {
  return (
    <Suspense>
      <FoodsView />
    </Suspense>
  );
}
