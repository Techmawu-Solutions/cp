"use client";

import { useState } from "react";
import { Check, Eye, EyeOff, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/field";
import { STRENGTH_LABEL, passwordChecks } from "@/lib/vacation-rules";
import { cn } from "@/lib/utils";

const BAR = ["bg-muted", "bg-destructive", "bg-amber-500", "bg-emerald-500", "bg-emerald-600"] as const;

/**
 * A new password with its rules shown as the person types (the same rules
 * cpback enforces), a strength meter and a second box to confirm it, which
 * says when the two match and when they don't.
 */
export function NewPasswordFields({
  id,
  password,
  confirm,
  onPassword,
  onConfirm,
  person,
  className,
}: {
  id: string;
  password: string;
  confirm: string;
  onPassword: (value: string) => void;
  onConfirm: (value: string) => void;
  person: { email?: string; firstName?: string; lastName?: string };
  className?: string;
}) {
  const [show, setShow] = useState(false);
  const { checks, strength } = passwordChecks(password, person);
  const mismatch = confirm.length > 0 && confirm !== password;
  const matches = confirm.length > 0 && password.length > 0 && confirm === password;
  return (
    <div className={cn("grid gap-3 sm:grid-cols-2", className)}>
      <Field label="Create a password" htmlFor={`${id}-pw`} required>
        <div className="relative">
          <Input id={`${id}-pw`} type={show ? "text" : "password"} autoComplete="new-password" className="pr-10" value={password} onChange={(e) => onPassword(e.target.value)} aria-describedby={`${id}-rules`} />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground" aria-label={show ? "Hide password" : "Show password"}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Field>
      <Field label="Confirm the password" htmlFor={`${id}-pw2`} required error={mismatch ? "The passwords don't match." : undefined}>
        <Input id={`${id}-pw2`} type={show ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={(e) => onConfirm(e.target.value)} aria-invalid={mismatch} aria-describedby={`${id}-match`} className={cn(matches && "border-emerald-600 focus-visible:border-emerald-600 focus-visible:ring-emerald-600/30")} />
        {/* Said as they type, like the rules: the match as well as a mismatch. */}
        {!mismatch && (
          <p id={`${id}-match`} aria-live="polite" className="min-h-4 text-xs">
            {matches && (
              <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <Check className="size-3.5" /> The passwords match
              </span>
            )}
          </p>
        )}
      </Field>
      <div id={`${id}-rules`} className="space-y-2 sm:col-span-2" aria-live="polite">
        <div className="flex items-center gap-2">
          <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden>
            {[1, 2, 3, 4].map((n) => (
              <span key={n} className={cn("h-1.5 rounded-full", strength >= n ? BAR[strength] : "bg-muted")} />
            ))}
          </div>
          <span className="w-16 text-right text-xs text-muted-foreground">{STRENGTH_LABEL[strength]}</span>
        </div>
        <ul className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
          {checks.map((c) => (
            <li key={c.key} className={cn("flex items-center gap-1.5", c.ok ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>
              {c.ok ? <Check className="size-3.5" /> : <X className="size-3.5" />}
              {c.label}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Why a new password can't be used yet, or null when it can. */
export function newPasswordProblem(password: string, confirm: string, person: { email?: string; firstName?: string; lastName?: string }): string | null {
  const { checks } = passwordChecks(password, person);
  const failed = checks.find((c) => !c.ok);
  if (failed?.key === "length") return "The password needs at least 8 characters.";
  if (failed?.key === "letter" || failed?.key === "number") return "Use at least one letter and one number in the password.";
  if (failed?.key === "personal") return "Don't use your name or email in the password.";
  if (confirm !== password) return "The passwords don't match.";
  return null;
}
