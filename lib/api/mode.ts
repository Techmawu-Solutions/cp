/**
 * Where cp's data comes from (cpback BACKEND_PLAN.md section 17, Step 2).
 *
 * NEXT_PUBLIC_DATA_SOURCE, read at build time:
 * - unset, "" or "mock": the in-browser demo data, exactly as before. The
 *   public Vercel demo always builds this way.
 * - "api": every area that runs on the platform's server so far.
 * - "api:identity,schools": just those areas while they move across.
 *   "schools" is the Super Admin's list of schools; "school" is the pages a
 *   school's own administrators work in.
 *
 * Only cp-classroom's VPS_BUILD_ENV repository variable sets it. Signing in
 * is always on the server once any area is, because every request needs the
 * real session. NEXT_PUBLIC_API_URL names the server (classapi.techmawu.com
 * by default); NEXT_PUBLIC_API_URL_BY_HOST names it for other web addresses.
 */

export const API_AREAS = ["identity", "schools", "school"] as const;
export type ApiArea = (typeof API_AREAS)[number];

export function parseDataSource(raw: string | undefined): ReadonlySet<ApiArea> {
  const value = (raw ?? "").trim().toLowerCase();
  if (value === "" || value === "mock") return new Set();
  if (value === "api") return new Set(API_AREAS);
  if (!value.startsWith("api:")) return new Set();
  const named = value
    .slice(4)
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is ApiArea => (API_AREAS as readonly string[]).includes(s));
  return named.length ? new Set<ApiArea>(["identity", ...named]) : new Set();
}

const AREAS = parseDataSource(process.env.NEXT_PUBLIC_DATA_SOURCE);

/** True when cp runs against the server: real accounts, no demo data. */
export const API_MODE = AREAS.size > 0;

export const usesApi = (area: ApiArea) => AREAS.has(area);

/**
 * The server's address for someone at this web address. The sign-in cookie
 * works within one domain, so another web address needs the server under its
 * own domain: `byHost` lists them as "web host=server URL", comma-separated.
 */
export function apiUrlFor(host: string | undefined, main: string | undefined, byHost: string | undefined): string {
  const own = (byHost ?? "")
    .split(",")
    .map((pair) => pair.split("=").map((s) => s.trim()))
    .find(([h, url]) => h && url && h.toLowerCase() === host?.toLowerCase())?.[1];
  return (own || main || "https://classapi.techmawu.com").replace(/\/+$/, "");
}

export const API_URL = apiUrlFor(typeof window === "undefined" ? undefined : window.location.hostname, process.env.NEXT_PUBLIC_API_URL, process.env.NEXT_PUBLIC_API_URL_BY_HOST);

/** A school's own pages that have moved to the server. */
const SCHOOL_PAGES = /^\/school\/(dashboard|analytics|live-classes|audit-logs|academic-sessions|promotion|programmes|subjects|parents|settings|setup|enrolments|attendance|learning-outcomes|class-materials|question-bank|grades|report-cards|certificates|message-center|vacation-register|vacation(?:\/(batches|pricing|registrations|payments|incentives|matching|teacher-pay|alerts|groups|registration-message|referrals))?|(classes|teachers|students|assessments)(\/[^/]+)?|courses(\/[^/]+(\/items\/[^/]+(\/interactive)?)?)?)$/;
/** A teacher's pages that have: their courses, what's in them, and their assessments. */
const TEACHER_PAGES = /^\/teacher\/(dashboard|analytics|live|subjects|content|class-materials|question-bank|grades|report-cards|certificates|classes|students|academic-sessions|flashcards(\/[^/]+)?|assessments(\/[^/]+)?|courses\/[^/]+(\/items\/[^/]+(\/interactive)?)?)$/;
/** A student's subjects, their assignments and quizzes, and the learning area (students learn there; staff preview it). */
const LEARN_PAGES = /^\/(student\/(dashboard|live|subjects|learning|class-materials|assignments|quizzes|grades|badges|certificates|tutor|explore|classes|academic-sessions|flashcards(\/[^/]+)?|assessments\/[^/]+)|learn\/[^/]+(\/[^/]+)?)$/;

/**
 * The pages that already run on the server. In API mode every other page
 * shows a notice instead of the demo data, so real accounts never see or
 * write demo records.
 */
export function pageOnServer(pathname: string, areas: ReadonlySet<ApiArea> = AREAS): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  // Public Vacation Classes: landing, register, join with a personal code, and a student's own registrations.
  if (areas.size > 0 && /^\/vacation(\/(register|join|mine|register-group(\/[^/]+)?))?$/.test(path)) return true;
  // Everyone's notifications (spec section 41).
  if (areas.size > 0 && path === "/notifications") return true;
  // Everyone's Preferences: email alerts and this device's push notifications.
  if (areas.size > 0 && path === "/settings") return true;
  // Everyone's profile, and another person's page at the same school.
  if (areas.size > 0 && /^\/profile(\/[^/]+)?$/.test(path)) return true;
  // Everyone's chats (spec section 41.2): the server decides who may write to whom.
  if (areas.size > 0 && path === "/messages") return true;
  // Report cards (spec section 38.3): one to read and print, or a class's to print; the server decides who may.
  if (areas.has("school") && /^\/report-cards\/[^/]+$/.test(path)) return true;
  // A certificate, to read and print (spec section 38.4).
  if (areas.has("school") && /^\/certificates\/[^/]+$/.test(path)) return true;
  // Class and subject forums (spec section 41.3): each course's own, for its class and teacher.
  if (areas.has("school") && /^\/forums(\/[^/]+(\/[^/]+)?)?$/.test(path)) return true;
  // A live class's lobby, room and end (spec sections 32 and 33): the server decides who may come in.
  if (areas.has("school") && /^\/classroom\/[^/]+(\/(lobby|ended))?$/.test(path)) return true;
  // A class recording (spec section 34) and one class's report (section 40.1).
  if (areas.has("school") && /^\/(recordings|live-report)\/[^/]+$/.test(path)) return true;
  // Announcements (spec section 41) and the school calendar (section 42): everyone at the school.
  if (areas.has("school") && (path === "/announcements" || path === "/calendar")) return true;
  // The parent portal (spec section 22.3): linked children only.
  if (areas.has("school") && /^\/parent\/(dashboard|children(\/[^/]+)?)$/.test(path)) return true;
  if (areas.has("schools")) {
    // The dashboard (a Country Administrator's too), the list, Add School, the import and a school's own page; the Email Outbox.
    if (path === "/super-admin/dashboard" || path === "/super-admin/emails" || path === "/super-admin/sms" || path === "/super-admin/push") return true;
    if (/^\/super-admin\/schools(\/[^/]+)?$/.test(path)) return true;
    // Users, administrators, roles and permissions, the audit log (spec sections 9.2 and 50) and Platform Settings (section 4).
    if (/^\/super-admin\/(users|administrators|country-administrators|roles|permissions|role-assignments|audit-logs|settings|clear-data|vacation|vacation\/payments)$/.test(path)) return true;
    // Importing people and the catalogue reach into schools' own records.
    if (areas.has("school") && (path === "/super-admin/import" || path === "/super-admin/catalogue")) return true;
    // The class library reaches into schools' courses (spec section 25.3).
    if (areas.has("school") && path === "/super-admin/materials") return true;
    // Class materials reach classes in many schools (spec section 25.4).
    if (areas.has("school") && path === "/super-admin/class-materials") return true;
    // Announcements to many schools at once (spec section 41.4.1).
    if (areas.has("school") && path === "/super-admin/announcements") return true;
    // Each country's grading, which its schools show grades in (spec section 38.2).
    if (areas.has("school") && path === "/super-admin/grading") return true;
    // Read-only views across schools: academic structure, assessments and learning outcomes (spec sections 11, 35 and 25.2).
    if (/^\/super-admin\/(academic|assessments|learning-outcomes)$/.test(path)) return true;
    // Content: courses in any school, where SCORM packages are added (spec section 26.2).
    if (areas.has("school") && path === "/super-admin/content") return true;
    // Analytics (spec sections 43–49): rollups for every country, or one country for a Country Administrator.
    if (areas.has("school") && /^\/super-admin\/analytics(\/(countries|regions|districts|schools)(\/[^/]+)?)?$/.test(path)) return true;
    // Live classes, recordings and attendance across every school (spec sections 31 to 40).
    if (path === "/super-admin/live") return true;
  }
  return areas.has("school") && (SCHOOL_PAGES.test(path) || TEACHER_PAGES.test(path) || LEARN_PAGES.test(path));
}
