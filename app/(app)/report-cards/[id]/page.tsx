"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { Printer, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageLoading } from "@/components/api/load-state";
import { PageHeader } from "@/components/common/page-header";
import { ReportCardDocument, ReportCardPrintPage } from "@/components/report-cards/report-card-document";
import { ReportCardsOffline } from "@/components/report-cards/report-card-workspace";
import { usesApi } from "@/lib/api/mode";
import { useReportCard } from "@/lib/api/report-cards";
import { fmtDate } from "@/lib/helpers";
import { loadState } from "@/lib/sources/load";
import { useTenant } from "@/lib/session";
import { errorText } from "@/lib/errors";

/** One report card, to read and print (spec section 38.3); people who prepare them can withdraw a published one. */
export default function ReportCardPage() {
  const { id } = useParams<{ id: string }>();
  const { schoolId } = useTenant();
  const card = useReportCard(schoolId, usesApi("school") ? id : null);
  const state = loadState(usesApi("school"), card.query);
  const [withdrawing, setWithdrawing] = useState(false);
  const [reason, setReason] = useState("");
  const data = card.query.data;

  if (!usesApi("school")) return <ReportCardsOffline />;
  if (state.pending || state.error || !data) return <PageLoading state={state} />;

  return (
    <>
      <PageHeader title="Report Card" description={<span data-no-translate>{`${data.student_name} · ${data.session.name}`}</span>} />
      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <Button onClick={() => window.print()}>
          <Printer className="size-4" />
          Print
        </Button>
        {data.can_manage && data.status === "published" && (
          <Button variant="outline" onClick={() => setWithdrawing(true)}>
            <Undo2 className="size-4" />
            Withdraw to correct
          </Button>
        )}
      </div>
      {data.withdrawals.length > 0 && (
        <div className="mb-4 rounded-lg border p-3 text-sm print:hidden">
          <p className="font-medium">Withdrawn before</p>
          <ul className="mt-1 space-y-0.5 text-muted-foreground">
            {data.withdrawals.map((w) => (
              <li key={w.check_code}>
                <span className="tabular-nums" data-no-translate>
                  {w.check_code}
                </span>
                {` · ${fmtDate(w.withdrawn_at)} · `}
                <span data-no-translate>{w.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border">
        <ReportCardDocument card={data} />
      </div>
      {typeof document !== "undefined" &&
        createPortal(
          <div className="print-root">
            <ReportCardPrintPage />
            <ReportCardDocument card={data} />
          </div>,
          document.body,
        )}
      <Dialog open={withdrawing} onOpenChange={setWithdrawing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw this report card?</DialogTitle>
            <DialogDescription>It goes back to being prepared so it can be corrected. Its check code will show as withdrawn, and publishing it again gives it a new one.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            <Label htmlFor="withdraw-reason">Reason</Label>
            <Textarea id="withdraw-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} rows={3} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWithdrawing(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!reason.trim()}
              onClick={() =>
                card
                  .withdraw(reason.trim())
                  .then(() => {
                    toast.success("Report card withdrawn");
                    setWithdrawing(false);
                    setReason("");
                  })
                  .catch((e: unknown) => toast.error(errorText(e, "That couldn't be saved")))
              }
            >
              Withdraw
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
