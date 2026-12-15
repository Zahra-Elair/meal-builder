"use client";

import { LockKeyhole } from "lucide-react";
import type { ReactNode } from "react";
import { ButtonLink, Card } from "./ui";

export function SignInPrompt({ title, next, children }: { title: string; next: string; children: ReactNode }) {
  return (
    <Card className="mx-auto mt-6 max-w-md py-10 text-center">
      <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
        <LockKeyhole className="size-6" />
      </div>
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted">{children}</p>
      <div className="mt-6 flex justify-center gap-2">
        <ButtonLink href={`/login?next=${encodeURIComponent(next)}`}>Sign in</ButtonLink>
        <ButtonLink href={`/login?mode=register&next=${encodeURIComponent(next)}`} variant="secondary">
          Create account
        </ButtonLink>
      </div>
      <p className="mt-4 text-xs text-muted">No account needed to browse foods or build meals.</p>
    </Card>
  );
}
