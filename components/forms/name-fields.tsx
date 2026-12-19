"use client";

import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/field";
import { cn } from "@/lib/utils";

export type NamePart = "first" | "middle" | "last";

/** The form fields each part is kept in. */
export const NAME_KEYS = { first: "firstName", middle: "middleName", last: "lastName" } as const;

/**
 * First, middle and last name, the way every form asks for a person's name
 * (lib/names.ts). The full name is only ever shown, never typed.
 */
export function NameFields({
  id,
  bind,
  errors,
  className,
}: {
  /** Prefix for the inputs' ids, unique on the page. */
  id: string;
  /** Each input's props: form.register(...) for a react-hook-form, or a value and onChange. */
  bind: (part: NamePart) => React.ComponentProps<"input">;
  errors?: { first?: string; middle?: string; last?: string };
  className?: string;
}) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-3", className)}>
      <Field label="First name" htmlFor={`${id}-first`} error={errors?.first} required>
        <Input id={`${id}-first`} autoComplete="given-name" {...bind("first")} />
      </Field>
      <Field label="Middle name" htmlFor={`${id}-middle`} error={errors?.middle} hint="Optional">
        <Input id={`${id}-middle`} autoComplete="additional-name" {...bind("middle")} />
      </Field>
      <Field label="Last name" htmlFor={`${id}-last`} error={errors?.last} required>
        <Input id={`${id}-last`} autoComplete="family-name" {...bind("last")} />
      </Field>
    </div>
  );
}
