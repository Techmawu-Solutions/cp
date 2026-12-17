"use client";

import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { LinkButton } from "@/components/common/link-button";
import { EmptyState } from "@/components/common/empty-state";
import { FullPageLoader } from "@/components/common/full-page-loader";
import { DataTable, type Column } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { StatusBadge } from "@/components/common/status-badge";
import { SchoolLogo } from "@/components/common/user-avatar";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/lib/session";
import { schoolCodesText } from "@/lib/school-codes";
import { missingProfileFields } from "@/lib/school-profile";
import { COUNTRIES, DISTRICTS, REGIONS, countryById, countryIdOf, countryOf } from "@/lib/data/geography";
import { fmtDate, fmtNumber } from "@/lib/helpers";
import { CATEGORY_LABEL, categoriesLabel, categoriesShort, OWNERSHIP_LABEL, SCHOOL_CATEGORIES, SCHOOL_OWNERSHIPS } from "@/lib/school-meta";
import { useApiSchools, type SchoolRow } from "@/lib/api/schools";

/**
 * The Schools list on the server (cp spec section 5). The server sends only
 * the schools the viewer may see: a country administrator gets their own
 * country's. Bulk import arrives with the other imports in a later phase.
 */
export function ApiSchools() {
  const me = useCurrentUser();
  const router = useRouter();
  const { data: rows, isPending, error, refetch } = useApiSchools();
  const scope = me?.countryScope ?? null;
  const region = (id: string) => REGIONS.find((r) => r.id === id)?.name ?? "";
  const district = (id: string) => DISTRICTS.find((d) => d.id === id)?.name ?? "";

  if (isPending) return <FullPageLoader />;
  if (error || !rows) {
    return (
      <EmptyState
        title="Schools couldn't be loaded"
        description={error?.message ?? "Try again in a moment."}
        action={
          <Button variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        }
      />
    );
  }

  const columns: Column<SchoolRow>[] = [
    {
      key: "name",
      header: "School",
      sort: (r) => r.name,
      cell: (r) => (
        <div className="flex items-center gap-3">
          <SchoolLogo name={r.name} color={r.logoColor} src={r.logoUrl} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium">{r.name}</p>
            <p className="text-xs text-muted-foreground">{schoolCodesText(r)}</p>
          </div>
        </div>
      ),
    },
    { key: "type", header: "Category", cell: (r) => categoriesShort(r.categories), sort: (r) => r.categories.map((c) => SCHOOL_CATEGORIES.indexOf(c)).join() },
    { key: "ownership", header: "Type", cell: (r) => OWNERSHIP_LABEL[r.ownership], sort: (r) => r.ownership },
    {
      key: "location",
      header: "Location",
      sort: (r) => countryOf(r).name + region(r.regionId) + district(r.districtId),
      cell: (r) => (
        <div>
          <p>
            {region(r.regionId)}
            {region(r.regionId) && ", "}
            {countryOf(r).name}
          </p>
          <p className="text-xs text-muted-foreground">{district(r.districtId)}</p>
        </div>
      ),
    },
    { key: "students", header: "Students", sort: (r) => r.computed.students, cell: (r) => fmtNumber(r.computed.students), className: "tabular-nums text-right", headClassName: "text-right" },
    { key: "teachers", header: "Teachers", sort: (r) => r.computed.teachers, cell: (r) => fmtNumber(r.computed.teachers), className: "tabular-nums text-right", headClassName: "text-right" },
    { key: "structure", header: "Structure", cell: (r) => (r.sessionStructure === "semester" ? "Semesters" : "Terms") },
    {
      key: "status",
      header: "Status",
      sort: (r) => r.status,
      cell: (r) => (
        <div className="flex flex-wrap gap-1">
          <StatusBadge status={r.status} />
          {missingProfileFields(r).length > 0 && (
            <StatusBadge tone="amber" dot={false}>
              Profile incomplete
            </StatusBadge>
          )}
        </div>
      ),
    },
    { key: "onboarded", header: "Onboarded", sort: (r) => r.dateOnboarded, cell: (r) => (r.dateOnboarded ? fmtDate(r.dateOnboarded) : ""), className: "whitespace-nowrap" },
  ];

  return (
    <>
      <PageHeader
        title="Schools"
        description={scope ? `${fmtNumber(rows.length)} schools in ${countryById(scope)?.name ?? "your country"}. Each school's data is isolated from every other school.` : `${fmtNumber(rows.length)} tenants on the platform. Each school's data is isolated from every other school.`}
        breadcrumbs={[{ label: "Schools" }]}
        actions={
          me?.can("schools.create") && (
            <LinkButton href="/super-admin/schools/new">
              <Plus /> Add School
            </LinkButton>
          )
        }
      />
      <DataTable<SchoolRow>
        rows={rows}
        columns={columns}
        search={(r) => `${r.name} ${r.waecCode} ${r.emisCode} ${r.shortName}`}
        searchPlaceholder="Search name or school code…"
        onRowClick={(r) => router.push(`/super-admin/schools/${r.id}`)}
        initialSort={{ key: "name", dir: "asc" }}
        emptyTitle="No schools yet"
        emptyDescription={me?.can("schools.create") ? "Add the first school to get started." : undefined}
        filters={[
          ...(scope ? [] : [{ key: "country", label: "Countries", options: COUNTRIES.filter((c) => rows.some((r) => countryIdOf(r) === c.id)).map((c) => ({ value: c.id, label: c.name })), predicate: (r: SchoolRow, v: string) => countryIdOf(r) === v }]),
          { key: "region", label: "Regions", options: REGIONS.filter((r) => rows.some((s) => s.regionId === r.id)).map((r) => ({ value: r.id, label: scope ? r.name : `${r.name} (${COUNTRIES.find((c) => c.id === r.countryId)?.code})` })), predicate: (r, v) => r.regionId === v },
          { key: "status", label: "Statuses", options: ["active", "pending", "suspended", "archived"].map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) })), predicate: (r, v) => r.status === v },
          { key: "profile", label: "Profiles", options: [{ value: "incomplete", label: "Profile incomplete" }, { value: "complete", label: "Profile complete" }], predicate: (r, v) => (missingProfileFields(r).length > 0) === (v === "incomplete") },
          { key: "type", label: "Categories", options: SCHOOL_CATEGORIES.map((t) => ({ value: t, label: CATEGORY_LABEL[t] })), predicate: (r, v) => r.categories.some((c) => c === v) },
          { key: "ownership", label: "Types", options: SCHOOL_OWNERSHIPS.map((t) => ({ value: t, label: OWNERSHIP_LABEL[t] })), predicate: (r, v) => r.ownership === v },
        ]}
        toolbar={
          <ExportButton
            filename="schools"
            header={["School", "Category", "Type", "WAEC", "EMIS / school code", "Country", "Region", "District", "Students", "Teachers", "Status", "Onboarded"]}
            rows={() => rows.map((r) => [r.name, categoriesLabel(r.categories), OWNERSHIP_LABEL[r.ownership], r.waecCode, r.emisCode, countryOf(r).name, region(r.regionId), district(r.districtId), r.computed.students, r.computed.teachers, r.status, r.dateOnboarded.slice(0, 10)])}
          />
        }
      />
    </>
  );
}
