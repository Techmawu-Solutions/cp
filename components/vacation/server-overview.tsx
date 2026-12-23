"use client";

import Link from "next/link";
import { AlertTriangle, Banknote, Clock, ExternalLink, UserCheck, UserPlus, Users } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { LinkButton } from "@/components/common/link-button";
import { StatusBadge } from "@/components/common/status-badge";
import { StatCard } from "@/components/dashboard/stat-card";
import { ActivityChart, ChartLegend, CHART_COLORS, DonutChart, UsageChart } from "@/components/dashboard/charts";
import { PageLoading } from "@/components/api/load-state";
import { NoBatch } from "@/components/vacation/no-batch";
import { useServerVacationOverview } from "@/lib/api/vacation-overview";
import { PAYMENT_LABEL, fmtMoney } from "@/lib/vacation";
import { useScope } from "@/lib/session";
import { fmtAgo } from "@/lib/helpers";
import { loadState } from "@/lib/sources/load";
import type { PaymentMethod } from "@/lib/types";

/** Vacation coordinator overview on the server (spec section 49.1.6). */
export function ServerOverview() {
  const { schoolId, sessionId } = useScope();
  const query = useServerVacationOverview(schoolId, sessionId);
  const page = query.data;
  if (schoolId && !sessionId) return <NoBatch />;
  if (!page) return <PageLoading state={loadState(true, query)} />;
  const money = (minor: number) => fmtMoney(minor / 100, page.currency);
  const byDay = page.revenue_by_day.map((d) => ({ label: d.label, value: d.amount_minor / 100 }));
  const byMethod = page.payment_methods.map((m) => ({ name: PAYMENT_LABEL[m.method as PaymentMethod] ?? m.method, value: m.amount_minor / 100 }));
  const bySubject = page.enrolments_by_subject.map((s) => ({ label: s.name, students: s.students }));

  return (
    <>
      <PageHeader
        title="Vacation Classes"
        description="Registrations, payments and teaching, for students from any school or none."
        actions={
          <LinkButton href="/vacation" variant="outline" target="_blank">
            <ExternalLink /> View landing page
          </LinkButton>
        }
      />
      {page.unmatched > 0 && (
        <Card className="mb-4 border-amber-500/40 bg-amber-500/5">
          <CardContent className="flex flex-wrap items-center gap-3 text-sm">
            <AlertTriangle className="size-5 text-amber-600" />
            <span className="flex-1">
              <strong>{page.unmatched} subject classes</strong> have paid students but no teacher yet.
            </span>
            <LinkButton href="/school/vacation/matching" size="sm">
              Match teachers
            </LinkButton>
          </CardContent>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Registrations" value={page.registrations} icon={Users} />
        <StatCard label="Paid" value={page.paid} icon={UserCheck} tone="green" />
        <StatCard label="Awaiting payment" value={page.awaiting_payment} icon={Clock} tone="amber" href="/school/vacation/registrations" />
        <StatCard label="Revenue" value={money(page.revenue_minor)} icon={Banknote} tone="teal" />
        <StatCard label="New to the platform" value={page.new_students} icon={UserPlus} tone="violet" hint={`${page.existing_students} from partner schools`} />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Revenue</CardTitle>
            <CardDescription>{`Payments received, last 14 days (${page.currency})`}</CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityChart data={byDay} series={[{ key: "value", label: page.currency, color: "var(--chart-3)" }]} height={230} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Payment methods</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <DonutChart data={byMethod} centerLabel={page.currency} height={170} />
            <ChartLegend items={byMethod.map((m, i) => ({ label: m.name, color: CHART_COLORS[i]!, value: fmtMoney(m.value, page.currency) }))} />
          </CardContent>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Enrolments by subject</CardTitle>
          </CardHeader>
          <CardContent>
            <UsageChart data={bySubject} series={[{ key: "students", label: "Students" }]} layout="vertical" height={Math.max(220, bySubject.length * 30)} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Bundles</CardTitle>
            <CardAction>
              <Link href="/school/vacation/pricing" className="text-xs text-primary hover:underline">
                Manage
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-2">
            {page.bundles.map((b) => (
              <div key={b.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate" data-no-translate>
                  {b.name}
                </span>
                <span className="shrink-0 text-muted-foreground tabular-nums">{b.sold} sold</span>
              </div>
            ))}
            <div className="flex items-center justify-between gap-2 border-t pt-2 text-sm">
              <span>Individual subjects</span>
              <span className="text-muted-foreground tabular-nums">{page.individual_sold} sold</span>
            </div>
          </CardContent>
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Latest registrations</CardTitle>
          <CardAction>
            <Link href="/school/vacation/registrations" className="text-xs text-primary hover:underline">
              All registrations
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent className="divide-y">
          {page.latest.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
              <span className="min-w-0 flex-1">
                <span className="font-medium" data-no-translate>
                  {r.name}
                </span>
                <span className="text-muted-foreground">
                  {" "}
                  · <span data-no-translate>{r.class_name}</span> · <span data-no-translate>{r.home_school_name ?? "No school listed"}</span>
                </span>
              </span>
              <span className="tabular-nums">{money(r.amount_minor)}</span>
              <StatusBadge status={r.status === "paid" ? "active" : r.status === "awaiting_payment" ? "pending" : "cancelled"}>{r.status === "paid" ? "Paid" : r.status === "awaiting_payment" ? "Awaiting payment" : "Cancelled"}</StatusBadge>
              <span className="w-24 text-right text-xs text-muted-foreground">{fmtAgo(r.created_at)}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
