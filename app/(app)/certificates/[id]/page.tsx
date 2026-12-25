"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Printer, RotateCcw, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageLoading } from "@/components/api/load-state";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { CertificateDocument, CertificatePrintPage } from "@/components/certificates/certificate-document";
import { CertificatesOffline } from "@/components/certificates/certificate-list";
import { CERTIFICATE_KINDS, useCertificate } from "@/lib/api/certificates";
import { usesApi } from "@/lib/api/mode";
import { fmtDate } from "@/lib/helpers";
import { loadState } from "@/lib/sources/load";
import { useTenant } from "@/lib/session";
import { errorText } from "@/lib/errors";

const failed = (e: unknown) => toast.error(errorText(e, "That couldn't be saved"));

/** One certificate, to read and print (spec section 38.4); withdrawing it, or giving a withdrawn one again. */
export default function CertificatePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { schoolId } = useTenant();
  const cert = useCertificate(schoolId, usesApi("school") ? id : null);
  const state = loadState(usesApi("school"), cert.query);
  const [withdrawing, setWithdrawing] = useState(false);
  const [reissuing, setReissuing] = useState(false);
  const [reason, setReason] = useState("");
  const c = cert.query.data;

  if (!usesApi("school")) return <CertificatesOffline />;
  if (state.pending || state.error || !c) return <PageLoading state={state} />;

  return (
    <>
      <PageHeader title="Certificate" description={<span data-no-translate>{`${c.student_name} · ${c.title}`}</span>} />
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Button onClick={() => window.print()} disabled={!!c.withdrawn_at}>
          <Printer className="size-4" />
          Print
        </Button>
        {c.can_withdraw && (
          <Button variant="outline" onClick={() => setWithdrawing(true)}>
            <Undo2 className="size-4" />
            Withdraw
          </Button>
        )}
        {c.can_reissue && (
          <Button variant="outline" onClick={() => setReissuing(true)}>
            <RotateCcw className="size-4" />
            Give again
          </Button>
        )}
        <span className="text-sm text-muted-foreground">{`${CERTIFICATE_KINDS[c.kind]} · given ${fmtDate(c.awarded_on)}`}</span>
      </div>
      {c.withdrawn_at && (
        <p className="mb-4 rounded-lg border border-destructive/40 p-3 text-sm print:hidden">
          {`Withdrawn on ${fmtDate(c.withdrawn_at)}: `}
          <span data-no-translate>{c.withdraw_reason ?? ""}</span>
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border">
        <CertificateDocument certificate={c} />
      </div>
      {typeof document !== "undefined" &&
        !c.withdrawn_at &&
        createPortal(
          <div className="print-root">
            <CertificatePrintPage />
            <CertificateDocument certificate={c} className="max-w-none min-w-0" />
          </div>,
          document.body,
        )}
      <Dialog open={withdrawing} onOpenChange={setWithdrawing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw this certificate?</DialogTitle>
            <DialogDescription>The student no longer sees it, and its check code shows as withdrawn. A School Administrator can give it again later, with a new code.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            <Label htmlFor="cert-reason">Reason</Label>
            <Textarea id="cert-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} rows={3} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWithdrawing(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!reason.trim()}
              onClick={() =>
                cert
                  .withdraw(reason.trim())
                  .then(() => {
                    toast.success("Certificate withdrawn");
                    setWithdrawing(false);
                    setReason("");
                  })
                  .catch(failed)
              }
            >
              Withdraw
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={reissuing}
        onOpenChange={setReissuing}
        title="Give this certificate again?"
        description="The student gets it back with the same words and a new check code. The old code stays withdrawn."
        confirmLabel="Give again"
        onConfirm={() =>
          cert
            .reissue()
            .then((newId) => {
              toast.success("Certificate given again");
              router.push(`/certificates/${newId}`);
            })
            .catch(failed)
        }
      />
    </>
  );
}
