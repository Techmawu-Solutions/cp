"use client";

import { useEffect } from "react";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { ClipboardCheck, Clock, FileText, GraduationCap, Video, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { RequirePermission } from "@/components/layout/app-shell";
import { ScopeAnalytics } from "@/components/analytics/scope-analytics";
import { BreakdownTable } from "@/components/analytics/breakdown-table";
import { UsageChart, ActivityChart } from "@/components/dashboard/charts";
import { StatCard } from "@/components/dashboard/stat-card";
import { SessionBanner } from "@/components/academic/session-banner";
import { PageLoading } from "@/components/api/load-state";
import { AppSelect } from "@/components/common/app-select";
import { usePlatformAnalytics, usePlatformAnalyticsOne, useSchoolAnalytics, useTeacherAnalytics } from "@/lib/api/analytics";
import { useApiCountries } from "@/lib/api/schools";
import { useMe } from "@/lib/api/identity";
import { labelWord } from "@/lib/data/geography";
import { loadState } from "@/lib/sources/load";
import { useCurrentUser, useScope } from "@/lib/session";

function liveOf(d: { daily: unknown; monthly: unknown; weekly: unknown; dau: number; mau: number; submissions: number; courseActivity: number; liveUsage: number; studentActivity: number; teacherActivity: number; bands: { name: string; value: number }[] }) {
  return {
    daily: d.daily as { date: string; label: string; value: number }[],
    monthly: d.monthly as { label: string; value: number }[],
    weekly: d.weekly as { label: string; lessons: number; submissions: number; liveAttendance: number }[],
    dau: d.dau,
    mau: d.mau,
    submissions: d.submissions,
    courseActivity: d.courseActivity,
    liveUsage: d.liveUsage,
    studentActivity: d.studentActivity,
    teacherActivity: d.teacherActivity,
    bands: d.bands,
  };
}

function ServerCountryFilter() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const countries = useApiCountries();
  const scoped = !!useMe().data?.country_scope;
  if (scoped) return null;
  return (
    <AppSelect
      aria-label="Country"
      className="w-56"
      value={params.get("country") ?? "all"}
      onChange={(v) => router.replace(v === "all" ? pathname : `${pathname}?country=${v}`)}
      options={[{ value: "all", label: "All countries" }, ...(countries.data ?? []).map((c) => ({ value: c.id, label: c.name }))]}
    />
  );
}

function useCountryQuery() {
  const picked = useSearchParams().get("country");
  const scoped = useMe().data?.country_scope?.id;
  return scoped ?? picked ?? null;
}

export function ServerSchoolAnalytics() {
  const { schoolId, sessionId } = useScope();
  const q = useSchoolAnalytics(schoolId, sessionId);
  const state = loadState(true, q);
  if (state.pending || state.error || !q.data) return <PageLoading state={state} />;
  const d = q.data;
  return (
    <RequirePermission perm="analytics.school">
      <PageHeader title="School Analytics" description={`${d.school.name} · ${d.session_label}`} />
      <ScopeAnalytics scopeKey={`school-${d.school.id}`} agg={d} showSchools={false} live={liveOf(d)} />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Average score by class</CardTitle>
            <CardDescription>Across all graded assessments</CardDescription>
          </CardHeader>
          <CardContent>
            <UsageChart data={d.by_class} series={[{ key: "average", label: "Average %" }]} percent height={260} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Average score by programme</CardTitle>
          </CardHeader>
          <CardContent>
            <UsageChart data={d.by_programme} series={[{ key: "average", label: "Average %", color: "var(--chart-2)" }]} percent height={260} />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Average score by subject</CardTitle>
          </CardHeader>
          <CardContent>
            <UsageChart data={d.by_subject} series={[{ key: "average", label: "Average %", color: "var(--chart-4)" }]} layout="vertical" percent height={Math.max(220, d.by_subject.length * 30)} />
          </CardContent>
        </Card>
      </div>
    </RequirePermission>
  );
}

export function ServerTeacherAnalytics() {
  const { schoolId, sessionId } = useScope();
  const q = useTeacherAnalytics(schoolId, sessionId);
  const state = loadState(true, q);
  if (state.pending || state.error || !q.data) return <PageLoading state={state} />;
  const d = q.data;
  return (
    <>
      <PageHeader title="Analytics" description="Your teaching activity and how your classes are performing." />
      <SessionBanner />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Students taught" value={d.students} icon={Users} tone="green" />
        <StatCard label="Classes conducted" value={d.classes_conducted} icon={Video} tone="rose" />
        <StatCard label="Live teaching hours" value={d.hours.toFixed(1)} icon={Clock} tone="amber" />
        <StatCard label="Content created" value={d.content} icon={FileText} tone="blue" />
        <StatCard label="Assessments created" value={d.assessments} icon={ClipboardCheck} tone="violet" />
        <StatCard label="Grades entered" value={d.graded} icon={GraduationCap} tone="teal" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Class performance</CardTitle>
            <CardDescription>Average score and pass rate by class</CardDescription>
          </CardHeader>
          <CardContent>
            <UsageChart data={d.courses} series={[{ key: "average", label: "Average %" }, { key: "pass", label: "Pass rate %" }]} percent height={280} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Content completion</CardTitle>
            <CardDescription>Share of published content completed by each class</CardDescription>
          </CardHeader>
          <CardContent>
            <UsageChart data={d.courses} series={[{ key: "completion", label: "Completion %", color: "var(--chart-2)" }]} percent height={280} />
          </CardContent>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Student engagement</CardTitle>
            <CardDescription>Lesson completions in your courses, last 30 days</CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityChart data={d.daily} series={[{ key: "value", label: "Lesson completions" }]} height={220} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export function ServerGlobalAnalytics() {
  const me = useCurrentUser();
  const apiMe = useMe();
  const router = useRouter();
  const scope = apiMe.data?.country_scope?.id ?? me?.countryScope;
  useEffect(() => {
    if (scope) router.replace(`/super-admin/analytics/countries/${scope}`);
  }, [scope, router]);
  const q = usePlatformAnalytics("global");
  const state = loadState(!scope, q);
  if (scope) return null;
  if (state.pending || state.error || !q.data) return <PageLoading state={state} />;
  const d = q.data;
  const rows = d.breakdown.map((c) => ({ ...c, href: `/super-admin/analytics/countries/${c.id}` }));
  return (
    <RequirePermission perm="analytics.global">
      <PageHeader title="Global Analytics" description="Platform usage in every country. Select a country for its national view, then drill down to regions, districts and schools." breadcrumbs={[{ label: "Analytics" }, { label: "Global" }]} />
      <ScopeAnalytics scopeKey="global" agg={d} live={liveOf(d)} breakdownTitle="Countries" breakdown={<BreakdownTable rows={rows} entity="Country" filename="global-by-country" />} />
    </RequirePermission>
  );
}

export function ServerCountriesAnalytics() {
  const q = usePlatformAnalytics("countries");
  const state = loadState(true, q);
  if (state.pending || state.error || !q.data) return <PageLoading state={state} />;
  const rows = q.data.breakdown.map((c) => ({ ...c, href: `/super-admin/analytics/countries/${c.id}` }));
  return (
    <RequirePermission perm="analytics.global">
      <PageHeader title="Country Analytics" description="Compare the countries the platform serves. Select a country for its national view." breadcrumbs={[{ label: "Analytics", href: "/super-admin/analytics" }, { label: "Countries" }]} />
      <Card className="mb-4">
        <CardHeader>
          <CardTitle>Engagement by country</CardTitle>
        </CardHeader>
        <CardContent>
          <UsageChart data={[...rows].sort((a, b) => b.engagement - a.engagement).map((r) => ({ label: r.name, engagement: r.engagement }))} series={[{ key: "engagement", label: "Engagement" }]} layout="vertical" height={220} percent />
        </CardContent>
      </Card>
      <BreakdownTable rows={rows} entity="Country" filename="countries" />
    </RequirePermission>
  );
}

export function ServerCountryAnalytics() {
  const { id } = useParams<{ id: string }>();
  const countries = useApiCountries();
  const opaque = countries.data?.find((c) => c.id === id || c.code.toLowerCase() === id.toLowerCase())?.id ?? id;
  const q = usePlatformAnalyticsOne("countries", countries.data ? opaque : null);
  const scoped = !!useMe().data?.country_scope;
  const state = loadState(true, q, countries);
  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!q.data) return <EmptyState title="Country not found" />;
  const d = q.data;
  const country = d.country;
  const plural = country ? `${country.region_label}s` : "Regions";
  const rows = d.breakdown.map((r) => ({ ...r, href: `/super-admin/analytics/regions/${r.id}` }));
  return (
    <RequirePermission perm={["analytics.national", "analytics.global"]}>
      <PageHeader
        title={d.title}
        description={country ? `Platform usage across ${country.name}. Select one to drill down.` : d.title}
        breadcrumbs={[{ label: "Analytics", href: "/super-admin/analytics" }, ...(scoped ? [] : [{ label: "Countries", href: "/super-admin/analytics/countries" }]), { label: country?.name ?? d.title }]}
      />
      <ScopeAnalytics scopeKey={`country-${opaque}`} agg={d} live={liveOf(d)} breakdownTitle={plural} breakdown={<BreakdownTable rows={rows} entity={country?.region_label ?? "Region"} filename={`${country?.name ?? "country"}-by-region`} />} />
    </RequirePermission>
  );
}

export function ServerRegionsAnalytics() {
  const countryId = useCountryQuery();
  const q = usePlatformAnalytics("regions", countryId);
  const state = loadState(true, q);
  if (state.pending || state.error || !q.data) return <PageLoading state={state} />;
  const d = q.data;
  const rows = d.breakdown.map((r) => ({ ...r, href: `/super-admin/analytics/regions/${r.id}` }));
  const label = d.country ? `${d.country.region_label}s` : "Regions";
  return (
    <RequirePermission perm={["analytics.region", "analytics.national", "analytics.global"]}>
      <PageHeader title={d.title} description="Compare places that have a school. Select one for its breakdown." breadcrumbs={[{ label: "Analytics", href: "/super-admin/analytics" }, { label: "Regions" }]} actions={<ServerCountryFilter />} />
      <Card className="mb-4">
        <CardHeader>
          <CardTitle>Engagement by {d.country ? labelWord(d.country.region_label) : "region"}</CardTitle>
        </CardHeader>
        <CardContent>
          <UsageChart data={[...rows].sort((a, b) => b.engagement - a.engagement).map((r) => ({ label: r.name, engagement: r.engagement }))} series={[{ key: "engagement", label: "Engagement" }]} layout="vertical" height={Math.max(220, rows.length * 22)} percent />
        </CardContent>
      </Card>
      <BreakdownTable rows={rows} entity={d.country?.region_label ?? "Region"} filename={d.country ? `${d.country.name}-${labelWord(label)}` : "regions"} />
    </RequirePermission>
  );
}

export function ServerRegionAnalytics() {
  const { id } = useParams<{ id: string }>();
  const q = usePlatformAnalyticsOne("regions", id);
  const state = loadState(true, q);
  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!q.data) return <EmptyState title="Region not found" />;
  const d = q.data;
  const country = d.country;
  const rows = d.breakdown.map((r) => ({ ...r, href: `/super-admin/analytics/districts/${r.id}` }));
  return (
    <RequirePermission perm={["analytics.region", "analytics.national", "analytics.global"]}>
      <PageHeader
        title={d.title}
        description={country ? `${country.name}${d.place?.capital ? ` · capital: ${d.place.capital}` : ""}` : d.title}
        breadcrumbs={[{ label: "Analytics", href: "/super-admin/analytics" }, ...(country ? [{ label: country.name, href: `/super-admin/analytics/countries/${country.id}` }] : []), { label: d.place?.name ?? d.title }]}
      />
      <ScopeAnalytics scopeKey={`region-${id}`} agg={d} live={liveOf(d)} breakdownTitle={country ? `${country.district_label}s` : "Districts"} breakdown={<BreakdownTable rows={rows} entity={country?.district_label ?? "District"} filename={`${d.place?.name ?? "region"}-districts`} />} />
    </RequirePermission>
  );
}

export function ServerDistrictsAnalytics() {
  const countryId = useCountryQuery();
  const q = usePlatformAnalytics("districts", countryId);
  const state = loadState(true, q);
  if (state.pending || state.error || !q.data) return <PageLoading state={state} />;
  const d = q.data;
  const rows = d.breakdown.map((r) => ({ ...r, href: `/super-admin/analytics/districts/${r.id}` }));
  return (
    <RequirePermission perm={["analytics.district", "analytics.region", "analytics.national", "analytics.global"]}>
      <PageHeader title={d.title} description="Select one to see its schools." breadcrumbs={[{ label: "Analytics", href: "/super-admin/analytics" }, { label: "Districts" }]} actions={<ServerCountryFilter />} />
      <BreakdownTable rows={rows} entity={d.country?.district_label ?? "District"} filename={d.country ? `${d.country.name}-districts` : "districts"} />
    </RequirePermission>
  );
}

export function ServerDistrictAnalytics() {
  const { id } = useParams<{ id: string }>();
  const q = usePlatformAnalyticsOne("districts", id);
  const state = loadState(true, q);
  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!q.data) return <EmptyState title="District not found" />;
  const d = q.data;
  const country = d.country;
  const rows = d.breakdown.map((r) => ({ ...r, href: `/super-admin/analytics/schools/${r.id}` }));
  return (
    <RequirePermission perm={["analytics.district", "analytics.region", "analytics.national", "analytics.global"]}>
      <PageHeader
        title={d.title}
        description={`${country?.district_label ?? "District"}${d.place?.region ? ` · ${d.place.region.name}` : ""}${country ? `, ${country.name}` : ""} · ${d.schools} schools`}
        breadcrumbs={[
          { label: "Analytics", href: "/super-admin/analytics" },
          ...(country ? [{ label: country.name, href: `/super-admin/analytics/countries/${country.id}` }] : []),
          ...(d.place?.region ? [{ label: d.place.region.name, href: `/super-admin/analytics/regions/${d.place.region.id}` }] : []),
          { label: d.place?.name ?? d.title },
        ]}
      />
      <ScopeAnalytics scopeKey={`district-${id}`} agg={d} live={liveOf(d)} breakdownTitle="Schools" breakdown={<BreakdownTable rows={rows} entity="School" filename={`${d.place?.name ?? "district"}-schools`} showSchools={false} />} />
    </RequirePermission>
  );
}

export function ServerSchoolsAnalytics() {
  const countryId = useCountryQuery();
  const q = usePlatformAnalytics("schools", countryId);
  const state = loadState(true, q);
  if (state.pending || state.error || !q.data) return <PageLoading state={state} />;
  const d = q.data;
  const rows = d.breakdown.map((r) => ({ ...r, href: `/super-admin/analytics/schools/${r.id}` }));
  return (
    <RequirePermission perm={["analytics.school", "analytics.national", "analytics.global"]}>
      <PageHeader title={d.title} description="Compare schools." breadcrumbs={[{ label: "Analytics", href: "/super-admin/analytics" }, { label: "Schools" }]} actions={<ServerCountryFilter />} />
      <BreakdownTable rows={rows} entity="School" filename="schools-analytics" showSchools={false} />
    </RequirePermission>
  );
}

export function ServerPlatformSchoolAnalytics() {
  const { id } = useParams<{ id: string }>();
  const q = usePlatformAnalyticsOne("schools", id);
  const state = loadState(true, q);
  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!q.data) return <EmptyState title="School not found" />;
  const d = q.data;
  const country = d.country;
  return (
    <RequirePermission perm={["analytics.school", "analytics.national", "analytics.global"]}>
      <PageHeader
        title={d.title}
        description="School performance"
        breadcrumbs={[
          { label: "Analytics", href: "/super-admin/analytics" },
          ...(country ? [{ label: country.name, href: `/super-admin/analytics/countries/${country.id}` }] : []),
          ...(d.place?.region ? [{ label: d.place.region.name, href: `/super-admin/analytics/regions/${d.place.region.id}` }] : []),
          ...(d.place?.district ? [{ label: d.place.district.name, href: `/super-admin/analytics/districts/${d.place.district.id}` }] : []),
          { label: d.place?.short_name ?? d.title },
        ]}
      />
      <ScopeAnalytics scopeKey={`school-${id}`} agg={d} live={liveOf(d)} showSchools={false} />
    </RequirePermission>
  );
}
