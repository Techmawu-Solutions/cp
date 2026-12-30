"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/forms/field";
import { StatusBadge } from "@/components/common/status-badge";
import { PageLoading } from "@/components/api/load-state";
import { LinkButton } from "@/components/common/link-button";
import { useCurrentUser } from "@/lib/session";
import { useMe } from "@/lib/api/identity";
import { PageSkeleton } from "@/components/common/loading";
import { ApiError } from "@/lib/api/client";
import { requestVacationRefund, useMyVacationRegistrations, type VacationRegistrationRow } from "@/lib/api/vacation-public";
import { GroupLinkButtons } from "@/components/vacation/group-links";
import { ReferralShare } from "@/components/vacation/referral";
import { ReceiptActions } from "@/components/vacation/receipt";
import { AddedSubjects, AddSubjectsDialog } from "@/components/vacation/add-subjects";
import { usePlatformInfo } from "@/lib/sources/platform";
import { registrationReceipt } from "@/lib/vacation-receipt";
import { useMyIncentives } from "@/lib/api/vacation-incentives";
import { PAYMENT_LABEL, REFUND_REASON, REFUND_STATE, fmtMoney } from "@/lib/vacation";
import { loadState } from "@/lib/sources/load";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/helpers";
import type { PaymentMethod } from "@/lib/types";

const STATUS = { paid: ["active", "Paid"], awaiting_payment: ["pending", "Awaiting payment"], cancelled: ["cancelled", "Cancelled"], refunded: ["archived", "Refunded"] } as const;

/** The signed-in student's vacation registrations, with a refund request (spec section 49.1.4.3). */
export function ServerVacationMine() {
  const me = useCurrentUser();
  const account = useMe();
  const query = useMyVacationRegistrations(!!me && me.portal === "student");
  const incentives = useMyIncentives(!!me && me.portal === "student");
  const state = loadState(true, query);
  const [reason, setReason] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState<VacationRegistrationRow | null>(null);

  // Who is signed in isn't known yet: no "Sign in" for someone who already has.
  if (account.isPending) return <main className="mx-auto max-w-3xl px-4 py-8"><PageSkeleton figures={false} /></main>;
  if (!me)
    return (
      <main className="mx-auto max-w-lg px-4 py-12">
        <p className="mb-4 text-muted-foreground">Sign in to see your Vacation Classes registrations.</p>
        <LinkButton href="/login?next=/vacation/mine">Sign in</LinkButton>
      </main>
    );
  if (me.portal !== "student")
    return (
      <main className="mx-auto max-w-lg px-4 py-12">
        <p className="text-muted-foreground">This page is for students.</p>
      </main>
    );
  if (state.pending || state.error) return <div className="p-8"><PageLoading state={state} /></div>;

  const rows = query.data ?? [];
  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-bold">My Vacation Classes</h1>
      <AddSubjectsDialog reg={adding} onClose={() => setAdding(null)} />
      {rows.length === 0 && <p className="text-muted-foreground">You haven&apos;t registered for a vacation batch yet.</p>}
      <ReferralShare referral={rows.find((r) => r.my_referral)?.my_referral} />
      {(incentives.data ?? []).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Incentives</CardTitle>
            <CardDescription>Gifts such as free internet data for this batch.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {(incentives.data ?? []).map((a) => (
              <p key={a.id}>
                {a.incentive_name}
                {a.quantity != null ? ` · ${a.quantity} ${a.unit ?? ""}` : ""} · {a.status === "issued" ? "Issued" : a.status === "cancelled" ? "Cancelled" : "Waiting"}
                {a.reference ? ` · ${a.reference}` : ""}
              </p>
            ))}
          </CardContent>
        </Card>
      )}
      {rows.map((r) => {
        const st = STATUS[r.status as keyof typeof STATUS] ?? ["pending", r.status];
        return (
          <Card key={r.id}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                <span>{r.bundle_name ?? `${r.subject_names.length} subjects`}</span>
                <StatusBadge status={st[0]}>{st[1]}</StatusBadge>
              </CardTitle>
              <CardDescription>
                {fmtMoney(r.amount_minor / 100, r.currency)} · {[r.class_name, r.programme_name].filter(Boolean).join(" · ") || (r.join_code_waiting ? "Waiting for your join code" : "No class yet")} · {fmtDateTime(r.created_at)}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>{r.subject_names.join(", ")}</p>
              <GroupLinkButtons links={r.group_links ?? []} />
              {r.payment && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-muted-foreground">{PAYMENT_LABEL[r.payment.method as PaymentMethod]} · {r.payment.reference}</p>
                  <MyReceipt reg={r} />
                </div>
              )}
              <AddedSubjects
                rows={(r.additions ?? []).map((a) => ({ id: a.id, names: a.subject_names, amount: fmtMoney(a.amount_minor / 100, a.currency), status: a.status, at: a.added_at ?? a.created_at, method: a.payment?.method, reference: a.payment?.reference, failed: a.latest_payment?.status === "failed" }))}
              />
              {r.status === "paid" && !r.refund_requested_at && !r.join_code_waiting && (
                <Button size="sm" onClick={() => setAdding(r)}>
                  <Plus /> Add subjects
                </Button>
              )}
              {r.status === "awaiting_payment" && !r.bulk_order_id && (
                <div className="space-y-2">
                  {r.latest_payment?.status === "pending" && <p className="text-muted-foreground">A payment is waiting for your approval. If you approved it, it shows here once the payment partner confirms it.</p>}
                  {r.latest_payment?.status === "failed" && <p className="text-destructive">Your last payment wasn&apos;t approved. Try again.</p>}
                  <LinkButton href="/vacation/register" size="sm">
                    Finish payment
                  </LinkButton>
                </div>
              )}
              {r.status === "awaiting_payment" && r.bulk_order_id && <p className="text-muted-foreground">You were registered in a group. The person who registered the group pays for it.</p>}
              {r.join_code_waiting && (
                <div className="space-y-2">
                  {r.join_code && (
                    <p>
                      Your join code: <span className="tabular-nums text-base font-semibold tracking-wider" data-no-translate>{r.join_code}</span>
                    </p>
                  )}
                  <LinkButton href="/vacation/join" variant="outline" size="sm">
                    Enter join code
                  </LinkButton>
                </div>
              )}
              {(r.refunds ?? []).map((f) => (
                <p key={f.id} className={cn("text-muted-foreground", { "text-emerald-700 dark:text-emerald-400": f.status === "completed" })}>
                  {REFUND_REASON[f.reason] ?? "Refund"} · {fmtMoney(f.amount_minor / 100, f.currency)} · {f.status === "failed" || f.status === "manual" ? "being arranged by the coordinator" : (REFUND_STATE[f.status] ?? f.status)}
                </p>
              ))}
              {r.status === "paid" && !r.refund_requested_at && (
                <div className="space-y-2 border-t pt-3">
                  <Field label="Ask for a refund" hint="The coordinator decides. If it is granted, you leave the vacation class. Records stay.">
                    <Textarea rows={2} value={reason[r.id] ?? ""} onChange={(e) => setReason((x) => ({ ...x, [r.id]: e.target.value }))} />
                  </Field>
                  <Button
                    variant="outline"
                    disabled={busy === r.id}
                    onClick={async () => {
                      setBusy(r.id);
                      try {
                        await requestVacationRefund(r.id, reason[r.id]?.trim() || undefined);
                        toast.success("Refund requested");
                        void query.refetch();
                      } catch (e) {
                        toast.error(e instanceof ApiError ? e.message : "The refund couldn't be requested.");
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    Request refund
                  </Button>
                </div>
              )}
              {r.refund_requested_at && r.status === "paid" && <p className="text-muted-foreground">Refund requested. The coordinator will grant or refuse it.</p>}
            </CardContent>
          </Card>
        );
      })}
    </main>
  );
}

/** The receipt again, to print or save (spec section 49.1.4). */
function MyReceipt({ reg }: { reg: VacationRegistrationRow }) {
  const platform = usePlatformInfo();
  const data = registrationReceipt(reg, (minor) => fmtMoney(minor / 100, reg.currency), { name: platform.name, supportEmail: platform.supportEmail });
  return <ReceiptActions data={data} />;
}
