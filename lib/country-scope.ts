/**
 * Country administrators (spec section 9.2): platform users limited to one
 * country. A platform administrator adds them; they set up and look after that
 * country's schools. Everything platform-wide (other countries, roles, the
 * catalogue, settings, paid features) stays with the platform administrator,
 * whatever permissions the role is later given.
 *
 * One rule set drives the menu, the page guard in the app shell and the
 * actions, so a page hidden from the menu is also refused by its address.
 */
import { countryIdOf, districtById, regionById } from "@/lib/data/geography";
import type { ID, School, User } from "@/lib/types";

export const COUNTRY_ADMIN_ROLE = "role_country_admin";

/** The country a user is limited to, or null for platform-wide reach (and for school users, who have a school instead). */
export function countryScopeOf(user: Pick<User, "schoolId" | "countryId"> | null | undefined): ID | null {
  return user && user.schoolId === null && user.countryId ? user.countryId : null;
}

/** Vacation Classes is one tenant for every country, run by the platform administrator, so it is in no country's list. */
export function schoolInCountry(school: Pick<School, "countryId" | "regionId" | "kind">, countryId: ID | null): boolean {
  return !countryId || (school.kind !== "vacation" && countryIdOf(school) === countryId);
}

/**
 * Pages that cover every country, or that only the platform administrator
 * runs. Longest prefix wins with the exceptions in `countryPage` below.
 */
const PLATFORM_WIDE: string[] = [
  "/super-admin/academic",
  "/super-admin/assessments",
  "/super-admin/catalogue",
  "/super-admin/content",
  "/super-admin/country-administrators",
  "/super-admin/emails",
  "/super-admin/sms",
  "/super-admin/push",
  "/super-admin/import",
  "/super-admin/learning-outcomes",
  "/super-admin/live",
  "/super-admin/materials",
  "/super-admin/permissions",
  "/super-admin/role-assignments",
  "/super-admin/roles",
  "/super-admin/settings",
  "/super-admin/users",
  "/super-admin/vacation",
  "/super-admin/analytics/countries",
];

const under = (path: string, prefix: string) => path === prefix || path.startsWith(prefix + "/");

/** The country a page belongs to, for pages about one school or place; undefined when it has none. */
function countryOfPage(path: string, schools: Pick<School, "id" | "countryId" | "regionId" | "kind">[]): ID | undefined {
  const m = path.match(/^\/super-admin\/(?:analytics\/)?(schools|countries|regions|districts)\/([^/]+)/);
  if (!m) return undefined;
  const [, kind, id] = m as unknown as [string, string, string];
  if (kind === "countries") return id;
  if (kind === "regions") return regionById(id)?.countryId ?? "";
  if (kind === "districts") {
    const d = districtById(id);
    return (d && regionById(d.regionId)?.countryId) ?? "";
  }
  if (id === "new" || id === "import") return undefined;
  const school = schools.find((s) => s.id === id);
  return school && school.kind !== "vacation" ? countryIdOf(school) : "";
}

/**
 * Whether a country-limited user is kept out of a page: platform-wide pages,
 * and pages about a school or place in another country. Their own country's
 * page under /analytics/countries is the one exception to that list.
 */
export function outsideCountry(path: string, countryId: ID | null, schools: Pick<School, "id" | "countryId" | "regionId" | "kind">[]): boolean {
  if (!countryId) return false;
  const clean = path.split(/[?#]/)[0]!;
  const pageCountry = countryOfPage(clean, schools);
  if (pageCountry !== undefined) return pageCountry !== countryId;
  return PLATFORM_WIDE.some((p) => under(clean, p));
}

/**
 * The part of that rule that needs no school list: platform-wide pages. On
 * the server the server itself refuses other countries' schools and places.
 */
export function platformWideFor(path: string, countryId: ID | null): boolean {
  if (!countryId) return false;
  const clean = path.split(/[?#]/)[0]!;
  if (under(clean, `/super-admin/analytics/countries/${countryId}`)) return false;
  return PLATFORM_WIDE.some((p) => under(clean, p));
}

/** Thrown by actions when a country administrator reaches outside their country. */
export class OutsideCountryError extends Error {
  constructor() {
    super("That school is outside your country.");
  }
}

/** The audit trail a country administrator sees: their country's schools, and what they did themselves. */
export function logsInCountry<L extends { schoolId: ID | null; actorId: ID }>(logs: L[], schools: Pick<School, "id" | "countryId" | "regionId" | "kind">[], countryId: ID | null, actorId: ID): L[] {
  if (!countryId) return logs;
  const own = new Set(schools.filter((s) => schoolInCountry(s, countryId)).map((s) => s.id));
  return logs.filter((l) => l.actorId === actorId || (!!l.schoolId && own.has(l.schoolId)));
}
