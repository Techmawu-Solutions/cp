"use client";

import { QRCodeSVG } from "qrcode.react";
import { SchoolLogo } from "@/components/common/user-avatar";
import { checkAddress } from "@/components/report-cards/report-card-document";
import type { CertificateView } from "@/lib/api/certificates";
import { fmtDateLong } from "@/lib/helpers";
import { cn } from "@/lib/utils";

/**
 * A certificate as printed (spec section 38.4): the school's logo and name,
 * the title, the student's name and the words of the certificate, signed and
 * stamped, with a code and QR code to check it by (section 38.5). It prints
 * on a landscape page.
 */
export function CertificateDocument({ certificate: c, className }: { certificate: CertificateView; className?: string }) {
  const contact = [c.school.address, c.school.phone, c.school.email, c.school.website].filter(Boolean).join(" · ");
  return (
    <article className={cn("relative mx-auto flex aspect-[297/210] w-full max-w-[297mm] flex-col bg-white p-[3%] text-slate-900", className)}>
      <div className="flex flex-1 flex-col items-center border-[6px] border-double px-[6%] py-[3%] text-center" style={{ borderColor: c.school.logo_color }}>
        {c.withdrawn_at && <p className="mb-2 rounded border border-red-500/50 bg-red-50 px-3 py-1 text-xs font-semibold text-red-800">Withdrawn. This certificate no longer stands.</p>}
        <SchoolLogo name={c.school.name} color={c.school.logo_color} src={c.school.logo_url ?? undefined} size="lg" className="size-16" />
        <p className="mt-2 font-serif text-xl font-bold" data-no-translate>
          {c.school.name}
        </p>
        {contact && (
          <p className="text-[11px] text-slate-600" data-no-translate>
            {contact}
          </p>
        )}
        <h2 className="mt-[3%] font-serif text-3xl font-bold tracking-wide sm:text-4xl" data-no-translate>
          {c.title}
        </h2>
        <p className="mt-[2%] text-sm text-slate-600 italic">This is to certify that</p>
        <p className="mt-1 border-b border-slate-400 px-6 pb-1 font-serif text-2xl font-semibold sm:text-3xl" data-no-translate>
          {c.student_name}
        </p>
        <p className="mt-[2%] max-w-[80%] text-base" data-no-translate>
          {c.wording}
        </p>
        {c.session && (
          <p className="mt-1 text-xs text-slate-500" data-no-translate>
            {c.session}
          </p>
        )}
        <p className="mt-1 text-sm">{`Given on ${fmtDateLong(c.awarded_on)}`}</p>

        <div className="mt-auto flex w-full items-end justify-between gap-6 pt-4 text-left">
          <div className="relative min-h-20 min-w-52">
            {c.head.stamp_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.head.stamp_url} alt="School stamp" className="absolute -top-4 left-24 h-24 w-24 object-contain opacity-80" />
            )}
            {c.head.signature_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.head.signature_url} alt="Signature" className="relative h-12 max-w-44 object-contain" />
            ) : (
              <div className="h-12" />
            )}
            <div className="relative w-52 border-t border-slate-400 pt-1 text-xs">
              <p className="font-semibold" data-no-translate>
                {c.head.name ?? ""}
              </p>
              <p className="text-slate-600" data-no-translate>
                {c.head.title ?? ""}
              </p>
            </div>
          </div>
          <div className="flex items-end gap-3 text-right">
            <div className="text-[11px] text-slate-600">
              <p>Check this certificate at</p>
              <p className="font-mono text-slate-900" data-no-translate>
                {checkAddress(c.check_code).replace(/^https?:\/\//, "")}
              </p>
            </div>
            <QRCodeSVG value={checkAddress(c.check_code)} size={72} aria-label="Code to scan to check this certificate" />
          </div>
        </div>
      </div>
    </article>
  );
}

/** Printing certificates: one landscape A4 page each. */
export function CertificatePrintPage() {
  return <style>{"@media print { @page { size: A4 landscape; margin: 8mm; } }"}</style>;
}
