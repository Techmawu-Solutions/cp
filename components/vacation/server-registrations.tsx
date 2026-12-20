"use client";

import { useMemo, useState } from "react";
import { Banknote, KeyRound, Receipt, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { DataTable } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { PageLoading } from "@/components/api/load-state";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { ApiError } from "@/lib/api/client";
import { useServerVacationRegistrations } from "@/lib/api/vacation-registrations";
import type { VacationRegistrationRow } from "@/lib/api/vacation-public";
import { useScope } from "@/lib/session";
import { PAYMENT_LABEL, fmtMoney } from "@/lib/vacation";
import { loadState } from "@/lib/sources/load";
import { fmtDateTime } from "@/lib/helpers";
import type { PaymentMethod } from "@/lib/types";

const STATUS = { paid: ["active", "Paid"], awaiting_payment: ["pending", "Awaiting payment"], cancelled: ["cancelled", "Cancelled"], refunded: ["archived", "Refunded"] } as const;

/** Coordinator registrations and payments on the server (spec section 49.1.6). */
export function ServerRegistrations() {
  const { schoolId, sessionId, session } = useScope();
  const editable = useSessionEditable();
  const { query, cancel, cash, refund, joinCode } = useServerVacationRegistrations(schoolId, sessionId);
  const state = loadState(true, query);
  const rows = useMemo(() => query.data ?? [], [query.data]);
  const [receipt, setReceipt] = useState<VacationRegistrationRow | null>(null);
  const [cashRow, setCashRow] = useState<VacationRegistrationRow | null>(null);
  const [cancelRow, setCancelRow] = useState<VacationRegistrationRow | null>(null);
  const [codeShown, setCodeShown] = useState<string | null>(null);
  const currency = rows[0]?.currency ?? "GHS";
  const money = (minor: number) => fmtMoney(minor / 100, currency);
  const paid = useMemo(() => rows.filter((r) => r.status === "paid"), [rows]);

  if (state.pending || state.error) return <PageLoading state={state} />;

  return (
    <>
      <SessionBanner />
      <PageHeader title="Registrations & Payments" description={`${paid.length} paid · ${money(paid.reduce((a, r) => a + r.amount_minor, 0))} received for ${session.label}.`} breadcrumbs={[{ label: "Vacation Classes", href: "/school/vacation" }, { label: "Registrations" }]} />
      <DataTable
        rows={rows}
        search={(r) => `${r.name} ${r.home_school_name ?? ""} ${r.payment?.reference ?? ""} ${r.username ?? ""}`}
        searchPlaceholder="Search student, school or receipt no.…"
        initialSort={{ key: "date", dir: "desc" }}
        filters={[
          { key: "status", label: "Statuses", options: Object.entries(STATUS).map(([k, v]) => ({ value: k, label: v[1] })), predicate: (r, v) => r.status === v },
          { key: "source", label: "Students", options: [{ value: "new", label: "New to the platform" }, { value: "existing", label: "Existing accounts" }], predicate: (r, v) => r.source === v },
        ]}
        toolbar={<ExportButton filename="vacation-registrations" header={["Student", "Username", "Email", "Class", "Selection", `Amount (${currency})`, "Status", "Method", "Reference", "Home school", "Registered"]} rows={() => rows.map((r) => [r.name, r.username, r.email, r.class_name, r.bundle_name ?? r.subject_names.join(", "), r.amount_minor / 100, STATUS[r.status as keyof typeof STATUS]?.[1] ?? r.status, r.payment ? PAYMENT_LABEL[r.payment.method as PaymentMethod] : "", r.payment?.reference ?? "", r.home_school_name ?? "", r.created_at])} />}
        columns={[
          {
            key: "student",
            header: "Student",
            sort: (r) => r.name,
            cell: (r) => (
              <div>
                <p className="font-medium" data-no-translate>
                  {r.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {r.source === "existing" ? "Existing account" : "New"} · <span data-no-translate>{r.username}</span>
                  {r.home_school_name ? ` · ${r.home_school_name}` : ""}
                </p>
              </div>
            ),
          },
          { key: "class", header: "Class", cell: (r) => r.class_name ?? (r.join_code_waiting ? "Join code issued" : "—") },
          { key: "pick", header: "Selection", cell: (r) => (<div><p>{r.bundle_name ?? `${r.subject_ids.length} subjects`}</p><p className="max-w-56 truncate text-xs text-muted-foreground">{r.subject_names.join(", ")}</p></div>) },
          { key: "amount", header: "Amount", sort: (r) => r.amount_minor, cell: (r) => <span className="font-medium tabular-nums">{money(r.amount_minor)}</span> },
          { key: "status", header: "Status", sort: (r) => r.status, cell: (r) => <StatusBadge status={STATUS[r.status as keyof typeof STATUS]?.[0] ?? "pending"}>{STATUS[r.status as keyof typeof STATUS]?.[1] ?? r.status}{r.refund_requested_at && r.status === "paid" ? " · refund asked" : ""}</StatusBadge> },
          { key: "date", header: "Registered", sort: (r) => r.created_at, cell: (r) => <span className="text-xs whitespace-nowrap text-muted-foreground">{fmtDateTime(r.created_at)}</span> },
          {
            key: "act",
            header: "",
            className: "text-right",
            cell: (r) => (
              <div className="flex justify-end gap-1">
                {r.status === "paid" && (
                  <Button size="sm" variant="ghost" onClick={() => setReceipt(r)}>
                    <Receipt /> Receipt
                  </Button>
                )}
                {editable && r.status === "awaiting_payment" && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => setCashRow(r)}>
                      <Banknote /> Record cash
                    </Button>
                    <Button size="icon-sm" variant="ghost" className="text-destructive" onClick={() => setCancelRow(r)} aria-label="Cancel registration">
                      <XCircle />
                    </Button>
                  </>
                )}
                {editable && r.status === "paid" && r.join_code_waiting && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        const next = await joinCode.mutateAsync(r.id);
                        setCodeShown(next.join_code);
                      } catch (e) {
                        toast.error(e instanceof ApiError ? e.message : "The join code couldn't be issued.");
                      }
                    }}
                  >
                    <KeyRound /> New code
                  </Button>
                )}
                {editable && r.status === "paid" && r.refund_requested_at && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await refund.mutateAsync({ id: r.id, grant: true });
                          toast.success("Refund granted — student taken out of the class");
                        } catch (e) {
                          toast.error(e instanceof ApiError ? e.message : "The refund couldn't be granted.");
                        }
                      }}
                    >
                      Grant refund
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        try {
                          await refund.mutateAsync({ id: r.id, grant: false });
                          toast.success("Refund refused");
                        } catch (e) {
                          toast.error(e instanceof ApiError ? e.message : "The refund couldn't be refused.");
                        }
                      }}
                    >
                      Refuse
                    </Button>
                  </>
                )}
              </div>
            ),
          },
        ]}
      />
      <Dialog open={!!receipt} onOpenChange={(o) => !o && setReceipt(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Receipt {receipt?.payment?.reference}</DialogTitle>
            <DialogDescription>{receipt?.name}</DialogDescription>
          </DialogHeader>
          {receipt?.payment && (
            <dl className="space-y-2 text-sm">
              {[
                ["Amount", money(receipt.amount_minor)],
                ["Method", PAYMENT_LABEL[receipt.payment.method as PaymentMethod]],
                ["Paid", receipt.payment.paid_at ? fmtDateTime(receipt.payment.paid_at) : "—"],
                ...(receipt.payment.phone ? [["Phone", receipt.payment.phone]] : []),
                ...(receipt.payment.last4 ? [["Card", `•••• ${receipt.payment.last4}`]] : []),
                ["Class", receipt.class_name ?? "—"],
                ["Subjects", receipt.subject_names.join(", ")],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!codeShown} onOpenChange={(o) => !o && setCodeShown(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Personal join code</DialogTitle>
            <DialogDescription>Give this code only to the student it belongs to. The previous code no longer works.</DialogDescription>
          </DialogHeader>
          <p className="text-center text-2xl font-bold tracking-widest" data-no-translate>
            {codeShown}
          </p>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!cashRow}
        onOpenChange={(o) => !o && setCashRow(null)}
        title={`Record ${cashRow ? money(cashRow.amount_minor) : ""} cash payment?`}
        description={cashRow ? `${cashRow.name} will be placed in a class if a place is free, or given a personal join code.` : undefined}
        confirmLabel="Record payment"
        onConfirm={async () => {
          if (!cashRow) return;
          try {
            const next = await cash.mutateAsync(cashRow.id);
            if (next.join_code) setCodeShown(next.join_code);
            toast.success(next.placed ? "Payment recorded — student placed" : "Payment recorded — join code issued");
          } catch (e) {
            toast.error(e instanceof ApiError ? e.message : "The payment couldn't be recorded.");
          }
        }}
      />
      <ConfirmDialog
        open={!!cancelRow}
        onOpenChange={(o) => !o && setCancelRow(null)}
        title="Cancel this registration?"
        description="The student hasn't paid, so nothing is refunded."
        destructive
        confirmLabel="Cancel registration"
        onConfirm={async () => {
          if (!cancelRow) return;
          try {
            await cancel.mutateAsync(cancelRow.id);
            toast.success("Registration cancelled");
          } catch (e) {
            toast.error(e instanceof ApiError ? e.message : "The registration couldn't be cancelled.");
          }
        }}
      />
    </>
  );
}
