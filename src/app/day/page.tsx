import type { Metadata } from "next";
import { Suspense } from "react";
import { DayView } from "./view";

export const metadata: Metadata = { title: "Daily dashboard" };

export default function DayPage() {
  return (
    <Suspense>
      <DayView />
    </Suspense>
  );
}
