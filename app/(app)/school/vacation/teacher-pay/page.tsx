"use client";

import { useState } from "react";
import { Banknote, Clock, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Field } from "@/components/forms/field";
import { AppSelect } from "@/components/common/app-select";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { ExportButton } from "@/components/tables/export-button";
import { VacationGuard } from "@/components/vacation/vacation-guard";
import { PageLoading } from "@/components/api/load-state";
import { NoBatch } from "@/components/vacation/no-batch";
import { SessionBanner } from "@/components/academic/session-banner";
import { API_MODE } from "@/lib/api/mode";
import { useServerTeacherPay } from "@/lib/api/vacation-teacher-pay";
import { useCurrentUser, useScope } from "@/lib/session";
import { completing } from "@/lib/session-lock";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/helpers";
import { loadState } from "@/lib/sources/load";
import { fmtMoney, useVacationMoney } from "@/lib/vacation";
import { cn } from "@/lib/utils";
import { fromServer, PAY_METHODS, teacherPay, toMinor, type TeacherPayRow, type TeacherPaySheet } from "@/lib/vacation-pay";
import type { TeacherPayMethod } from "@/lib/types";
import { errorText } from "@/lib/errors";

/** What a teacher is owed for the batch and what they were paid (spec section 49.1.5). */
export default function VacationTeacherPayPage() {
  return (
    <VacationGuard>
      <SessionBanner />
      {API_MODE ? <ServerTeacherPay /> : <DemoTeacherPay />}
    </VacationGuard>
  );
}

type Payment = { amount: number; method: TeacherPayMethod; reference: string; note: string; paidOn: string };

type Actions = {
  setDefaultRate: (rate: number | null) => Promise<void>;
  setTeacherRate: (teacherId: string, rate: number | null) => Promise<void>;
  pay: (teacherId: string, p: Payment) => Promise<void>;
  remove: (payoutId: string) => Promise<void>;
};

function ServerTeacherPay() {
  const { schoolId, sessionId } = useScope();
  const { query, setDefaultRate, setTeacherRate, pay, remove } = useServerTeacherPay(schoolId, sessionId);
  if (schoolId && !sessionId) return <NoBatch />;
  if (!query.data) return <PageLoading state={loadState(true, query)} />;
  return (
    <PayBoard
      sheet={fromServer(query.data)}
      currency={query.data.currency}
      actions={{
        setDefaultRate: (rate) => setDefaultRate(rate == null ? null : toMinor(rate)),
        setTeacherRate: (id, rate) => setTeacherRate(id, rate == null ? null : toMinor(rate)),
        pay: (id, p) => pay(id, { amount_minor: toMinor(p.amount), method: p.method, reference: p.reference.trim() || null, note: p.note.trim() || null, paid_on: p.paidOn }),
        remove,
      }}
    />
  );
}

function DemoTeacherPay() {
  const { schoolId, sessionId } = useScope();
  const money = useVacationMoney();
  const me = useCurrentUser();
  const db = useStore();
  if (!schoolId || !sessionId) return null;
  const sheet = teacherPay(db, sessionId);
  // Teachers are often paid after a batch closes: pay is part of winding it up, so it may still be written then.
  const actions: Actions = {
    setDefaultRate: async (rate) => {
      const session = db.academicSessions.find((s) => s.id === sessionId);
      if (!session?.batch) return;
      completing(() => useStore.getState().update("academicSessions", sessionId, { batch: { ...session.batch!, teacherHourlyRate: rate ?? undefined } }));
    },
    setTeacherRate: async (teacherId, rate) => {
      const s = useStore.getState();
      const row = s.vacationTeacherRates.find((r) => r.sessionId === sessionId && r.teacherId === teacherId);
      if (rate == null) {
        if (row) s.remove("vacationTeacherRates", row.id);
      } else if (row) s.update("vacationTeacherRates", row.id, { hourlyRate: rate });
      else s.insert("vacationTeacherRates", { id: uid("vtr"), schoolId, sessionId, teacherId, hourlyRate: rate });
    },
    pay: async (teacherId, p) => {
      useStore.getState().insert("vacationTeacherPayouts", {
        id: uid("vtp"),
        schoolId,
        sessionId,
        teacherId,
        amount: p.amount,
        method: p.method,
        reference: p.reference.trim() || undefined,
        note: p.note.trim() || undefined,
        paidOn: p.paidOn,
        recordedBy: me?.user.name,
        createdAt: new Date().toISOString(),
      });
    },
    remove: async (id) => useStore.getState().remove("vacationTeacherPayouts", id),
  };
  return <PayBoard sheet={sheet} currency={money.currency} actions={actions} />;
}

const today = () => new Date().toISOString().slice(0, 10);
const fail = (e: unknown) => toast.error(errorText(e, "That couldn't be saved"));

function PayBoard({ sheet, currency, actions }: { sheet: TeacherPaySheet; currency: string; actions: Actions }) {
  const canPay = !!useCurrentUser()?.can("vacation.pay");
  const money = (n: number) => fmtMoney(n, currency);
  const [rate, setRate] = useState(sheet.defaultRate == null ? "" : String(sheet.defaultRate));
  const [rateFor, setRateFor] = useState<TeacherPayRow | null>(null);
  const [payFor, setPayFor] = useState<TeacherPayRow | null>(null);
  const hours = +(sheet.totals.minutes / 60).toFixed(1);

  return (
    <>
      <PageHeader title="Teacher Pay" description="Pay for vacation teachers: hours of live class each one held in this batch, at their hourly rate, and the payments made to them." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <ExportButton
          filename="vacation-teacher-pay"
          header={["Staff ID", "Teacher", "Subjects taught", "Live classes held", "Hours taught", `Hourly rate (${currency})`, `Amount owed (${currency})`, `Paid (${currency})`, `Balance (${currency})`]}
          rows={() => sheet.teachers.map((t) => [t.staffNumber, t.name, t.subjects.join("; "), t.classesHeld, t.hours, t.rate ?? "", t.owed, t.paid, t.balance])}
        />
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Hours taught" value={hours} icon={Clock} tone="blue" />
        <StatCard label="Amount owed" value={money(sheet.totals.owed)} icon={Wallet} tone="violet" />
        <StatCard label="Paid" value={money(sheet.totals.paid)} icon={Banknote} tone="green" />
        <StatCard label="Balance" value={money(sheet.totals.balance)} icon={Wallet} tone={sheet.totals.balance > 0 ? "amber" : "teal"} />
      </div>

      {canPay && (
        <Card className="mb-4 max-w-3xl">
          <CardHeader>
            <CardTitle>Hourly rate</CardTitle>
            <CardDescription>What a teacher earns for each hour of live class they hold in this batch. A teacher with their own rate keeps it.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-end gap-3">
            <Field label={`Rate per hour (${currency})`} htmlFor="pay-rate">
              <Input id="pay-rate" type="number" min={0} step="0.01" className="w-40" value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
            <Button
              disabled={rate !== "" && !(Number(rate) >= 0)}
              onClick={() =>
                actions
                  .setDefaultRate(rate === "" ? null : Number(rate))
                  .then(() => toast.success(rate === "" ? "Hourly rate cleared" : `Hourly rate set to ${money(Number(rate))}`))
                  .catch(fail)
              }
            >
              Save rate
            </Button>
          </CardContent>
        </Card>
      )}

      {sheet.teachers.length === 0 ? (
        <EmptyState icon={Wallet} title="No teachers in this batch yet" description="Teachers appear here once they are matched to a class or hold a live class." />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Teacher</TableHead>
                <TableHead className="text-right">Classes held</TableHead>
                <TableHead className="text-right">Hours</TableHead>
                <TableHead className="text-right">Rate</TableHead>
                <TableHead className="text-right">Owed</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                {canPay && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sheet.teachers.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="max-w-72 whitespace-normal">
                    <p className="font-medium" data-no-translate>
                      {t.name}
                    </p>
                    <p className="text-xs text-muted-foreground" data-no-translate>
                      {[t.staffNumber, ...t.subjects].join(" · ")}
                    </p>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{t.classesHeld}</TableCell>
                  <TableCell className="text-right tabular-nums">{t.hours}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {t.rate == null ? <span className="text-muted-foreground">No rate</span> : money(t.rate)}
                    {t.ownRate != null && (
                      <Badge variant="secondary" className="ml-1.5">
                        Own rate
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{money(t.owed)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(t.paid)}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", t.balance > 0 && "font-medium text-amber-700 dark:text-amber-400")}>{money(t.balance)}</TableCell>
                  {canPay && (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => setRateFor(t)}>
                          Rate
                        </Button>
                        <Button size="sm" onClick={() => setPayFor(t)}>
                          Payments
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {rateFor && <RateDialog teacher={rateFor} defaultRate={sheet.defaultRate} currency={currency} onClose={() => setRateFor(null)} onSave={(r) => actions.setTeacherRate(rateFor.id, r)} />}
      {payFor && (
        <PaymentsDialog
          teacher={sheet.teachers.find((x) => x.id === payFor.id) ?? payFor}
          currency={currency}
          onClose={() => setPayFor(null)}
          onPay={(p) => actions.pay(payFor.id, p)}
          onRemove={actions.remove}
        />
      )}
    </>
  );
}

function RateDialog({ teacher, defaultRate, currency, onClose, onSave }: { teacher: TeacherPayRow; defaultRate: number | null; currency: string; onClose: () => void; onSave: (rate: number | null) => Promise<void> }) {
  const [value, setValue] = useState(teacher.ownRate == null ? "" : String(teacher.ownRate));
  const save = (rate: number | null) =>
    onSave(rate)
      .then(() => {
        toast.success(rate == null ? "Batch rate applies again" : "Rate saved");
        onClose();
      })
      .catch(fail);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Own hourly rate</DialogTitle>
          <DialogDescription>
            <span data-no-translate>{teacher.name}</span>
            {" · "}
            {defaultRate == null ? "No batch rate set yet" : `Batch rate: ${fmtMoney(defaultRate, currency)}`}
          </DialogDescription>
        </DialogHeader>
        <Field label={`Rate per hour (${currency})`} htmlFor="own-rate">
          <Input id="own-rate" type="number" min={0} step="0.01" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <DialogFooter>
          {teacher.ownRate != null && (
            <Button variant="outline" onClick={() => void save(null)}>
              Use the batch rate
            </Button>
          )}
          <Button disabled={value === "" || !(Number(value) >= 0)} onClick={() => void save(Number(value))}>
            Save rate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PaymentsDialog({
  teacher,
  currency,
  onClose,
  onPay,
  onRemove,
}: {
  teacher: TeacherPayRow;
  currency: string;
  onClose: () => void;
  onPay: (p: Payment) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}) {
  const money = (n: number) => fmtMoney(n, currency);
  const [form, setForm] = useState<Payment>({ amount: Math.max(0, teacher.balance), method: "mobile_money", reference: "", note: "", paidOn: today() });
  const [saving, setSaving] = useState(false);
  const valid = form.amount > 0 && !!form.paidOn && form.paidOn <= today();
  const submit = async () => {
    setSaving(true);
    try {
      await onPay(form);
      toast.success(`Payment of ${money(form.amount)} recorded`);
      setForm({ ...form, amount: 0, reference: "", note: "" });
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Payments</DialogTitle>
          <DialogDescription>
            <span data-no-translate>{teacher.name}</span>
            {` · ${money(teacher.owed)} owed · ${money(teacher.paid)} paid · ${money(teacher.balance)} balance`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {teacher.payouts.length === 0 && <p className="text-sm text-muted-foreground">No payments recorded yet.</p>}
          {teacher.payouts.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm">
              <span className="font-medium tabular-nums">{money(p.amount)}</span>
              <span className="text-muted-foreground">{PAY_METHODS.find((m) => m.value === p.method)?.label ?? p.method}</span>
              <span className="text-muted-foreground">{new Date(`${p.paidOn}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
              {p.reference && (
                <span className="text-muted-foreground" data-no-translate>
                  {p.reference}
                </span>
              )}
              {p.note && (
                <span className="w-full text-xs text-muted-foreground" data-no-translate>
                  {p.note}
                </span>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto text-destructive"
                onClick={() =>
                  onRemove(p.id)
                    .then(() => toast.success("Payment removed"))
                    .catch(fail)
                }
              >
                Remove
              </Button>
            </div>
          ))}
        </div>
        <div className="grid gap-3 border-t pt-4 sm:grid-cols-2">
          <Field label={`Amount (${currency})`} htmlFor="pay-amount">
            <Input id="pay-amount" type="number" min={0} step="0.01" value={form.amount || ""} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} />
          </Field>
          <Field label="Paid by" htmlFor="pay-method">
            <AppSelect id="pay-method" value={form.method} onChange={(v) => setForm({ ...form, method: v as TeacherPayMethod })} options={PAY_METHODS} />
          </Field>
          <Field label="Paid on" htmlFor="pay-date">
            <Input id="pay-date" type="date" max={today()} value={form.paidOn} onChange={(e) => setForm({ ...form, paidOn: e.target.value })} />
          </Field>
          <Field label="Reference" htmlFor="pay-ref">
            <Input id="pay-ref" maxLength={80} placeholder="e.g. transaction ID" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
          </Field>
          <Field label="Note" htmlFor="pay-note" className="sm:col-span-2">
            <Textarea id="pay-note" maxLength={300} rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button disabled={!valid || saving} onClick={() => void submit()}>
            Record payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
