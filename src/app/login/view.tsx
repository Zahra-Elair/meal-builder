"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mutate } from "swr";
import { useAppData } from "@/components/providers";
import { useToast } from "@/components/toast";
import { Button, Card, ErrorText, Field, Segmented, inputClass } from "@/components/ui";
import { api } from "@/lib/api";

/** Only allow same-site relative redirects. */
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export function LoginView() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { refreshMe, refreshFoods, user } = useAppData();
  const [mode, setMode] = useState<"login" | "register">(params.get("mode") === "register" ? "register" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const next = safeNext(params.get("next"));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "register") await api.post("/api/auth/register", { email, password, displayName });
      else await api.post("/api/auth/login", { email, password });
      await Promise.all([refreshMe(), refreshFoods(), mutate(() => true)]);
      toast({ tone: "success", message: mode === "register" ? "Welcome! Your account is ready." : "Signed in" });
      router.replace(next);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        <p className="mt-1 text-sm text-muted">Save meals, log your days, add custom foods and favourites.</p>
      </div>
      <Card>
        {user && <p className="mb-4 rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand-strong">You&apos;re signed in as {user.email}.</p>}
        <Segmented
          label="Sign in or register"
          className="mb-5 w-full [&>button]:flex-1"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setError(null);
          }}
          options={[{ value: "login", label: "Sign in" }, { value: "register", label: "Create account" }]}
        />
        <form onSubmit={submit} className="space-y-4">
          {mode === "register" && (
            <Field label="Name (optional)">
              <input className={inputClass} value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name" maxLength={60} />
            </Field>
          )}
          <Field label="Email">
            <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </Field>
          <Field label="Password" hint={mode === "register" ? "At least 8 characters." : undefined}>
            <input
              className={inputClass}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              minLength={mode === "register" ? 8 : undefined}
              required
            />
          </Field>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            {mode === "login" ? "Sign in" : "Create account"}
          </Button>
        </form>
      </Card>
      <p className="mt-4 text-center text-xs text-muted">The meal you&apos;re building is kept when you sign in.</p>
    </div>
  );
}
