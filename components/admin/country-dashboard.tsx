"use client";

import { useMemo } from "react";
import Link from "next/link";
import { AlertTriangle, Clock, Plus, School, Sun, Upload, UserPlus, Users, UserSquare2, Activity } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { LinkButton } from "@/components/common/link-button";
import { StatusBadge } from "@/components/common/status-badge";
import { SchoolLogo } from "@/components/common/user-avatar";
import { EmptyState } from "@/components/common/empty-state";
import { StatCard } from "@/components/dashboard/stat-card";
import { UsageChart } from "@/components/dashboard/charts";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/lib/session";
import { aggregate, byRegion } from "@/lib/analytics";
import { countryById, labelWord, locationLabel } from "@/lib/data/geography";
import { missingProfileFields } from "@/lib/school-profile";
import { logsInCountry, schoolInCountry } from "@/lib/country-scope";
import { vacationRunsIn } from "@/lib/vacation";
import { fmtNumber, greeting } from "@/lib/helpers";
import type { ID, School as SchoolRow } from "@/lib/types";

/**
 * What a school still needs from its country administrator: activating, or its official
 * details. A missing administrator is shown alongside, not counted on its own.
 */
function needsOf(school: SchoolRow, hasAdmin: boolean): string[] {
  const out: string[] = [];
  if (school.status === "pending") out.push("Awaiting activation");
  if (missingProfileFields(school).length > 0) out.push("Profile incomplete");
  if (out.length > 0 && !hasAdmin) out.push("No administrator");
  return out;
}

/** Home page for a country administrator (spec section 9.2): their country's schools and what needs doing. */
export function CountryDashboard({ countryId }: { countryId: ID }) {
  const db = useStore();
  const me = useCurrentUser();
  const country = countryById(countryId);
  const schools = useMemo(() => db.schools.filter((s) => s.status !== "archived" && schoolInCountry(s, countryId)), [db.schools, countryId]);
  const agg = useMemo(() => aggregate(db, schools), [db, schools]);
  const regions = useMemo(() => byRegion(db, countryId).filter((r) => r.schools > 0).sort((a, b) => b.students - a.students), [db, countryId]);
  const admins = useMemo(() => new Set(db.users.filter((u) => u.roleId === "role_school_admin" && u.status !== "disabled" && u.schoolId).map((u) => u.schoolId!)), [db.users]);
  const todo = useMemo(
    () =>
      schools
        .map((s) => ({ school: s, needs: needsOf(s, admins.has(s.id)) }))
        .filter((x) => x.needs.length > 0)
        .sort((a, b) => b.needs.length - a.needs.length || a.school.name.localeCompare(b.school.name)),
    [schools, admins],
  );
  const logs = useMemo(() => (me ? logsInCountry(db.auditLogs, db.schools, countryId, me.user.id) : []), [db.auditLogs, db.schools, countryId, me]);
  if (!country || !me) return null;
  const regionWord = labelWord(country.regionLabel);

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${me.user.name.split(" ")[0]}`}
        description={`The schools you look after in ${country.name}: adding them, keeping their details up to date and following how they use the platform.`}
        actions={
          me.can("schools.create") && (
            <>
              <LinkButton href="/super-admin/schools/new">
                <Plus /> Add School
              </LinkButton>
              <LinkButton href="/super-admin/schools/import" variant="outline">
                <Upload /> Import Schools
              </LinkButton>
            </>
          )
        }
      />

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Schools" value={fmtNumber(agg.schools)} icon={School} hint={`${fmtNumber(agg.activeSchools)} active`} href="/super-admin/schools" />
        <StatCard label="Awaiting activation" value={fmtNumber(schools.filter((s) => s.status === "pending").length)} icon={Clock} tone="amber" href="/super-admin/schools" />
        <StatCard label="Need attention" value={fmtNumber(todo.length)} icon={AlertTriangle} tone="rose" hint="awaiting activation or missing details" />
        <StatCard label="Students" value={fmtNumber(agg.students)} icon={Users} tone="green" href="/super-admin/analytics/schools" />
        <StatCard label="Teachers" value={fmtNumber(agg.teachers)} icon={UserSquare2} tone="violet" href="/super-admin/analytics/schools" />
        <StatCard label="Engagement" value={`${agg.engagement}%`} icon={Activity} tone="teal" hint="students active this week" href={`/super-admin/analytics/countries/${countryId}`} />
      </section>
      <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
        <Sun className="size-4" aria-hidden />
        {vacationRunsIn(db.settings, country.id) ? `Vacation Classes runs in ${country.name}. The platform administrator turns it on or off.` : `Vacation Classes doesn't run in ${country.name}. The platform administrator turns it on or off.`}
      </p>

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Schools that need you</CardTitle>
            <CardDescription>Waiting to be activated, or with official details still to fill in.</CardDescription>
          </CardHeader>
          <CardContent>
            {todo.length === 0 ? (
              <EmptyState title="Nothing waiting" description={`Every school in ${country.name} is set up.`} />
            ) : (
              <ul className="divide-y">
                {todo.slice(0, 8).map(({ school, needs }) => (
                  <li key={school.id}>
                    <Link href={`/super-admin/schools/${school.id}`} className="flex items-center gap-3 rounded-lg px-1 py-2.5 hover:bg-muted">
                      <SchoolLogo name={school.name} color={school.logoColor} src={school.logoUrl} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{school.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{locationLabel(school)}</p>
                      </div>
                      <div className="flex flex-wrap justify-end gap-1">
                        {needs.map((n) => (
                          <StatusBadge key={n} tone={n === "No administrator" ? "red" : "amber"} dot={false}>
                            {n}
                          </StatusBadge>
                        ))}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {todo.length > 8 && (
              <p className="mt-2 text-xs text-muted-foreground">
                {`And ${fmtNumber(todo.length - 8)} more.`} <Link href="/super-admin/schools" className="text-primary hover:underline">See all schools</Link>
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <CardAction>
              <Link href="/super-admin/audit-logs" className="text-xs text-primary hover:underline">
                Audit logs
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <RecentActivity logs={logs} limit={7} />
          </CardContent>
        </Card>
      </section>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>{`Students by ${regionWord}`}</CardTitle>
          <CardDescription>{`Enrolled students in each ${regionWord} with schools on the platform.`}</CardDescription>
          <CardAction>
            <Link href={`/super-admin/analytics/countries/${countryId}`} className="text-xs text-primary hover:underline">
              National analytics
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent>
          {regions.length === 0 ? (
            <EmptyState title="No schools yet" description="Add the first school to see figures here." action={<LinkButton href="/super-admin/schools/new"><UserPlus /> Add School</LinkButton>} />
          ) : (
            <UsageChart data={regions.map((r) => ({ label: r.region.name, students: r.students }))} series={[{ key: "students", label: "Students" }]} layout="vertical" height={Math.max(200, regions.length * 32)} />
          )}
        </CardContent>
      </Card>
    </>
  );
}
