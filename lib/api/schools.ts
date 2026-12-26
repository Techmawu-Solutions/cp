"use client";

import { nameBody, type NameParts } from "@/lib/names";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { components, paths } from "@/lib/api/schema";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { COUNTRIES, DISTRICTS, REGIONS } from "@/lib/data/geography";
import type { AuditLog, ProgressionModel, School, SchoolStatus, SchoolType } from "@/lib/types";

/**
 * The Super Administrator's school screens on the server (cp spec sections
 * 5, 9.2 and 61). Schools arrive in the server's shape and leave this file
 * in cp's own School type, with cp's geography ids ("gh", "gar"…): the
 * server's reference data is exported from lib/data/geography.ts, so
 * countries match by code and regions and districts by name.
 */

export type ApiSchool = components["schemas"]["SchoolResource"];
export type ApiCountry = paths["/v1/countries"]["get"]["responses"][200]["content"]["application/json"]["data"][number];
export type SchoolRow = School & { computed: { students: number; teachers: number }; administrators: Administrator[] };
export interface Administrator {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: string;
  lastActive: string | null;
}

/** cp's geography ids for a place the server names. */
export function cpPlace(s: { country: { code: string }; region: { name: string } | null; district: { name: string } | null }) {
  const countryId = COUNTRIES.find((c) => c.code === s.country.code)?.id ?? s.country.code.toLowerCase();
  const regionId = REGIONS.find((r) => r.countryId === countryId && r.name === s.region?.name)?.id ?? "";
  const districtId = DISTRICTS.find((d) => d.regionId === regionId && d.name === s.district?.name)?.id ?? "";
  return { countryId, regionId, districtId };
}

/** The server's opaque ids for a place picked from cp's geography; null when the server doesn't have it. */
export function apiPlace(countries: ApiCountry[], place: { countryId: string; regionId: string; districtId: string }) {
  const code = COUNTRIES.find((c) => c.id === place.countryId)?.code;
  const region = REGIONS.find((r) => r.id === place.regionId)?.name;
  const district = DISTRICTS.find((d) => d.id === place.districtId)?.name;
  const country = countries.find((c) => c.code === code);
  const r = country?.regions.find((x) => x.name === region);
  const d = r?.districts.find((x) => x.name === district);
  return country && r && d ? { country_id: country.id, region_id: r.id, district_id: d.id } : null;
}

/** The WAEC code is the `waec` scheme; the ministry's number is the country's other code (GES EMIS, Código da Escola). */
export function ministryScheme(country: Pick<ApiCountry, "school_codes"> | undefined): string | undefined {
  return country?.school_codes.find((c) => c.code !== "waec")?.code;
}

export function apiCodes(country: ApiCountry | undefined, waecCode: string, emisCode: string): Record<string, string | null> {
  const codes: Record<string, string | null> = {};
  if (country?.school_codes.some((c) => c.code === "waec")) codes.waec = waecCode.trim() || null;
  const ministry = ministryScheme(country);
  if (ministry) codes[ministry] = emisCode.trim() || null;
  return codes;
}

export function toSchool(s: ApiSchool): SchoolRow {
  const place = cpPlace(s);
  const codes = s.codes as Record<string, string>;
  const emis = Object.entries(codes).find(([k]) => k !== "waec")?.[1] ?? "";
  const counts = s.counts;
  return {
    id: s.id,
    kind: s.kind === "vacation" ? "vacation" : "school",
    name: s.name,
    shortName: s.short_name,
    categories: s.categories as SchoolType[],
    ownership: s.ownership,
    ...place,
    waecCode: codes.waec ?? "",
    emisCode: emis,
    address: s.address ?? "",
    phone: s.phone ?? "",
    email: s.email ?? "",
    website: s.website ?? undefined,
    smsName: s.sms_name ?? undefined,
    examNumberName: s.exam_number_name ?? undefined,
    logoColor: s.logo_color,
    logoUrl: s.logo_url ?? undefined,
    status: s.status as SchoolStatus,
    dateOnboarded: s.onboarded_on ?? "",
    sessionStructure: s.session_structure,
    parentAccess: s.parent_access,
    aiTutor: s.ai_tutor,
    progressionModel: s.progression_model as ProgressionModel,
    levels: s.levels,
    stats: { students: counts.students, teachers: counts.teachers, activeStudents: counts.students, activeTeachers: counts.teachers, liveClasses: 0, assignments: 0, quizzes: 0, engagement: 0 },
    computed: { students: counts.students, teachers: counts.teachers },
    administrators: (s.administrators ?? []).map((a) => ({ id: a.id, name: a.name, email: a.email, phone: a.phone, status: a.status, lastActive: a.last_active_at })),
  };
}

/** The server's field names in cp's form field names, for messages under the right field. */
const FIELD: Record<string, string> = {
  country_id: "countryId",
  region_id: "regionId",
  district_id: "districtId",
  short_name: "shortName",
  sms_name: "smsName",
  exam_number_name: "examNumberName",
  "codes.waec": "waecCode",
  "admin.first_name": "adminFirstName",
  "admin.middle_name": "adminMiddleName",
  "admin.last_name": "adminLastName",
  "admin.email": "adminEmail",
  "admin.phone": "adminPhone",
  "year.name": "yearName",
  "year.start_date": "yearStart",
  "year.end_date": "yearEnd",
  active_index: "activeIndex",
};

export function formErrors(e: ApiError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [field, message] of Object.entries(e.fieldErrors())) {
    let key = FIELD[field];
    if (!key && field.startsWith("codes.")) key = "emisCode";
    if (!key) key = field.replace(/^sessions\.(\d+)\.start_date$/, "sessions.$1.startDate").replace(/^sessions\.(\d+)\.end_date$/, "sessions.$1.endDate");
    out[key] ??= message;
  }
  return out;
}

// ------------------------------------------------------------------ reads

export function useApiCountries() {
  return useQuery({
    queryKey: ["countries"],
    queryFn: async () => (await unwrap(api.GET("/v1/countries"))).data,
    staleTime: Infinity,
    enabled: usesApi("schools") || usesApi("school"),
  });
}

/** Every school the viewer can reach, read a page (100) at a time. `wanted` false asks nothing (a school's own pages). */
export function useApiSchools(wanted = true) {
  return useQuery({
    queryKey: ["schools"],
    queryFn: async () => {
      const rows: SchoolRow[] = [];
      let cursor: string | undefined;
      do {
        const page = await unwrap(api.GET("/v1/schools", { params: { query: { per_page: 100, ...(cursor ? { cursor } : {}) } } }));
        rows.push(...page.data.map(toSchool));
        cursor = page.meta.next_cursor ?? undefined;
      } while (cursor);
      return rows;
    },
    enabled: usesApi("schools") && wanted,
  });
}

export function useApiSchool(id: string) {
  return useQuery({
    queryKey: ["schools", id],
    queryFn: async () => toSchool((await unwrap(api.GET("/v1/schools/{school}", { params: { path: { school: id } } }))).data),
    enabled: usesApi("schools"),
    retry: (count, e) => !(e instanceof ApiError && e.status < 500) && count < 2,
  });
}

/** The school's latest audit entries (GET audit-logs), newest first, in cp's AuditLog shape. */
export function useApiSchoolActivity(id: string) {
  return useQuery({
    queryKey: ["schools", id, "activity"],
    queryFn: async (): Promise<AuditLog[]> =>
      (await unwrap(api.GET("/v1/audit-logs", { params: { query: { school_id: id, per_page: 50 } } }))).data.map((l) => ({
        id: l.id,
        at: l.at,
        actorId: l.actor_id ?? "",
        actorName: l.actor_name,
        schoolId: l.school_id,
        action: l.action,
        target: l.target,
        category: l.category as AuditLog["category"],
      })),
    enabled: usesApi("schools"),
  });
}

// ------------------------------------------------------------------ writes

/** Each write answers with the school as it now is; the caches take it straight away. */
function store(client: QueryClient, school: ApiSchool): SchoolRow {
  const row = toSchool(school);
  client.setQueryData(["schools", row.id], row);
  client.invalidateQueries({ queryKey: ["schools"], exact: true });
  client.invalidateQueries({ queryKey: ["schools", row.id, "activity"] });
  return row;
}

export interface ProfileValues {
  name: string;
  shortName: string;
  categories: SchoolType[];
  ownership: "public" | "private";
  countryId?: string;
  regionId: string;
  districtId: string;
  address: string;
  phone: string;
  email: string;
  website?: string;
  smsName?: string;
  examNumberName?: string;
  waecCode: string;
  emisCode: string;
}

function profileBody(countries: ApiCountry[], v: ProfileValues) {
  const place = apiPlace(countries, { countryId: v.countryId ?? "gh", regionId: v.regionId, districtId: v.districtId });
  if (!place) throw new ApiError(422, "VALIDATION_FAILED", "Choose a district the platform knows.", [{ field: "district_id", messages: ["Choose a district from the list."] }]);
  const country = countries.find((c) => c.id === place.country_id);
  return {
    ...place,
    name: v.name,
    short_name: v.shortName,
    ownership: v.ownership,
    categories: v.categories,
    address: v.address,
    phone: v.phone,
    email: v.email,
    website: v.website || null,
    sms_name: v.smsName?.trim() || null,
    exam_number_name: v.examNumberName?.trim() || null,
    codes: apiCodes(country, v.waecCode, v.emisCode),
  };
}

export async function onboardSchool(
  client: QueryClient,
  countries: ApiCountry[],
  input: ProfileValues & {
    parentAccess: boolean;
    admin: NameParts & { email: string; phone?: string };
    year: { name: string; startDate: string; endDate: string; structure: "semester" | "term" };
    sessions: { name: string; startDate: string; endDate: string }[];
    activeIndex: number;
    activate: boolean;
  },
): Promise<SchoolRow> {
  const body = {
    ...profileBody(countries, input),
    parent_access: input.parentAccess,
    admin: { ...nameBody(input.admin), email: input.admin.email, phone: input.admin.phone || null },
    year: { name: input.year.name, start_date: input.year.startDate, end_date: input.year.endDate, structure: input.year.structure },
    sessions: input.sessions.map((s) => ({ name: s.name, start_date: s.startDate, end_date: s.endDate })),
    active_index: input.activeIndex,
    activate: input.activate,
  };
  return store(client, (await unwrap(api.POST("/v1/schools", { body }))).data);
}

export async function saveSchoolProfile(client: QueryClient, countries: ApiCountry[], id: string, v: ProfileValues) {
  return store(client, (await unwrap(api.PATCH("/v1/schools/{school}", { params: { path: { school: id } }, body: profileBody(countries, v) }))).data);
}

export async function setSchoolStatus(client: QueryClient, id: string, status: SchoolStatus) {
  return store(client, (await unwrap(api.PUT("/v1/schools/{school}/status", { params: { path: { school: id } }, body: { status } }))).data);
}

export async function setParentAccess(client: QueryClient, id: string, enabled: boolean) {
  return store(client, (await unwrap(api.PUT("/v1/schools/{school}/parent-access", { params: { path: { school: id } }, body: { enabled } }))).data);
}

export async function setAiTutor(client: QueryClient, id: string, enabled: boolean) {
  return store(client, (await unwrap(api.PUT("/v1/schools/{school}/ai-tutor", { params: { path: { school: id } }, body: { enabled } }))).data);
}

export async function setProgression(client: QueryClient, id: string, model: ProgressionModel) {
  return store(client, (await unwrap(api.PUT("/v1/schools/{school}/progression-model", { params: { path: { school: id } }, body: { model } }))).data);
}

export async function addAdministrator(client: QueryClient, id: string, admin: NameParts & { email: string; phone?: string }) {
  return store(client, (await unwrap(api.POST("/v1/schools/{school}/administrators", { params: { path: { school: id } }, body: { ...nameBody(admin), email: admin.email, phone: admin.phone || null } }))).data);
}
