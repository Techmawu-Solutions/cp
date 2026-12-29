"use client";

import { bundleName } from "@/lib/vacation-rules";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AddedSubjects, DemoAddSubjects } from "@/components/vacation/add-subjects";
import type { VacationRegistration } from "@/lib/types";
import { ServerVacationMine } from "@/components/vacation/server-mine";
import { GroupLinkButtons } from "@/components/vacation/group-links";
import { ReferralShare } from "@/components/vacation/referral";
import { studentClassName } from "@/lib/vacation-overflow";
import { groupLinksFor } from "@/lib/group-links";
import { API_MODE } from "@/lib/api/mode";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/common/status-badge";
import { useCurrentUser } from "@/lib/session";
import { useStore } from "@/lib/store";
import { PAYMENT_LABEL, fmtMoney, myReferral } from "@/lib/vacation";
import { fmtDateTime } from "@/lib/helpers";

const STATUS = { paid: ["active", "Paid"], awaiting_payment: ["pending", "Awaiting payment"], cancelled: ["cancelled", "Cancelled"], refunded: ["archived", "Refunded"] } as const;

/** A student's own vacation registrations, incentives and refund requests. */
export default function VacationMinePage() {
  if (!API_MODE) return <DemoMine />;
  return <ServerVacationMine />;
}

function DemoMine() {
  const me = useCurrentUser();
  const registrations = useStore((s) => s.vacationRegistrations);
  const awards = useStore((s) => s.vacationIncentiveAwards);
  const incentives = useStore((s) => s.vacationIncentives);
  const classes = useStore((s) => s.classes);
  const programmes = useStore((s) => s.programmes);
  const codes = useStore((s) => s.vacationReferralCodes);
  const schools = useStore((s) => s.schools);
  const sessions = useStore((s) => s.academicSessions);
  const subjects = useStore((s) => s.subjects);
  const [adding, setAdding] = useState<VacationRegistration | null>(null);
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
  const rows = registrations.filter((r) => r.userId === me.user.id);
  const subjectNames = (ids: string[]) => ids.flatMap((id) => subjects.find((x) => x.id === id)?.name ?? []);
  const referral = rows.map((r) => myReferral({ vacationReferralCodes: codes, vacationRegistrations: registrations, schools, academicSessions: sessions }, r)).find(Boolean);
  const mine = awards.filter((a) => rows.some((r) => r.id === a.registrationId));
  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-bold">My Vacation Classes</h1>
      <DemoAddSubjects reg={adding} onClose={() => setAdding(null)} />
      <ReferralShare referral={referral} />
      {rows.length === 0 && <EmptyState title="You haven't registered for a vacation batch yet." />}
      {mine.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Incentives</CardTitle>
            <CardDescription>Gifts such as free internet data for this batch.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {mine.map((a) => {
              const incentive = incentives.find((i) => i.id === a.incentiveId);
              return (
                <p key={a.id}>
                  {incentive?.name ?? "Incentive"}
                  {incentive?.quantity != null ? ` · ${incentive.quantity} ${incentive.unit ?? ""}` : ""} · {a.status === "issued" ? "Issued" : a.status === "cancelled" ? "Cancelled" : "Waiting"}
                  {a.reference ? ` · ${a.reference}` : ""}
                </p>
              );
            })}
          </CardContent>
        </Card>
      )}
      {rows.map((r) => {
        const st = STATUS[r.status];
        return (
          <Card key={r.id}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                <span>{bundleName(r.bundleSize) ?? `${r.subjectIds.length} subjects`}</span>
                <StatusBadge status={st[0]}>{st[1]}</StatusBadge>
              </CardTitle>
              <CardDescription>
                {fmtMoney(r.amount)} · {[studentClassName(classes, r.classId), programmes.find((p) => p.id === r.programmeId)?.name].filter(Boolean).join(" · ") || "No class yet"} · {fmtDateTime(r.createdAt)}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>{subjectNames(r.subjectIds).join(", ")}</p>
              {r.status === "paid" && <GroupLinkButtons links={groupLinksFor(sessions.find((x) => x.id === r.sessionId)?.batch?.groupLinks ?? [], r.classId, r.programmeId ?? classes.find((c) => c.id === r.classId)?.programmeId)} />}
              {r.payment && (
                <p className="text-muted-foreground">
                  {PAYMENT_LABEL[r.payment.method]} · {r.payment.reference}
                </p>
              )}
              <AddedSubjects rows={(r.additions ?? []).map((a) => ({ id: a.id, names: subjectNames(a.subjectIds), amount: fmtMoney(a.amount), status: "paid", at: a.addedAt, method: a.payment?.method, reference: a.payment?.reference }))} />
              {r.status === "paid" && (
                <Button size="sm" onClick={() => setAdding(r)}>
                  <Plus /> Add subjects
                </Button>
              )}
            </CardContent>
          </Card>
        );
      })}
      <LinkButton href="/student/dashboard" variant="outline">
        Go to dashboard
      </LinkButton>
    </main>
  );
}
