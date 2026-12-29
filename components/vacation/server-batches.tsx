"use client";

import { useState } from "react";
import { AlertTriangle, Archive, Award, CalendarRange, CheckCircle2, Download, Eye, Layers, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge, type Tone } from "@/components/common/status-badge";
import { BatchDatesDialog } from "@/components/vacation/batch-dates-dialog";
import { PageLoading } from "@/components/api/load-state";
import { ApiError } from "@/lib/api/client";
import { errorText } from "@/lib/errors";
import { loadBatchRecord, useServerVacationBatches, type VacationBatchRow } from "@/lib/api/vacation-batches";
import type { components } from "@/lib/api/schema";
import { useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import { downloadBlob, fmtDate } from "@/lib/helpers";
import { useVacationMoney } from "@/lib/vacation";
import { batchProblem, type BatchDates } from "@/lib/vacation-batch-dates";
import { BATCH_STATE_LABEL, type BatchState } from "@/lib/vacation-batches";
import { loadState } from "@/lib/sources/load";

const STATE_TONE: Record<BatchState, Tone> = { upcoming: "blue", registration: "violet", running: "green", ended: "amber", closed: "gray" };

const LIFECYCLE = [
  ["Set up", "Copy classes, subjects, prices and bundles from the last batch."],
  ["Registration", "Students register and pay; returning students keep their account."],
  ["Running", "Teachers are matched, live classes and assessments run."],
  ["Close", "Unpaid registrations cancelled, teachers released, reports sent."],
  ["Kept", "The batch becomes read-only; records stay for reports and audits."],
] as const;

const ACCESS = [
  { value: "30", label: "30 days" },
  { value: "60", label: "60 days" },
  { value: "90", label: "90 days" },
  { value: "none", label: "No limit" },
];

/** Vacation batches on the server (spec section 49.1.7). */
export function ServerBatches() {
  const money = useVacationMoney();
  const { schoolId } = useScope();
  const setSession = useStore((s) => s.setSession);
  const { query, create, update, close, certificates } = useServerVacationBatches(schoolId);
  const state = loadState(true, query);
  const [closing, setClosing] = useState<VacationBatchRow | null>(null);
  const [setup, setSetup] = useState<{ existing?: VacationBatchRow } | null>(null);
  const [editing, setEditing] = useState<VacationBatchRow | null>(null);
  const [giving, setGiving] = useState<VacationBatchRow | null>(null);
  const batches = query.data ?? [];

  const give = (b: VacationBatchRow) =>
    certificates
      .mutateAsync(b.id)
      .then((n) => toast.success(n === 1 ? "1 certificate given" : `${n} certificates given`))
      .catch((e: unknown) => toast.error(errorText(e, "The certificates couldn't be given.")));
  const saveDates = (b: VacationBatchRow, d: BatchDates) =>
    update
      .mutateAsync({ id: b.id, body: { name: d.name, start_date: d.startDate, end_date: d.endDate, registration_opens: d.opens, registration_closes: d.closes } })
      .then(() => {
        toast.success("Dates saved");
        setEditing(null);
      })
      .catch((e: unknown) => toast.error(errorText(e, "The dates couldn't be saved.")));
  const needsClosing = batches.filter((b) => b.state === "ended");

  const download = async (b: VacationBatchRow) => {
    if (!schoolId) return;
    const { default: writeXlsxFile } = await import("write-excel-file/browser");
    const record = await loadBatchRecord(schoolId, b.id);
    const blob = await writeXlsxFile(
      record.sheets.map((sh) => ({
        sheet: sh.name,
        data: [sh.header.map((h) => ({ value: h, fontWeight: "bold" as const })), ...sh.rows.map((r) => r.map((c) => (c === "" || c == null ? null : { value: c })))],
      })),
    ).toBlob();
    downloadBlob(blob, `${b.name.replace(/[^\w]+/g, "-").toLowerCase()}-record.xlsx`);
    toast.success("Batch record downloaded", { description: "Students, teachers and payments in one workbook." });
  };

  if (state.pending || state.error) return <PageLoading state={state} />;

  return (
    <>
      <PageHeader
        title="Batches"
        description="Vacation Classes run as batches — one per school holiday. Each batch keeps its own classes, enrolments, results and payments."
        breadcrumbs={[{ label: "Vacation Classes", href: "/school/vacation" }, { label: "Batches" }]}
        actions={
          <Button onClick={() => setSetup({})}>
            <Plus /> Set up next batch
          </Button>
        }
      />

      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="text-base">How a batch runs</CardTitle>
          <CardDescription>Students and teachers keep one account across batches, so returning students carry their history. Closing a batch never deletes records.</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-2 sm:grid-cols-5">
            {LIFECYCLE.map(([title, body], i) => (
              <li key={title} className="rounded-lg border p-3">
                <p className="text-xs font-medium text-muted-foreground">Step {i + 1}</p>
                <p className="font-semibold">{title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      {needsClosing.length > 0 && (
        <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <p>
            {needsClosing.map((b) => b.name).join(", ")} {needsClosing.length === 1 ? "has" : "have"} ended. Close {needsClosing.length === 1 ? "it" : "them"} to cancel unpaid registrations, release teachers and send students their reports before the next batch starts.
          </p>
        </div>
      )}

      <div className="space-y-4">
        {batches.map((b) => {
          const co = b.closeout;
          return (
            <Card key={b.id}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground">#{b.number}</span> <span data-no-translate>{b.name}</span>
                  <StatusBadge tone={STATE_TONE[b.state as BatchState]}>{BATCH_STATE_LABEL[b.state as BatchState]}</StatusBadge>
                </CardTitle>
                <CardDescription className="flex flex-wrap gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1">
                    <CalendarRange className="size-3.5" /> {fmtDate(b.start_date)} – {fmtDate(b.end_date)}
                  </span>
                  {b.registration_opens && (
                    <span>
                      Registration {fmtDate(b.registration_opens)}
                      {b.registration_closes ? ` – ${fmtDate(b.registration_closes)}` : ""}
                    </span>
                  )}
                </CardDescription>
                <CardAction className="hidden sm:block">
                  <BatchActions b={b} onView={() => schoolId && setSession(schoolId, b.id)} onDownload={() => download(b)} onClose={() => setClosing(b)} onSetup={() => setSetup({ existing: b })} onEdit={() => setEditing(b)} onCertificates={() => setGiving(b)} />
                </CardAction>
              </CardHeader>
              <CardContent className="space-y-3">
                {b.empty ? (
                  <p className="text-sm text-muted-foreground">Nothing set up yet — copy the classes and subjects from an earlier batch to open registration.</p>
                ) : (
                  <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4 lg:grid-cols-7">
                    <Stat label="Students" value={b.summary.students} hint={b.summary.returning ? `${b.summary.returning} returning` : undefined} />
                    <Stat label="Awaiting payment" value={b.summary.awaiting_payment} />
                    <Stat label="Revenue" value={money(b.summary.revenue_minor / 100)} />
                    <Stat label="Teachers" value={b.summary.teachers} />
                    <Stat label="Live classes held" value={b.summary.classes_held} />
                    <Stat label="Attendance" value={b.summary.attendance_rate == null ? "—" : `${Math.round(b.summary.attendance_rate)}%`} />
                    <Stat label="Average score" value={b.summary.average_score == null ? "—" : `${Math.round(b.summary.average_score)}%`} />
                  </dl>
                )}
                {co && (
                  <div className="rounded-lg bg-muted/50 p-3 text-sm">
                    <p className="flex items-center gap-1.5 font-medium">
                      <Archive className="size-4" /> Closed {fmtDate(co.closed_at)} by <span data-no-translate>{co.closed_by}</span>
                    </p>
                    <ul className="mt-1 grid gap-x-6 gap-y-0.5 text-muted-foreground sm:grid-cols-2">
                      <li>
                        {co.students_completed} students completed{co.reports_sent ? " · reports sent" : ""}
                      </li>
                      <li>{b.summary.certificates === 1 ? "1 certificate given" : `${b.summary.certificates} certificates given`}</li>
                      <li>{co.unpaid_cancelled} unpaid registrations cancelled</li>
                      <li>
                        {co.teachers_released} teachers released{co.teachers_deactivated ? `, ${co.teachers_deactivated} deactivated` : ""}
                      </li>
                      <li>{co.access_until ? `Students can open this batch until ${fmtDate(co.access_until)}` : "Students keep access to this batch"}</li>
                      {co.invited_to && (
                        <li>
                          Students invited to <span data-no-translate>{co.invited_to.name}</span>
                        </li>
                      )}
                    </ul>
                  </div>
                )}
                <div className="sm:hidden">
                  <BatchActions b={b} onView={() => schoolId && setSession(schoolId, b.id)} onDownload={() => download(b)} onClose={() => setClosing(b)} onSetup={() => setSetup({ existing: b })} onEdit={() => setEditing(b)} onCertificates={() => setGiving(b)} />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <ConfirmDialog
        open={giving !== null}
        onOpenChange={(o) => !o && setGiving(null)}
        title="Give certificates for this batch?"
        description="Every student in the batch who has none yet gets a certificate naming the subjects they took, and is told in the app. A withdrawn certificate isn't given again."
        confirmLabel="Give certificates"
        onConfirm={() => {
          if (giving) void give(giving);
          setGiving(null);
        }}
      />
      {closing && <CloseDialog batch={closing} batches={batches} pending={close.isPending} onClose={(body) => close.mutateAsync({ id: closing.id, body })} onDone={() => setClosing(null)} />}
      {editing && (
        <BatchDatesDialog
          key={editing.id}
          batch={{ name: editing.name, startDate: editing.start_date, endDate: editing.end_date, opens: editing.registration_opens ?? "", closes: editing.registration_closes ?? "" }}
          others={batches.filter((b) => b.id !== editing.id).map((b) => ({ name: b.name, startDate: b.start_date, endDate: b.end_date }))}
          active={editing.status === "active"}
          lastClassOn={editing.summary.last_class_on}
          pending={update.isPending}
          onSave={(d) => void saveDates(editing, d)}
          onDone={() => setEditing(null)}
        />
      )}
      {setup && <SetupDialog existing={setup.existing} batches={batches} pending={create.isPending || update.isPending} onSave={(body, existingId) => (existingId ? update.mutateAsync({ id: existingId, body }) : create.mutateAsync(body))} onDone={() => setSetup(null)} />}
    </>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-muted-foreground">{hint}</dd>}
    </div>
  );
}

function BatchActions({ b, onView, onDownload, onClose, onSetup, onEdit, onCertificates }: { b: VacationBatchRow; onView: () => void; onDownload: () => void; onClose: () => void; onSetup: () => void; onEdit: () => void; onCertificates: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {b.empty && b.state !== "closed" ? (
        <Button size="sm" onClick={onSetup}>
          <Layers /> Set up
        </Button>
      ) : (
        <>
          <Button size="sm" variant="outline" onClick={onView} aria-label={`View ${b.name}`}>
            <Eye /> View
          </Button>
          <Button size="sm" variant="outline" onClick={onDownload}>
            <Download /> Batch record
          </Button>
        </>
      )}
      {b.state !== "closed" && !b.empty && (
        <Button size="sm" variant="outline" onClick={onEdit}>
          <CalendarRange /> Edit dates
        </Button>
      )}
      {(b.state === "closed" || b.state === "ended") && b.summary.students > 0 && b.summary.certificates < b.summary.students && (
        <Button size="sm" variant="outline" onClick={onCertificates}>
          <Award /> Give certificates
        </Button>
      )}
      {b.state !== "closed" && !b.empty && (
        <Button size="sm" variant={b.state === "ended" ? "default" : "outline"} onClick={onClose}>
          <CheckCircle2 /> Close batch
        </Button>
      )}
    </div>
  );
}

function CloseDialog({
  batch,
  batches,
  pending,
  onClose,
  onDone,
}: {
  batch: VacationBatchRow;
  batches: VacationBatchRow[];
  pending: boolean;
  onClose: (body: components["schemas"]["CloseBatchRequest"]) => Promise<VacationBatchRow>;
  onDone: () => void;
}) {
  const next = batches.filter((b) => b.status !== "closed" && b.start_date > batch.start_date).sort((a, b) => a.start_date.localeCompare(b.start_date));
  const [access, setAccess] = useState("60");
  const [reports, setReports] = useState(true);
  const [certs, setCerts] = useState(true);
  const [invite, setInvite] = useState(next[0]?.id ?? "");
  const [deactivate, setDeactivate] = useState(false);
  const early = batch.state !== "ended";
  const unpublished = Math.max(0, batch.summary.students - batch.summary.reports_published);
  const checks = [
    { ok: !early, text: early ? `The batch runs until ${fmtDate(batch.end_date)} — closing early ends it now.` : "Batch dates have passed." },
    { ok: batch.summary.ungraded === 0, text: batch.summary.ungraded ? `${batch.summary.ungraded} submissions are still ungraded — grade them first so reports are complete.` : "All submissions graded." },
    { ok: unpublished === 0, text: unpublished === 1 ? "1 student has no published report card. Publish it under Report Cards first: it can't be published once the batch is closed." : unpublished ? `${unpublished} students have no published report card. Publish them under Report Cards first: they can't be published once the batch is closed.` : "All report cards published." },
    { ok: batch.summary.awaiting_payment === 0, text: batch.summary.awaiting_payment ? `${batch.summary.awaiting_payment} unpaid registrations will be cancelled.` : "No unpaid registrations." },
    { ok: batch.summary.classes_scheduled_after_end === 0, text: batch.summary.classes_scheduled_after_end ? `${batch.summary.classes_scheduled_after_end} live classes scheduled after the end date will be cancelled.` : "No live classes left scheduled." },
  ];

  const confirm = async () => {
    try {
      const days = access === "none" ? null : (access as "30" | "60" | "90");
      const co = await onClose({ access_days: days, send_reports: reports, give_certificates: certs, invite_to_session_id: invite || null, deactivate_non_returning: deactivate });
      toast.success(`${batch.name} closed`, { description: `${co.closeout?.students_completed ?? 0} students completed · ${co.closeout?.teachers_released ?? 0} teachers released.` });
      onDone();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "The batch couldn't be closed.");
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onDone()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Close {batch.name}</DialogTitle>
          <DialogDescription>The batch becomes read-only. Nothing is deleted — results, attendance, recordings and payments stay on record.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-1.5 text-sm">
          {checks.map((c) => (
            <li key={c.text} className="flex items-start gap-2">
              {c.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />}
              <span>{c.text}</span>
            </li>
          ))}
        </ul>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="access">Students can still open the batch for</Label>
            <AppSelect id="access" value={access} onChange={setAccess} options={ACCESS} />
            <p className="text-xs text-muted-foreground">To rewatch recordings and download their report. Staff always keep access.</p>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox checked={reports} onCheckedChange={(c) => setReports(!!c)} className="mt-0.5" />
            <span>
              Send each student their batch report <span className="block text-xs text-muted-foreground">Results, attendance and minutes in live classes.</span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox checked={certs} onCheckedChange={(c) => setCerts(!!c)} className="mt-0.5" />
            <span>
              Give each student a certificate <span className="block text-xs text-muted-foreground">With the Vacation Classes logo and signature, naming the subjects they took.</span>
            </span>
          </label>
          <div className="space-y-1.5">
            <Label htmlFor="invite">Invite students to the next batch</Label>
            <AppSelect id="invite" value={invite || "none"} onChange={(v) => setInvite(v === "none" ? "" : v)} options={[{ value: "none", label: "Don't invite" }, ...next.map((b) => ({ value: b.id, label: b.name }))]} />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox checked={deactivate} onCheckedChange={(c) => setDeactivate(!!c)} className="mt-0.5" />
            <span>
              Deactivate teachers not assigned to a later batch
              <span className="block text-xs text-muted-foreground">
                {batch.summary.teachers} teachers taught this batch. Their assignments end either way. Deactivated teachers keep their records and history but are left out of Teacher Matching until reactivated.
              </span>
            </span>
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onDone}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={pending}>
            <Archive /> Close batch
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SetupDialog({
  existing,
  batches,
  pending,
  onSave,
  onDone,
}: {
  existing?: VacationBatchRow;
  batches: VacationBatchRow[];
  pending: boolean;
  onSave: (body: components["schemas"]["SetupBatchRequest"], existingId?: string) => Promise<{ id: string; name: string }>;
  onDone: () => void;
}) {
  const { schoolId } = useScope();
  const setSession = useStore((s) => s.setSession);
  const sources = batches.filter((b) => b.id !== existing?.id && !b.empty);
  const [name, setName] = useState(existing?.name ?? "");
  const [startDate, setStart] = useState(existing?.start_date ?? "");
  const [endDate, setEnd] = useState(existing?.end_date ?? "");
  const [opens, setOpens] = useState(existing?.registration_opens ?? "");
  const [closes, setCloses] = useState(existing?.registration_closes ?? "");
  const [from, setFrom] = useState(sources[0]?.id ?? "none");
  const [copy, setCopy] = useState({ classes: true, subjects: true, pricing: true, bundles: true });
  const problem = batchProblem(
    { name, startDate, endDate, opens, closes },
    batches.filter((b) => b.id !== existing?.id).map((b) => ({ name: b.name, startDate: b.start_date, endDate: b.end_date })),
  );

  const save = async () => {
    if (problem) return;
    try {
      const s = await onSave(
        {
          name,
          start_date: startDate,
          end_date: endDate,
          registration_opens: opens || startDate,
          registration_closes: closes || startDate,
          copy_from_session_id: from === "none" ? null : from,
          copy_classes: copy.classes,
          copy_subjects: copy.subjects,
          copy_pricing: copy.pricing && copy.subjects,
          copy_bundles: copy.bundles && copy.subjects,
        },
        existing?.id,
      );
      toast.success(`${s.name} is set up`, { description: "Assign teachers in Teacher Matching once students register." });
      if (schoolId) setSession(schoolId, s.id);
      onDone();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "The batch couldn't be saved.");
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onDone()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{existing ? `Set up ${existing.name}` : "Set up next batch"}</DialogTitle>
          <DialogDescription>Starts empty of students. Returning students register again with their existing account.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bname">Name</Label>
            <Input id="bname" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Easter Vacation Classes 2027" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bstart">Classes start</Label>
              <Input id="bstart" type="date" value={startDate} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bend">Classes end</Label>
              <Input id="bend" type="date" value={endDate} onChange={(e) => setEnd(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bopen">Registration opens</Label>
              <Input id="bopen" type="date" value={opens} onChange={(e) => setOpens(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bclose">Registration closes</Label>
              <Input id="bclose" type="date" value={closes} onChange={(e) => setCloses(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bfrom">Copy from</Label>
            <AppSelect id="bfrom" value={from} onChange={setFrom} options={[{ value: "none", label: "Start from scratch" }, ...sources.map((b) => ({ value: b.id, label: b.name }))]} />
            <div className="grid grid-cols-2 gap-2 pt-1">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={copy.classes} disabled={from === "none"} onCheckedChange={(c) => setCopy({ ...copy, classes: !!c })} /> Classes
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={copy.subjects} disabled={from === "none"} onCheckedChange={(c) => setCopy({ ...copy, subjects: !!c })} /> Subjects
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={copy.pricing && copy.subjects} disabled={from === "none" || !copy.subjects} onCheckedChange={(c) => setCopy({ ...copy, pricing: !!c })} /> Subject prices
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={copy.bundles && copy.subjects} disabled={from === "none" || !copy.subjects} onCheckedChange={(c) => setCopy({ ...copy, bundles: !!c })} /> Bundles
              </label>
            </div>
            <p className="flex items-center gap-1.5 pt-1 text-xs text-muted-foreground">
              <Users className="size-3.5" /> Students, enrolments, teacher assignments and results are never copied.
            </p>
          </div>
          {problem && (name || startDate || endDate) && <p className="text-sm text-destructive">{problem}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onDone}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!!problem || pending}>
            <Layers /> {existing ? "Save batch" : "Create batch"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
