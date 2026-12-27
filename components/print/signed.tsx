"use client";

import { QRCodeSVG } from "qrcode.react";
import { cn } from "@/lib/utils";

/** Where a printed document's code can be checked (spec section 38.5). */
export const checkAddress = (code: string) => `${typeof window === "undefined" ? "" : window.location.origin}/check/${code}`;

type Head = { name: string | null; title: string | null; signature_url: string | null; stamp_url: string | null };

/**
 * Who signed a printed document, over a line, with the school's stamp beside
 * the signature (spec section 5.3). Sizes are in em, so it grows with the
 * document's own text size.
 */
export function SignedBy({ head, className }: { head: Head; className?: string }) {
  return (
    <div className={cn("relative w-[18em] max-w-full", className)}>
      {head.stamp_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={head.stamp_url} alt="School stamp" className="absolute -right-[3em] bottom-[1.2em] size-[7em] object-contain opacity-80" />
      )}
      <div className="flex h-[4em] items-end justify-center">
        {head.signature_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={head.signature_url} alt="Signature" className="relative h-full max-w-[13em] object-contain" />
        )}
      </div>
      <div className="relative border-t border-slate-500 pt-[0.35em] text-center leading-tight">
        <p className="font-semibold" data-no-translate>
          {head.name ?? ""}
        </p>
        <p className="text-[0.88em] text-slate-600" data-no-translate>
          {head.title ?? ""}
        </p>
      </div>
    </div>
  );
}

/** The code and QR code to check a printed document by (spec section 38.5). */
export function CheckMark({ code, label, className }: { code: string; label: string; className?: string }) {
  return (
    <div className={cn("flex items-end gap-[0.8em] text-end", className)}>
      <div className="text-[0.82em] leading-snug text-slate-600">
        <p>{label}</p>
        <p className="text-slate-900" data-no-translate>
          {checkAddress(code)
            .replace(/^https?:\/\//, "")
            .replace(/\/[^/]*$/, "")}
        </p>
        <p className="tabular-nums text-[1.1em] font-semibold text-slate-900" data-no-translate>
          {code}
        </p>
      </div>
      <QRCodeSVG value={checkAddress(code)} size={96} className="size-[6em] shrink-0" aria-label="Code to scan to check this document" />
    </div>
  );
}
