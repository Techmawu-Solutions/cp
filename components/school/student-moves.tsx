"use client";

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, Check, ChevronsUpDown, FileText, Info, KeyRound, LogIn, Printer, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Letterhead, usePrintSchool } from "@/components/print/letterhead";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Textarea } from "@/components/ui/textarea";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { StatusBadge } from "@/components/common/status-badge";
import { Field } from "@/components/forms/field";
import { fmtDate, plural } from "@/lib/helpers";
import { countryIdOf, districtById } from "@/lib/data/geography";
import { cn } from "@/lib/utils";
import { useApiClasses } from "@/lib/api/academic";
import { useSchoolData } from "@/lib/queries";
import { studentName, useCurrentUser, useScope } from "@/lib/session";
import { useClassChange, type StudentSource } from "@/lib/sources/student";
import { useRun } from "@/lib/use-run";
import { useStore } from "@/lib/store";
import { acceptTransfer, cancelTransfer, findTransfer, reissueTransferCode, transferOf, transferOut, TRANSFER_DAYS, TRANSFER_TRIES } from "@/lib/transfers";
import type { Student, StudentTransfer, TranscriptSession } from "@/lib/types";
import { usePlatformInfo } from "@/lib/sources/platform";
import { usesApi } from "@/lib/api/mode";
import { admitTransfer, asApiTransfer, cancelTransfer as cancelTransferApi, findTransfer as findTransferApi, listTransferSchools, reissueTransferCode as reissueTransferCodeApi, transcriptOf, transferOut as transferOutApi, type ApiTransfer } from "@/lib/api/transfers";
import { refreshSchool } from "@/lib/api/workspace";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api/client";

/**
 * Moving students (spec sections 22.5 and 22.6): to another class during the
 * session, and to or from another school.
 */

const today = () => new Date().toISOString().slice(0, 10);
const OTHER = "__other";

const asDemoTransfer = (t: ApiTransfer, student?: Student): StudentTransfer => ({
  id: t.id,
  userId: student?.userId ?? "",
  fromSchoolId: t.from_school_id,
  fromStudentId: t.from_student_id,
  toSchoolId: t.to_school_id ?? undefined,
  toSchoolName: t.to_school_name,
  transferredOn: t.transferred_on,
  reason: t.reason ?? undefined,
  lastClassName: t.last_class_name ?? undefined,
  codeHash: "",
  codeExpiresAt: t.code_expires_at,
  attempts: t.attempts,
  status: t.status,
  transcript: t.transcript ? transcriptOf(t.transcript) : undefined,
  previousUserStatus: "active",
  createdAt: t.transferred_on,
  createdBy: "",
  acceptedAt: t.accepted_at ?? undefined,
  toStudentId: t.to_student_id ?? undefined,
});

// ------------------------------------------------------------------ change class (spec section 22.5)

export function ChangeClassDialog({ student, cls, open, onOpenChange }: { student: Student; cls: StudentSource["cls"]; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>{open && <ChangeClass student={student} current={cls} onClose={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

function ChangeClass({ student, current, onClose }: { student: Student; current: StudentSource["cls"]; onClose: () => void }) {
  const { options, change } = useClassChange(student, current);
  const [busy, run] = useRun();
  const session = useScope().session.current;
  const started = !!session && today() > session.startDate;
  const [to, setTo] = useState("");
  // A session that has ended but isn't closed yet takes moves up to its last day.
  const lastDay = session && session.endDate < today() ? session.endDate : today();
  const [movedOn, setMovedOn] = useState(lastDay);
  const [reason, setReason] = useState("");
  const target = options.find((c) => c.id === to);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{`Change ${studentName(student)}'s class`}</DialogTitle>
        <DialogDescription>{`Now in ${current?.name ?? "no class"}. Use this when a student moves class part-way through the session; promotion moves them up between years.`}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <Field label="New class" required>
          <AppSelect value={to} onChange={setTo} options={options.map((c) => ({ value: c.id, label: `${c.name} · ${c.level} (${c.studentCount}/${c.capacity})` }))} placeholder="Choose a class" />
        </Field>
        {started && (
          <Field label="First day in the new class" required hint="Work due before this day stays with the old class.">
            <Input type="date" value={movedOn} min={session?.startDate} max={lastDay} onChange={(e) => setMovedOn(e.target.value)} />
          </Field>
        )}
        <Field label="Reason" hint="Optional. Kept with the move.">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Changed programme" rows={2} />
        </Field>
        {target && (
          <Alert>
            <Info />
            <AlertTitle>What happens</AlertTitle>
            <AlertDescription>
              <ul className="list-disc space-y-1 pl-4">
                <li>{`They're registered for ${target.name}'s core subjects, and for its electives they already take.`}</li>
                {started ? (
                  <>
                    <li>{`Their marks so far stay in ${current?.name ?? "the old class"}'s gradebooks; they're shown there as moved.`}</li>
                    <li>{`In ${target.name}, work due before ${fmtDate(movedOn)} isn't counted against them.`}</li>
                  </>
                ) : (
                  <li>The session hasn&apos;t started, so nothing is carried over.</li>
                )}
              </ul>
            </AlertDescription>
          </Alert>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={!to || (started && !movedOn) || busy}
          onClick={() =>
            run(async () => {
              await change(to, { movedOn: started ? movedOn : undefined, reason });
              toast.success(`${studentName(student)} moved to ${target?.name}`);
              onClose();
            })
          }
        >
          <ArrowRightLeft /> Change class
        </Button>
      </DialogFooter>
    </>
  );
}

// ------------------------------------------------------------------ transfer out (spec section 22.6)

export function TransferOutDialog({ student, open, onOpenChange }: { student: Student; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">{open && <TransferOut student={student} onClose={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

function TransferOut({ student, onClose }: { student: Student; onClose: () => void }) {
  const schools = useStore((s) => s.schools);
  const onServer = usesApi("school");
  const { sessionId } = useScope();
  const client = useQueryClient();
  const [busy, run] = useRun();
  const apiSchools = useQuery({ queryKey: ["transfer-schools", student.schoolId], queryFn: () => listTransferSchools(student.schoolId), enabled: onServer });
  const [toSchoolId, setToSchoolId] = useState("");
  const [toName, setToName] = useState("");
  const [on, setOn] = useState(today());
  const [reason, setReason] = useState("");
  const [transcript, setTranscript] = useState(true);
  const [done, setDone] = useState<{ code: string; transfer: StudentTransfer } | null>(null);
  // Schools in the student's own country; one abroad, or not on the platform, is typed in.
  const options = useMemo(() => {
    if (onServer) return (apiSchools.data ?? []).map((s) => ({ id: s.id, name: s.name, district: s.district ?? "" }));
    const home = schools.find((s) => s.id === student.schoolId);
    const country = home ? countryIdOf(home) : undefined;
    return schools
      .filter((s) => s.id !== student.schoolId && s.kind !== "vacation" && s.status === "active" && countryIdOf(s) === country)
      .map((s) => ({ id: s.id, name: s.name, district: districtById(s.districtId)?.name ?? "" }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [schools, student.schoolId, onServer, apiSchools.data]);

  if (done) return <SlipView transfer={done.transfer} student={student} code={done.code} title="Transfer slip ready" onClose={onClose} />;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{`Transfer ${studentName(student)} to another school`}</DialogTitle>
        <DialogDescription>You get a transfer slip with a one-time code. The new school enters it, with the student&apos;s date of birth, to admit them.</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <Field label="Moving to" required>
          <SchoolSearch options={options} value={toSchoolId} onChange={setToSchoolId} />
        </Field>
        {toSchoolId === OTHER && (
          <Field label="School name" required hint="Any school on the platform can then use the code.">
            <Input value={toName} onChange={(e) => setToName(e.target.value)} placeholder="e.g. Accra Academy" />
          </Field>
        )}
        <Field label="Transfer date" required hint="Work due from this day no longer counts here.">
          <Input type="date" value={on} max={today()} onChange={(e) => setOn(e.target.value)} />
        </Field>
        <Field label="Reason" hint="Optional. Only your school sees it.">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Family moved to Kumasi" rows={2} />
        </Field>
        <label className="flex items-start gap-2 rounded-lg border p-3 text-sm">
          <Checkbox checked={transcript} onCheckedChange={(c) => setTranscript(!!c)} className="mt-0.5" />
          <span>
            <span className="block">Share a transcript with the new school</span>
            <span className="block text-xs text-muted-foreground">Their class and a result per subject for each session here, and their live class attendance. Nothing else is shared.</span>
          </span>
        </label>
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <Info className="text-amber-600" />
          <AlertTitle>{`${student.firstName}'s record here becomes read-only`}</AlertTitle>
          <AlertDescription>{`Their work stays with your school. They can't sign in until the new school admits them, and you can cancel the transfer until then. Codes work for ${TRANSFER_DAYS} days.`}</AlertDescription>
        </Alert>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={!toSchoolId || (toSchoolId === OTHER && !toName.trim()) || !on || busy}
          onClick={() =>
            run(async () => {
              if (onServer) {
                try {
                  const res = await transferOutApi(student.schoolId, sessionId, student.id, { transferred_on: on, to_school_id: toSchoolId === OTHER ? undefined : toSchoolId, to_school_name: toSchoolId === OTHER ? toName : undefined, reason: reason || undefined, include_transcript: transcript });
                  await refreshSchool(client, student.schoolId);
                  toast.success(`${studentName(student)} transferred out`);
                  setDone({ code: res.data.code, transfer: asDemoTransfer(asApiTransfer(res.data.transfer), student) });
                } catch (e) {
                  if (e instanceof ApiError) toast.error(e.message);
                  else toast.error("The transfer couldn't be saved.");
                }
                return;
              }
              const res = transferOut(student.id, { transferredOn: on, toSchoolId: toSchoolId === OTHER ? undefined : toSchoolId, toSchoolName: toName, reason, includeTranscript: transcript });
              if (!res.ok) return void toast.error(res.error);
              toast.success(`${studentName(student)} transferred out`);
              setDone({ code: res.code, transfer: res.transfer });
            })
          }
        >
          <ArrowRightLeft /> Transfer out
        </Button>
      </DialogFooter>
    </>
  );
}

/** Searchable list of the country's schools, ending with one not on the platform. */
function SchoolSearch({ options, value, onChange }: { options: { id: string; name: string; district: string }[]; value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const label = value === OTHER ? "A school not on the platform" : options.find((o) => o.id === value)?.name;
  const pick = (id: string) => (onChange(id), setOpen(false));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
          />
        }
      >
        <span className={cn("truncate", !label && "text-muted-foreground")}>{label ?? "Search for the new school…"}</span>
        <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent className="w-max max-w-[min(32rem,var(--available-width))] min-w-[max(18rem,var(--anchor-width))] p-0" align="start">
        <Command>
          <CommandInput placeholder="School name or town…" />
          <CommandList>
            <CommandEmpty>No school found.</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem key={o.id} value={`${o.name} ${o.district} ${o.id}`} onSelect={() => pick(o.id)}>
                  <Check className={cn("size-4", o.id === value ? "opacity-100" : "opacity-0")} />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words">{o.name}</span>
                    <span className="block text-xs text-muted-foreground">{o.district}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup forceMount>
              <CommandItem forceMount value={OTHER} onSelect={() => pick(OTHER)}>
                <Check className={cn("size-4", value === OTHER ? "opacity-100" : "opacity-0")} />
                <span>A school not on the platform, or abroad</span>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** The code, shown once, with a slip to print and hand to the family. */
function SlipView({ transfer, student, code, title, onClose }: { transfer: StudentTransfer; student?: Student; code: string; title: string; onClose: () => void }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{`Give it to the family to take to ${transfer.toSchoolName}. The code works until ${fmtDate(transfer.codeExpiresAt)}.`}</DialogDescription>
      </DialogHeader>
      <Alert className="border-amber-500/40 bg-amber-500/5">
        <Info className="text-amber-600" />
        <AlertTitle>This code is shown only once</AlertTitle>
        <AlertDescription>If the slip is lost, issue a new code from the student&apos;s page. The old code then stops working.</AlertDescription>
      </Alert>
      <TransferSlip transfer={transfer} student={student} code={code} />
      {createPortal(
        <div className="print-root">
          <TransferSlip transfer={transfer} student={student} code={code} />
        </div>,
        document.body,
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Done
        </Button>
        <Button onClick={() => window.print()}>
          <Printer /> Print slip
        </Button>
      </DialogFooter>
    </>
  );
}

function TransferSlip({ transfer, student: given, code }: { transfer: StudentTransfer; student?: Student; code: string }) {
  const stored = useStore((s) => s.students.find((x) => x.id === transfer.fromStudentId));
  const student = given ?? stored;
  const from = useStore((s) => s.schools.find((x) => x.id === transfer.fromSchoolId));
  const platform = usePlatformInfo().name;
  const letterhead = usePrintSchool(transfer.fromSchoolId);
  return (
    <div className="break-inside-avoid rounded-lg border border-dashed bg-white p-4 text-slate-900">
      {letterhead && <Letterhead school={letterhead} className="mb-3" />}
      <p className="text-[11px] text-slate-600" data-no-translate>
        {from?.name ?? letterhead?.name} · {platform}
      </p>
      <p className="mt-1 text-xs font-medium tracking-wide text-slate-600 uppercase">Transfer slip</p>
      <p className="mt-1 text-lg font-semibold break-words" data-no-translate>
        {student ? `${student.firstName} ${student.lastName}` : ""}
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        <SlipRow label="Student ID" value={student?.studentNumber ?? "—"} mono />
        <SlipRow label="Last class" value={transfer.lastClassName ?? "—"} />
        <SlipRow label="Moving to" value={transfer.toSchoolName} />
        <SlipRow label="Transfer date" value={fmtDate(transfer.transferredOn)} />
      </dl>
      <div className="mt-3 rounded-md bg-slate-100 p-3">
        <p className="text-xs text-slate-600">Transfer code</p>
        <p className="font-mono text-2xl font-semibold tracking-widest whitespace-nowrap">{code}</p>
        <p className="mt-1 text-[11px] text-slate-600">{`Use by ${fmtDate(transfer.codeExpiresAt)}. The new school enters this code and the student's date of birth under Students → Admit transfer student.`}</p>
      </div>
    </div>
  );
}

function SlipRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-slate-600">{label}</dt>
      <dd className={mono ? "font-mono break-all" : "break-words"}>{value}</dd>
    </div>
  );
}

// ------------------------------------------------------------------ the transfer on a student's record

/** On a transferred student's record at the sending school: where they went, the code, and undoing it. */
export function TransferOutCard({ student, server }: { student: Student; server?: ApiTransfer | null }) {
  const transfers = useStore((s) => s.studentTransfers);
  const schools = useStore((s) => s.schools);
  const me = useCurrentUser();
  const onServer = usesApi("school");
  const { sessionId } = useScope();
  const client = useQueryClient();
  const [busy, run] = useRun();
  const [cancelling, setCancelling] = useState(false);
  const [reissued, setReissued] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const t = onServer ? (server ? asDemoTransfer(server, student) : undefined) : transferOf(transfers, student, "out");
  if (!t) return null;
  const pending = t.status === "pending";
  const expired = pending && Date.parse(t.codeExpiresAt) < now;
  const locked = pending && t.attempts >= TRANSFER_TRIES;
  const canAct = pending && !!me?.can("students.transfer");
  const to = schools.find((x) => x.id === t.toSchoolId);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <ArrowRightLeft className="size-4" /> Transferred out
        </CardTitle>
        <CardDescription>{pending ? `Waiting for ${t.toSchoolName} to admit them.` : `Admitted at ${to?.name ?? t.toSchoolName} on ${fmtDate(t.acceptedAt!)}.`}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <Row label="Moving to" value={t.toSchoolName} />
        <Row label="Transfer date" value={fmtDate(t.transferredOn)} />
        {t.reason && <Row label="Reason" value={t.reason} />}
        <Row label="Transcript" value={t.transcript ? "Shared" : "Not shared"} />
        {pending && <Row label="Code" value={locked ? "Locked: too many wrong dates of birth" : expired ? `Expired ${fmtDate(t.codeExpiresAt)}` : `Works until ${fmtDate(t.codeExpiresAt)}`} />}
        {canAct && (
          <div className="flex flex-wrap gap-2 pt-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  if (onServer) {
                    try {
                      const res = await reissueTransferCodeApi(student.schoolId, t.id);
                      await refreshSchool(client, student.schoolId);
                      setReissued(res.data.code);
                    } catch (e) {
                      if (e instanceof ApiError) toast.error(e.message);
                      else toast.error("A new code couldn't be issued.");
                    }
                    return;
                  }
                  const res = reissueTransferCode(t.id);
                  if (!res.ok) return void toast.error(res.error);
                  setReissued(res.code);
                })
              }
            >
              <KeyRound /> New code
            </Button>
            <Button size="sm" variant="outline" onClick={() => setCancelling(true)}>
              <Undo2 /> Cancel transfer
            </Button>
          </div>
        )}
      </CardContent>
      <ConfirmDialog
        open={cancelling}
        onOpenChange={setCancelling}
        title={`Cancel ${studentName(student)}'s transfer?`}
        description="They become a current student here again and can sign in as before. The code stops working."
        confirmLabel="Cancel transfer"
        onConfirm={() =>
          run(async () => {
            if (onServer) {
              try {
                await cancelTransferApi(student.schoolId, sessionId, t.id);
                await refreshSchool(client, student.schoolId);
                toast.success("Transfer cancelled");
              } catch (e) {
                if (e instanceof ApiError) toast.error(e.message);
                else toast.error("The transfer couldn't be cancelled.");
              }
              return;
            }
            const res = cancelTransfer(t.id);
            if (!res.ok) return void toast.error(res.error);
            toast.success("Transfer cancelled");
          })
        }
      />
      <Dialog open={!!reissued} onOpenChange={(o) => !o && setReissued(null)}>
        <DialogContent className="sm:max-w-lg">{reissued && <SlipView transfer={onServer ? t : (transfers.find((x) => x.id === t.id) ?? t)} student={student} code={reissued} title="New transfer code" onClose={() => setReissued(null)} />}</DialogContent>
      </Dialog>
    </Card>
  );
}

/** On the receiving school's record: where the student came from, and the transcript the old school shared. */
export function TransferInCard({ student, server }: { student: Student; server?: ApiTransfer | null }) {
  const transfers = useStore((s) => s.studentTransfers);
  const schools = useStore((s) => s.schools);
  const onServer = usesApi("school");
  const [open, setOpen] = useState(false);
  const t = onServer ? (server ? asDemoTransfer(server, student) : undefined) : transferOf(transfers, student, "in");
  if (!t) return null;
  const fromName = (onServer && server?.from_school_name) || schools.find((x) => x.id === t.fromSchoolId)?.name;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <LogIn className="size-4" /> Transferred in
        </CardTitle>
        <CardDescription>{`From ${fromName ?? "another school"}`}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <Row label="Left there" value={fmtDate(t.transferredOn)} />
        {t.lastClassName && <Row label="Last class there" value={t.lastClassName} />}
        {t.acceptedAt && <Row label="Admitted here" value={fmtDate(t.acceptedAt)} />}
        {t.transcript ? (
          <Button size="sm" variant="outline" className="mt-2" onClick={() => setOpen(true)}>
            <FileText /> View transcript
          </Button>
        ) : (
          <p className="pt-1 text-xs text-muted-foreground">The sending school didn&apos;t share a transcript.</p>
        )}
      </CardContent>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{`Transcript from ${fromName ?? "the previous school"}`}</DialogTitle>
            <DialogDescription>As the sending school shared it on the transfer. It doesn&apos;t change.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto">
            <Transcript sessions={t.transcript ?? []} />
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function Transcript({ sessions }: { sessions: TranscriptSession[] }) {
  if (!sessions.length) return <p className="text-sm text-muted-foreground">No results were recorded.</p>;
  return (
    <div className="space-y-4">
      {sessions.map((s, i) => (
        <div key={i} className="rounded-lg border">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2 text-sm">
            <span className="font-medium">{s.session}</span>
            <span className="text-muted-foreground">{`${s.className}${s.liveAttendance != null ? ` · live classes ${s.liveAttendance}%` : ""}`}</span>
          </div>
          <table className="w-full text-sm">
            <tbody className="divide-y">
              {s.subjects.map((x) => (
                <tr key={x.name}>
                  <td className="px-3 py-1.5">{x.name}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{x.percent != null ? `${x.percent}%` : <span className="text-muted-foreground">No marks</span>}</td>
                  <td className="w-14 px-3 py-1.5 text-right font-medium">{x.grade ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right break-words">{value}</span>
    </div>
  );
}

// ------------------------------------------------------------------ transfer in (spec section 22.6)

export function AdmitTransferDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">{open && <AdmitTransfer onClose={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

function AdmitTransfer({ onClose }: { onClose: () => void }) {
  const d = useSchoolData();
  const router = useRouter();
  const db = useStore();
  const onServer = usesApi("school");
  const { schoolId, sessionId, session: scopeSession } = useScope();
  const apiClasses = useApiClasses(schoolId, sessionId);
  const client = useQueryClient();
  const [busy, run] = useRun();
  const session = onServer ? scopeSession.current : d.session.current;
  const [code, setCode] = useState("");
  const [dob, setDob] = useState("");
  const [error, setError] = useState("");
  const [found, setFound] = useState<{ transfer: StudentTransfer; student: Pick<Student, "firstName" | "lastName" | "gender" | "dateOfBirth" | "guardianName" | "guardianPhone">; guardians: number; fromSchoolName?: string } | null>(null);
  const [classId, setClassId] = useState("");
  // Today, kept inside the session: before it starts, its first day; after it ends, its last.
  const [start, setStart] = useState(() => (!session ? today() : today() < session.startDate ? session.startDate : today() > session.endDate ? session.endDate : today()));
  const fromSchoolName = found?.fromSchoolName ?? (found && db.schools.find((x) => x.id === found.transfer.fromSchoolId)?.name);
  const guardians = found?.guardians ?? 0;
  const classOptions = onServer
    ? (apiClasses.data ?? []).map((c) => ({ value: c.id, label: `${c.name} · ${c.level} (${c.counts.students}/${c.capacity})` }))
    : d.classes.map((c) => ({ value: c.id, label: `${c.name} · ${c.level} (${d.placements.filter((p) => p.classId === c.id).length}/${c.capacity})` }));

  if (!found)
    return (
      <>
        <DialogHeader>
          <DialogTitle>Admit a transfer student</DialogTitle>
          <DialogDescription>Enter the code on the transfer slip from the student&apos;s previous school, and the student&apos;s date of birth.</DialogDescription>
        </DialogHeader>
        <form
          id="find-transfer"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              if (onServer) {
                try {
                  const res = await findTransferApi(schoolId!, code, dob);
                  const transfer = asApiTransfer(res.data.transfer);
                  const pupil = res.data.student as { first_name: string; last_name: string; gender: "M" | "F"; date_of_birth: string; guardian_name: string; guardian_phone: string; guardians: number };
                  setError("");
                  setFound({
                    transfer: asDemoTransfer(transfer),
                    student: { firstName: pupil.first_name, lastName: pupil.last_name, gender: pupil.gender, dateOfBirth: pupil.date_of_birth, guardianName: pupil.guardian_name, guardianPhone: pupil.guardian_phone },
                    guardians: pupil.guardians,
                    fromSchoolName: transfer.from_school_name,
                  });
                } catch (err) {
                  if (err instanceof ApiError) setError(err.message);
                  else setError("That transfer couldn't be found.");
                }
                return;
              }
              const res = findTransfer(code, dob, schoolId!);
              if (!res.ok) return setError(res.error);
              setError("");
              setFound({ transfer: res.transfer, student: res.student, guardians: db.guardianLinks.filter((l) => l.studentId === res.student.id).length });
            });
          }}
        >
          <Field label="Transfer code" required>
            <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCD-2345" className="font-mono tracking-wider uppercase" autoComplete="off" />
          </Field>
          <Field label="Date of birth" required error={error}>
            <Input type="date" value={dob} max={today()} onChange={(e) => setDob(e.target.value)} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="find-transfer" disabled={!code.trim() || !dob || busy}>
            Find student
          </Button>
        </DialogFooter>
      </>
    );

  const { transfer: t, student } = found;
  return (
    <>
      <DialogHeader>
        <DialogTitle>{`Admit ${student.firstName} ${student.lastName}`}</DialogTitle>
        <DialogDescription>{`From ${fromSchoolName ?? "another school"}. They keep their account and password, and get a student ID at your school.`}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <div className="space-y-2 rounded-lg border p-3 text-sm">
          <Row label="Gender" value={student.gender === "M" ? "Male" : "Female"} />
          <Row label="Date of birth" value={fmtDate(student.dateOfBirth)} />
          {t.lastClassName && <Row label="Last class" value={t.lastClassName} />}
          <Row label="Left on" value={fmtDate(t.transferredOn)} />
          <Row label="Guardians" value={guardians ? `${plural(guardians, "parent account")} linked, carried over` : `${student.guardianName} · ${student.guardianPhone}`} />
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Transcript</span>
            {t.transcript ? <StatusBadge tone="green">Shared</StatusBadge> : <span>Not shared</span>}
          </div>
        </div>
        {t.transcript && t.transcript.length > 0 && (
          <details className="rounded-lg border text-sm">
            <summary className="cursor-pointer px-3 py-2 font-medium">Show transcript</summary>
            <div className="max-h-64 overflow-y-auto p-3 pt-0">
              <Transcript sessions={t.transcript} />
            </div>
          </details>
        )}
        <Field label="Class" required hint="They're registered for its core subjects, and for its electives they took before.">
          <AppSelect value={classId} onChange={setClassId} options={classOptions} placeholder="Choose a class" />
        </Field>
        <Field label="First day" required hint="Work due before this day isn't counted against them.">
          <Input type="date" value={start} min={session?.startDate} max={session?.endDate} onChange={(e) => setStart(e.target.value)} />
        </Field>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={() => setFound(null)}>
          Back
        </Button>
        <Button
          disabled={!classId || !start || busy}
          onClick={() =>
            run(async () => {
              if (onServer) {
                try {
                  const res = await admitTransfer(schoolId!, sessionId, t.id, classId, start);
                  await refreshSchool(client, schoolId!);
                  toast.success(`${student.firstName} ${student.lastName} admitted`, { description: `Student ID ${res.data.student_number}` });
                  onClose();
                  router.push(`/school/students/${res.data.id}`);
                } catch (e) {
                  if (e instanceof ApiError) toast.error(e.message);
                  else toast.error("The student couldn't be admitted.");
                }
                return;
              }
              const res = acceptTransfer({ transferId: t.id, schoolId: schoolId!, classId, startDate: start });
              if (!res.ok) return void toast.error(res.error);
              toast.success(`${student.firstName} ${student.lastName} admitted`, { description: `Student ID ${res.student.studentNumber}` });
              onClose();
              router.push(`/school/students/${res.student.id}`);
            })
          }
        >
          <LogIn /> Admit student
        </Button>
      </DialogFooter>
    </>
  );
}
