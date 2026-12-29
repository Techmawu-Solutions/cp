"use client";

import { PersonName } from "@/components/common/student-name";
import { useMemo, useState } from "react";
import { Banknote, Plus, Receipt, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { UserAvatar } from "@/components/common/user-avatar";
import { DataTable } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { VacationGuard } from "@/components/vacation/vacation-guard";
import { countryIdOf } from "@/lib/data/geography";
import { examNumberOf, fullExamNumber } from "@/lib/exam-number";
import { useSchoolData } from "@/lib/queries";
import { CATEGORY_LABEL, CATEGORY_SHORT } from "@/lib/school-meta";
import { useStore } from "@/lib/store";
import { PAYMENT_LABEL, cancelRegistration, confirmPayment, firstChoice, programmesFor, setRegistrationProgramme, useVacationMoney } from "@/lib/vacation";
import { fmtDateTime } from "@/lib/helpers";
import type { VacationRegistration } from "@/lib/types";
import { usesApi } from "@/lib/api/mode";
import { ServerRegistrations } from "@/components/vacation/server-registrations";
import { useSessionEditable } from "@/components/academic/session-banner";
import { ProgrammeDialog, YearGroupCell, type ProgrammeRow } from "@/components/vacation/programme-dialog";
import { studentClassName } from "@/lib/vacation-overflow";
import { ReceiptActions, ReceiptDocument } from "@/components/vacation/receipt";
import { bundleName } from "@/lib/vacation-rules";
import { DemoAddSubjects } from "@/components/vacation/add-subjects";
import { usePlatformInfo } from "@/lib/sources/platform";
import { demoReceipt } from "@/lib/vacation-receipt";
import { HEARD_FROM, heardFromLabel } from "@/lib/referrals";

const STATUS = { paid: ["active", "Paid"], awaiting_payment: ["pending", "Awaiting payment"], cancelled: ["cancelled", "Cancelled"], refunded: ["archived", "Refunded"] } as const;

/** Registrations & payments (spec section 49.1.6). */
export default function VacationRegistrationsPage() {
  return (
    <VacationGuard>
      {usesApi("school") ? <ServerRegistrations /> : <Registrations />}
    </VacationGuard>
  );
}

function Registrations() {
  const money = useVacationMoney();
  const d = useSchoolData();
  const editable = useSessionEditable();
  const all = useStore((s) => s.vacationRegistrations);
  const users = useStore((s) => s.users);
  const bundles = useStore((s) => s.vacationBundles);
  const rows = useMemo(() => all.filter((r) => r.sessionId === d.sessionId), [all, d.sessionId]);
  const [receipt, setReceipt] = useState<VacationRegistration | null>(null);
  const [adding, setAdding] = useState<VacationRegistration | null>(null);
  const [cash, setCash] = useState<VacationRegistration | null>(null);
  const [cancel, setCancel] = useState<VacationRegistration | null>(null);
  const name = (r: VacationRegistration) => users.find((u) => u.id === r.userId)?.name ?? "—";
  const codes = useStore((s) => s.vacationReferralCodes);
  const referredBy = (r: VacationRegistration) => {
    const code = codes.find((c) => c.id === r.referralCodeId);
    return (code?.userId ? users.find((u) => u.id === code.userId)?.name : code?.name) ?? "";
  };
  const subjectNames = (ids: string[]) => ids.flatMap((id) => d.byId.subject.get(id)?.name ?? []);
  const platform = usePlatformInfo();
  const receiptData = (r: VacationRegistration) =>
    demoReceipt({
      reference: r.payment?.reference,
      status: r.status,
      name: name(r),
      username: users.find((u) => u.id === r.userId)?.username,
      homeSchool: r.homeSchoolName,
      payment: r.payment,
      className: studentClassName(d.classes, r.classId),
      programme: programmeOf(r),
      bundle: bundles.find((b) => b.id === r.bundleId)?.name ?? bundleName(r.bundleSize),
      subjects: subjectNames(firstChoice(r).subjectIds),
      amount: money(firstChoice(r).amount),
      additions: (r.additions ?? []).map((a) => ({ subjects: subjectNames(a.subjectIds), amount: money(a.amount), addedAt: a.addedAt, payment: a.payment })),
      total: money(r.amount),
      platform: { name: platform.name, supportEmail: platform.supportEmail },
    });
  const exam = examNumberOf(d.school ? countryIdOf(d.school) : undefined, d.school?.examNumberName);
  const examNumber = (r: VacationRegistration) => {
    const st = d.byId.student.get(r.studentId);
    return fullExamNumber(st?.jhsIndexNumber, st?.admissionYear) ?? "";
  };
  const programmeOf = (r: VacationRegistration) => d.programmes.find((p) => p.id === r.programmeId)?.name;
  const [programmeRow, setProgrammeRow] = useState<ProgrammeRow | null>(null);
  const dialogClass = d.byId.class.get(all.find((r) => r.id === programmeRow?.id)?.classId ?? "");
  const allProgrammes = useStore((s) => s.programmes);
  const schools = useStore((s) => s.schools);
  const asks = (r: VacationRegistration) => {
    const cls = d.byId.class.get(r.classId);
    return editable && !!cls && (r.status === "paid" || r.status === "awaiting_payment") && programmesFor({ programmes: allProgrammes, schools }, cls).length > 0;
  };
  const pick = (r: VacationRegistration) => (r.bundleId ? bundles.find((b) => b.id === r.bundleId)?.name ?? "Bundle" : (bundleName(r.bundleSize) ?? `${r.subjectIds.length} subjects`));

  return (
    <>
      <PageHeader title="Registrations & Payments" description={`${rows.filter((r) => r.status === "paid").length} paid · ${money(rows.filter((r) => r.status === "paid").reduce((a, r) => a + r.amount, 0))} received.`} breadcrumbs={[{ label: "Vacation Classes", href: "/school/vacation" }, { label: "Registrations" }]} />
      <ProgrammeDialog row={programmeRow} programmes={dialogClass ? programmesFor({ programmes: allProgrammes, schools }, dialogClass) : []} onClose={() => setProgrammeRow(null)} onSave={setRegistrationProgramme} />
      <DemoAddSubjects reg={adding} cash name={adding ? name(adding) : undefined} onClose={() => setAdding(null)} />
      <DataTable
        rows={rows}
        search={(r) => `${name(r)} ${examNumber(r)} ${r.homeSchoolName ?? ""} ${r.payment?.reference ?? ""}`}
        searchPlaceholder="Search student, school or receipt no.…"
        initialSort={{ key: "date", dir: "desc" }}
        filters={[
          { key: "status", label: "Statuses", options: Object.entries(STATUS).map(([k, v]) => ({ value: k, label: v[1] })), predicate: (r, v) => r.status === v },
          { key: "class", label: "Year groups", options: d.classes.map((c) => ({ value: c.id, label: c.name })), predicate: (r, v) => r.classId === v },
          { key: "programme", label: "Programmes", options: d.programmes.map((p) => ({ value: p.id, label: p.name })), predicate: (r, v) => r.programmeId === v },
          { key: "source", label: "Students", options: [{ value: "new", label: "New to the platform" }, { value: "existing", label: "Existing accounts" }], predicate: (r, v) => r.source === v },
          { key: "heard", label: "How they heard", options: Object.entries(HEARD_FROM).map(([k, label]) => ({ value: k, label })), predicate: (r, v) => r.heardFrom === v },
        ]}
        toolbar={<ExportButton filename="vacation-registrations" header={["Student", "Email", "Year group", "Programme", "Selection", `Amount (${money.currency})`, "Status", "Method", "Reference", "Home school", "School level", exam.name, "Referral code", "Referred by", "Heard from", "Registered"]} rows={() => rows.map((r) => [name(r), users.find((u) => u.id === r.userId)?.email, d.byId.class.get(r.classId)?.name, programmeOf(r) ?? "", pick(r), r.amount, STATUS[r.status][1], r.payment ? PAYMENT_LABEL[r.payment.method] : "", r.payment?.reference ?? "", r.homeSchoolName ?? "", r.homeSchoolType ? CATEGORY_LABEL[r.homeSchoolType] : "", examNumber(r), codes.find((c) => c.id === r.referralCodeId)?.code ?? "", referredBy(r), r.heardFromOther || heardFromLabel(r.heardFrom), r.createdAt])} />}
        columns={[
          {
            key: "student",
            header: "Student",
            sort: name,
            cell: (r) => {
              const u = users.find((x) => x.id === r.userId);
              return (
                <div className="flex items-center gap-3">
                  <UserAvatar name={u?.name ?? "?"} color={u?.avatarColor} size="sm" />
                  <div>
                    <PersonName userId={r.userId} name={u?.name} nameClassName="font-medium" />
                    <p className="text-xs text-muted-foreground">{r.source === "existing" ? "Existing account" : "New"} · {r.homeSchoolName ?? (r.source === "existing" ? "—" : "school not given")}{r.homeSchoolType ? ` (${CATEGORY_SHORT[r.homeSchoolType]})` : ""}</p>
                    {examNumber(r) && <p className="text-xs text-muted-foreground"><span>{exam.name}</span>: <span data-no-translate>{examNumber(r)}</span></p>}
                    {referredBy(r) && <p className="text-xs text-muted-foreground">Referred by <span data-no-translate>{referredBy(r)}</span></p>}
                  </div>
                </div>
              );
            },
          },
          { key: "class", header: "Year group", cell: (r) => (<YearGroupCell name={d.byId.class.get(r.classId)?.name} programme={programmeOf(r)} onEdit={asks(r) ? () => setProgrammeRow({ id: r.id, student: name(r), programmeId: r.programmeId ?? "" }) : undefined} />) },
          { key: "pick", header: "Selection", cell: (r) => (<div><p>{pick(r)}</p><p className="max-w-56 truncate text-xs text-muted-foreground">{r.subjectIds.map((id) => d.byId.subject.get(id)?.code).join(", ")}</p>{(r.additions ?? []).map((a) => (<p key={a.id} className="max-w-56 truncate text-xs text-muted-foreground"><span>Added later</span>: {subjectNames(a.subjectIds).join(", ")} · {money(a.amount)}</p>))}</div>) },
          { key: "amount", header: "Amount", sort: (r) => r.amount, cell: (r) => <span className="font-medium tabular-nums">{money(r.amount)}</span> },
          { key: "status", header: "Status", sort: (r) => r.status, cell: (r) => <StatusBadge status={STATUS[r.status][0]}>{STATUS[r.status][1]}</StatusBadge> },
          { key: "date", header: "Registered", sort: (r) => r.createdAt, cell: (r) => <span className="text-xs whitespace-nowrap text-muted-foreground">{fmtDateTime(r.createdAt)}</span> },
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
                {editable && r.status === "paid" && (
                  <Button size="sm" variant="ghost" onClick={() => setAdding(r)}>
                    <Plus /> Add subjects
                  </Button>
                )}
                {r.status === "awaiting_payment" && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => setCash(r)}>
                      <Banknote /> Record cash
                    </Button>
                    <Button size="icon-sm" variant="ghost" className="text-destructive" onClick={() => setCancel(r)} aria-label="Cancel registration">
                      <XCircle />
                    </Button>
                  </>
                )}
              </div>
            ),
          },
        ]}
      />
      <Dialog open={!!receipt} onOpenChange={(o) => !o && setReceipt(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Receipt {receipt?.payment?.reference}</DialogTitle>
            <DialogDescription>{receipt && name(receipt)}</DialogDescription>
          </DialogHeader>
          {receipt && (
            <div className="space-y-3">
              <ReceiptDocument data={receiptData(receipt)} className="rounded-lg border p-4 sm:p-5" />
              <ReceiptActions data={receiptData(receipt)} />
            </div>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!cash}
        onOpenChange={(o) => !o && setCash(null)}
        title={`Record ${cash ? money(cash.amount) : ""} cash payment?`}
        description={cash ? `${name(cash)} will be enrolled in ${cash.subjectIds.length} subjects and notified.` : undefined}
        confirmLabel="Record payment"
        onConfirm={() => {
          if (!cash) return;
          confirmPayment(cash.id, { method: "cash" });
          toast.success("Payment recorded — student enrolled");
        }}
      />
      <ConfirmDialog open={!!cancel} onOpenChange={(o) => !o && setCancel(null)} title="Cancel this registration?" description="The student hasn't paid, so nothing is refunded." destructive confirmLabel="Cancel registration" onConfirm={() => cancel && (cancelRegistration(cancel.id), toast.success("Registration cancelled"))} />
    </>
  );
}
