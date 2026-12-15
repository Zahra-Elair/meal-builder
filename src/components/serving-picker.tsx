"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { servingOptionLabel } from "@/lib/nutrition";
import type { BaseUnit, Food } from "@/lib/types";
import { cx } from "./ui";

const CUSTOM = "__custom__";

/**
 * Portion selector: the food's familiar servings, plus a custom weight/volume so users can
 * enter the real size of their pot, can or package.
 */
export function ServingPicker({
  food,
  servingId,
  servingAmount,
  onChange,
  size = "md",
  className,
}: {
  food: Food;
  servingId: string | null;
  servingAmount: number;
  onChange: (servingId: string | null, servingAmount: number) => void;
  size?: "sm" | "md";
  className?: string;
}) {
  const unit: BaseUnit = food.baseUnit;
  const [amountText, setAmountText] = useState<string | null>(null);
  const isCustom = servingId === null;
  const h = size === "sm" ? "h-9 text-[13px]" : "h-11 text-sm";

  return (
    <div className={cx("flex min-w-0 items-center gap-2", className)}>
      <div className="relative min-w-0 flex-1">
        <select
          aria-label={`Portion of ${food.name}`}
          value={isCustom ? CUSTOM : servingId}
          onChange={(e) => {
            if (e.target.value === CUSTOM) {
              setAmountText(String(Number(servingAmount.toFixed(1))));
              onChange(null, servingAmount);
            } else {
              const s = food.servings.find((x) => x.id === e.target.value);
              if (s) onChange(s.id, s.amount);
            }
          }}
          className={cx("w-full min-w-0 appearance-none truncate rounded-xl bg-soft pr-8 pl-3 font-medium outline-none ring-brand focus:ring-2", h)}
        >
          {food.servings.map((s) => (
            <option key={s.id} value={s.id}>
              {servingOptionLabel(s, unit)}
            </option>
          ))}
          <option value={CUSTOM}>Custom amount ({unit})…</option>
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted" />
      </div>
      {isCustom && (
        <label className={cx("flex shrink-0 items-center rounded-xl bg-soft pr-3 ring-brand focus-within:ring-2", h)}>
          <span className="sr-only">Amount in {unit}</span>
          <input
            inputMode="decimal"
            value={amountText ?? String(Number(servingAmount.toFixed(1)))}
            onChange={(e) => {
              setAmountText(e.target.value);
              const n = Number(e.target.value.replace(",", "."));
              if (Number.isFinite(n) && n > 0 && n <= 10000) onChange(null, n);
            }}
            onBlur={() => setAmountText(null)}
            className="tabular w-16 bg-transparent pl-3 text-right font-semibold outline-none"
          />
          <span className="ml-1 text-muted">{unit}</span>
        </label>
      )}
    </div>
  );
}
