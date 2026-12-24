"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { ImportWizard } from "@/components/tables/import-wizard";
import { StatusBadge } from "@/components/common/status-badge";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { OWNERSHIP_LABEL, SCHOOL_OWNERSHIPS } from "@/lib/school-meta";
import { useCurrentUser } from "@/lib/session";
import { CategoryPicker } from "@/components/forms/category-picker";
import { DEFAULT_COUNTRY } from "@/lib/data/geography";
import { downloadBlob, toCsv } from "@/lib/helpers";
import { templateHeader } from "@/lib/import-files";
import { useCountryChoices } from "@/lib/sources/platform-catalogue";
import { SCHOOL_COLUMNS, useSchoolImport, type SchoolFileRow, type SchoolImportResult } from "@/lib/sources/school-import";
import { useRun } from "@/lib/use-run";
import type { SchoolOwnership, SchoolType } from "@/lib/types";

/**
 * Bulk school upload (spec section 5.1). Only the name is required: school codes,
 * region and district are validated when present and collected from the
 * school administrator later when missing (spec section 5.2). Each upload has a
 * country, one or more categories (Basic/JHS/SHS…) and a school type
 * (public/private); a row's own cells override them.
 */
export default function ImportSchoolsPage() {
  return (
    <RequirePermission perm="schools.create">
      <ImportSchools />
    </RequirePermission>
  );
}

function ImportSchools() {
  const router = useRouter();
  const countries = useCountryChoices();
  const [, run] = useRun();
  const [activate, setActivate] = useState(true);
  // A country administrator imports schools in their own country only (spec section 9.2).
  const scope = useCurrentUser()?.countryScope ?? null;
  const [countryId, setCountryId] = useState(scope ?? DEFAULT_COUNTRY);
  const [categories, setCategories] = useState<SchoolType[]>(["SHS"]);
  const [ownership, setOwnership] = useState<SchoolOwnership>("public");
  const [done, setDone] = useState<SchoolImportResult | null>(null);
  const source = useSchoolImport({ countryId, categories, ownership, activate });

  const template = () =>
    downloadBlob(
      new Blob(
        [
          toCsv([
            templateHeader("schools", SCHOOL_COLUMNS),
            ["Ghana", "Volta", "Keta Municipal", "P.O. Box 44, Keta", "Keta Senior High Technical School", "KETASCO", "SHS; TVET", "Public", "71020031", "0070101", "+233 36 219 0012", "info@ketasco.edu.gh", "Esi Agbeko", "admin@ketasco.edu.gh"],
            ["Ghana", "Volta", "", "Anloga", "Anloga Community SHS", "ACSHS", "", "", "", "", "", "", "", ""],
            ["Mozambique", "Gaza", "Chókwè", "Chókwè", "Escola Secundária de Chókwè", "ESC", "SHS", "Public", "", "", "", "", "", ""],
          ]),
        ],
        { type: "text/csv" },
      ),
      "schools-import-template.csv",
    );

  return (
    <>
      <PageHeader
        title="Import Schools"
        description="Upload schools with their country, official codes, region and district. Put the code from the country's education ministry in ges_emis_code or school_code. WAEC codes are only for WAEC countries. Only the school name is required — anything missing is collected from the school administrator when they first sign in."
        breadcrumbs={[{ label: "Schools", href: "/super-admin/schools" }, { label: "Import" }]}
        actions={
          <Button variant="outline" onClick={template}>
            <Download /> Download template
          </Button>
        }
      />
      {done ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-lg font-semibold">{done.total} schools imported</p>
            <p className="text-sm">{done.breakdown}</p>
            <p className="text-sm text-muted-foreground">
              {done.admins} administrators invited · {done.incomplete} schools have missing details their administrator will be asked to complete.
            </p>
            <Button className="mt-4" onClick={() => router.push("/super-admin/schools")}>
              View schools
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
        <Card className="mb-4">
          <CardHeader>
            <CardTitle>This upload</CardTitle>
            <CardDescription>Choose what most of the schools in the file have in common. Rows with their own country, category or school type keep theirs; separate several categories with a semicolon, e.g. Basic; JHS.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Country">
              <AppSelect value={countryId} onChange={setCountryId} options={countries.map((c) => ({ value: c.id, label: c.name }))} aria-label="Country" disabled={!!scope} />
            </Field>
            <Field label="School type">
              <AppSelect value={ownership} onChange={(v) => setOwnership(v as SchoolOwnership)} options={SCHOOL_OWNERSHIPS.map((t) => ({ value: t, label: OWNERSHIP_LABEL[t] }))} aria-label="School type" />
            </Field>
            <Field label="Categories" className="sm:col-span-2" hint="Tick every level these schools run">
              {/* The last one can't be unticked: a school always has a category. */}
              <CategoryPicker value={categories} onChange={(c) => c.length && setCategories(c)} />
            </Field>
          </CardContent>
        </Card>
        <ImportWizard<SchoolFileRow>
          kind="schools"
          columns={[...SCHOOL_COLUMNS]}
          requiredColumns={["name"]}
          aliases={{ ges_emis_code: ["school_code", "emis_code", "emis"], region: ["province", "state"] }}
          validate={source.validate}
          check={source.check}
          recheck={`${countryId} ${categories.join()} ${ownership}`}
          previewColumns={[
            { key: "country", label: "Country" },
            { key: "region", label: "Region" },
            { key: "district", label: "District" },
            { key: "name", label: "School" },
            { key: "category", label: "Category" },
            { key: "school_type", label: "Type" },
            { key: "ges_emis_code", label: "EMIS / school code" },
            { key: "waec_code", label: "WAEC" },
            { key: "admin_email", label: "Admin" },
          ]}
          entityLabel="schools"
          extraOptions={
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={activate} onCheckedChange={(c) => setActivate(!!c)} /> Activate imported schools immediately (otherwise they are Pending)
            </label>
          }
          onConfirm={(rows) =>
            run(async () => {
              const result = await source.run(rows);
              toast.success(`${result.total} schools imported`);
              setDone(result);
            })
          }
          renderStatus={(issues) => {
            const err = issues.find((i) => i.kind !== "warning");
            const warn = issues.find((i) => i.kind === "warning");
            return err ? <StatusBadge tone="red">{err.message}</StatusBadge> : warn ? <StatusBadge tone="amber">{warn.message}</StatusBadge> : <StatusBadge status="ready">Ready</StatusBadge>;
          }}
        />
        </>
      )}
    </>
  );
}
