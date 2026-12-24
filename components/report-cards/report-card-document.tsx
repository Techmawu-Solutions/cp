"use client";

import { QRCodeSVG } from "qrcode.react";
import { Letterhead } from "@/components/print/letterhead";
import { fmtDate, fmtDateLong } from "@/lib/helpers";
import type { ReportCardView } from "@/lib/api/report-cards";
import { cn } from "@/lib/utils";

/** A score as printed: whole numbers stay whole, others keep one decimal place; nothing is a dash. */
export const fmtScore = (n: number | null | undefined) => (n == null ? "—" : Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Where a printed card's code can be checked (spec section 38.5). */
export const checkAddress = (code: string) => `${typeof window === "undefined" ? "" : window.location.origin}/check/${code}`;

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{label}</dt>
      <dd className="text-sm break-words text-slate-900">{value || "—"}</dd>
    </div>
  );
}

/**
 * One terminal report as printed (spec section 38.3): the school's
 * letterhead, the student, each subject's class score, exam score, total,
 * grade and comment, the class teacher's entries and the head's remark,
 * signed and stamped, with a code and QR code to check it by.
 */
export function ReportCardDocument({ card, className }: { card: ReportCardView; className?: string }) {
  const e = card.entries;
  const examShare = 100 - card.class_share;
  const positions = card.subjects.some((s) => s.position != null) || card.position != null;
  const letterhead = { name: card.school.name, logoColor: card.school.logo_color, logoUrl: card.school.logo_url ?? undefined, address: card.school.address ?? "", phone: card.school.phone ?? "", email: card.school.email ?? "", website: card.school.website ?? undefined };
  const attendance = e.days_present != null && e.days_open != null ? `${e.days_present} of ${e.days_open} days` : e.days_present != null ? `${e.days_present} days` : null;
  const place = card.position != null ? (card.class_size ? `${card.position} of ${card.class_size}` : String(card.position)) : null;

  return (
    <article className={cn("relative mx-auto w-full max-w-[210mm] bg-white p-6 text-slate-900 print:p-0", className)}>
      {card.status !== "published" && (
        <p className="mb-3 rounded border border-amber-500/50 bg-amber-50 px-3 py-1.5 text-center text-xs font-semibold text-amber-900">Draft — not published. Marks and positions may still change.</p>
      )}
      <Letterhead school={letterhead} title="Terminal Report" />

      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4 print:grid-cols-4">
        <Field label="Student" value={<span data-no-translate>{card.student_name}</span>} />
        <Field label="Student number" value={<span data-no-translate>{card.student.student_number}</span>} />
        <Field label="Class" value={<span data-no-translate>{card.class_name}</span>} />
        <Field label="Session" value={<span data-no-translate>{card.session.name}</span>} />
        <Field label="Average" value={card.average == null ? "No marks" : `${fmtScore(card.average)}%`} />
        {place && <Field label="Position in class" value={place} />}
        <Field label="Attendance" value={attendance} />
        <Field label={card.session.type === "semester" ? "Next semester begins" : "Next term begins"} value={e.next_term_begins ? fmtDateLong(e.next_term_begins) : null} />
      </dl>

      <table className="mt-4 w-full border-collapse text-sm">
        <thead>
          <tr className="border-y border-slate-300 bg-slate-50 text-left text-[11px] tracking-wide text-slate-600 uppercase">
            <th className="px-2 py-1.5">Subject</th>
            <th className="px-2 py-1.5 text-right">{`Class (${card.class_share}%)`}</th>
            <th className="px-2 py-1.5 text-right">{`Exam (${examShare}%)`}</th>
            <th className="px-2 py-1.5 text-right">Total</th>
            <th className="px-2 py-1.5">Grade</th>
            {positions && <th className="px-2 py-1.5 text-right">Position</th>}
            <th className="px-2 py-1.5">Teacher&apos;s comment</th>
          </tr>
        </thead>
        <tbody>
          {card.subjects.length === 0 && (
            <tr>
              <td colSpan={positions ? 7 : 6} className="px-2 py-3 text-center text-slate-500">
                No subjects this session.
              </td>
            </tr>
          )}
          {card.subjects.map((s, i) => (
            <tr key={`${s.course_id ?? s.subject_name}-${i}`} className="border-b border-slate-200 align-top">
              <td className="px-2 py-1.5">
                <span className="font-medium" data-no-translate>
                  {s.subject_name}
                </span>
                {s.teacher_name && (
                  <span className="block text-xs text-slate-500" data-no-translate>
                    {s.teacher_name}
                  </span>
                )}
              </td>
              <td className="px-2 py-1.5 text-right tabular-nums">{fmtScore(s.class_score)}</td>
              <td className="px-2 py-1.5 text-right tabular-nums">{fmtScore(s.exam_score)}</td>
              <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{s.total == null ? "No marks" : fmtScore(s.total)}</td>
              <td className="px-2 py-1.5">
                <span className="font-semibold" data-no-translate>
                  {s.grade ?? "—"}
                </span>
                {s.remark && <span className="block text-xs text-slate-500">{s.remark}</span>}
              </td>
              {positions && <td className="px-2 py-1.5 text-right tabular-nums">{s.position ?? "—"}</td>}
              <td className="px-2 py-1.5 text-xs" data-no-translate>
                {s.comment ?? ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="mt-4 grid grid-cols-3 gap-x-6 gap-y-2">
        <Field label="Conduct" value={<span data-no-translate>{e.conduct}</span>} />
        <Field label="Attitude" value={<span data-no-translate>{e.attitude}</span>} />
        <Field label="Interest" value={<span data-no-translate>{e.interest}</span>} />
      </dl>
      <dl className="mt-3 space-y-2">
        <Field label="Class teacher's remark" value={<span data-no-translate>{e.class_teacher_remark}</span>} />
        <Field label="Head's remark" value={<span data-no-translate>{e.head_remark}</span>} />
      </dl>

      <div className="mt-6 flex items-end justify-between gap-6 break-inside-avoid">
        <div className="relative min-h-24 min-w-56">
          {card.head.stamp_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.head.stamp_url} alt="School stamp" className="absolute -top-2 left-24 h-24 w-24 object-contain opacity-80" />
          )}
          {card.head.signature_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.head.signature_url} alt="Signature" className="relative h-14 max-w-48 object-contain" />
          ) : (
            <div className="h-14" />
          )}
          <div className="relative w-56 border-t border-slate-400 pt-1 text-xs">
            <p className="font-semibold" data-no-translate>
              {card.head.name ?? ""}
            </p>
            <p className="text-slate-600" data-no-translate>
              {card.head.title ?? ""}
            </p>
          </div>
        </div>
        {card.check_code && (
          <div className="flex items-end gap-3 text-right">
            <div className="text-xs text-slate-600">
              <p>Check this report at</p>
              <p className="font-mono text-[11px] text-slate-900" data-no-translate>
                {checkAddress(card.check_code).replace(/^https?:\/\//, "")}
              </p>
              {card.published_at && <p className="mt-1">Published {fmtDate(card.published_at)}</p>}
            </div>
            <QRCodeSVG value={checkAddress(card.check_code)} size={80} aria-label="Code to scan to check this report" />
          </div>
        )}
      </div>
    </article>
  );
}
