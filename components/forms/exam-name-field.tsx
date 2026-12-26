import type { ComponentProps } from "react";
import { z } from "zod";
import { Field } from "@/components/forms/field";
import { Input } from "@/components/ui/input";
import { EXAM_NAME_MAX, examNameProblem, examNumberOf } from "@/lib/exam-number";

export const examNameSchema = z.string().superRefine((v, ctx) => {
  const message = examNameProblem(v);
  if (message) ctx.addIssue({ code: "custom", message });
});

/** What the school calls the junior high exam number (spec section 22.1); its forms, lists and exports then use that name. */
export function ExamNameField({ countryId, error, className, id, ...input }: { countryId: string | undefined; error?: string; className?: string; id: string } & Omit<ComponentProps<typeof Input>, "id">) {
  return (
    <Field label="Name of the junior high exam number" htmlFor={id} error={error} className={className} hint="Optional. What you call the number a student gets from the national exam at the end of junior high. Student forms will use this name.">
      <Input id={id} maxLength={EXAM_NAME_MAX} placeholder={examNumberOf(countryId).name} aria-invalid={!!error} {...input} />
    </Field>
  );
}
