"use client";

import { useMemo, useState } from "react";
import { Banknote, HandCoins, KeyRound, Plus, Receipt, RotateCcw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { DataTable } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { PageLoading } from "@/components/api/load-state";
import { NoBatch } from "@/components/vacation/no-batch";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { ProgrammeDialog, YearGroupCell, type ProgrammeRow } from "@/components/vacation/programme-dialog";
import { useApiClasses, useApiProgrammes } from "@/lib/api/academic";
import { ApiError } from "@/lib/api/client";
import { useServerVacationRegistrations } from "@/lib/api/vacation-registrations";
import { useServerVacationBulkOrders, type VacationBulkOrderRow } from "@/lib/api/vacation-bulk";
import type { VacationRefundRow, VacationRegistrationRow } from "@/lib/api/vacation-public";
import { LinkButton } from "@/components/common/link-button";
import { countryIdOf } from "@/lib/data/geography";
import { examNumberOf } from "@/lib/exam-number";
import { categoryOfLevel } from "@/lib/promotion";
import { useCurrentUser, useScope } from "@/lib/session";
import { PAYMENT_LABEL, REFUND_REASON, REFUND_STATE, fmtMoney } from "@/lib/vacation";
import { loadState } from "@/lib/sources/load";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/helpers";
import type { PaymentMethod } from "@/lib/types";
import { ReceiptActions, ReceiptDocument } from "@/components/vacation/receipt";
import { AddSubjectsForStudent } from "@/components/vacation/add-subjects";
import { usePlatformInfo } from "@/lib/sources/platform";
import { registrationReceipt } from "@/lib/vacation-receipt";
import { HEARD_FROM, heardFromLabel } from "@/lib/referrals";

const STATUS = { paid: ["active", "Paid"], awaiting_payment: ["pending", "Awaiting payment"], cancelled: ["cancelled", "Cancelled"], refunded: ["archived", "Refunded"] } as const;

/** Coordinator registrations and payments on the server (spec section 49.1.6). */
export function ServerRegistrations() {
  const { school, schoolId, sessionId } = useScope();
  const examName = examNumberOf(school ? countryIdOf(school) : undefined, school?.examNumberName).name;
  const editable = useSessionEditable();
  const { addable, addSubjects, query, programme, cancel, cash, refund, joinCode, retryRefund, refundByHand } = useServerVacationRegistrations(schoolId, sessionId);
  // The server checks this permission; the buttons follow it (spec section 49.1.4.3).
  const canRefund = !!useCurrentUser()?.can("vacation.refunds");
  const [byHand, setByHand] = useState<{ refund: VacationRefundRow; name: string } | null>(null);
  const [byHandRef, setByHandRef] = useState("");
  const [byHandNote, setByHandNote] = useState("");
  // Asked only where the year group is for every programme (spec section 49.1.4).
  const classes = useApiClasses(schoolId, sessionId);
  const programmes = useApiProgrammes(schoolId, sessionId);
  const choices = (programmes.data ?? []).filter((p) => p.status === "active");
  const asks = new Set((classes.data ?? []).filter((c) => c.programme.covers_all && !!school && categoryOfLevel(school, c.level) === "SHS").map((c) => c.id));
  const [programmeRow, setProgrammeRow] = useState<ProgrammeRow | null>(null);
  // Those the student's year group is offered to.
  const choicesFor = (id: string | undefined) => {
    const limits = classes.data?.find((c) => c.id === query.data?.find((r) => r.id === id)?.class_id)?.programme_ids ?? [];
    return limits.length === 0 ? choices : choices.filter((p) => limits.includes(p.id));
  };
  const groups = useServerVacationBulkOrders(schoolId, sessionId);
  const state = loadState(true, query);
  const rows = useMemo(() => query.data ?? [], [query.data]);
  const groupRows = useMemo(() => groups.query.data ?? [], [groups.query.data]);
  const groupName = (id: string | null | undefined) => groupRows.find((g) => g.id === id)?.payer_name ?? (id ? "Group" : "—");
  const [receipt, setReceipt] = useState<VacationRegistrationRow | null>(null);
  const [addRow, setAddRow] = useState<VacationRegistrationRow | null>(null);
  const [cashRow, setCashRow] = useState<VacationRegistrationRow | null>(null);
  const [cancelRow, setCancelRow] = useState<VacationRegistrationRow | null>(null);
  const [group, setGroup] = useState<VacationBulkOrderRow | null>(null);
  const [cashGroup, setCashGroup] = useState<VacationBulkOrderRow | null>(null);
  const [cancelGroup, setCancelGroup] = useState<VacationBulkOrderRow | null>(null);
  const [codeShown, setCodeShown] = useState<string | null>(null);
  const currency = rows[0]?.currency ?? "GHS";
  const money = (minor: number) => fmtMoney(minor / 100, currency);
  const paid = useMemo(() => rows.filter((r) => r.status === "paid"), [rows]);

  if (schoolId && !sessionId) return <NoBatch />;
  if (state.pending || state.error) return <PageLoading state={state} />;

  return (
    <>
      <SessionBanner />
      <PageHeader title="Registrations & Payments" description={`${paid.length} paid · ${money(paid.reduce((a, r) => a + r.amount_minor, 0))} received.`} breadcrumbs={[{ label: "Vacation Classes", href: "/school/vacation" }, { label: "Registrations" }]} />
      {groupRows.length > 0 && (
        <div className="mb-6 overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground uppercase">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Group</th>
                <th className="px-3 py-2 text-right font-medium">Students</th>
                <th className="px-3 py-2 text-right font-medium">Amount</th>
                <th className="px-3 py-2 text-left font-medium">Status</th>
                <th className="px-3 py-2 text-right font-medium" />
              </tr>
            </thead>
            <tbody>
              {groupRows.map((g) => (
                <tr key={g.id} className="border-t">
                  <td className="px-3 py-2">
                    <p className="font-medium" data-no-translate>{g.payer_name}</p>
                    <p className="text-xs text-muted-foreground" data-no-translate>{g.file_name}</p>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{g.student_count}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(g.amount_minor)}</td>
                  <td className="px-3 py-2">{STATUS[g.status as keyof typeof STATUS]?.[1] ?? g.status}</td>
                  <td className="px-3 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setGroup(g)}>Details</Button>
                      {editable && g.status === "awaiting_payment" && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => setCashGroup(g)}>Record cash</Button>
                          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setCancelGroup(g)}>Cancel</Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ProgrammeDialog row={programmeRow} programmes={choicesFor(programmeRow?.id)} onClose={() => setProgrammeRow(null)} onSave={(id, programmeId) => programme.mutateAsync({ id, programmeId })} />
      <AddSubjectsForStudent reg={addRow} load={addable} onAdd={addSubjects.mutateAsync} onClose={() => setAddRow(null)} />
      <DataTable
        rows={rows}
        search={(r) => `${r.name} ${r.home_school_name ?? ""} ${r.payment?.reference ?? ""} ${(r.additions ?? []).map((a) => a.payment?.reference ?? "").join(" ")} ${r.username ?? ""} ${r.jhs_index_number ?? ""} ${groupName(r.bulk_order_id)}`}
        searchPlaceholder="Search student, school, group or receipt no.…"
        initialSort={{ key: "date", dir: "desc" }}
        filters={[
          { key: "status", label: "Statuses", options: Object.entries(STATUS).map(([k, v]) => ({ value: k, label: v[1] })), predicate: (r, v) => r.status === v },
          { key: "programme", label: "Programmes", options: [...new Set(rows.flatMap((r) => r.programme_name ?? []))].sort().map((n) => ({ value: n, label: n })), predicate: (r, v) => r.programme_name === v },
          { key: "source", label: "Students", options: [{ value: "new", label: "New to the platform" }, { value: "existing", label: "Existing accounts" }], predicate: (r, v) => r.source === v },
          { key: "heard", label: "How they heard", options: Object.entries(HEARD_FROM).map(([k, label]) => ({ value: k, label })), predicate: (r, v) => r.heard_from === v },
          { key: "group", label: "Groups", options: [{ value: "none", label: "Not in a group" }, ...groupRows.map((g) => ({ value: g.id, label: g.payer_name }))], predicate: (r, v) => (v === "none" ? !r.bulk_order_id : r.bulk_order_id === v) },
        ]}
        toolbar={<ExportButton filename="vacation-registrations" header={["Student", "Username", "Email", "Year group", "Programme", "Selection", `Amount (${currency})`, "Status", "Group", "Method", "Reference", "Home school", examName, "Referral code", "Referred by", "Heard from", "Registered"]} rows={() => rows.map((r) => [r.name, r.username, r.email, r.class_name, r.programme_name ?? "", r.bundle_name ?? r.subject_names.join(", "), r.amount_minor / 100, STATUS[r.status as keyof typeof STATUS]?.[1] ?? r.status, r.bulk_order_id ? groupName(r.bulk_order_id) : "", r.payment ? PAYMENT_LABEL[r.payment.method as PaymentMethod] : "", [r.payment?.reference, ...(r.additions ?? []).map((a) => a.payment?.reference)].filter(Boolean).join(", "), r.home_school_name ?? "", r.jhs_index_number ?? "", r.referral_code ?? "", r.referred_by ?? "", r.heard_from_other || heardFromLabel(r.heard_from), r.created_at])} />}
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
                {r.jhs_index_number && <p className="text-xs text-muted-foreground"><span>{examName}</span>: <span data-no-translate>{r.jhs_index_number}</span></p>}
                {r.referred_by && <p className="text-xs text-muted-foreground">Referred by <span data-no-translate>{r.referred_by}</span></p>}
              </div>
            ),
          },
          { key: "class", header: "Year group", sort: (r) => r.class_name ?? "", cell: (r) => (r.join_code_waiting && !r.class_name ? "Join code issued" : <YearGroupCell name={r.class_name ?? undefined} programme={r.programme_name ?? undefined} onEdit={editable && choices.length > 0 && !!r.class_id && asks.has(r.class_id) && (r.status === "paid" || r.status === "awaiting_payment") ? () => setProgrammeRow({ id: r.id, student: r.name, programmeId: r.programme_id ?? "" }) : undefined} />) },
          { key: "group", header: "Group", cell: (r) => (r.bulk_order_id ? <button type="button" className="text-left text-sm underline-offset-4 hover:underline" data-no-translate onClick={() => setGroup(groupRows.find((g) => g.id === r.bulk_order_id) ?? null)}>{groupName(r.bulk_order_id)}</button> : "—") },
          { key: "pick", header: "Selection", cell: (r) => (<div><p>{r.bundle_name ?? `${r.subject_ids.length} subjects`}</p><p className="max-w-56 truncate text-xs text-muted-foreground">{r.subject_names.join(", ")}</p>{(r.additions ?? []).filter((a) => a.status !== "awaiting_payment").map((a) => (<p key={a.id} className="max-w-56 truncate text-xs text-muted-foreground"><span>Added later</span>: {a.subject_names.join(", ")} · {money(a.amount_minor)}</p>))}</div>) },
          { key: "amount", header: "Amount", sort: (r) => r.amount_minor, cell: (r) => <span className="font-medium tabular-nums">{money(r.amount_minor)}</span> },
          {
            key: "status",
            header: "Status",
            sort: (r) => r.status,
            cell: (r) => (
              <div>
                <StatusBadge status={STATUS[r.status as keyof typeof STATUS]?.[0] ?? "pending"}>{STATUS[r.status as keyof typeof STATUS]?.[1] ?? r.status}{r.refund_requested_at && r.status === "paid" ? " · refund asked" : ""}</StatusBadge>
                {(r.refunds ?? []).map((f) => (
                  <p key={f.id} className={cn("mt-1 text-xs whitespace-nowrap text-muted-foreground", { "text-destructive": f.status === "failed", "text-emerald-700 dark:text-emerald-400": f.status === "completed" })}>
                    {REFUND_REASON[f.reason] ?? "Refund"}: {REFUND_STATE[f.status] ?? f.status}
                  </p>
                ))}
              </div>
            ),
          },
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
                {editable && r.status === "paid" && !r.refund_requested_at && !!r.class_id && (
                  <Button size="sm" variant="ghost" onClick={() => setAddRow(r)}>
                    <Plus /> Add subjects
                  </Button>
                )}
                {editable && r.status === "awaiting_payment" && !r.bulk_order_id && (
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
                {(r.refunds ?? [])
                  .filter((f) => canRefund && (f.status === "failed" || f.status === "manual"))
                  .map((f) => (
                    <span key={f.id} className="flex gap-1">
                      {f.status === "failed" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            try {
                              const next = await retryRefund.mutateAsync(f.id);
                              toast.success(next.status === "failed" ? "The payment partner refused the refund again" : "Refund sent to the payment partner again");
                            } catch (e) {
                              toast.error(e instanceof ApiError ? e.message : "The refund couldn't be sent again.");
                            }
                          }}
                        >
                          <RotateCcw /> Try refund again
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setByHandRef("");
                          setByHandNote("");
                          setByHand({ refund: f, name: r.name });
                        }}
                      >
                        <HandCoins /> Paid back by hand
                      </Button>
                    </span>
                  ))}
                {editable && canRefund && r.status === "paid" && r.refund_requested_at && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await refund.mutateAsync({ id: r.id, grant: true });
                          toast.success("Refund granted — student taken out of the class. Follow the refund under Status.");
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
      <Dialog open={!!group} onOpenChange={(o) => !o && setGroup(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle data-no-translate>{group?.payer_name}</DialogTitle>
            <DialogDescription>
              {group ? `${group.student_count} students · ${money(group.amount_minor)} · ${STATUS[group.status as keyof typeof STATUS]?.[1] ?? group.status}` : ""}
              {group?.payment ? ` · ${group.payment.reference}` : ""}
            </DialogDescription>
          </DialogHeader>
          {group && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground" data-no-translate>{group.payer_phone}{group.payer_organisation ? ` · ${group.payer_organisation}` : ""}</p>
              <ul className="max-h-72 space-y-1 overflow-y-auto text-sm">
                {group.students.map((s) => (
                  <li key={s.id} className="flex justify-between gap-3">
                    <span data-no-translate>{s.name}</span>
                    <span className="tabular-nums">{money(s.amount_minor)}</span>
                  </li>
                ))}
              </ul>
              <LinkButton href={`/vacation/register-group/${group.id}`} variant="outline">Open receipt</LinkButton>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!cashGroup}
        onOpenChange={(o) => !o && setCashGroup(null)}
        title={`Record ${cashGroup ? money(cashGroup.amount_minor) : ""} cash payment for this group?`}
        description="Every student in the group will be placed in their class, or in the next one if it is full."
        confirmLabel="Record payment"
        onConfirm={async () => {
          if (!cashGroup) return;
          try {
            await groups.cash.mutateAsync(cashGroup.id);
            toast.success("Group payment recorded");
          } catch (e) {
            toast.error(e instanceof ApiError ? e.message : "The payment couldn't be recorded.");
          }
        }}
      />
      <ConfirmDialog
        open={!!cancelGroup}
        onOpenChange={(o) => !o && setCancelGroup(null)}
        title="Cancel this unpaid group?"
        description="Every unpaid registration in the group is cancelled. Nothing is refunded."
        destructive
        confirmLabel="Cancel group"
        onConfirm={async () => {
          if (!cancelGroup) return;
          try {
            await groups.cancel.mutateAsync(cancelGroup.id);
            toast.success("Group cancelled");
          } catch (e) {
            toast.error(e instanceof ApiError ? e.message : "The group couldn't be cancelled.");
          }
        }}
      />
      <Dialog open={!!receipt} onOpenChange={(o) => !o && setReceipt(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Receipt {receipt?.payment?.reference}</DialogTitle>
            <DialogDescription>{receipt?.name}</DialogDescription>
          </DialogHeader>
          {receipt && <ReceiptView reg={receipt} money={money} />}
        </DialogContent>
      </Dialog>
      <Dialog open={!!byHand} onOpenChange={(o) => !o && setByHand(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record a refund paid back by hand</DialogTitle>
            <DialogDescription>Record it only once the money has reached the student, for example by Mobile Money or in cash.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {byHand && (
              <p className="text-sm font-medium">
                {fmtMoney(byHand.refund.amount_minor / 100, byHand.refund.currency)} · <span data-no-translate>{byHand.name}</span>
              </p>
            )}
            <Field label="Transaction reference" htmlFor="refund-ref" hint="The Mobile Money or bank reference, if there is one.">
              <Input id="refund-ref" maxLength={80} value={byHandRef} onChange={(e) => setByHandRef(e.target.value)} />
            </Field>
            <Field label="Note" htmlFor="refund-note">
              <Input id="refund-note" maxLength={300} value={byHandNote} onChange={(e) => setByHandNote(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setByHand(null)}>
                Cancel
              </Button>
              <Button
                disabled={refundByHand.isPending}
                onClick={async () => {
                  if (!byHand) return;
                  try {
                    await refundByHand.mutateAsync({ id: byHand.refund.id, reference: byHandRef.trim(), note: byHandNote.trim() });
                    toast.success("Refund recorded as paid back");
                    setByHand(null);
                  } catch (e) {
                    toast.error(e instanceof ApiError ? e.message : "The refund couldn't be recorded.");
                  }
                }}
              >
                Record refund
              </Button>
            </div>
          </div>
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
        description={cashRow ? `${cashRow.name} will be placed in their class, or in the next one if it is full.` : undefined}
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

/** One registration's receipt, as the student got it, to print or save again. */
function ReceiptView({ reg, money }: { reg: VacationRegistrationRow; money: (minor: number) => string }) {
  const platform = usePlatformInfo();
  const data = registrationReceipt(reg, money, { name: platform.name, supportEmail: platform.supportEmail });
  return (
    <div className="space-y-3">
      <ReceiptDocument data={data} className="rounded-lg border p-4 sm:p-5" />
      <ReceiptActions data={data} />
    </div>
  );
}
