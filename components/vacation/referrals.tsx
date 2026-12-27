"use client";

import { useState } from "react";
import { Link2, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PageLoading } from "@/components/api/load-state";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { SessionBanner } from "@/components/academic/session-banner";
import { Field } from "@/components/forms/field";
import { DataTable } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { NoBatch } from "@/components/vacation/no-batch";
import { ReferralUpload } from "@/components/vacation/referral-upload";
import { useServerReferrals } from "@/lib/api/vacation-referrals";
import { errorText } from "@/lib/errors";
import { fmtDateTime } from "@/lib/helpers";
import { cleanCode, heardFromLabel, referralLink, type CodeProblem, type CodeRow, type ReferralReport } from "@/lib/referrals";
import { useCurrentUser, useScope, useTenant } from "@/lib/session";
import { loadState } from "@/lib/sources/load";
import { fmtMoney } from "@/lib/vacation";
import { countryById, countryIdOf } from "@/lib/data/geography";

type Code = ReferralReport["codes"][number];
const STATUS: Record<string, [string, string]> = { paid: ["active", "Paid"], awaiting_payment: ["pending", "Awaiting payment"], refunded: ["archived", "Refunded"] };

/** Referrals of the batch on screen, on the server (spec section 49.1.4.6). */
export function ServerReferrals() {
  const { schoolId, sessionId } = useScope();
  const canEdit = !!useCurrentUser()?.can("vacation.registrations");
  const { query, add, setActive, remove, upload } = useServerReferrals(schoolId, sessionId);
  if (schoolId && !sessionId) return <NoBatch />;
  if (!query.data) return <PageLoading state={loadState(true, query)} />;
  return <ReferralsPageView report={query.data} canEdit={canEdit} onAdd={async (name, code) => (await add.mutateAsync({ name, code: code || null })).code} onSetActive={async (id, active) => void (await setActive.mutateAsync({ id, active }))} onDelete={async (c) => void (await remove.mutateAsync(c.id))} onCheck={async (rows) => (await upload.mutateAsync({ check_only: true, rows })).problems} onUpload={async (rows) => (await upload.mutateAsync({ check_only: false, rows })).added} />;
}

/** The page itself, for the server and the in-browser demo alike. */
export function ReferralsPageView({ report, canEdit, onAdd, onSetActive, onDelete, onCheck, onUpload }: { report: ReferralReport; canEdit: boolean; /** Answers with the code made. */ onAdd: (name: string, code: string) => Promise<string>; onSetActive: (id: string, active: boolean) => Promise<void>; onDelete: (code: Code) => Promise<void>; onCheck: (rows: CodeRow[]) => Promise<CodeProblem[]>; onUpload: (rows: CodeRow[]) => Promise<number> }) {
  const { school } = useTenant();
  const country = school ? countryById(countryIdOf(school))?.code : undefined;
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Code | null>(null);
  const [deleting, setDeleting] = useState<Code | null>(null);
  const money = (minor: number) => fmtMoney(minor / 100, report.currency);
  const heard = report.heard_from.filter((h) => h.registered > 0).sort((a, b) => b.registered - a.registered);
  const answered = heard.reduce((a, h) => a + h.registered, 0);
  const wrongCode = code.trim() !== "" && (cleanCode(code).length < 4 || cleanCode(code).length > 16);

  return (
    <>
      <SessionBanner />
      <PageHeader title="Referrals" description={`${report.referred} of ${report.registered} registrations in this batch came with a referral code.`} breadcrumbs={[{ label: "Vacation Classes", href: "/school/vacation" }, { label: "Referrals" }]} />

      <Card className="mb-4">
        <CardHeader>
          <CardTitle>How students heard about us</CardTitle>
          <CardDescription>From the registration form. For a group, only what its file says.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {heard.length === 0 && <p className="text-muted-foreground">No answers yet. They appear here as students register.</p>}
          {heard.map((h) => (
            <div key={h.key} className="grid grid-cols-[9rem_1fr_auto] items-center gap-3">
              <span>{heardFromLabel(h.key)}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.round((h.registered / answered) * 100)}%` }} />
              </span>
              <span className="text-right whitespace-nowrap tabular-nums">
                <strong>{h.registered}</strong> <span className="text-muted-foreground">{`(${Math.round((h.registered / answered) * 100)}%) · ${h.paid} paid`}</span>
              </span>
            </div>
          ))}
          {report.other_answers.length > 0 && (
            <p className="text-muted-foreground">
              Other answers: <span data-no-translate>{report.other_answers.join(", ")}</span>
            </p>
          )}
          {report.not_answered > 0 && <p className="text-muted-foreground">{`${report.not_answered} didn't say.`}</p>}
        </CardContent>
      </Card>

      {canEdit && (
        <Card className="mb-4">
          <CardHeader>
            <CardTitle>Make a referral code</CardTitle>
            <CardDescription>For an agent, a school, a teacher or an advert. Students get their own code when their place is confirmed.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="grid items-start gap-3 sm:grid-cols-[1fr_14rem_auto]"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await onAdd(name.trim(), code);
                  setName("");
                  setCode("");
                  toast.success("Referral code added");
                } catch (err) {
                  toast.error(errorText(err, "The code couldn't be added. Try again."));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Field label="Who it is for" htmlFor="ref-name" required>
                <Input id="ref-name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="Code" htmlFor="ref-code" hint="Leave empty to have one made" error={wrongCode ? "Use 4 to 16 letters and numbers." : undefined}>
                <Input id="ref-code" className="uppercase" autoComplete="off" maxLength={24} data-no-translate value={code} onChange={(e) => setCode(e.target.value)} />
              </Field>
              <Button type="submit" className="sm:mt-6" disabled={busy || !name.trim() || wrongCode}>
                <Plus /> Add code
              </Button>
            </form>
            <ReferralUpload onCheck={onCheck} onAdd={onUpload} />
          </CardContent>
        </Card>
      )}

      <DataTable
        rows={report.codes}
        search={(c) => `${c.code} ${c.owner} ${c.username ?? ""}`}
        searchPlaceholder="Search code or name…"
        filters={[{ key: "kind", label: "Codes", options: [{ value: "student", label: "Students' codes" }, { value: "other", label: "Codes you made" }], predicate: (c, v) => c.kind === v }]}
        toolbar={<ExportButton filename="vacation-referrals" header={["Code", "Belongs to", "Username", "Registered", "Paid", `Amount (${report.currency})`, "On"]} rows={() => report.codes.map((c) => [c.code, c.owner, c.username ?? "", c.registered, c.paid, c.paid_minor / 100, c.active ? "Yes" : "No"])} />}
        columns={[
          { key: "code", header: "Code", sort: (c) => c.code, cell: (c) => <span className="tabular-nums font-semibold" data-no-translate>{c.code}</span> },
          {
            key: "owner",
            header: "Belongs to",
            sort: (c) => c.owner,
            cell: (c) => (
              <div>
                <p data-no-translate>{c.owner}</p>
                {c.username && <p className="text-xs text-muted-foreground" data-no-translate>{c.username}</p>}
              </div>
            ),
          },
          { key: "registered", header: "Registered", sort: (c) => c.registered, cell: (c) => <span className="tabular-nums">{c.registered}</span> },
          { key: "paid", header: "Paid", sort: (c) => c.paid, cell: (c) => <span className="font-medium tabular-nums">{c.paid}</span> },
          { key: "amount", header: "Amount paid", sort: (c) => c.paid_minor, cell: (c) => <span className="tabular-nums">{money(c.paid_minor)}</span> },
          { key: "active", header: "Status", cell: (c) => <StatusBadge status={c.active ? "active" : "archived"}>{c.active ? "On" : "Off"}</StatusBadge> },
          {
            key: "act",
            header: "",
            className: "text-right",
            cell: (c) => (
              <div className="flex justify-end gap-1">
                {c.registered > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => setOpen(c)}>
                    <Users /> Students
                  </Button>
                )}
                {c.active && (
                  <Button size="icon-sm" variant="ghost" aria-label="Copy link" onClick={() => void navigator.clipboard.writeText(referralLink(window.location.origin, c.code, country)).then(() => toast.success("Link copied"), () => toast.error("The link couldn't be copied."))}>
                    <Link2 />
                  </Button>
                )}
                {canEdit && (
                  <Button
                    size="sm"
                    variant="outline"
                    title={c.active ? "New registrations can't use it. Those already made keep it." : "Let new registrations use it again."}
                    onClick={async () => {
                      try {
                        await onSetActive(c.id, !c.active);
                        toast.success(c.active ? "Referral code turned off" : "Referral code turned on");
                      } catch (err) {
                        toast.error(errorText(err, "The code couldn't be changed. Try again."));
                      }
                    }}
                  >
                    {c.active ? "Turn off" : "Turn on"}
                  </Button>
                )}
                {canEdit && c.deletable && (
                  <Button size="icon-sm" variant="ghost" aria-label="Delete code" title="Delete code" onClick={() => setDeleting(c)}>
                    <Trash2 />
                  </Button>
                )}
              </div>
            ),
          },
        ]}
      />
      {canEdit && <p className="mt-2 text-xs text-muted-foreground">A code can be deleted until a student registers with it. After that, and for students&apos; own codes, turn it off instead.</p>}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this referral code?"
        description={<span data-no-translate>{`${deleting?.code}: ${deleting?.owner}`}</span>}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await onDelete(deleting);
            toast.success("Referral code deleted");
          } catch (err) {
            toast.error(errorText(err, "The code couldn't be deleted. Try again."));
          }
        }}
      />

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle data-no-translate>{open?.code}</DialogTitle>
            <DialogDescription data-no-translate>{open?.owner}</DialogDescription>
          </DialogHeader>
          <ul className="divide-y text-sm">
            {open?.students.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <span className="block font-medium" data-no-translate>{s.name}</span>
                  <span className="text-xs text-muted-foreground">{fmtDateTime(s.created_at)}</span>
                </span>
                <StatusBadge status={STATUS[s.status]?.[0] ?? "pending"}>{STATUS[s.status]?.[1] ?? s.status}</StatusBadge>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
