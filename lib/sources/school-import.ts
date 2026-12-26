"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { useApiCountries } from "@/lib/api/schools";
import { structureFor } from "@/lib/academic-year";
import { COUNTRIES, DEFAULT_COUNTRY, countryById, findDistrict, findRegion, labelWord } from "@/lib/data/geography";
import { AVATAR_COLORS, uid } from "@/lib/helpers";
import { badNames, capitals, importPhone, phoneFits } from "@/lib/import-text";
import { ministryCodeProblem, takenSchoolCodes, waecCodeProblem, waecNeed } from "@/lib/school-codes";
import { OWNERSHIP_LABEL, SHORT_NAME_MAX, categoriesShort, parentAccessDefault, parseCategories, parseOwnership } from "@/lib/school-meta";
import { missingProfileFields } from "@/lib/school-profile";
import { filledCells, issuesByRow } from "@/lib/sources/import-rows";
import { useCurrentUser } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { ID, School, SchoolOwnership, SchoolType, User } from "@/lib/types";
import type { ImportIssue } from "@/components/tables/import-wizard";

export const SCHOOL_COLUMNS = ["country", "region", "district", "address", "name", "short_name", "category", "school_type", "ges_emis_code", "waec_code", "phone", "email", "admin_name", "admin_email"] as const;
export type SchoolFileRow = Record<(typeof SCHOOL_COLUMNS)[number], string>;

/** What most of the file's schools have in common; a row's own cells win. */
export interface SchoolUpload {
  countryId: ID;
  categories: SchoolType[];
  ownership: SchoolOwnership;
  activate: boolean;
}

export interface SchoolImportResult {
  total: number;
  /** Schools whose administrator will be asked for missing details. */
  incomplete: number;
  /** Administrators invited. */
  admins: number;
  /** "12 Public SHS, 3 Private JHS". */
  breakdown: string;
}

/** Schools from a file (spec section 5.1). Both versions add every ready row, or none. */
export interface SchoolImportSource {
  validate?: (rows: SchoolFileRow[]) => ImportIssue[][];
  check?: (rows: SchoolFileRow[]) => Promise<ImportIssue[][]>;
  run: (rows: SchoolFileRow[]) => Promise<SchoolImportResult>;
}

export const useSchoolImport: (upload: SchoolUpload) => SchoolImportSource = usesApi("schools") ? useApiSource : useDemoSource;

const breakdownText = (parts: { ownership: SchoolOwnership; categories: SchoolType[]; count: number }[]) => {
  const tally = new Map<string, number>();
  for (const p of parts) {
    const label = `${OWNERSHIP_LABEL[p.ownership]} ${categoriesShort(p.categories)}`;
    tally.set(label, (tally.get(label) ?? 0) + p.count);
  }
  return [...tally].map(([label, n]) => `${n} ${label}`).join(", ");
};

/** A country by name or ISO code ("Ghana", "GH"); blank means the country chosen for the upload. */
const findCountry = (v: string | undefined, upload: ID) => (v?.trim() ? COUNTRIES.find((c) => c.name.toLowerCase() === v.trim().toLowerCase() || c.code.toLowerCase() === v.trim().toLowerCase()) : countryById(upload));

/** A row as it is checked and kept: names and codes in capitals, the phone as digits only. */
export const tidySchoolRow = (r: SchoolFileRow, upload: ID): SchoolFileRow => ({ ...capitals(r, ["name", "address", "ges_emis_code", "waec_code", "admin_name"]), ...("short_name" in r ? { short_name: r.short_name!.trim().replace(/\s+/g, " ") } : {}), ...("phone" in r ? { phone: importPhone(r.phone, findCountry(r.country, upload)?.id) } : {}) });

function useDemoSource({ countryId, categories, ownership, activate }: SchoolUpload): SchoolImportSource {
  const schools = useStore((s) => s.schools);
  const users = useStore((s) => s.users);
  // A country administrator imports schools in their own country only (spec section 9.2).
  const scope = useCurrentUser()?.countryScope ?? null;
  const validate = useCallback(
    (rows: SchoolFileRow[]): ImportIssue[][] => {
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
        if (r.phone && !phoneFits(r.phone)) issues.push({ field: "phone", message: "Invalid phone number" });
        issues.push(...badNames(r, { admin_name: "admin name" }));
        if (r.email?.trim() && !/^\S+@\S+\.\S+$/.test(r.email.trim())) issues.push({ field: "email", message: "Invalid email" });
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
  return {
    validate,
    run: async (rows) => {
      const st = useStore.getState();
      const admins: User[] = [];
      const created: School[] = rows.map((r, i) => {
        const country = findCountry(r.country, countryId);
        const runs = parseCategories(r.category) ?? categories;
        const region = findRegion(r.region, country?.id);
        const district = r.district?.trim() ? findDistrict(r.district, region?.id, country?.id) : undefined;
        const id = uid("sch");
        if (r.admin_email?.trim()) admins.push({ id: uid("usr"), name: r.admin_name?.trim() || "School Administrator", email: r.admin_email.trim(), roleId: "role_school_admin", schoolId: id, status: "invited", avatarColor: AVATAR_COLORS[i % AVATAR_COLORS.length]! });
        return {
          id,
          name: r.name.trim(),
          shortName: (r.short_name?.trim() || r.name.split(/\s+/).map((w) => w[0]).join("").toUpperCase()).slice(0, SHORT_NAME_MAX),
          categories: runs,
          ownership: parseOwnership(r.school_type) ?? ownership,
          waecCode: r.waec_code?.trim() ?? "",
          emisCode: r.ges_emis_code?.trim() ?? "",
          countryId: country?.id ?? DEFAULT_COUNTRY,
          regionId: region?.id ?? (district ? district.regionId : ""),
          districtId: district?.id ?? "",
          address: r.address ?? "",
          phone: r.phone ?? "",
          email: r.email ?? "",
          logoColor: AVATAR_COLORS[i % AVATAR_COLORS.length]!,
          status: activate ? "active" : "pending",
          dateOnboarded: new Date().toISOString(),
          sessionStructure: structureFor(country ?? countryById(DEFAULT_COUNTRY)!, runs),
          // Imported schools take their level's default; the Super Administrator can change it per school.
          parentAccess: parentAccessDefault(runs),
          stats: { students: 0, teachers: 0, activeStudents: 0, activeTeachers: 0, liveClasses: 0, assignments: 0, quizzes: 0, engagement: 0 },
        };
      });
      const incomplete = created.filter((x) => missingProfileFields(x).length > 0).length;
      const breakdown = breakdownText(created.map((x) => ({ ownership: x.ownership, categories: x.categories, count: 1 })));
      st.insertMany("schools", created);
      st.insertMany("users", admins);
      st.audit({ schoolId: null, action: "Schools imported", target: `${created.length} schools — ${breakdown} (${incomplete} with missing details)`, category: "school" });
      return { total: created.length, incomplete, admins: admins.length, breakdown };
    },
  };
}

function useApiSource({ countryId, categories, ownership, activate }: SchoolUpload): SchoolImportSource {
  const client = useQueryClient();
  const { data: countries } = useApiCountries();
  const country = countries?.find((c) => c.code === countryById(countryId)?.code)?.id ?? "";
  const body = (rows: SchoolFileRow[]) => ({ country_id: country, categories, ownership, activate, rows: filledCells(rows, SCHOOL_COLUMNS) });
  return {
    check: async (rows) => issuesByRow((await unwrap(api.POST("/v1/schools/import/check", { body: body(rows) }))).data.issues, rows.length),
    run: async (rows) => {
      const { data } = await unwrap(api.POST("/v1/schools/import", { body: body(rows) }));
      await client.invalidateQueries({ queryKey: ["schools"] });
      return { total: data.created, incomplete: data.incomplete, admins: data.administrators, breakdown: breakdownText(data.breakdown.map((b) => ({ ...b, categories: b.categories as SchoolType[] }))) };
    },
  };
}
