"use client";

import { useMemo } from "react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { RequirePermission } from "@/components/layout/app-shell";
import { ScopeAnalytics } from "@/components/analytics/scope-analytics";
import { BreakdownTable } from "@/components/analytics/breakdown-table";
import { useStore } from "@/lib/store";
import { aggregate, schoolStats } from "@/lib/analytics";
import { schoolCodesText } from "@/lib/school-codes";
import { countryById, districtById, regionById, regionTitle } from "@/lib/data/geography";
import { usesApi } from "@/lib/api/mode";
import { ServerDistrictAnalytics } from "@/components/analytics/server-analytics";

/** District analytics (spec section 46). */
export default function DistrictPage() {
  if (usesApi("schools")) return <ServerDistrictAnalytics />;
  return <DemoDistrictPage />;
}

function DemoDistrictPage() {
  const { id } = useParams<{ id: string }>();
  const db = useStore();
  const district = districtById(id);
  const schools = useMemo(() => db.schools.filter((s) => s.districtId === id), [db, id]);
  const agg = useMemo(() => aggregate(db, schools), [db, schools]);
  const rows = useMemo(() => schools.map((s) => ({ ...schoolStats(db, s), schools: 1, activeSchools: s.status === "active" ? 1 : 0, id: s.id, name: s.name, sub: `${schoolCodesText(s)} · ${s.status}`, href: `/super-admin/analytics/schools/${s.id}` })), [db, schools]);
  if (!district) return <EmptyState title="District not found" />;
  const region = regionById(district.regionId)!;
  const country = countryById(region.countryId)!;
  return (
    <RequirePermission perm={["analytics.district", "analytics.region", "analytics.national", "analytics.global"]}>
      <PageHeader
        title={district.name}
        description={`${country.districtLabel} · ${regionTitle(region)}, ${country.name} · ${schools.length} schools`}
        breadcrumbs={[{ label: "Analytics", href: "/super-admin/analytics" }, { label: country.name, href: `/super-admin/analytics/countries/${country.id}` }, { label: region.name, href: `/super-admin/analytics/regions/${region.id}` }, { label: district.name }]}
      />
      <ScopeAnalytics scopeKey={`district-${id}`} agg={agg} breakdownTitle="Schools" breakdown={<BreakdownTable rows={rows} entity="School" filename={`${district.name}-schools`} showSchools={false} />} />
    </RequirePermission>
  );
}
