"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { PageLoading } from "@/components/api/load-state";
import { NoBatch } from "@/components/vacation/no-batch";
import { VacationGuard } from "@/components/vacation/vacation-guard";
import { PaymentsList, UnpaidList } from "@/components/vacation/payments";
import { usesApi } from "@/lib/api/mode";
import { useUnpaid, useVacationPayments, type PaymentFilters } from "@/lib/api/vacation-payments";
import { useScope } from "@/lib/session";
import { loadState } from "@/lib/sources/load";

/** The payments audit and the people who haven't paid yet (spec section 49.1.4.4). The server keeps both. */
export default function VacationPaymentsPage() {
  return (
    <VacationGuard>
      {usesApi("school") ? (
        <Suspense>
          <ServerPayments />
        </Suspense>
      ) : (
        <>
          <PageHeader title="Payments & Reminders" breadcrumbs={[{ label: "Vacation Classes", href: "/school/vacation" }, { label: "Payments & Reminders" }]} />
          <EmptyState title="Not in the demo" description="What the payment partners said about each payment, and reminders to finish paying, come from the live server." />
        </>
      )}
    </VacationGuard>
  );
}

function ServerPayments() {
  const { schoolId, sessionId } = useScope();
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") === "unpaid" ? "unpaid" : "transactions";
  const [filters, setFilters] = useState<PaymentFilters>({ page: 1 });
  const payments = useVacationPayments(schoolId, sessionId, filters);
  const unpaid = useUnpaid(schoolId, sessionId);

  if (schoolId && !sessionId) return <NoBatch />;
  return (
    <>
      <PageHeader
        title="Payments & Reminders"
        description="Every attempt to pay with what the payment partner said about it, and the people who registered but haven't paid."
        breadcrumbs={[{ label: "Vacation Classes", href: "/school/vacation" }, { label: "Payments & Reminders" }]}
      />
      <Tabs value={tab} onValueChange={(t) => router.replace(t === "unpaid" ? "?tab=unpaid" : "?")}>
        <TabsList className="mb-4">
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
          <TabsTrigger value="unpaid">{unpaid.query.data ? `Not paid yet (${unpaid.query.data.rows.length})` : "Not paid yet"}</TabsTrigger>
        </TabsList>
        <TabsContent value="transactions">
          {payments.isPending ? (
            <PageLoading state={loadState(true, payments)} />
          ) : payments.error && !payments.data ? (
            <PageLoading state={loadState(true, payments)} />
          ) : (
            <PaymentsList page={payments.data} loading={payments.isFetching} filters={filters} onFilters={setFilters} timeline={{ schoolId, sessionId }} />
          )}
        </TabsContent>
        <TabsContent value="unpaid">
          {!unpaid.query.data ? (
            <PageLoading state={loadState(true, unpaid.query)} />
          ) : (
            <UnpaidList
              page={unpaid.query.data}
              pending={unpaid.remind.isPending || unpaid.setAuto.isPending}
              onRemind={async (ids, channels) => {
                const r = await unpaid.remind.mutateAsync({ registration_ids: ids, channels });
                const sent = [r.sms ? `${r.sms} ${r.sms === 1 ? "text" : "texts"}` : null, r.email ? `${r.email} ${r.email === 1 ? "email" : "emails"}` : null].filter(Boolean).join(" and ");
                if (sent) toast.success(`Sent ${sent}${r.skipped ? `. ${r.skipped} skipped: reminded in the last hour, or nothing to send to.` : ""}`);
                else toast.info("Nothing was sent: they were reminded in the last hour, or have no phone or email to send to.");
              }}
              onAuto={async (enabled) => void (await unpaid.setAuto.mutateAsync(enabled))}
              onFollowUp={async (id, outcome, note) => void (await unpaid.followUp.mutateAsync({ id, outcome, note }))}
            />
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
