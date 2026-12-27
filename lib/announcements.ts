import type { ID, SchoolType } from "@/lib/types";

/**
 * Announcements (spec section 41.4): who one is for, and the list's filters,
 * for a school's and for the platform's to many schools.
 */

export const GROUPS = ["administrators", "teachers", "students", "parents"] as const;
export type Group = (typeof GROUPS)[number];
export const GROUP_LABEL: Record<Group, string> = { administrators: "Administrators", teachers: "Teachers", students: "Students", parents: "Parents" };

export type SchoolBy = "all" | "years" | "programmes" | "classes";
export const BY_LABEL: Record<SchoolBy, string> = { all: "The whole school", years: "Some year groups", programmes: "Some programmes", classes: "Some classes" };

export interface SchoolAudience {
  to: Group[];
  by: SchoolBy;
  ids: ID[];
}

/** Everyone at the school, as announcements always went. */
export const EVERYONE: SchoolAudience = { to: [...GROUPS], by: "all", ids: [] };

/** The school categories, and the Vacation Classes workspaces. */
export type SchoolKind = SchoolType | "Vacation Classes";

export interface PlatformAudience {
  to: Group[];
  /** Chosen schools, instead of every school that fits. */
  pick: boolean;
  countryIds: ID[];
  regionIds: ID[];
  districtIds: ID[];
  kinds: SchoolKind[];
  ownership: "public" | "private" | null;
  schools: { id: ID; name: string }[];
}

export const EVERY_SCHOOL: PlatformAudience = { to: ["administrators"], pick: false, countryIds: [], regionIds: [], districtIds: [], kinds: [], ownership: null, schools: [] };

/** What the server is sent: a list the form no longer shows never counts. */
export function platformBody(a: PlatformAudience) {
  if (a.pick) return { to: a.to, school_ids: a.schools.map((s) => s.id) };
  return { to: a.to, country_ids: a.countryIds, region_ids: a.regionIds, district_ids: a.districtIds, kinds: a.kinds, ownership: a.ownership };
}

/** Why an audience can't be sent to yet, or null. */
export function schoolAudienceProblem(a: SchoolAudience): string | null {
  if (a.to.length === 0) return "Choose who gets the announcement.";
  if (a.by === "all" || a.ids.length > 0) return null;
  return a.by === "years" ? "Choose at least one year group." : a.by === "programmes" ? "Choose at least one programme." : "Choose at least one class.";
}

export function platformAudienceProblem(a: PlatformAudience): string | null {
  if (a.to.length === 0) return "Choose who gets the announcement.";
  return a.pick && a.schools.length === 0 ? "Choose at least one school." : null;
}

export interface AnnouncementFilters {
  search: string;
  /** School page: platform, school or courses. Super Admin page: a sender's id. "" for any. */
  from: string;
  to: Group | "";
  status: "scheduled" | "sent" | "failed" | "";
  /** Days as the browser's date boxes give them: 2026-12-27. */
  since: string;
  until: string;
}

export const NO_FILTERS: AnnouncementFilters = { search: "", from: "", to: "", status: "", since: "", until: "" };
export const anyFilter = (f: AnnouncementFilters) => Object.values(f).some((v) => v !== "");

/** A chosen day as a moment: its start, or its last second, on the reader's own clock. */
function moment(day: string, end: boolean): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  const at = new Date(`${day}T${end ? "23:59:59" : "00:00:00"}`);
  return Number.isNaN(at.getTime()) ? undefined : at.toISOString();
}

/** The filters as the server reads them; empty ones are left out. */
export function filterQuery(f: AnnouncementFilters) {
  return { search: f.search.trim() || undefined, to: f.to || undefined, status: f.status || undefined, since: moment(f.since, false), until: moment(f.until, true) };
}
