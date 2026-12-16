"use client";

import { CATEGORY_BY_ID } from "@/data/categories";
import { displayGrams, displayKcal, formatNumber, kcalToKj, macroEnergySplit } from "@/lib/nutrition";
import type { Food, Nutrients, Targets } from "@/lib/types";
import { useAppData } from "./providers";
import { cx } from "./ui";

// ---------------------------------------------------------------------------- Energy

export function useEnergy() {
  const { prefs } = useAppData();
  const unit = prefs.energyUnit;
  return {
    unit,
    value: (kcal: number) => (unit === "kJ" ? displayKcal(kcalToKj(kcal)) : displayKcal(kcal)),
    format: (kcal: number) => `${formatNumber(unit === "kJ" ? displayKcal(kcalToKj(kcal)) : displayKcal(kcal), 0)} ${unit}`,
  };
}

export function Energy({ kcal, className }: { kcal: number; className?: string }) {
  const e = useEnergy();
  return <span className={cx("tabular", className)}>{e.format(kcal)}</span>;
}

export const grams = (g: number) => `${formatNumber(displayGrams(g))} g`;

// ---------------------------------------------------------------------------- Food avatar

const AVATAR_SIZES = { sm: "size-10 text-xl rounded-xl", md: "size-12 text-2xl rounded-2xl", lg: "size-20 text-5xl rounded-3xl" };

export function FoodAvatar({ food, emoji, name, size = "md" }: { food?: Food | null; emoji?: string; name?: string; size?: keyof typeof AVATAR_SIZES }) {
  const e = food?.emoji ?? emoji ?? "";
  const n = food?.name ?? name ?? "?";
  const cat = CATEGORY_BY_ID.get(food?.tags.find((t) => t !== "tunisian") ?? "");
  return (
    <div
      aria-hidden
      className={cx("flex shrink-0 items-center justify-center font-semibold select-none", AVATAR_SIZES[size])}
      style={{ background: cat?.tint ?? "#efece5", color: cat?.color ?? "#6b716d" }}
    >
      {e ? <span className="leading-none">{e}</span> : <span className="text-[0.6em]">{n.slice(0, 2)}</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------- Macro pills

const MACROS = [
  { key: "protein", label: "Protein", short: "P", fg: "text-protein", bg: "bg-protein-soft", bar: "bg-protein" },
  { key: "carbs", label: "Carbs", short: "C", fg: "text-carbs", bg: "bg-carbs-soft", bar: "bg-carbs" },
  { key: "fat", label: "Fat", short: "F", fg: "text-fat", bg: "bg-fat-soft", bar: "bg-fat" },
  { key: "fibre", label: "Fibre", short: "Fib", fg: "text-fibre", bg: "bg-fibre-soft", bar: "bg-fibre" },
] as const;

export function MacroPills({ n, className, compact }: { n: Nutrients; className?: string; compact?: boolean }) {
  return (
    <div className={cx("flex flex-wrap gap-1.5", className)}>
      {MACROS.map((m) => (
        <span key={m.key} className={cx("tabular inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", m.bg, m.fg)}>
          <span className="opacity-70">{compact ? m.short : m.label}</span>
          {formatNumber(displayGrams(n[m.key]))}g
        </span>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------- Energy split

export function EnergySplitBar({ n, className }: { n: Nutrients; className?: string }) {
  const s = macroEnergySplit(n);
  const empty = s.protein + s.carbs + s.fat === 0;
  return (
    <div className={className}>
      <div className="flex h-2 overflow-hidden rounded-full bg-soft" aria-hidden>
        {!empty && (
          <>
            <div className="bg-protein transition-all duration-300" style={{ width: `${s.protein * 100}%` }} />
            <div className="bg-carbs transition-all duration-300" style={{ width: `${s.carbs * 100}%` }} />
            <div className="bg-fat transition-all duration-300" style={{ width: `${s.fat * 100}%` }} />
          </>
        )}
      </div>
      <p className="mt-1.5 text-xs text-muted">
        {empty
          ? "Energy split appears as you add foods"
          : `Energy from protein ${Math.round(s.protein * 100)}% · carbs ${Math.round(s.carbs * 100)}% · fat ${Math.round(s.fat * 100)}%`}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------- Dashboard

/**
 * The nutrition dashboard: calories are the hero number; protein, carbs, fat and fibre are
 * compact cards. Targets are optional — without one, no progress bar is shown and nothing
 * is framed as "too much".
 */
export function NutritionDashboard({
  totals,
  targets,
  title = "Total",
  compact,
  className,
}: {
  totals: Nutrients;
  targets?: Targets;
  title?: string;
  compact?: boolean;
  className?: string;
}) {
  const energy = useEnergy();
  const kcalTarget = targets?.kcal;
  return (
    <div className={className}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted">{title}</p>
          <p className={cx("tabular font-semibold tracking-tight", compact ? "text-3xl" : "text-5xl")} aria-live="polite">
            {formatNumber(energy.value(totals.kcal), 0)}
            <span className={cx("ml-1 font-medium text-muted", compact ? "text-base" : "text-xl")}>{energy.unit}</span>
          </p>
        </div>
        {kcalTarget ? (
          <p className="tabular pb-1 text-right text-xs text-muted">
            {targetCaption(totals.kcal, kcalTarget, (v) => energy.format(v))}
          </p>
        ) : null}
      </div>
      {kcalTarget ? <ProgressBar value={totals.kcal} target={kcalTarget} className="mt-3 bg-brand" /> : null}
      {!compact && <EnergySplitBar n={totals} className="mt-4" />}

      <div className={cx("grid grid-cols-2 gap-2", compact ? "mt-3" : "mt-4 sm:grid-cols-4")}>
        {MACROS.map((m) => {
          const target = targets?.[m.key];
          return (
            <div key={m.key} className={cx("rounded-2xl p-3", m.bg)}>
              <p className={cx("text-xs font-medium", m.fg)}>{m.label}</p>
              <p className="tabular mt-0.5 text-lg font-semibold text-ink">
                {formatNumber(displayGrams(totals[m.key]))}
                <span className="ml-0.5 text-sm font-medium text-muted">g</span>
              </p>
              {target ? (
                <>
                  <ProgressBar value={totals[m.key]} target={target} className={m.bar} track="bg-white/70" />
                  <p className="tabular mt-1 text-[11px] text-muted">of {formatNumber(target, 0)} g</p>
                </>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function targetCaption(value: number, target: number, fmt: (v: number) => string) {
  const diff = target - value;
  if (Math.abs(diff) < 0.5) return `Right on your ${fmt(target)} target`;
  return diff > 0 ? `${fmt(diff)} left of ${fmt(target)}` : `${fmt(-diff)} above your ${fmt(target)} target`;
}

export function ProgressBar({ value, target, className, track = "bg-soft" }: { value: number; target: number; className?: string; track?: string }) {
  const pct = target > 0 ? Math.min(100, (value / target) * 100) : 0;
  return (
    <div
      className={cx("mt-2 h-1.5 overflow-hidden rounded-full", track)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={Math.round(target)}
      aria-valuenow={Math.round(value)}
    >
      <div className={cx("h-full rounded-full transition-all duration-300", className)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export const VERIFICATION_LABEL: Record<Food["verification"], { label: string; tone: string }> = {
  reference: { label: "Reference values", tone: "bg-sky-50 text-sky-800" },
  "typical-label": { label: "Typical label values", tone: "bg-amber-50 text-amber-800" },
  label: { label: "From your label", tone: "bg-emerald-50 text-emerald-800" },
  user: { label: "Your values", tone: "bg-soft text-muted" },
  "community-label": { label: "Community label values", tone: "bg-violet-50 text-violet-800" },
};
