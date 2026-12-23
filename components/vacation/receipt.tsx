"use client";

import { Download, Loader2, Printer } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePrintOnly } from "@/components/print/print-only";
import { cn } from "@/lib/utils";
import { downloadReceipt, RECEIPT_STATUS, RECEIPT_TONE, type ReceiptData } from "@/lib/vacation-receipt";

/**
 * A Vacation Classes receipt as a document (spec section 49.1.4): the
 * platform, the receipt number and its status, who paid and how, what for,
 * and the total. White paper in both themes, flat colours, the same as the
 * downloaded PDF.
 */
export function ReceiptDocument({ data, className }: { data: ReceiptData; className?: string }) {
  const tone = RECEIPT_TONE[data.status];
  return (
    <article className={cn("mx-auto w-full max-w-[210mm] bg-white p-6 text-slate-900 sm:p-8 print:max-w-none print:p-[8mm]", className)}>
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-4 border-katon-navy pb-4">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- printed and drawn into the PDF as is */}
          <img src="/brand/classroom-mark.png" alt="" className="size-12 shrink-0" />
          <div>
            <p className="text-lg leading-tight font-bold text-katon-navy" data-no-translate>
              {data.platform.name}
            </p>
            {data.issuer ? (
              <p className="text-sm text-slate-500" data-no-translate>
                {data.issuer}
              </p>
            ) : (
              <p className="text-sm text-slate-500">Vacation Classes</p>
            )}
          </div>
        </div>
        <div className="text-right">
          <p className="font-serif text-2xl font-bold tracking-wide text-katon-navy uppercase">Receipt</p>
          <p className="text-sm font-semibold">
            No. <span data-no-translate>{data.number}</span>
          </p>
        </div>
      </header>

      <p className="mt-5 inline-block border-l-4 px-3 py-1.5 text-xs font-bold tracking-wide uppercase" style={{ color: tone.fg, background: tone.bg, borderColor: tone.fg }}>
        {RECEIPT_STATUS[data.status]}
      </p>

      <div className="mt-5 grid gap-6 sm:grid-cols-2 print:grid-cols-2">
        <section>
          <h3 className="font-sans text-[11px] font-bold tracking-wide text-slate-500 uppercase">Billed to</h3>
          <p className="mt-1 text-base font-semibold break-words" data-no-translate>
            {data.billedTo.name}
          </p>
          {data.billedTo.lines.map((l, i) => (
            <p key={i} className="text-sm break-words text-slate-500">
              {l.label && <>{l.label} </>}
              <span data-no-translate>{l.value}</span>
            </p>
          ))}
        </section>
        <section>
          <h3 className="font-sans text-[11px] font-bold tracking-wide text-slate-500 uppercase">Payment</h3>
          <dl className="mt-1 space-y-1 text-sm">
            {data.payment.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-slate-500">{k}</dt>
                <dd className="text-right font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <table className="mt-6 w-full text-sm">
        <thead>
          <tr className="bg-slate-50 text-[11px] tracking-wide text-slate-500 uppercase">
            <th className="px-3 py-2 text-left font-bold">Description</th>
            <th className="px-3 py-2 text-right font-bold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {data.items.map((item, i) => (
            <tr key={i} className="border-b border-slate-200 align-top break-inside-avoid">
              <td className="px-3 py-3">
                <p className="font-semibold break-words" data-no-translate={item.name ? true : undefined}>
                  {item.title}
                </p>
                {item.detail && <p className="mt-0.5 break-words text-slate-500">{item.detail}</p>}
              </td>
              <td className="px-3 py-3 text-right font-semibold whitespace-nowrap tabular-nums">{item.amount}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="mt-4 ml-auto w-full max-w-xs space-y-1 text-sm">
        <div className="flex items-baseline justify-between gap-3 px-3">
          <dt className="font-bold">Total</dt>
          <dd className="text-xl font-bold text-katon-navy tabular-nums">{data.total}</dd>
        </div>
        {data.refunds.map((r, i) => (
          <div key={i} className="flex justify-between gap-3 px-3">
            <dt className="text-slate-500">{r.label}</dt>
            <dd className="font-semibold tabular-nums">{r.amount}</dd>
          </div>
        ))}
      </dl>

      {data.notes.map((n, i) => (
        <p key={i} className="mt-4 border-l-4 border-katon-navy bg-slate-50 px-3 py-2 text-sm break-words">
          {n}
        </p>
      ))}

      <footer className="mt-8 border-t border-slate-200 pt-3 text-xs text-slate-500">
        <p className="font-semibold text-slate-900">Thank you. Keep this receipt for your records.</p>
        {data.platform.supportEmail && (
          <p>
            Questions about this payment? <span data-no-translate>{data.platform.supportEmail}</span>
          </p>
        )}
      </footer>
    </article>
  );
}

/** Print the receipt on its own, or save it as a PDF. */
export function ReceiptActions({ data, className }: { data: ReceiptData; className?: string }) {
  const [portal, print] = usePrintOnly();
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      await downloadReceipt(data, `receipt-${data.number === "—" ? "vacation-classes" : data.number}.pdf`);
    } catch {
      toast.error("The receipt couldn't be saved. Print it and choose Save as PDF instead.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      <Button variant="outline" onClick={() => print(<ReceiptDocument data={data} />)}>
        <Printer /> Print receipt
      </Button>
      <Button variant="outline" disabled={busy} onClick={() => void download()}>
        {busy ? <Loader2 className="animate-spin" /> : <Download />} Download PDF
      </Button>
      {portal}
    </div>
  );
}
