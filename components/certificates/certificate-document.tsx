"use client";

import { SchoolLogo } from "@/components/common/user-avatar";
import { CheckMark, SignedBy } from "@/components/print/signed";
import type { CertificateView } from "@/lib/api/certificates";
import { printInk } from "@/lib/brand";
import { fmtDateLong } from "@/lib/helpers";
import { cn } from "@/lib/utils";

/** A long name is set smaller so it stays on one line. */
const nameSize = (name: string) => ({ fontSize: `${name.length > 40 ? 2 : name.length > 28 ? 2.8 : 3.4}em` });

/**
 * A certificate as printed (spec section 38.4), on one landscape A4 page: the
 * school's own logo and colour (the Vacation Classes logo on theirs), the
 * title, the student's name and the words of the certificate, signed and
 * stamped, with a code and QR code to check it by (section 38.5). Every size
 * follows the page's width, so the screen shows exactly what prints.
 */
export function CertificateDocument({ certificate: c, className }: { certificate: CertificateView; className?: string }) {
  const ink = printInk(c.school.color);
  const contact = [c.school.address, c.school.phone, c.school.email, c.school.website].filter(Boolean).join("  ·  ");
  const award = c.kind === "award";
  return (
    <article className={cn("@container mx-auto w-full max-w-[297mm] min-w-[42rem] bg-white text-slate-900 [print-color-adjust:exact]", className)}>
      <div className="aspect-[297/209] overflow-hidden p-[2.6cqw] text-[1.32cqw] leading-normal">
        <div className="relative h-full border-[0.55em]" style={{ borderColor: ink }}>
          <div className="absolute inset-[0.5em] border" style={{ borderColor: ink }} />
          {/* A solid square set into each corner of the frame. */}
          {["-top-px -left-px", "-top-px -right-px", "-bottom-px -left-px", "-right-px -bottom-px"].map((at) => (
            <span key={at} className={cn("absolute size-[1.9em]", at)} style={{ backgroundColor: ink }} aria-hidden />
          ))}
          <div className="relative flex h-full flex-col items-center px-[6em] pt-[2.2em] pb-[2.8em] text-center">
            <SchoolLogo name={c.school.name} color={c.school.logo_color} src={c.school.logo_url ?? undefined} className="size-[3.7em] text-[2em]" />
            <p className="mt-[0.35em] font-heading text-[1.75em] leading-tight font-bold" data-no-translate>
              {c.school.name}
            </p>
            {contact && (
              <p className="mt-[0.2em] text-[0.85em] text-slate-600" data-no-translate>
                {contact}
              </p>
            )}

            <h2 className="mt-[0.55em] font-heading text-[3.1em] leading-tight font-bold" style={{ color: ink }}>
              {award ? "Certificate of Award" : <span data-no-translate>{c.title}</span>}
            </h2>
            {award && (
              <p className="font-heading text-[1.6em] leading-tight font-semibold" data-no-translate>
                {c.title}
              </p>
            )}
            {c.withdrawn_at && <p className="mt-[0.4em] rounded border border-red-600 bg-red-50 px-[1em] py-[0.2em] text-[0.9em] font-semibold text-red-800">Withdrawn. This certificate no longer stands.</p>}

            <p className="mt-[0.9em] text-[1.1em] text-slate-600">This is to certify that</p>
            <p className="mt-[0.1em] font-heading leading-tight font-semibold" style={nameSize(c.student_name)} data-no-translate>
              {c.student_name}
            </p>
            <span className="mt-[0.5em] h-[0.2em] w-[12em] shrink-0" style={{ backgroundColor: ink }} aria-hidden />
            <p className="mt-[0.7em] max-w-[44em] text-[1.25em] leading-snug" data-no-translate>
              {c.wording}
            </p>
            {/* A Vacation Classes certificate names its batch in the words above. */}
            {c.session && c.kind !== "vacation" && (
              <p className="mt-[0.3em] text-slate-600" data-no-translate>
                {c.session}
              </p>
            )}

            <div className="mt-auto grid w-full grid-cols-[1fr_auto_1fr] items-end gap-[2em]">
              <SignedBy head={c.head} />
              <div className="px-[1em] pb-[0.3em] leading-tight">
                <p className="text-[0.88em] text-slate-600">Given on</p>
                <p className="font-semibold">{fmtDateLong(c.awarded_on)}</p>
              </div>
              <CheckMark code={c.check_code} label="Check this certificate at" className="justify-self-end" />
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

/** Printing certificates: one landscape A4 page each, with the white edge drawn by the certificate itself. */
export function CertificatePrintPage() {
  return <style>{"@media print { @page { size: A4 landscape; margin: 0; } }"}</style>;
}
