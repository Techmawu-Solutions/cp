"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/common/app-select";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { PageLoading } from "@/components/api/load-state";
import { Field } from "@/components/forms/field";
import { PaymentsList } from "@/components/vacation/payments";
import { usesApi } from "@/lib/api/mode";
import { usePaystackCheck, usePlatformPayments, type PaymentFilters, type PaystackReport } from "@/lib/api/vacation-payments";
import { useServerVacationClasses } from "@/lib/api/vacation-classes";
import { errorText } from "@/lib/errors";
import { fmtMoney } from "@/lib/vacation";
import { loadState } from "@/lib/sources/load";

const ISSUE_LABEL: Record<string, string> = {
  paystack_only: "Paystack took it; there is no record of it here",
  ours_only: "Paid here; Paystack has no such payment",
  status: "Paid here; Paystack says it didn't go through",
  amount: "Paystack took a different amount",
  not_applied: "Paystack took it; it couldn't be applied here",
};

/** Vacation Classes payments in every country, and the check against Paystack's own list (spec section 49.1.4.4). */
export default function PlatformPaymentsPage() {
  if (!usesApi("schools")) {
    return (
      <>
        <PageHeader title="Vacation Payments" breadcrumbs={[{ label: "Vacation Classes", href: "/super-admin/vacation" }, { label: "Payments" }]} />
        <EmptyState title="Not in the demo" description="The payments audit comes from the live server." />
      </>
    );
  }
  return <ServerPlatformPayments />;
}

function ServerPlatformPayments() {
  const [filters, setFilters] = useState<PaymentFilters>({ page: 1 });
  const payments = usePlatformPayments(filters);
  const countries = useServerVacationClasses();
  const on = (countries.query.data ?? []).filter((c) => c.enabled);
  return (
    <>
      <PageHeader title="Vacation Payments" description="Payments for Vacation Classes in every country, with what the payment partners said." breadcrumbs={[{ label: "Vacation Classes", href: "/super-admin/vacation" }, { label: "Payments" }]} />
      <PaystackCheck />
      {payments.isPending ? (
        <PageLoading state={loadState(true, payments)} />
      ) : payments.error && !payments.data ? (
        <PageLoading state={loadState(true, payments)} />
      ) : (
        <PaymentsList
          page={payments.data}
          loading={payments.isFetching}
          filters={filters}
          onFilters={setFilters}
          timeline={{ schoolId: null, sessionId: null }}
          extraToolbar={
            <AppSelect
              className="h-8 w-44"
              aria-label="Country"
              value={filters.country ?? "__all"}
              onChange={(v) => setFilters({ ...filters, country: v === "__all" ? undefined : v, page: 1 })}
              options={[{ value: "__all", label: "All countries" }, ...on.map((c) => ({ value: c.country.code, label: c.country.name }))]}
            />
          }
        />
      )}
    </>
  );
}

function PaystackCheck() {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const check = usePaystackCheck();
  const [report, setReport] = useState<PaystackReport | null>(null);
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  const valid = !!from && !!to && days >= 0 && days <= 31;
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle>Check against Paystack</CardTitle>
        <CardDescription>Compares the payments here with Paystack&apos;s own list. A payment Paystack took that was never applied here is applied now. This runs by itself every night for the day before.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="From" htmlFor="ps-from">
            <Input id="ps-from" type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} className="w-40" />
          </Field>
          <Field label="To" htmlFor="ps-to" error={from && to && !valid ? "Up to 31 days, ending on or after the start." : undefined}>
            <Input id="ps-to" type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} className="w-40" />
          </Field>
          <Button
            variant="outline"
            disabled={!valid || check.isPending}
            onClick={() =>
              check.mutateAsync({ from, to }).then(
                (r) => (setReport(r), toast.success(r.issues.length ? `${r.issues.length} ${r.issues.length === 1 ? "difference" : "differences"} found` : "Everything matches")),
                (e: unknown) => toast.error(errorText(e, "The check couldn't be run.")),
              )
            }
          >
            {check.isPending ? "Checking…" : "Run the check"}
          </Button>
        </div>
        {report && (
          <div className="space-y-2 text-sm">
            <p>{`${report.checked} Paystack ${report.checked === 1 ? "payment" : "payments"} looked at · ${report.matched} matched · ${report.applied} applied now`}</p>
            {report.issues.length > 0 && (
              <ul className="divide-y rounded-lg border">
                {report.issues.map((i) => (
                  <li key={`${i.reference}-${i.issue}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span>
                      <span className="tabular-nums text-xs" data-no-translate>
                        {i.reference}
                      </span>
                      <span className="ml-2">{ISSUE_LABEL[i.issue] ?? i.issue}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {[i.ours_amount_minor != null ? `Here ${fmtMoney(i.ours_amount_minor / 100, "GHS")}` : null, i.paystack_amount_minor != null ? `Paystack ${fmtMoney(i.paystack_amount_minor / 100, "GHS")}` : null].filter(Boolean).join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
