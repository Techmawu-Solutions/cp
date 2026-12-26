"use client";

import { SchoolLogo } from "@/components/common/user-avatar";
import { CheckMark, SignedBy } from "@/components/print/signed";
import type { ReportCardView } from "@/lib/api/report-cards";
import { mix, printInk } from "@/lib/brand";
import { fmtDate, fmtDateLong } from "@/lib/helpers";
import { cn } from "@/lib/utils";

/** A score as printed: whole numbers stay whole, others keep one decimal place; nothing is a dash. */
export const fmtScore = (n: number | null | undefined) => (n == null ? "—" : Number.isInteger(n) ? String(n) : n.toFixed(1));

/** What the report is called: by the kind of session it covers (spec section 38.3). */
export const reportTitle = (type: string) => (type === "vacation" ? "Vacation Classes Report" : type === "semester" ? "Semester Report" : "Terminal Report");

function Field({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn("min-w-0", wide && "col-span-2")}>
      <dt className="text-[0.8em] text-slate-600">{label}</dt>
      <dd className="font-semibold break-words">{value || "—"}</dd>
    </div>
  );
}

function Remark({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="border-t border-slate-300 px-[0.9em] py-[0.55em] first:border-t-0">
      <dt className="text-[0.8em] text-slate-600">{label}</dt>
      <dd className="min-h-[1.5em] break-words whitespace-pre-line" data-no-translate>
        {value || "—"}
      </dd>
    </div>
  );
}

/**
 * One report as printed on A4 (spec section 38.3): the school's logo, name and
 * colour, the student, each subject's class score, exam score, total, grade
 * and comment, the class teacher's entries and the head's remark, signed and
 * stamped, with a code and QR code to check it by. A Vacation Classes report
 * carries their logo instead, with the student's own school, the live classes
 * attended and the coordinator's remark.
 */
export function ReportCardDocument({ card, className }: { card: ReportCardView; className?: string }) {
  const e = card.entries;
  const ink = printInk(card.school.color);
  const tint = mix(ink, "#ffffff", 0.92);
  const vacation = card.session.type === "vacation";
  const examShare = 100 - card.class_share;
  const positions = card.subjects.some((s) => s.position != null) || card.position != null;
  const contact = [card.school.address, card.school.phone, card.school.email, card.school.website].filter(Boolean).join("  ·  ");
  const attended = e.days_present != null && e.days_open != null ? (vacation ? `${e.days_present} of ${e.days_open}` : `${e.days_present} of ${e.days_open} days`) : e.days_present != null ? (vacation ? String(e.days_present) : `${e.days_present} days`) : null;
  const place = card.position != null ? (card.class_size ? `${card.position} of ${card.class_size}` : String(card.position)) : null;
  // A holiday batch is short: its report leaves these out when nobody filled them in.
  const manner = !vacation || !!(e.conduct || e.attitude || e.interest);
  const cell = "px-[0.6em] py-[0.42em] first:ps-[0.9em]";

  return (
    <article className={cn("relative mx-auto w-full max-w-[210mm] min-w-[42rem] bg-white p-[10mm] text-[10.5pt] leading-snug text-slate-900 [print-color-adjust:exact] print:min-w-0 print:p-0 print:text-[9.5pt]", className)}>
      {card.status !== "published" && (
        <p className="mb-3 rounded border border-amber-600 bg-amber-50 px-3 py-1.5 text-center text-[0.9em] font-semibold text-amber-900">Draft — not published. Marks and positions may still change.</p>
      )}

      <header className="flex items-center gap-[1.2em]">
        <SchoolLogo name={card.school.name} color={card.school.logo_color} src={card.school.logo_url ?? undefined} className="size-[3.8em] text-[1.6em]" />
        <div className="min-w-0 flex-1">
          <p className="font-heading text-[1.75em] leading-tight font-bold break-words" data-no-translate>
            {card.school.name}
          </p>
          {contact && (
            <p className="mt-[0.2em] text-[0.88em] text-slate-600" data-no-translate>
              {contact}
            </p>
          )}
        </div>
      </header>

      <div className="mt-[0.9em] flex flex-wrap items-baseline justify-between gap-x-6 px-[0.9em] py-[0.45em] text-white" style={{ backgroundColor: ink }}>
        <h2 className="font-heading text-[1.35em] font-bold">{reportTitle(card.session.type)}</h2>
        <p className="font-semibold" data-no-translate>
          {card.session.name}
        </p>
      </div>

      <dl className="grid grid-cols-4 gap-x-[1.4em] gap-y-[0.6em] border-x border-b border-slate-300 px-[0.9em] py-[0.7em]">
        <Field wide label="Student" value={<span data-no-translate>{card.student_name}</span>} />
        <Field label="Student number" value={<span data-no-translate>{card.student.student_number}</span>} />
        <Field label="Class" value={<span data-no-translate>{card.class_level && !card.class_name?.includes(card.class_level) ? `${card.class_name} (${card.class_level})` : card.class_name}</span>} />
        {vacation && <Field wide label="Home school" value={<span data-no-translate>{card.home_school}</span>} />}
        <Field label={vacation ? "Live classes attended" : "Attendance"} value={attended} />
        {place && <Field label="Position in class" value={place} />}
        {!vacation && <Field wide label={card.session.type === "semester" ? "Next semester begins" : "Next term begins"} value={e.next_term_begins ? fmtDateLong(e.next_term_begins) : null} />}
      </dl>

      <table className="mt-[1em] w-full border-collapse border border-slate-300">
        <thead>
          <tr className="border-b-2 text-left align-bottom text-[0.86em]" style={{ backgroundColor: tint, borderColor: ink }}>
            <th className={cn(cell, "first:ps-[1.05em]")}>Subject</th>
            <th className={cn(cell, "text-right")}>{`Class (${card.class_share}%)`}</th>
            <th className={cn(cell, "text-right")}>{`Exam (${examShare}%)`}</th>
            <th className={cn(cell, "text-right")}>Total</th>
            <th className={cell}>Grade</th>
            {positions && <th className={cn(cell, "text-right")}>Position</th>}
            <th className={cn(cell, "w-[32%]")}>Teacher&apos;s comment</th>
          </tr>
        </thead>
        <tbody>
          {card.subjects.length === 0 && (
            <tr>
              <td colSpan={positions ? 7 : 6} className="px-2 py-3 text-center text-slate-600">
                No subjects this session.
              </td>
            </tr>
          )}
          {card.subjects.map((s, i) => (
            <tr key={`${s.course_id ?? s.subject_name}-${i}`} className="break-inside-avoid border-b border-slate-300 align-top">
              <td className={cell}>
                <span className="font-semibold" data-no-translate>
                  {s.subject_name}
                </span>
                {s.teacher_name && (
                  <span className="block text-[0.82em] text-slate-600" data-no-translate>
                    {s.teacher_name}
                  </span>
                )}
              </td>
              <td className={cn(cell, "text-right tabular-nums")}>{fmtScore(s.class_score)}</td>
              <td className={cn(cell, "text-right tabular-nums")}>{fmtScore(s.exam_score)}</td>
              <td className={cn(cell, "text-right font-bold tabular-nums")}>{s.total == null ? "No marks" : fmtScore(s.total)}</td>
              <td className={cell}>
                <span className="font-bold" data-no-translate>
                  {s.grade ?? "—"}
                </span>
                {s.remark && <span className="block text-[0.82em] text-slate-600">{s.remark}</span>}
              </td>
              {positions && <td className={cn(cell, "text-right tabular-nums")}>{s.position ?? "—"}</td>}
              <td className={cn(cell, "text-[0.9em]")} data-no-translate>
                {s.comment ?? ""}
              </td>
            </tr>
          ))}
          <tr className="border-t-2 font-bold" style={{ backgroundColor: tint, borderColor: ink }}>
            <td className={cell} colSpan={3}>
              Overall average
            </td>
            <td className={cn(cell, "text-right tabular-nums")}>{card.average == null ? "No marks" : `${fmtScore(card.average)}%`}</td>
            <td colSpan={positions ? 3 : 2} />
          </tr>
        </tbody>
      </table>

      {manner && (
        <dl className="mt-[1em] grid break-inside-avoid grid-cols-3 gap-x-[1.4em] border border-slate-300 px-[0.9em] py-[0.6em]">
          <Field label="Conduct" value={<span data-no-translate>{e.conduct || "—"}</span>} />
          <Field label="Attitude" value={<span data-no-translate>{e.attitude || "—"}</span>} />
          <Field label="Interest" value={<span data-no-translate>{e.interest || "—"}</span>} />
        </dl>
      )}
      <dl className={cn("break-inside-avoid border border-slate-300", manner ? "border-t-0" : "mt-[1em]")}>
        <Remark label="Class teacher's remark" value={e.class_teacher_remark} />
        <Remark label={vacation ? "Coordinator's remark" : "Head's remark"} value={e.head_remark} />
      </dl>

      <div className="mt-[2.8em] flex break-inside-avoid items-end justify-between gap-6">
        <SignedBy head={card.head} />
        {card.published_at && (
          <div className="pb-[0.3em] text-center leading-tight">
            <p className="text-[0.88em] text-slate-600">Published</p>
            <p className="font-semibold">{fmtDate(card.published_at)}</p>
          </div>
        )}
        {card.check_code && <CheckMark code={card.check_code} label="Check this report at" />}
      </div>
    </article>
  );
}

/** Printing reports: portrait A4, one student to a page. */
export function ReportCardPrintPage() {
  return <style>{"@media print { @page { size: A4 portrait; margin: 11mm; } }"}</style>;
}
