"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mutate } from "swr";
import { useAppData, useDraft } from "@/components/providers";
import { SignInPrompt } from "@/components/sign-in-prompt";
import { useToast } from "@/components/toast";
import { Button, Card, ErrorText, Field, PageHeader, Segmented, Spinner, inputClass } from "@/components/ui";
import { api } from "@/lib/api";
import type { Preferences, Targets, UserProfile } from "@/lib/types";

export function ProfileView() {
  const { user, ready, prefs, setGuestPrefs } = useAppData();

  if (!ready) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }

  return (
    <>
      <PageHeader title="Profile & settings" subtitle={user ? user.email : "Preferences are stored on this device until you sign in."} />
      <div className="grid gap-5 lg:grid-cols-2">
        {user ? <TargetsCard user={user} /> : <SignInPrompt title="Sign in for targets and history" next="/profile">Optional daily targets, saved meals and your history are tied to an account.</SignInPrompt>}
        <div className="space-y-5">
          <PreferencesCard prefs={prefs} onGuestChange={user ? undefined : setGuestPrefs} />
          {user && <AccountCard user={user} />}
          <AboutDataCard />
        </div>
      </div>
    </>
  );
}

function TargetsCard({ user }: { user: UserProfile }) {
  const { refreshMe } = useAppData();
  const toast = useToast();
  const fields: { key: keyof Targets; label: string; unit: string }[] = [
    { key: "kcal", label: "Calories", unit: "kcal" },
    { key: "protein", label: "Protein", unit: "g" },
    { key: "carbs", label: "Carbohydrates", unit: "g" },
    { key: "fat", label: "Fat", unit: "g" },
    { key: "fibre", label: "Fibre", unit: "g" },
  ];
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.key, user.targets[f.key] !== undefined ? String(user.targets[f.key]) : ""])),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const targets = Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, Number(v.replace(",", "."))]));
      await api.put("/api/profile", { targets });
      await refreshMe();
      toast({ tone: "success", message: "Targets saved" });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card id="targets">
      <h2 className="text-lg font-semibold">Daily targets</h2>
      <p className="mt-1 text-sm text-muted">
        Completely optional. Leave any field empty for no target — the dashboard then simply shows your totals. Nutritional needs differ from person to person; a
        health professional can help you choose numbers that suit you.
      </p>
      <form onSubmit={save} className="mt-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          {fields.map((f) => (
            <Field key={f.key} label={f.label}>
              <div className="relative">
                <input
                  className={`${inputClass} pr-12`}
                  inputMode="decimal"
                  placeholder="No target"
                  value={values[f.key]}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">{f.unit}</span>
              </div>
            </Field>
          ))}
        </div>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setValues(Object.fromEntries(fields.map((f) => [f.key, ""])))}>
            Clear all
          </Button>
          <Button type="submit" loading={busy}>
            Save targets
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PreferencesCard({ prefs, onGuestChange }: { prefs: Preferences; onGuestChange?: (p: Preferences) => void }) {
  const { refreshMe } = useAppData();
  const toast = useToast();

  async function setUnit(energyUnit: Preferences["energyUnit"]) {
    if (onGuestChange) return onGuestChange({ ...prefs, energyUnit });
    try {
      await api.put("/api/profile", { preferences: { energyUnit } });
      await refreshMe();
    } catch (err) {
      toast({ tone: "error", message: (err as Error).message });
    }
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold">Preferences</h2>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Energy unit</p>
          <p className="text-xs text-muted">Kilocalories or kilojoules (1 kcal = 4.184 kJ).</p>
        </div>
        <Segmented label="Energy unit" value={prefs.energyUnit} onChange={setUnit} options={[{ value: "kcal", label: "kcal" }, { value: "kJ", label: "kJ" }]} />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <div>
          <p className="text-sm font-medium">Weights & volumes</p>
          <p className="text-xs text-muted">Portions use familiar sizes with metric weights (g / ml).</p>
        </div>
        <span className="text-sm text-muted">Metric</span>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <div>
          <p className="text-sm font-medium">Language</p>
          <p className="text-xs text-muted">More languages (French, Arabic) are planned.</p>
        </div>
        <span className="text-sm text-muted">English</span>
      </div>
    </Card>
  );
}

function AccountCard({ user }: { user: UserProfile }) {
  const router = useRouter();
  const { refreshMe, refreshFoods } = useAppData();
  const { reset: resetDraft } = useDraft();
  const toast = useToast();
  const [name, setName] = useState(user.displayName ?? "");
  const [busy, setBusy] = useState(false);

  async function saveName(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put("/api/profile", { displayName: name });
      await refreshMe();
      toast({ tone: "success", message: "Name saved" });
    } catch (err) {
      toast({ tone: "error", message: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await api.post("/api/auth/logout");
    // Clear cached private data and the in-progress meal (it may reference private foods).
    await mutate(() => true, undefined, { revalidate: false });
    resetDraft();
    await Promise.all([refreshMe(), refreshFoods()]);
    toast({ tone: "success", message: "Signed out" });
    router.push("/");
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold">Account</h2>
      <form onSubmit={saveName} className="mt-4 flex items-end gap-2">
        <Field label="Display name" className="flex-1">
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </Field>
        <Button type="submit" variant="secondary" loading={busy}>
          Save
        </Button>
      </form>
      <Button variant="ghost" className="mt-4" onClick={logout}>
        <LogOut className="size-4" /> Sign out
      </Button>
    </Card>
  );
}

function AboutDataCard() {
  return (
    <Card>
      <h2 className="text-lg font-semibold">About the nutrition data</h2>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted">
        <li>Library values are generic reference values per 100 g, mostly from USDA FoodData Central. Each food shows its source.</li>
        <li>Brands differ. For packaged foods, check the label or create a custom food with your product&apos;s values.</li>
        <li>Raw, cooked, dry and drained foods are separate entries — pick the state you weigh.</li>
        <li>Totals are kept at full precision; calories are shown as whole numbers and grams to one decimal.</li>
      </ul>
    </Card>
  );
}
