import type { Metadata } from "next";
import { BuilderView } from "./view";

export const metadata: Metadata = { title: "Build a meal" };

export default function BuildPage() {
  return <BuilderView />;
}
