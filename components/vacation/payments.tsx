"use client";

import { useState } from "react";
import { AlertTriangle, Mail, MessageSquareText, NotebookPen } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AppSelect } from "@/components/common/app-select";
import { InlineLoading } from "@/components/common/loading";
import { Field } from "@/components/forms/field";
import { DataTable, type Column, type TableQuery } from "@/components/tables/data-table";
import { errorText } from "@/lib/errors";
import { fmtDateTime } from "@/lib/helpers";
import { PAYMENT_LABEL, fmtMoney } from "@/lib/vacation";
import { cn } from "@/lib/utils";
import { usePaymentEvents, type FollowUpOutcome, type PaymentEventRow, type PaymentFilters, type PaymentRow, type PaymentsPage, type UnpaidPage, type UnpaidRow } from "@/lib/api/vacation-payments";
import type { ID, PaymentMethod } from "@/lib/types";

/** The payments audit pages (spec section 49.1.4.4), shared by the coordinator and the platform administrator. */

export const PAYMENT_STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: "Waiting", tone: "border-amber-500/40 text-amber-700 dark:text-amber-400" },
  succeeded: { label: "Paid", tone: "border-emerald-500/40 text-emerald-700 dark:text-emerald-400" },
  failed: { label: "Failed", tone: "border-destructive/40 text-destructive" },
  refunded: { label: "Refunded", tone: "border-sky-500/40 text-sky-700 dark:text-sky-400" },
};

const EVENT_LABEL: Record<string, string> = {
  started: "Payment started",
  refused: "Refused by the partner",
  checked: "Status from the partner",
  webhook: "Notice from the partner",
  webhook_rejected: "Notice that failed the signature check",
  status: "Status changed here",
  refund: "Refund",
  mismatch: "Difference found",
};

const OUTCOME_LABEL: Record<FollowUpOutcome, string> = {
  called: "Called: spoke to them",
  no_answer: "Called: no answer",
  will_pay: "Says they will pay",
  not_interested: "Not taking the place",
  other: "Something else",
};

const PROVIDER_LABEL: Record<string, string> = { paystack: "Paystack", saopay: "Sao Pay", test: "Test", record: "Recorded", cash: "Cash" };

export const methodLabel = (m: string) => PAYMENT_LABEL[m as PaymentMethod] ?? m;
const moneyOf = (minor: number, currency: string) => fmtMoney(minor / 100, currency);

function StatusBadge({ status }: { status: string }) {
  const s = PAYMENT_STATUS[status] ?? { label: status, tone: "" };
  return (
    <Badge variant="outline" className={s.tone}>
      {s.label}
    </Badge>
  );
}

/** Every attempt to pay, with what the partner said; a row opens its timeline. Paged on the server, 50 at a time. */
export function PaymentsList({
  page,
  loading,
  filters,
  onFilters,
  timeline,
  extraToolbar,
}: {
  page: PaymentsPage | undefined;
  loading: boolean;
  filters: PaymentFilters;
  onFilters: (f: PaymentFilters) => void;
  /** Where the timeline is read: the workspace's, or the platform's (schoolId null). */
  timeline: { schoolId: ID | null; sessionId: ID | null };
  extraToolbar?: React.ReactNode;
}) {
  const [open, setOpen] = useState<PaymentRow | null>(null);
  const rows = page?.rows ?? [];
  const currency = rows[0]?.currency ?? "GHS";
  const query: TableQuery = { search: filters.search ?? "", filters: { status: filters.status ?? "__all", method: filters.method ?? "__all" }, sort: null, page: filters.page - 1 };
  const columns: Column<PaymentRow>[] = [
    {
      key: "when",
      header: "Started",
      cell: (r) => <span className="whitespace-nowrap text-xs">{fmtDateTime(r.created_at)}</span>,
    },
    {
      key: "payer",
      header: "Paid by",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium" data-no-translate>
            {r.payer_name ?? "—"}
          </p>
          <p className="truncate text-xs text-muted-foreground" data-no-translate>
            {[r.payer_phone, r.payer_email].filter(Boolean).join(" · ")}
          </p>
          {r.for === "group" && <Badge variant="secondary">Group</Badge>}
          {r.added_subjects && <Badge variant="secondary">Added subjects</Badge>}
        </div>
      ),
    },
    { key: "amount", header: "Amount", cell: (r) => <span className="tabular-nums">{moneyOf(r.amount_minor, r.currency)}</span> },
    {
      key: "method",
      header: "Method",
      cell: (r) => (
        <div className="text-xs">
          <p>{methodLabel(r.method)}</p>
          <p className="text-muted-foreground">{r.provider ? (PROVIDER_LABEL[r.provider] ?? r.provider) : ""}</p>
        </div>
      ),
    },
    {
      key: "recorded",
      header: "Recorded by",
      cell: (r) =>
        r.recorded_by ? (
          <span className="text-xs" data-no-translate>
            {r.recorded_by}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge status={r.status} />
          {r.flags > 0 && <AlertTriangle className="size-4 text-amber-600" aria-label="Has a difference or a rejected notice" />}
        </div>
      ),
    },
    {
      key: "partner",
      header: "Partner says",
      cell: (r) => (
        <div className="max-w-56 text-xs">
          <p className="truncate">{r.provider_message ?? (r.provider_status ? r.provider_status : "—")}</p>
          {r.fees_minor != null && r.fees_minor > 0 && <p className="text-muted-foreground">{`Charge ${moneyOf(r.fees_minor, r.currency)}`}</p>}
        </div>
      ),
    },
    {
      key: "reference",
      header: "Reference",
      cell: (r) => (
        <span className="tabular-nums text-xs" data-no-translate>
          {r.reference}
        </span>
      ),
    },
  ];

  return (
    <>
      {page && (
        <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Paid" value={moneyOf(page.totals.succeeded_minor, currency)} />
          <Stat label="Charges" value={moneyOf(page.totals.fees_minor, currency)} />
          <Stat label="We receive" value={moneyOf(page.totals.succeeded_minor - page.totals.fees_minor, currency)} />
          <Stat label="Waiting" value={String(page.totals.pending)} />
          <Stat label="Failed" value={String(page.totals.failed)} />
          <p className="col-span-full text-xs text-muted-foreground">Charges are what the payment company keeps from each payment. We receive is what was paid, less those charges.</p>
          {rows.some((r) => r.provider === "saopay") && <p className="col-span-full text-xs text-muted-foreground">Sao Pay doesn&apos;t tell us its charges, so they are not taken off.</p>}
        </div>
      )}
      <DataTable
        rows={rows}
        columns={columns}
        pageSize={page?.per_page ?? 50}
        searchPlaceholder="Search name, phone, email or reference"
        filters={[
          { key: "status", label: "Status", options: Object.entries(PAYMENT_STATUS).map(([value, s]) => ({ value, label: s.label })), predicate: () => true },
          { key: "method", label: "Method", options: Object.entries(PAYMENT_LABEL).map(([value, label]) => ({ value, label })), predicate: () => true },
        ]}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" aria-label="From" className="h-8 w-36" value={filters.from ?? ""} onChange={(e) => onFilters({ ...filters, from: e.target.value || undefined, page: 1 })} />
            <Input type="date" aria-label="To" className="h-8 w-36" value={filters.to ?? ""} onChange={(e) => onFilters({ ...filters, to: e.target.value || undefined, page: 1 })} />
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={!!filters.flagged} onCheckedChange={(v) => onFilters({ ...filters, flagged: v, page: 1 })} /> Differences only
            </label>
            {(page?.recorders.length ?? 0) > 0 && (
              <AppSelect
                className="h-8 w-48"
                aria-label="Recorded by"
                value={filters.recordedBy ?? "__all"}
                onChange={(v) => onFilters({ ...filters, recordedBy: v === "__all" ? undefined : v, page: 1 })}
                options={[{ value: "__all", label: "Anyone (cash)" }, ...(page?.recorders ?? []).map((u) => ({ value: u.id, label: u.name }))]}
              />
            )}
            {loading && <InlineLoading />}
            {extraToolbar}
          </div>
        }
        onRowClick={(r) => setOpen(r)}
        emptyTitle="No payments here"
        emptyDescription="Attempts to pay show here, with what the payment partner said about each one."
        remote={{
          total: page?.total ?? 0,
          query,
          sortable: [],
          onQuery: (q) =>
            onFilters({
              ...filters,
              search: q.search || undefined,
              status: q.filters.status && q.filters.status !== "__all" ? q.filters.status : undefined,
              method: q.filters.method && q.filters.method !== "__all" ? q.filters.method : undefined,
              page: q.search !== query.search || q.filters.status !== query.filters.status || q.filters.method !== query.filters.method ? 1 : q.page + 1,
            }),
        }}
      />
      <PaymentSheet row={open} onClose={() => setOpen(null)} schoolId={timeline.schoolId} sessionId={timeline.sessionId} />
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/** One payment: what we know of it, and its timeline, oldest first. */
function PaymentSheet({ row, onClose, schoolId, sessionId }: { row: PaymentRow | null; onClose: () => void; schoolId: ID | null; sessionId: ID | null }) {
  const events = usePaymentEvents(row?.id ?? null, schoolId, sessionId);
  return (
    <Sheet open={!!row} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {row && (
          <>
            <SheetHeader>
              <SheetTitle data-no-translate>{row.payer_name ?? row.reference}</SheetTitle>
              <SheetDescription>
                {moneyOf(row.amount_minor, row.currency)} · {methodLabel(row.method)} · <span data-no-translate>{row.reference}</span>
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-4 px-4 pb-6">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <Item label="Status" value={<StatusBadge status={row.status} />} />
                <Item label="Partner" value={row.provider ? (PROVIDER_LABEL[row.provider] ?? row.provider) : "—"} />
                <Item label="Partner status" value={row.provider_status ?? "—"} />
                <Item label="Partner's reason" value={row.provider_message ?? "—"} />
                <Item label="Paid with" value={row.channel ?? "—"} />
                <Item label="Charge" value={row.fees_minor != null ? moneyOf(row.fees_minor, row.currency) : "—"} />
                <Item label="We receive" value={row.fees_minor != null && row.status === "succeeded" ? moneyOf(row.amount_minor - row.fees_minor, row.currency) : "—"} />
                <Item label="Partner says paid" value={row.provider_amount_minor != null ? moneyOf(row.provider_amount_minor, row.currency) : "—"} />
                <Item label="Partner's id" value={<span data-no-translate>{row.provider_id ?? "—"}</span>} />
                <Item label="Phone" value={<span data-no-translate>{row.phone ?? "—"}</span>} />
                <Item label="Card" value={row.card_last4 ? <span data-no-translate>{`•••• ${row.card_last4}`}</span> : "—"} />
                <Item label="Started" value={fmtDateTime(row.created_at)} />
                <Item label="Paid" value={row.paid_at ? fmtDateTime(row.paid_at) : "—"} />
                <Item label="Last checked with the partner" value={row.provider_checked_at ? fmtDateTime(row.provider_checked_at) : "—"} />
              </dl>
              <div>
                <h3 className="mb-2 text-sm font-semibold">Timeline</h3>
                {events.isPending && <InlineLoading />}
                {events.error && <p className="text-sm text-destructive">{errorText(events.error, "The timeline couldn't be loaded.")}</p>}
                {events.data && events.data.events.length === 0 && <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>}
                <ol className="space-y-3 border-l pl-4">
                  {events.data?.events.map((e) => <TimelineItem key={e.id} e={e} currency={row.currency} />)}
                </ol>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate">{value}</dd>
    </div>
  );
}

function TimelineItem({ e, currency }: { e: PaymentEventRow; currency: string }) {
  const bad = e.kind === "mismatch" || e.kind === "webhook_rejected" || e.kind === "refused";
  const details = (e.details ?? {}) as Record<string, unknown>;
  const auth = (details.authorization ?? {}) as Record<string, unknown>;
  const facts = [
    typeof details.channel === "string" ? details.channel : null,
    typeof auth.bank === "string" ? auth.bank : null,
    typeof auth.brand === "string" && typeof auth.last4 === "string" ? `${auth.brand} •••• ${auth.last4}` : null,
    typeof details.attempts === "number" ? `${details.attempts} ${details.attempts === 1 ? "attempt" : "attempts"}` : null,
    typeof details.ip_address === "string" ? `IP ${details.ip_address}` : null,
  ].filter(Boolean);
  return (
    <li className="relative">
      <span className={cn("absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-background", bad ? "bg-amber-500" : "bg-primary")} />
      <p className="text-sm font-medium">
        {EVENT_LABEL[e.kind] ?? e.kind}
        {e.provider_status && <span className="ml-2 text-xs font-normal text-muted-foreground">{e.provider_status}</span>}
      </p>
      {e.message && <p className="text-sm">{e.message}</p>}
      <p className="text-xs text-muted-foreground">
        {fmtDateTime(e.created_at)}
        {e.amount_minor != null && ` · ${moneyOf(e.amount_minor, currency)}`}
        {e.by && (
          <>
            {" · "}
            <span data-no-translate>{e.by}</span>
          </>
        )}
      </p>
      {facts.length > 0 && (
        <p className="text-xs text-muted-foreground" data-no-translate>
          {facts.join(" · ")}
        </p>
      )}
    </li>
  );
}

/**
 * People who registered but haven't paid: how to reach them, what happened
 * when they tried, reminders sent and follow-up notes (spec section 49.1.4.4).
 */
export function UnpaidList({
  page,
  pending,
  onRemind,
  onAuto,
  onFollowUp,
}: {
  page: UnpaidPage;
  pending: boolean;
  onRemind: (ids: string[], channels: ("sms" | "email")[]) => Promise<void>;
  onAuto: (enabled: boolean) => Promise<void>;
  onFollowUp: (id: string, outcome: FollowUpOutcome, note: string | null) => Promise<void>;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [noting, setNoting] = useState<UnpaidRow | null>(null);
  const ids = [...selected].filter((id) => page.rows.some((r) => r.id === id));
  const columns: Column<UnpaidRow>[] = [
    {
      key: "name",
      header: "Student",
      sort: (r) => r.name,
      cell: (r) => (
        <div className="min-w-0">
          <p className="font-medium" data-no-translate>
            {r.name}
          </p>
          <p className="text-xs text-muted-foreground" data-no-translate>
            {[r.username, r.home_school_name].filter(Boolean).join(" · ")}
          </p>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      cell: (r) => (
        <div className="text-xs" data-no-translate>
          <p>{r.phone ?? "—"}</p>
          <p className="text-muted-foreground">{r.email ?? ""}</p>
          {r.guardian_phone && <p className="text-muted-foreground">{`${r.guardian_name ?? "Guardian"}: ${r.guardian_phone}`}</p>}
        </div>
      ),
    },
    {
      key: "what",
      header: "Registered for",
      cell: (r) => (
        <div className="max-w-56 text-xs">
          <p className="font-medium tabular-nums">{moneyOf(r.amount_minor, r.currency)}</p>
          <p className="truncate text-muted-foreground" data-no-translate>
            {[r.class_name, r.programme_name, r.bundle_name ?? r.subject_names.join(", ")].filter(Boolean).join(" · ")}
          </p>
          <p className="text-muted-foreground">{fmtDateTime(r.created_at)}</p>
        </div>
      ),
      sort: (r) => r.created_at,
    },
    {
      key: "attempts",
      header: "Tried to pay",
      sort: (r) => r.attempts,
      cell: (r) =>
        r.attempts === 0 ? (
          <span className="text-xs text-muted-foreground">Not yet</span>
        ) : (
          <div className="max-w-52 text-xs">
            <p>
              {`${r.attempts} ${r.attempts === 1 ? "time" : "times"}`}
              {r.paying_now && <Badge variant="secondary" className="ml-1">Paying now</Badge>}
            </p>
            {r.last_attempt && (
              <p className="text-muted-foreground">
                {methodLabel(r.last_attempt.method)} · {PAYMENT_STATUS[r.last_attempt.status]?.label ?? r.last_attempt.status}
                {r.last_attempt.provider_message && <span className="block truncate">{r.last_attempt.provider_message}</span>}
              </p>
            )}
          </div>
        ),
    },
    {
      key: "reminders",
      header: "Reminded",
      cell: (r) => {
        const last = r.reminders.at(-1);
        return r.reminders.length === 0 ? (
          <span className="text-xs text-muted-foreground">Not yet</span>
        ) : (
          <div className="text-xs">
            <p>{`${r.reminders.length} sent`}</p>
            {last && <p className="text-muted-foreground">{fmtDateTime(last.created_at)}</p>}
          </div>
        );
      },
    },
    {
      key: "follow",
      header: "Follow-up",
      cell: (r) => {
        const last = r.follow_ups.at(-1);
        return (
          <div className="max-w-52 space-y-1 text-xs">
            {last && (
              <p>
                {OUTCOME_LABEL[last.outcome as FollowUpOutcome] ?? last.outcome}
                {last.note && (
                  <span className="block truncate text-muted-foreground" data-no-translate>
                    {last.note}
                  </span>
                )}
              </p>
            )}
            <Button size="sm" variant="outline" className="h-7" title="Write down what happened when you called them or they replied" onClick={(e) => (e.stopPropagation(), setNoting(r))}>
              <NotebookPen /> Note a call
            </Button>
          </div>
        );
      },
    },
  ];

  const send = async (channels: ("sms" | "email")[]) => {
    try {
      await onRemind(ids, channels);
      setSelected(new Set());
    } catch (e) {
      toast.error(errorText(e, "The reminders couldn't be sent."));
    }
  };

  return (
    <>
      <Card className="mb-4">
        <CardHeader>
          <CardTitle>Automatic reminders</CardTitle>
          <CardDescription>
            {`Sent ${page.steps_hours.map((h) => `${h} hours`).join(" and ")} after someone registers without paying: a text to the student and the guardian, and an email to the student. Only between 7 am and 9 pm. Groups are left out: their payer pays for them.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <label className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium">Send automatic reminders</span>
            <Switch
              checked={page.reminders_enabled}
              disabled={pending}
              onCheckedChange={(v) =>
                void onAuto(v).then(
                  () => toast.success(v ? "Automatic reminders on" : "Automatic reminders off"),
                  (e: unknown) => toast.error(errorText(e, "The setting couldn't be saved.")),
                )
              }
            />
          </label>
        </CardContent>
      </Card>
      <DataTable
        rows={page.rows}
        columns={columns}
        search={(r) => [r.name, r.username, r.email, r.phone, r.guardian_phone, r.home_school_name].filter(Boolean).join(" ")}
        searchPlaceholder="Search name, phone or email"
        selectable
        selected={selected}
        onSelectedChange={setSelected}
        initialSort={{ key: "what", dir: "desc" }}
        filters={[
          { key: "tried", label: "Tried to pay", options: [{ value: "yes", label: "Tried and failed" }, { value: "no", label: "Never tried" }], predicate: (r, v) => (v === "yes" ? r.attempts > 0 : r.attempts === 0) },
          { key: "reminded", label: "Reminded", options: [{ value: "yes", label: "Reminded" }, { value: "no", label: "Not reminded" }], predicate: (r, v) => (v === "yes" ? r.reminders.length > 0 : r.reminders.length === 0) },
        ]}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" title="Text a reminder to finish paying to the people ticked, and to their guardians" disabled={ids.length === 0 || pending} onClick={() => void send(["sms"])}>
              <MessageSquareText /> {ids.length ? `Text ${ids.length}` : "Text"}
            </Button>
            <Button size="sm" variant="outline" title="Email a reminder to finish paying to the people ticked" disabled={ids.length === 0 || pending} onClick={() => void send(["email"])}>
              <Mail /> {ids.length ? `Email ${ids.length}` : "Email"}
            </Button>
          </div>
        }
        emptyTitle="Everyone has paid"
        emptyDescription="People who register without paying show here, so you can remind them."
      />
      <FollowUpDialog row={noting} onClose={() => setNoting(null)} onSave={onFollowUp} />
    </>
  );
}

function FollowUpDialog({ row, onClose, onSave }: { row: UnpaidRow | null; onClose: () => void; onSave: (id: string, outcome: FollowUpOutcome, note: string | null) => Promise<void> }) {
  const [outcome, setOutcome] = useState<FollowUpOutcome | "">("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState<string | null>(null);
  if ((row?.id ?? null) !== loaded) {
    setLoaded(row?.id ?? null);
    setOutcome("");
    setNote("");
  }
  const valid = outcome !== "" && (outcome !== "other" || note.trim() !== "") && note.length <= 500;
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Note a follow-up</DialogTitle>
          <DialogDescription>
            What happened when you reached <span data-no-translate>{row?.name}</span>. Other coordinators see it here.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="What happened" required>
            <AppSelect value={outcome || null} onChange={(v) => setOutcome(v as FollowUpOutcome)} placeholder="Choose one" options={Object.entries(OUTCOME_LABEL).map(([value, label]) => ({ value, label }))} />
          </Field>
          <Field label="Note" hint={outcome === "other" ? "Required for “Something else”." : "Optional, up to 500 characters."} error={note.length > 500 ? "Keep the note under 500 characters." : undefined}>
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!valid || busy || !row}
            onClick={() => {
              if (!row || outcome === "") return;
              setBusy(true);
              onSave(row.id, outcome, note.trim() || null)
                .then(() => (toast.success("Follow-up noted"), onClose()))
                .catch((e: unknown) => toast.error(errorText(e, "The note couldn't be saved.")))
                .finally(() => setBusy(false));
            }}
          >
            Save note
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
