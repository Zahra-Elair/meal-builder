"use client";

import { BookOpen, CalendarDays, ChefHat, ChevronRight, Home, Plus, Salad, UserRound, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { displayGrams, formatNumber } from "@/lib/nutrition";
import { useEnergy } from "./nutrition";
import { useAppData, useDraft } from "./providers";
import { cx } from "./ui";

const NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/foods", label: "Food Library", short: "Foods", icon: Salad },
  { href: "/recipes", label: "Recipes", short: "Recipes", icon: ChefHat, desktopOnly: true },
  { href: "/build", label: "Build Meal", short: "Build", icon: Plus, primary: true },
  { href: "/day", label: "Daily Dashboard", short: "Day", icon: CalendarDays },
  { href: "/meals", label: "My Meals", short: "Meals", icon: BookOpen },
  { href: "/profile", label: "Profile & Settings", short: "Profile", icon: UserRound },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user } = useAppData();

  return (
    <div className="min-h-dvh lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface/60 px-4 py-6 lg:flex">
        <Link href="/" className="mb-8 flex items-center gap-2.5 px-2">
          <Logo />
          <span className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight">Food Building Blocks</span>
            <span className="block text-xs text-muted">Meal builder</span>
          </span>
        </Link>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            if (item.primary) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "my-2 flex items-center gap-3 rounded-2xl px-3 py-3 text-sm font-semibold transition",
                    active ? "bg-brand-strong text-white" : "bg-brand text-white shadow-sm shadow-brand/30 hover:bg-brand-strong",
                  )}
                >
                  <Icon className="size-5" /> {item.label}
                </Link>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition",
                  active ? "bg-soft font-semibold text-ink" : "text-muted hover:bg-soft/70 hover:text-ink",
                )}
              >
                <Icon className="size-5" /> {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto px-2 text-xs text-muted">
          {user ? (
            <span className="block truncate">Signed in as {user.displayName || user.email}</span>
          ) : (
            <Link href="/login" className="font-medium text-brand hover:underline">
              Sign in to save meals →
            </Link>
          )}
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line/60 bg-canvas/90 px-4 backdrop-blur lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <Logo small />
            <span className="text-[15px] font-semibold tracking-tight">Food Building Blocks</span>
          </Link>
          <Link
            href="/profile"
            aria-label="Profile and settings"
            className={cx("flex size-9 items-center justify-center rounded-full", pathname.startsWith("/profile") ? "bg-ink text-white" : "bg-surface ring-1 ring-line")}
          >
            <UserRound className="size-4" />
          </Link>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-40 sm:px-6 lg:px-10 lg:pt-10 lg:pb-28">{children}</main>
      </div>

      <MealSummaryBar />

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          {NAV.filter((n) => n.href !== "/profile" && !("desktopOnly" in n)).map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cx("flex flex-col items-center gap-0.5 py-2 text-[11px]", active ? "font-semibold text-ink" : "text-muted")}
              >
                {item.primary ? (
                  <span className={cx("-mt-5 flex size-12 items-center justify-center rounded-full text-white shadow-lg shadow-brand/30 ring-4 ring-surface", active ? "bg-brand-strong" : "bg-brand")}>
                    <Icon className="size-6" />
                  </span>
                ) : (
                  <Icon className={cx("size-5", active && "text-brand")} />
                )}
                {item.short ?? item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

/** Persistent mini-summary of the meal being built, visible while browsing other screens. */
function MealSummaryBar() {
  const pathname = usePathname();
  const { draft, totals, hydrated } = useDraft();
  const energy = useEnergy();
  if (!hydrated || draft.items.length === 0 || pathname.startsWith("/build") || pathname.startsWith("/login")) return null;
  const count = draft.items.length;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 flex justify-center px-3 lg:bottom-6 lg:left-64 lg:justify-end lg:px-8">
      <Link
        href="/build"
        className="animate-fade-up pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-ink py-2.5 pr-3 pl-4 text-white shadow-2xl shadow-ink/30 transition hover:bg-black lg:w-auto lg:min-w-96"
        aria-label={`Current meal: ${count} items, ${energy.format(totals.kcal)}. Open meal builder`}
      >
        <UtensilsCrossed className="size-5 shrink-0 text-emerald-300" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-white/60">
            {draft.editing ? "Editing · " : ""}
            {draft.name} · {count} {count === 1 ? "item" : "items"}
          </p>
          <p className="tabular text-sm font-semibold">
            {energy.format(totals.kcal)}
            <span className="ml-2 font-normal text-white/70">
              P {formatNumber(displayGrams(totals.protein))} · C {formatNumber(displayGrams(totals.carbs))} · F {formatNumber(displayGrams(totals.fat))} · Fib{" "}
              {formatNumber(displayGrams(totals.fibre))} g
            </span>
          </p>
        </div>
        <span className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium">
          View <ChevronRight className="size-3.5" />
        </span>
      </Link>
    </div>
  );
}

function Logo({ small }: { small?: boolean }) {
  // Three stacked "blocks" — foods combined into a meal.
  return (
    <svg viewBox="0 0 32 32" className={small ? "size-7" : "size-9"} aria-hidden>
      <rect x="2" y="17" width="13" height="13" rx="4" fill="#1f6f54" opacity="0.45" />
      <rect x="17" y="17" width="13" height="13" rx="4" fill="#1f6f54" opacity="0.7" />
      <rect x="9.5" y="2" width="13" height="13" rx="4" fill="#1f6f54" />
    </svg>
  );
}
