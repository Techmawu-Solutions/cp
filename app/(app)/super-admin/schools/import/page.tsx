"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { ImportWizard, type ImportIssue } from "@/components/tables/import-wizard";
import { StatusBadge } from "@/components/common/status-badge";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { OWNERSHIP_LABEL, SCHOOL_OWNERSHIPS, SHORT_NAME_MAX, categoriesShort, parentAccessDefault, parseCategories, parseOwnership } from "@/lib/school-meta";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/lib/session";
import { ministryCodeProblem, takenSchoolCodes, waecCodeProblem, waecNeed } from "@/lib/school-codes";
import { CategoryPicker } from "@/components/forms/category-picker";
import { missingProfileFields } from "@/lib/school-profile";
import { joinPhone, splitPhone } from "@/lib/phone";
import { COUNTRIES, COUNTRY_OPTIONS, DEFAULT_COUNTRY, countryById, findDistrict, findRegion, labelWord } from "@/lib/data/geography";
import { AVATAR_COLORS, downloadBlob, toCsv, uid } from "@/lib/helpers";
import type { School, SchoolOwnership, SchoolType, User } from "@/lib/types";

const COLUMNS = ["country", "region", "district", "address", "name", "short_name", "category", "school_type", "ges_emis_code", "waec_code", "phone", "email", "admin_name", "admin_email"] as const;
type Row = Record<(typeof COLUMNS)[number], string>;

/** A country by name or ISO code ("Ghana", "GH"); blank means the country chosen for the upload. */
const findCountry = (v: string | undefined, upload: string) => (v?.trim() ? COUNTRIES.find((c) => c.name.toLowerCase() === v.trim().toLowerCase() || c.code.toLowerCase() === v.trim().toLowerCase()) : countryById(upload));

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
  const schools = useStore((s) => s.schools);
  const users = useStore((s) => s.users);
  const [activate, setActivate] = useState(true);
  // A country administrator imports schools in their own country only (spec section 9.2).
  const scope = useCurrentUser()?.countryScope ?? null;
  const [countryId, setCountryId] = useState(scope ?? DEFAULT_COUNTRY);
  const [categories, setCategories] = useState<SchoolType[]>(["SHS"]);
  const [ownership, setOwnership] = useState<SchoolOwnership>("public");
  const [done, setDone] = useState<{ total: number; incomplete: number; admins: number; breakdown: string } | null>(null);

  const validate = useCallback(
    (rows: Row[]): ImportIssue[][] => {
      const { waec, emis } = takenSchoolCodes(schools);
      const emails = new Set(users.flatMap((u) => (u.email ? [u.email.toLowerCase()] : [])));
      const seenWaec = new Set<string>();
      const seenEmis = new Set<string>();
      return rows.map((r) => {
        const issues: ImportIssue[] = [];
        const w = r.waec_code?.trim() ?? "";
        const e = r.ges_emis_code?.trim() ?? "";
        if (!r.name?.trim()) issues.push({ field: "name", message: "Missing school name" });
        if (r.category?.trim() && !parseCategories(r.category)) issues.push({ field: "category", message: "Unknown category (Basic, JHS, SHS, TVET…)" });
        if ((r.short_name?.trim().length ?? 0) > SHORT_NAME_MAX) issues.push({ field: "short_name", message: `Short name is longer than ${SHORT_NAME_MAX} characters` });
        if (r.school_type?.trim() && !parseOwnership(r.school_type)) issues.push({ field: "school_type", message: "School type must be Public or Private" });
        const country = findCountry(r.country, countryId);
        // Every country has its ministry's code; only WAEC's member countries have WAEC codes (spec section 4.1).
        const waecRule = country ? waecNeed(country, parseCategories(r.category) ?? categories) : "optional";
        const codeLabel = country?.schoolCodeLabel ?? "school code";
        if (w && waecRule === "none") issues.push({ field: "waec_code", message: `Schools in ${country!.name} have no WAEC code. Use school_code for the ${codeLabel}.` });
        else if (w && waecCodeProblem(w)) issues.push({ field: "waec_code", message: "Invalid WAEC code (7 digits)" });
        else if (w && (waec.has(w) || seenWaec.has(w))) issues.push({ field: "waec_code", message: "Duplicate WAEC code", kind: "duplicate" });
        if (e && ministryCodeProblem(e, country?.id)) issues.push({ field: "ges_emis_code", message: `Invalid school code (${codeLabel})` });
        else if (e && (emis.has(e) || seenEmis.has(e))) issues.push({ field: "ges_emis_code", message: `Duplicate school code (${codeLabel})`, kind: "duplicate" });
        if (!country) issues.push({ field: "country", message: "Unknown country" });
        else if (scope && country.id !== scope) issues.push({ field: "country", message: `${country.name} is outside the country you look after` });
        const region = r.region?.trim() ? findRegion(r.region, country?.id) : undefined;
        if (r.region?.trim() && !region) issues.push({ field: "region", message: country ? `Not a ${labelWord(country.regionLabel)} of ${country.name}` : "Unknown region" });
        if (r.district?.trim()) {
          const district = findDistrict(r.district, region?.id, country?.id);
          if (!district) issues.push({ field: "district", message: region ? "District not in region" : "Unknown district" });
        }
        if (r.admin_email?.trim() && (!/^\S+@\S+\.\S+$/.test(r.admin_email) || emails.has(r.admin_email.trim().toLowerCase()))) issues.push({ field: "admin_email", message: emails.has(r.admin_email.trim().toLowerCase()) ? "Admin email already in use" : "Invalid admin email" });
        const missing = [!w && waecRule === "required" && "WAEC code", !e && codeLabel, !r.region?.trim() && "region", !r.district?.trim() && "district"].filter(Boolean);
        if (missing.length) issues.push({ field: "", message: `Missing ${missing.join(", ")} — admin will be prompted`, kind: "warning" });
        if (w) seenWaec.add(w);
        if (e) seenEmis.add(e);
        return issues;
      });
    },
    [schools, users, countryId, categories, scope],
  );

  const tally = (created: School[]) =>
    Object.entries(created.reduce<Record<string, number>>((acc, x) => ((acc[`${OWNERSHIP_LABEL[x.ownership]} ${categoriesShort(x.categories)}`] = (acc[`${OWNERSHIP_LABEL[x.ownership]} ${categoriesShort(x.categories)}`] ?? 0) + 1), acc), {}))
      .map(([k, v]) => `${v} ${k}`)
      .join(", ");

  const template = () =>
    downloadBlob(
      new Blob(
        [
          toCsv([
            [...COLUMNS],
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
              <AppSelect value={countryId} onChange={setCountryId} options={COUNTRY_OPTIONS} aria-label="Country" disabled={!!scope} />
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
        <ImportWizard<Row>
          columns={[...COLUMNS]}
          requiredColumns={["name"]}
          aliases={{ ges_emis_code: ["school_code", "emis_code", "emis"], region: ["province", "state"] }}
          validate={validate}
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
          onConfirm={(rows) => {
            const st = useStore.getState();
            const admins: User[] = [];
            const created: School[] = rows.map((r, i) => {
              const country = findCountry(r.country, countryId);
              const runs = parseCategories(r.category) ?? categories;
              const phone = splitPhone(r.phone ?? "", country?.id);
              const region = findRegion(r.region, country?.id);
              const district = r.district?.trim() ? findDistrict(r.district, region?.id, country?.id) : undefined;
              const id = uid("sch");
              if (r.admin_email?.trim()) admins.push({ id: uid("usr"), name: r.admin_name?.trim() || "School Administrator", email: r.admin_email.trim(), roleId: "role_school_admin", schoolId: id, status: "invited", avatarColor: AVATAR_COLORS[i % AVATAR_COLORS.length]! });
              return {
                id,
                name: r.name.trim(),
                shortName: (r.short_name || r.name.split(/\s+/).map((w) => w[0]).join("")).slice(0, SHORT_NAME_MAX).toUpperCase(),
                categories: runs,
                ownership: parseOwnership(r.school_type) ?? ownership,
                waecCode: r.waec_code?.trim() ?? "",
                emisCode: r.ges_emis_code?.trim() ?? "",
                countryId: country?.id ?? DEFAULT_COUNTRY,
                regionId: region?.id ?? (district ? district.regionId : ""),
                districtId: district?.id ?? "",
                address: r.address ?? "",
                phone: joinPhone(phone.countryId, phone.national),
                email: r.email ?? "",
                logoColor: AVATAR_COLORS[i % AVATAR_COLORS.length]!,
                status: activate ? "active" : "pending",
                dateOnboarded: new Date().toISOString(),
                sessionStructure: st.settings.defaultSessionStructure,
                // Imported schools take their level's default; the Super Administrator can change it per school.
                parentAccess: parentAccessDefault(runs),
                stats: { students: 0, teachers: 0, activeStudents: 0, activeTeachers: 0, liveClasses: 0, assignments: 0, quizzes: 0, engagement: 0 },
              };
            });
            const incomplete = created.filter((x) => missingProfileFields(x).length > 0).length;
            st.insertMany("schools", created);
            st.insertMany("users", admins);
            st.audit({ schoolId: null, action: "Schools imported", target: `${created.length} schools — ${tally(created)} (${incomplete} with missing details)`, category: "school" });
            toast.success(`${created.length} schools imported`);
            setDone({ total: created.length, incomplete, admins: admins.length, breakdown: tally(created) });
          }}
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
