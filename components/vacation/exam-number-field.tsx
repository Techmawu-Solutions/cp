import { Field } from "@/components/forms/field";
import { Input } from "@/components/ui/input";
import type { ExamNumber } from "@/lib/exam-number";

/** The junior high exam number on a Vacation Classes form, under the country's own name for it (spec section 49.1.4). */
export function ExamNumberField({ exam, value, onChange, className }: { exam: ExamNumber; value: string; onChange: (value: string) => void; className?: string }) {
  return (
    <Field label={exam.name} htmlFor="vac-exam" hint={exam.digits ? "Optional. 10 digits, from your BECE results." : "Optional. The number from your exam at the end of junior high."} className={className}>
      <Input id="vac-exam" numeric={exam.digits ? "integer" : undefined} maxLength={exam.digits ?? 30} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}
