"use client";

import { Minus, Plus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from "react";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

// ---------------------------------------------------------------------------- Buttons

type Variant = "primary" | "secondary" | "ghost" | "danger";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-brand-strong shadow-sm shadow-brand/20",
  secondary: "bg-surface text-ink ring-1 ring-line hover:bg-soft",
  ghost: "text-ink hover:bg-soft",
  danger: "bg-surface text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50",
};
const SIZES = { sm: "h-9 px-3 text-sm gap-1.5", md: "h-11 px-4 text-sm gap-2", lg: "h-12 px-5 text-base gap-2" };

export function Button({
  variant = "primary",
  size = "md",
  className,
  loading,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: keyof typeof SIZES; loading?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || loading}
      className={cx(
        "inline-flex items-center justify-center rounded-full font-medium transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
    >
      {loading && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: keyof typeof SIZES }) {
  return (
    <Link
      {...props}
      className={cx(
        "inline-flex items-center justify-center rounded-full font-medium transition active:scale-[0.98]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
    />
  );
}

export function IconButton({ label, className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={cx(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-soft hover:text-ink active:scale-95",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-40",
        className,
      )}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------- Quantity stepper

/** Step by 1 at or above 1, by ¼ below it. Editable directly. */
export function Stepper({
  value,
  onChange,
  min = 0.25,
  max = 1000,
  label = "Quantity",
  size = "md",
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  label?: string;
  size?: "sm" | "md";
}) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : String(Number(value.toFixed(2)));

  const step = (dir: 1 | -1) => {
    let next: number;
    if (dir === 1) next = value < 1 ? Math.min(1, value + 0.25) : Math.floor(value + 1);
    else next = value <= 1 ? value - 0.25 : Math.ceil(value - 1);
    next = Math.min(max, Math.max(min, Number(next.toFixed(2))));
    onChange(next);
  };

  const h = size === "sm" ? "h-9" : "h-11";
  return (
    <div className={cx("inline-flex items-center rounded-full bg-soft p-1", h)} role="group" aria-label={label}>
      <button
        type="button"
        onClick={() => step(-1)}
        disabled={value <= min}
        aria-label="Decrease"
        className="flex aspect-square h-full items-center justify-center rounded-full bg-surface text-ink shadow-sm transition hover:bg-white active:scale-90 disabled:opacity-40"
      >
        <Minus className="size-4" />
      </button>
      <input
        aria-label={label}
        inputMode="decimal"
        value={shown}
        onFocus={(e) => {
          setText(String(Number(value.toFixed(2))));
          setFocused(true);
          e.currentTarget.select();
        }}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value.replace(",", "."));
          if (Number.isFinite(n) && n > 0) onChange(Math.min(max, n));
        }}
        className="tabular w-11 bg-transparent text-center text-sm font-semibold outline-none"
      />
      <button
        type="button"
        onClick={() => step(1)}
        disabled={value >= max}
        aria-label="Increase"
        className="flex aspect-square h-full items-center justify-center rounded-full bg-surface text-ink shadow-sm transition hover:bg-white active:scale-90 disabled:opacity-40"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------- Modal

/**
 * Accessible modal built on <dialog>: focus trapping, Esc to close and top-layer rendering
 * come from the browser. Bottom sheet on mobile, centred card on larger screens.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
  hideTitle,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  hideTitle?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const width = { sm: "sm:max-w-md", md: "sm:max-w-lg", lg: "sm:max-w-3xl" }[size];

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // backdrop click
      }}
      className={cx(
        "m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-surface p-0 text-ink shadow-2xl",
        "sm:m-auto sm:rounded-3xl",
        width,
      )}
    >
      {open && (
        <div className="flex max-h-[92dvh] flex-col">
          <div className={cx("flex items-center gap-2 px-5 pt-4", hideTitle ? "absolute right-0 top-0 z-10" : "pb-2")}>
            <h2 id={titleId} className={cx("flex-1 text-lg font-semibold tracking-tight", hideTitle && "sr-only")}>
              {title}
            </h2>
            <IconButton label="Close" onClick={onClose} className={hideTitle ? "bg-surface/90 shadow-sm" : undefined}>
              <X className="size-5" />
            </IconButton>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
          {footer && <div className="border-t border-line bg-surface px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Delete",
  onConfirm,
  onClose,
  busy,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
  busy?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <p className="text-sm text-muted">{message}</p>
    </Modal>
  );
}

// ---------------------------------------------------------------------------- Misc

export function EmptyState({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-line bg-surface/60 px-6 py-10 text-center">
      <div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-soft text-2xl">{icon}</div>
      <h3 className="font-semibold">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cx("inline-flex rounded-full bg-soft p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "rounded-full px-3 py-1.5 text-sm font-medium transition",
            value === o.value ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Card({ className, children, ...props }: ComponentProps<"div">) {
  return (
    <div {...props} className={cx("rounded-3xl bg-surface p-5 shadow-[0_1px_2px_rgba(20,24,22,0.04)] ring-1 ring-line/70", className)}>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "h-11 w-full rounded-xl bg-surface px-3 text-sm ring-1 ring-line outline-none transition placeholder:text-faint focus:ring-2 focus:ring-brand";

export function Spinner({ className }: { className?: string }) {
  return <span className={cx("inline-block size-5 animate-spin rounded-full border-2 border-brand border-t-transparent", className)} aria-label="Loading" />;
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
      {children}
    </p>
  );
}
