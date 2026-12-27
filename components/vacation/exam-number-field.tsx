import { Field } from "@/components/forms/field";
import { Input } from "@/components/ui/input";
import { COMPLETE_DIGITS, cleanExamNumber, examNumberProblem, fullExamNumber, type ExamNumber } from "@/lib/exam-number";
import { admissionYearProblem, asksAdmissionYear } from "@/lib/students";

/**
 * The junior high exam number on a Vacation Classes form, under the country's
 * own name for it (spec section 49.1.4). A senior high student in Ghana also
 * gives the admission year, and sees the 12-digit number the two make.
 */
export function ExamNumberField({ exam, level, value, onChange, year, onYear }: { exam: ExamNumber; level: string | undefined; value: string; onChange: (value: string) => void; year: string; onYear: (value: string) => void }) {
  const asksYear = asksAdmissionYear(exam, level);
  const number = cleanExamNumber(exam, value, year);
  const full = asksYear && value && !examNumberProblem(exam, number) && (number.length === COMPLETE_DIGITS || !admissionYearProblem(year)) ? fullExamNumber(number, year) : "";
  return (
    <>
      <Field label={exam.name} htmlFor="vac-exam" hint={exam.digits ? "Optional. 10 digits from your BECE results, or 14 in special cases." : "Optional. The number from your exam at the end of junior high."} className={asksYear ? undefined : "sm:col-span-2"}>
        <Input id="vac-exam" numeric={exam.digits ? "integer" : undefined} maxLength={exam.digits ? COMPLETE_DIGITS : 30} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
      </Field>
      {asksYear && (
        <Field label="Admission year" htmlFor="vac-year" hint="The year you were admitted to senior high. Needed with the index number.">
          <Input id="vac-year" numeric="integer" maxLength={4} placeholder="e.g. 2026" autoComplete="off" value={year} onChange={(e) => onYear(e.target.value)} />
        </Field>
      )}
      {full && (
        <p className="text-sm sm:col-span-2">
          <span>Your index number:</span> <span className="tabular-nums font-semibold tracking-wider" data-no-translate>{full}</span>
        </p>
      )}
    </>
  );
}
