import type { ComponentProps } from "react";
import { z } from "zod";
import { Field } from "@/components/forms/field";
import { Input } from "@/components/ui/input";
import { SMS_NAME_MAX, smsNameProblem } from "@/lib/school-meta";
import { cn } from "@/lib/utils";

export const smsNameSchema = z.string().superRefine((v, ctx) => {
  const message = smsNameProblem(v);
  if (message) ctx.addIssue({ code: "custom", message });
});

/** The name phones show on the school's texts (spec section 5): apart from its short name, and set by the platform administrator. */
export function SmsNameField({ error, id, lockedHint, className, ...input }: { error?: string; id: string; /** Set where it can only be read. */ lockedHint?: string } & Omit<ComponentProps<typeof Input>, "id">) {
  return (
    <Field label="SMS name" htmlFor={id} error={error} hint={lockedHint ?? `Optional. The sender's name on the school's text messages, exactly as you type it. Up to ${SMS_NAME_MAX} letters, numbers or spaces. Register it with the SMS partner first, or texts may not be delivered.`}>
      <Input id={id} maxLength={SMS_NAME_MAX} readOnly={!!lockedHint} className={cn(lockedHint && "bg-muted/60 text-muted-foreground", className)} aria-invalid={!!error} {...input} />
    </Field>
  );
}
