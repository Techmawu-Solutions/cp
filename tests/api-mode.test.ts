import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { API_MODE, apiUrlFor, pageOnServer, parseDataSource } from "@/lib/api/mode";
import { apiCodes, apiPlace, cpPlace, formErrors, toSchool, type ApiCountry, type ApiSchool } from "@/lib/api/schools";
import { currentUserFrom, type Me } from "@/lib/api/identity";
import { fromApi, toPatch } from "@/lib/api/platform-settings";
import { ApiError, toApiError } from "@/lib/api/client";
import { CONNECTION_PROBLEM, errorText, isReadable, SOMETHING_WENT_WRONG } from "@/lib/errors";
import { scope, sessionsOf, toWorkspaceSchool, type ApiWorkspace } from "@/lib/api/workspace";
import { filledCells, issuesByRow } from "@/lib/sources/import-rows";
import { loadState } from "@/lib/sources/load";
import { toCourse, toItem, toSection, type ApiCourse } from "@/lib/api/courses";
import { placed } from "@/lib/helpers";
import { thumbnailChange } from "@/lib/images";
import { toClass, toSubject } from "@/lib/api/academic";
import { toLearnItem } from "@/lib/api/learn";
import { toChatEntry, toChatMeeting, toChatMessage } from "@/lib/api/chat";
import { importRows } from "@/lib/sources/student-import";
import { studentRecord } from "@/lib/sources/student";
import { studentQuery } from "@/lib/sources/students";
import type { StudentRow } from "@/lib/student-import";
import { NAV, type NavItem } from "@/lib/nav";

test("each web address uses the server under its own domain", () => {
  const byHost = "classroom.jubenpharmacy.com=https://classapi.jubenpharmacy.com/, other.example = https://api.other.example";
  const at = (host?: string, list: string | undefined = byHost) => apiUrlFor(host, "https://classapi.techmawu.com", list);
  assert.equal(at("classroom.jubenpharmacy.com"), "https://classapi.jubenpharmacy.com");
  assert.equal(at("other.example"), "https://api.other.example");
  for (const host of ["classroom.techmawu.com", "jubenpharmacy.com", undefined]) assert.equal(at(host), "https://classapi.techmawu.com");
  assert.equal(at("classroom.jubenpharmacy.com", ""), "https://classapi.techmawu.com");
  assert.equal(apiUrlFor(undefined, undefined, undefined), "https://classapi.techmawu.com");
});

describe("where the data comes from (NEXT_PUBLIC_DATA_SOURCE)", () => {
  test("nothing set means the in-browser demo, exactly as before", () => {
    for (const raw of [undefined, "", "  ", "mock", "MOCK", "nonsense", "api:", "api:nothing"]) assert.equal(parseDataSource(raw).size, 0, String(raw));
    // The tests run without the variable, the way the public Vercel demo builds.
    assert.equal(API_MODE, false);
  });

  test("api turns on every area that has moved to the server", () => {
    assert.deepEqual([...parseDataSource("api")].sort(), ["identity", "school", "schools"]);
    assert.deepEqual([...parseDataSource(" API ")].sort(), ["identity", "school", "schools"]);
  });

  test("naming areas turns on those, and signing in always comes with them", () => {
    assert.deepEqual([...parseDataSource("api:schools")].sort(), ["identity", "schools"]);
    assert.deepEqual([...parseDataSource("api:identity")], ["identity"]);
    assert.deepEqual([...parseDataSource("api:schools,unknown")].sort(), ["identity", "schools"]);
  });
});

describe("which pages run on the server", () => {
  const schools = parseDataSource("api:schools");
  const identityOnly = parseDataSource("api:identity");

  test("the Super Admin's school screens, once schools have moved", () => {
    for (const path of ["/super-admin/schools", "/super-admin/schools/", "/super-admin/schools/new", "/super-admin/schools/import", "/super-admin/schools/U2Nob29sOjE"]) assert.ok(pageOnServer(path, schools), path);
    assert.ok(!pageOnServer("/super-admin/schools", identityOnly));
  });

  test("a school's own pages, once they have moved", () => {
    const school = parseDataSource("api:school");
    for (const path of ["/school/academic-sessions", "/school/promotion", "/school/programmes", "/school/subjects", "/school/classes/", "/school/classes/U2Nob29sQ2xhc3M6MQ", "/school/teachers", "/school/teachers/import", "/school/teachers/VGVhY2hlcjox", "/school/students", "/school/students/import", "/school/students/U3R1ZGVudDox", "/school/parents", "/school/settings", "/school/courses", "/school/courses/Q291cnNlOjE", "/school/courses/Q291cnNlOjE/items/Q29udGVudEl0ZW06MQ", "/school/learning-outcomes", "/teacher/subjects", "/teacher/content", "/teacher/courses/Q291cnNlOjE", "/teacher/courses/Q291cnNlOjE/items/Q29udGVudEl0ZW06MQ", "/teacher/courses/Q291cnNlOjE/items/Q29udGVudEl0ZW06MQ/interactive", "/school/courses/Q291cnNlOjE/items/Q29udGVudEl0ZW06MQ/interactive", "/student/subjects", "/student/learning", "/school/class-materials", "/teacher/class-materials", "/school/question-bank", "/teacher/question-bank", "/student/class-materials", "/learn/Q291cnNlOjE", "/learn/Q291cnNlOjE/Q29udGVudEl0ZW06MQ", "/teacher/assessments", "/teacher/assessments/new", "/teacher/assessments/QXNzZXNzbWVudDox", "/school/assessments", "/school/assessments/QXNzZXNzbWVudDox", "/student/assignments", "/student/quizzes", "/student/assessments/QXNzZXNzbWVudDox", "/teacher/grades", "/school/grades", "/student/grades"]) {
      assert.ok(pageOnServer(path, school), path);
      assert.ok(!pageOnServer(path, schools), path);
    }
    assert.ok(pageOnServer("/school/vacation/batches", school));
    assert.ok(!pageOnServer("/school/vacation/batches", schools));
    assert.ok(pageOnServer("/school/vacation/pricing", school));
    assert.ok(!pageOnServer("/school/vacation/pricing", schools));
    assert.ok(pageOnServer("/school/vacation/registrations", school));
    assert.ok(!pageOnServer("/school/vacation/registrations", schools));
    assert.ok(pageOnServer("/school/vacation/incentives", school));
    assert.ok(!pageOnServer("/school/vacation/incentives", schools));
    assert.ok(pageOnServer("/school/vacation/matching", school));
    assert.ok(!pageOnServer("/school/vacation/matching", schools));
    assert.ok(pageOnServer("/school/vacation/teacher-pay", school));
    assert.ok(!pageOnServer("/school/vacation/teacher-pay", schools));
    assert.ok(pageOnServer("/school/vacation", school));
    assert.ok(!pageOnServer("/school/vacation", schools));
    assert.ok(pageOnServer("/school/vacation/alerts", school));
    assert.ok(!pageOnServer("/school/vacation/alerts", schools));
    assert.ok(pageOnServer("/school/vacation-register", school));
    assert.ok(!pageOnServer("/school/vacation-register", schools));
    assert.ok(pageOnServer("/parent/dashboard", school));
    assert.ok(!pageOnServer("/parent/dashboard", schools));
    assert.ok(pageOnServer("/parent/children", school));
    assert.ok(pageOnServer("/parent/children/U3R1ZGVudDox", school));
    assert.ok(!pageOnServer("/parent/children", schools));
    assert.ok(pageOnServer("/school/analytics", school));
    assert.ok(pageOnServer("/teacher/analytics", school));
    assert.ok(!pageOnServer("/school/analytics", schools));
    assert.ok(pageOnServer("/vacation", parseDataSource("api")));
    assert.ok(pageOnServer("/vacation/register", parseDataSource("api")));
    assert.ok(pageOnServer("/vacation/register-group", parseDataSource("api")));
    assert.ok(pageOnServer("/vacation/register-group/VmFjYXRpb25CdWxrT3JkZXI6MQ", parseDataSource("api")));
    assert.ok(pageOnServer("/vacation/join", parseDataSource("api")));
    assert.ok(pageOnServer("/vacation/mine", parseDataSource("api:identity")));
    assert.ok(!pageOnServer("/vacation", new Set()));
    for (const path of ["/school/classes/x/edit", "/school/courses/x/items/y/interactive/z", "/teacher/courses", "/teacher/courses/x/items/y/results", "/teacher/assessments/x/grade", "/school/assessments/x/y", "/student/assessments", "/student/assessments/x/y", "/student", "/learn", "/learn/x/y/z", "/classroom", "/classroom/x/whiteboard"]) assert.ok(!pageOnServer(path, school), path);
    assert.ok(pageOnServer("/student/tutor", school));
    assert.ok(pageOnServer("/student/explore", school));
    assert.ok(!pageOnServer("/student/tutor", schools));
    assert.ok(!pageOnServer("/student/explore", schools));
    for (const path of ["/school/setup", "/school/enrolments", "/school/attendance", "/teacher/classes", "/teacher/students", "/teacher/academic-sessions", "/student/classes", "/student/academic-sessions"]) {
      assert.ok(pageOnServer(path, school), path);
      assert.ok(!pageOnServer(path, schools), path);
    }
  });

  test("live classes, their lobby, room and end, once the school's pages have moved", () => {
    const school = parseDataSource("api:school");
    for (const path of ["/school/live-classes", "/teacher/live", "/student/live", "/classroom/TGl2ZVNlc3Npb246MQ", "/classroom/TGl2ZVNlc3Npb246MQ/lobby", "/classroom/TGl2ZVNlc3Npb246MQ/ended", "/recordings/UmVjb3JkaW5nOjE", "/live-report/TGl2ZVNlc3Npb246MQ"]) {
      assert.ok(pageOnServer(path, school), path);
      assert.ok(!pageOnServer(path, schools), path);
    }
  });

  test("importing people, the catalogue, the class library, class materials, grading and content need both the schools and their records", () => {
    for (const path of ["/super-admin/import", "/super-admin/catalogue", "/super-admin/materials", "/super-admin/class-materials", "/super-admin/announcements", "/super-admin/grading", "/super-admin/content"]) {
      assert.ok(pageOnServer(path, parseDataSource("api")), path);
      assert.ok(!pageOnServer(path, parseDataSource("api:school")), path);
    }
  });

  test("analytics pages run on the server once schools and their records have moved", () => {
    const api = parseDataSource("api");
    for (const path of ["/super-admin/analytics", "/super-admin/analytics/countries", "/super-admin/analytics/countries/Q291bnRyeTox", "/super-admin/analytics/regions", "/super-admin/analytics/districts", "/super-admin/analytics/schools", "/super-admin/analytics/schools/U2Nob29sOjE"]) {
      assert.ok(pageOnServer(path, api), path);
      assert.ok(!pageOnServer(path, parseDataSource("api:schools")), path);
    }
    assert.ok(pageOnServer("/super-admin/live", api));
    assert.ok(pageOnServer("/super-admin/live", schools));
    assert.ok(!pageOnServer("/super-admin/live", parseDataSource("api:school")));
  });

  test("the role dashboards run on the server with their areas, the parent portal included", () => {
    assert.ok(pageOnServer("/super-admin/dashboard", schools));
    for (const path of ["/school/dashboard", "/teacher/dashboard", "/student/dashboard", "/parent/dashboard", "/parent/children"]) {
      assert.ok(pageOnServer(path, parseDataSource("api:school")), path);
      assert.ok(!pageOnServer(path, schools), path);
    }
  });

  test("everyone's notifications run on the server, and the Email Outbox with the schools", () => {
    assert.ok(pageOnServer("/notifications", parseDataSource("api:identity")));
    assert.ok(pageOnServer("/super-admin/emails", schools));
    assert.ok(!pageOnServer("/super-admin/emails", parseDataSource("api:school")));
    assert.ok(pageOnServer("/super-admin/sms", schools));
    assert.ok(!pageOnServer("/super-admin/sms", parseDataSource("api:school")));
    assert.ok(pageOnServer("/super-admin/push", schools));
    assert.ok(pageOnServer("/super-admin/vacation", schools));
    assert.ok(!pageOnServer("/super-admin/vacation", parseDataSource("api:school")));
    // Preferences (email alerts, device notifications) run on the server for everyone signed in.
    assert.ok(pageOnServer("/settings", parseDataSource("api:school")));
    assert.ok(!pageOnServer("/settings", new Set()));
    assert.ok(pageOnServer("/profile", parseDataSource("api:identity")));
    assert.ok(pageOnServer("/profile/VXNlcjox", parseDataSource("api:identity")));
    assert.ok(!pageOnServer("/profile", new Set()));
    assert.ok(!pageOnServer("/notifications", parseDataSource(undefined)));
    // Messages too: the server decides who may write to whom.
    assert.ok(pageOnServer("/messages", parseDataSource("api:identity")));
    assert.ok(pageOnServer("/messages/", parseDataSource("api:school")));
    assert.ok(!pageOnServer("/messages", new Set()));
    // Forums belong to a school's courses: on the server with the school's area (spec section 41.3).
    const school = parseDataSource("api:school");
    assert.ok(pageOnServer("/forums", school));
    assert.ok(pageOnServer("/forums/Q291cnNlOjE", school));
    assert.ok(pageOnServer("/forums/Q291cnNlOjE/Rm9ydW1UaHJlYWQ6Mg", school));
    assert.ok(!pageOnServer("/forums/a/b/c", school));
    assert.ok(!pageOnServer("/forums", parseDataSource("api:identity")));
    assert.ok(!pageOnServer("/forums", new Set()));
  });

  test("report cards run on the server with the school's area; the demo never shows them (spec section 38.3)", () => {
    const school = parseDataSource("api:school");
    assert.ok(pageOnServer("/school/report-cards", school));
    assert.ok(pageOnServer("/teacher/report-cards", school));
    assert.ok(pageOnServer("/report-cards/UmVwb3J0Q2FyZDox", school));
    assert.ok(pageOnServer("/report-cards/print", school));
    assert.ok(!pageOnServer("/report-cards/a/b", school));
    assert.ok(!pageOnServer("/report-cards/UmVwb3J0Q2FyZDox", parseDataSource("api:identity")));
    assert.ok(!pageOnServer("/school/report-cards", parseDataSource("api:identity,schools")));
    // The demo's menus are built without the server, so its links never appear there.
    const hrefs = (items: NavItem[]): string[] => items.flatMap((i) => [i.href, ...hrefs(i.children ?? [])]);
    assert.ok(!hrefs([...NAV.school, ...NAV.teacher, ...NAV.student]).some((h) => h.includes("report-cards")));
  });

  test("certificates run on the server with the school's area, and the demo has no menu items for them (spec section 38.4)", () => {
    const school = parseDataSource("api:school");
    for (const path of ["/school/certificates", "/teacher/certificates", "/student/certificates", "/student/badges", "/certificates/Q2VydGlmaWNhdGU6MQ"]) assert.ok(pageOnServer(path, school), path);
    assert.ok(!pageOnServer("/certificates/a/b", school));
    assert.ok(!pageOnServer("/student/certificates", parseDataSource("api:identity")));
    const hrefs = (items: NavItem[]): string[] => items.flatMap((i) => [i.href, ...hrefs(i.children ?? [])]);
    assert.ok(!hrefs([...NAV.school, ...NAV.teacher, ...NAV.student]).some((h) => h.includes("certificates")));
  });

  // The live menu leaves out any page pageOnServer doesn't name, without a word: a new page is easy to forget there.
  test("every page in the school and Vacation Classes menus runs on the server", () => {
    const school = parseDataSource("api:school");
    const hrefs = (items: NavItem[]): string[] => items.flatMap((i) => [i.href, ...hrefs(i.children ?? [])]);
    const missing = [...new Set(hrefs([...NAV.school, ...NAV.vacation]))].filter((h) => !pageOnServer(h.split("?")[0]!, school));
    assert.deepEqual(missing, []);
  });

  test("announcements and the calendar run on the server with the school's area; the demo has no Announcements menu item (spec sections 41, 42)", () => {
    const school = parseDataSource("api:school");
    for (const path of ["/announcements", "/calendar"]) {
      assert.ok(pageOnServer(path, school), path);
      assert.ok(!pageOnServer(path, parseDataSource("api:identity")), path);
    }
    assert.ok(!pageOnServer("/announcements/x", school));
    const hrefs = (items: NavItem[]): string[] => items.flatMap((i) => [i.href, ...hrefs(i.children ?? [])]);
    const all = hrefs([...NAV.school, ...NAV.teacher, ...NAV.student, ...NAV.parent]);
    assert.ok(!all.includes("/announcements"));
    assert.ok(all.includes("/calendar"));
  });

  test("users, roles, permissions and the audit log run on the server with the schools; a school's audit log with its area", () => {
    for (const path of ["/super-admin/users", "/super-admin/administrators", "/super-admin/country-administrators", "/super-admin/roles", "/super-admin/permissions", "/super-admin/role-assignments", "/super-admin/audit-logs", "/super-admin/settings", "/super-admin/academic", "/super-admin/assessments", "/super-admin/learning-outcomes"]) {
      assert.ok(pageOnServer(path, schools), path);
      assert.ok(!pageOnServer(path, identityOnly), path);
    }
    assert.ok(pageOnServer("/school/audit-logs", parseDataSource("api:school")));
    assert.ok(!pageOnServer("/school/audit-logs", schools));
    assert.ok(!pageOnServer("/super-admin/users/x", schools));
  });

  test("everything else shows the notice instead of demo data", () => {
    for (const path of ["/super-admin/import", "/super-admin/catalogue", "/super-admin/materials", "/super-admin/grading", "/super-admin/content", "/super-admin/schools/x/edit", "/school/dashboard", "/teacher/dashboard", "/"]) assert.ok(!pageOnServer(path, schools), path);
  });
});

const ghana: ApiCountry = {
  id: "Q291bnRyeTox",
  code: "GH",
  name: "Ghana",
  school_codes: [
    { code: "waec", label: "WAEC code" },
    { code: "ges_emis", label: "GES EMIS code" },
  ],
  regions: [{ id: "UmVnaW9uOjE", name: "Greater Accra", districts: [{ id: "RGlzdHJpY3Q6MQ", name: "Accra Metro" }] }],
} as unknown as ApiCountry;

const school: ApiSchool = {
  id: "U2Nob29sOjE",
  kind: "school",
  name: "Ridgeview Senior High School",
  short_name: "RSHS",
  sms_name: "Ridge SHS",
  ownership: "public",
  categories: ["SHS"],
  country: { id: "Q291bnRyeTox", code: "GH", name: "Ghana" },
  region: { id: "UmVnaW9uOjE", name: "Greater Accra" },
  district: { id: "RGlzdHJpY3Q6MQ", name: "Accra Metro" },
  address: "P.O. Box 1",
  phone: "+233200000000",
  email: "office@ridgeview.edu.gh",
  website: null,
  exam_number_name: null,
  codes: { waec: "0010712", ges_emis: "9876543210" },
  logo_color: "#2563eb",
  logo_url: null,
  status: "active",
  onboarded_on: "2026-09-01",
  session_structure: "semester",
  parent_access: false,
  ai_tutor: true,
  progression_model: "cohort",
  counts: { students: 812, teachers: 41 },
  administrators: [{ id: "VXNlcjoy", name: "Ama Owusu", email: "ama@ridgeview.edu.gh", phone: null, status: "invited", last_active_at: null }],
};

describe("schools in cp's own shape", () => {
  test("places map to cp's geography ids by country code and region and district names", () => {
    assert.deepEqual(cpPlace(school), { countryId: "gh", regionId: "gar", districtId: cpPlace(school).districtId });
    assert.ok(cpPlace(school).districtId, "Accra Metro is in cp's district list");
  });

  test("and back to the server's ids, or null when the server doesn't have the place", () => {
    const place = cpPlace(school);
    assert.deepEqual(apiPlace([ghana], place), { country_id: "Q291bnRyeTox", region_id: "UmVnaW9uOjE", district_id: "RGlzdHJpY3Q6MQ" });
    assert.equal(apiPlace([ghana], { ...place, districtId: "nowhere" }), null);
    assert.equal(apiPlace([], place), null);
  });

  test("the WAEC code and the ministry's number become the country's code schemes", () => {
    assert.deepEqual(apiCodes(ghana, " 0010712 ", "9876543210"), { waec: "0010712", ges_emis: "9876543210" });
    assert.deepEqual(apiCodes(ghana, "", "9876543210"), { waec: null, ges_emis: "9876543210" });
    const mozambique = { school_codes: [{ code: "ministry", label: "Código da Escola" }] } as unknown as ApiCountry;
    assert.deepEqual(apiCodes(mozambique, "0010712", "12345"), { ministry: "12345" }, "no WAEC code where the country has none");
  });

  test("a school from the server reads like a demo school", () => {
    const row = toSchool(school);
    assert.equal(row.shortName, "RSHS");
    assert.equal(row.smsName, "Ridge SHS");
    assert.equal(row.waecCode, "0010712");
    assert.equal(row.emisCode, "9876543210");
    assert.equal(row.regionId, "gar");
    assert.equal(row.website, undefined);
    assert.deepEqual(row.computed, { students: 812, teachers: 41 });
    assert.equal(row.aiTutor, true);
    assert.deepEqual(row.administrators, [{ id: "VXNlcjoy", name: "Ama Owusu", email: "ama@ridgeview.edu.gh", phone: null, status: "invited", lastActive: null }]);
  });

  test("the logo and the letterhead come with the school and the workspace (spec section 5.3)", () => {
    assert.equal(toSchool(school).logoUrl, undefined, "no logo: the initials badge");
    const logo = "https://classapi.example/api/v1/school-logos/U2Nob29sOjE?v=7";
    assert.equal(toSchool({ ...school, logo_url: logo }).logoUrl, logo);
    const workspace = {
      id: "U2Nob29sOjE",
      kind: "school",
      name: "Ridgeview Senior High School",
      short_name: "RSHS",
      status: "active",
      categories: ["SHS"],
      country: { code: "GH", name: "Ghana", calendar_year: false, dial_code: "+233" },
      timezone: "Africa/Accra",
      currency: "GHS",
      locale: "en",
      branding: { logo_color: "#2563eb", logo_url: logo, primary: "#1d4ed8", sidebar: null },
      letterhead: { address: "P.O. Box 1, Accra", phone: "+233200000000", email: "info@ridgeview.edu.gh", website: null },
      session_structure: "term",
      progression_model: "cohort",
      parent_access: false,
      ai_tutor: false,
      levels: ["SHS 1", "SHS 2", "SHS 3"],
      missing_profile: [],
      active_session: null,
      viewing_session: null,
    } as unknown as ApiWorkspace;
    const mine = toWorkspaceSchool(workspace);
    assert.equal(mine.logoUrl, logo);
    assert.deepEqual([mine.address, mine.phone, mine.email, mine.website], ["P.O. Box 1, Accra", "+233200000000", "info@ridgeview.edu.gh", undefined]);
    assert.deepEqual(mine.branding, { primary: "#1d4ed8", sidebar: undefined });
  });

  test("the server's field messages land under cp's form fields", () => {
    const e = new ApiError(422, "VALIDATION_FAILED", "Check the form.", [
      { field: "codes.waec", messages: ["That WAEC code is taken."] },
      { field: "codes.ges_emis", messages: ["That code is taken."] },
      { field: "admin.email", messages: ["Already used."] },
      { field: "short_name", messages: ["Too long."] },
      { field: "sessions.1.start_date", messages: ["Overlaps."] },
    ]);
    assert.deepEqual(formErrors(e), { waecCode: "That WAEC code is taken.", emisCode: "That code is taken.", adminEmail: "Already used.", shortName: "Too long.", "sessions.1.startDate": "Overlaps." });
  });
});

describe("errors from the server", () => {
  test("the envelope becomes an ApiError with its code and message", () => {
    const e = toApiError(403, { error: { code: "SCHOOL_CLOSED", message: "Ridgeview is suspended.", details: [] } });
    assert.equal(e.code, "SCHOOL_CLOSED");
    assert.equal(e.message, "Ridgeview is suspended.");
    assert.equal(e.status, 403);
  });

  test("no answer at all reads as a connection problem", () => {
    assert.equal(toApiError(0, null).code, "NETWORK");
    assert.equal(toApiError(0, null).message, CONNECTION_PROBLEM);
  });

  test("an answer with no message for people gets one by its status", () => {
    assert.equal(toApiError(502, "<html>").code, "UNAVAILABLE");
    assert.equal(toApiError(413, null).message, "That is too large to send. Choose a smaller file.");
    assert.equal(toApiError(419, { message: "CSRF token mismatch." }).code, "PAGE_EXPIRED");
    assert.equal(toApiError(500, { message: "Server Error" }).code, "SERVER_ERROR");
    assert.ok(!toApiError(500, { message: "SQLSTATE[HY000]" }).message.includes("SQLSTATE"));
  });

  test("a technical message inside the envelope is replaced", () => {
    const e = toApiError(500, { error: { code: "SERVER_ERROR", message: "SQLSTATE[42S22]: Column not found in App\\Models\\School", details: [] } });
    assert.equal(e.code, "SERVER_ERROR");
    assert.ok(!e.message.includes("SQLSTATE"));
  });
});

describe("what people see when something fails", () => {
  test("a lost connection says so", () => {
    assert.equal(errorText(new TypeError("Failed to fetch"), "That couldn't be saved"), CONNECTION_PROBLEM);
    assert.equal(errorText(new Error("NetworkError when attempting to fetch resource.")), CONNECTION_PROBLEM);
  });

  test("a bug in the code shows the fallback, never its own text", () => {
    assert.equal(errorText(new TypeError("Cannot read properties of undefined (reading 'name')"), "That couldn't be saved"), "That couldn't be saved");
    assert.equal(errorText(new Error("Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON"), "That couldn't be saved"), "That couldn't be saved");
    assert.equal(errorText(undefined), SOMETHING_WENT_WRONG);
  });

  test("messages written for people show as written", () => {
    assert.equal(errorText(new ApiError(422, "BATCH_CLOSED", "This batch is closed.")), "This batch is closed.");
    assert.equal(errorText(new Error("A class with this name already exists in this session.")), "A class with this name already exists in this session.");
    assert.ok(isReadable("Missing required column: email. Download the template to see the expected format."));
  });
});

describe("the signed-in account", () => {
  const me: Me = {
    id: "VXNlcjox",
    name: "Kofi Boateng",
    first_name: "Kofi",
    middle_name: null,
    last_name: "Boateng",
    email: "kofi@techmawu.com",
    username: "kboateng",
    phone: null,
    email_notifications: false,
    web_push_key: null,
    missing_contacts: null, vacation_link: null, exam_number: null,
    locale: "en",
    timezone: null,
    avatar_color: "#0ea5e9",
    avatar_url: null,
    role: { id: "Um9sZToy", key: "country_admin", name: "Country Administrator", scope: "platform" },
    portal: "super-admin",
    permissions: ["schools.view", "schools.create"],
    school_id: null,
    country_scope: { id: "Q291bnRyeTox", code: "GH", name: "Ghana" },
    workspaces: [],
    two_factor: { enabled: false, required: true },
    platform: { name: "Katon360 Classroom", support_email: "info@techmawu.com", max_upload_mb: 200, max_class_capacity: 200, max_vacation_class_capacity: 1000, maintenance_mode: false, mooc_recommendations: true },
  };

  test("reads like cp's current user, with the country as cp's own id", () => {
    const user = currentUserFrom(me);
    assert.equal(user.portal, "super-admin");
    assert.equal(user.countryScope, "gh");
    assert.equal(user.user.countryId, "gh");
    // The email alerts switch on Preferences reads the account's own choice.
    assert.equal(user.user.emailNotifications, false);
    assert.equal(user.roles[0]!.system, true);
    assert.equal(user.roles[0]!.scope, "platform");
    assert.ok(user.can("schools.create"));
    assert.ok(user.can(["schools.delete", "schools.view"]));
    assert.ok(!user.can("schools.delete"));
    assert.deepEqual(user.twoFactor, { enabled: false, required: true });
  });

  test("everyone else is not limited to a country", () => {
    assert.equal(currentUserFrom({ ...me, country_scope: null }).countryScope, null);
  });
});

const apiSession = (id: string, name: string, start: string, status: "active" | "upcoming" | "closed") => ({ id, academic_year_id: "y1", year_name: "2026/2027", type: "semester" as const, name, start_date: start, end_date: "2027-07-30", status, undo_until: null });

describe("the school being worked in", () => {
  test("sessions come newest first, and someone who can't open the Academic Sessions page still gets the active one", () => {
    const active = apiSession("s1", "Semester 1", "2026-09-08", "active");
    const years = [{ id: "y1", name: "2026/2027", start_date: "2026-09-08", end_date: "2027-07-30", sessions: [active, apiSession("s2", "Semester 2", "2027-02-01", "upcoming")] }];
    assert.deepEqual(sessionsOf("sch", years, active).sessions.map((s) => s.id), ["s2", "s1"]);
    const only = sessionsOf("sch", undefined, active);
    assert.deepEqual([only.sessions.map((s) => s.id), only.years.map((y) => y.name)], [["s1"], ["2026/2027"]]);
    assert.deepEqual(sessionsOf("sch", undefined, null), { sessions: [], years: [] });
  });

  test("each request names the school, and the session only when one is picked", () => {
    assert.deepEqual(scope("sch"), { "X-Workspace": "sch" });
    assert.deepEqual(scope("sch", "s1"), { "X-Workspace": "sch", "X-Academic-Session": "s1" });
  });

  test("a page waits for what it needs, reports a failure, and keeps records already shown", () => {
    const refetch = () => undefined;
    assert.equal(loadState(true, { isPending: true, data: undefined, error: null, refetch }).pending, true);
    assert.equal(loadState(false, { isPending: true, data: undefined, error: null, refetch }).pending, false);
    const broken = new Error("no");
    assert.equal(loadState(true, { isPending: false, data: undefined, error: broken, refetch }).error, broken);
    assert.equal(loadState(true, { isPending: false, data: [], error: broken, refetch }).error, null);
  });
});

describe("rows of a file, sent to the server and back", () => {
  test("only the columns that were filled in are sent", () => {
    assert.deepEqual(filledCells([{ code: "SCI", name: "Science", description: "" }], ["code", "description"]), [{ code: "SCI" }]);
  });

  test("the server names only the rows with something to say; the rest have no issues", () => {
    const issue = { field: "code", message: "Duplicate code", kind: "duplicate" as const };
    assert.deepEqual(issuesByRow([{ row: 1, issues: [issue] }], 3), [[], [issue], []]);
  });
});

describe("a school's students, asked of the server", () => {
  const table = { search: "", filters: {}, sort: null, page: 0 };

  test("the table's search, filters and order in the server's words", () => {
    assert.deepEqual(studentQuery(table), {});
    assert.deepEqual(studentQuery({ ...table, search: "  Mensah ", filters: { class: "__none", status: "active", gender: "__all", signin: "slip" }, sort: { key: "num", dir: "desc" } }), { q: "Mensah", class_id: "none", status: "active", sign_in: "slip", sort: "-student_number" });
    assert.deepEqual(studentQuery({ ...table, filters: { class: "U2Nob29sQ2xhc3M6MQ" }, sort: { key: "name", dir: "asc" } }), { class_id: "U2Nob29sQ2xhc3M6MQ", sort: "name" });
    assert.deepEqual(studentQuery({ ...table, sort: { key: "gender", dir: "asc" } }), {}, "a column the server can't sort by");
  });

  test("an import sends only the filled columns the server reads, and who is a different person", () => {
    const ama = { first_name: "Ama", last_name: "Mensah", class: "1A", email: "", index_number: "001234567826" } as StudentRow;
    const kofi = { first_name: "Kofi", last_name: "Asare", class: "1A" } as StudentRow;
    assert.deepEqual(importRows([ama, kofi], new Set([kofi])), [
      { first_name: "Ama", last_name: "Mensah", class: "1A" },
      { first_name: "Kofi", last_name: "Asare", class: "1A", different_person: "1" },
    ]);
  });

  test("class moves and subjects read as they do in the demo", () => {
    assert.deepEqual(studentRecord({}), { history: [], subjects: [] });
    const { history, subjects } = studentRecord({
      class_history: [{ session_id: "s1", session: "2026/27 · Semester 1", class: "2A2", moves: [{ from: "2A1", to: "2A2", moved_on: "2026-11-12" }] }],
      subjects: [
        { id: "x1", name: "Physics", class: "2A2", teacher: "Mr. Kofi Asante", from: null, until: null },
        { id: "x1", name: "Physics", class: "2A1", teacher: null, from: null, until: "2026-11-12" },
      ],
    } as unknown as Parameters<typeof studentRecord>[0]);
    assert.equal(history[0]!.value, "2A1, then 2A2 from 12 Nov 2026");
    assert.equal(subjects[0]!.note, "Mr. Kofi Asante");
    assert.equal(subjects[1]!.note, "Unassigned · 2A1, until 12 Nov 2026");
  });
});

describe("courses on the server", () => {
  const course: ApiCourse = {
    id: "c1",
    session_id: "s1",
    title: "Physics — 2A1",
    description: null,
    section_label: "Week",
    subject: { id: "sub1", name: "Physics", code: "PHY", color: "#123456", thumbnail_url: "https://files.example/physics.jpg" },
    class: { id: "cls1", name: "2A1", level: "SHS2", thumbnail_url: null },
    teacher: { id: "t1", name: "Mr. Kofi Asante" },
    counts: { students: 30, sections: 1, items: 1, published_items: 0 },
    sections: [
      {
        id: "sec1",
        title: "Week 1",
        description: null,
        published: false,
        available_from: null,
        items: [
          {
            id: "i1",
            section_id: "sec1",
            course_id: "c1",
            type: "document",
            title: "Notes",
            description: null,
            url: null,
            file: { id: "f1", name: "notes.pdf", mime_type: "application/pdf", size_bytes: 2048, status: "ready" }, scorm: null,
            duration_minutes: null,
            assessment_id: null,
            assessment_status: null,
            published: true,
            available_from: "2027-01-10T08:00:00Z",
            created_at: "2026-12-17T10:00:00Z",
            counts: { questions: 0, outcomes: 2, indicators: 0 },
            outcomes_updated_at: null,
            body: null,
            learning_outcomes: ["One", "Two"],
            learning_indicators: [],
          },
        ],
      },
    ],
  };

  test("a course, its sections and items become cp's own records", () => {
    assert.deepEqual(toCourse({ schoolId: "sch", sessionId: "s1" }, course), { id: "c1", schoolId: "sch", sessionId: "s1", subjectId: "sub1", classId: "cls1", teacherId: "t1", title: "Physics — 2A1", description: "", sectionLabel: "Week" });
    const section = toSection("c1", course.sections![0]!, 0);
    assert.equal(section.published, false);
    assert.equal(section.availableFrom, undefined);
    const item = toItem(course.sections![0]!.items![0]!, 3);
    assert.equal(item.moduleId, "sec1");
    assert.equal(item.order, 3);
    assert.equal(item.fileName, "notes.pdf");
    assert.equal(item.fileSize, 2048);
    assert.equal(item.availableFrom, "2027-01-10T08:00:00Z");
    assert.deepEqual(item.learningOutcomes, ["One", "Two"]);
    // No indicators is the same as none written, as in the demo.
    assert.equal(item.learningIndicators, undefined);
  });

  test("moving an item or a section", () => {
    assert.deepEqual(placed(["a", "b", "c"], "c", "a"), ["c", "a", "b"]);
    assert.deepEqual(placed(["a", "b", "c"], "a", null), ["b", "c", "a"]);
    // From another section: it joins this one.
    assert.deepEqual(placed(["a", "b"], "x", "b"), ["a", "x", "b"]);
    // A target that's gone puts it last rather than losing it.
    assert.deepEqual(placed(["a", "b"], "x", "zz"), ["a", "b", "x"]);
  });
});

describe("the learning area on the server", () => {
  test("a listed item becomes cp's own record, published, with its file and the lesson text read later", () => {
    const listed = { id: "it1", section_id: "sec1", type: "document" as const, title: "Notes", description: null, url: null, file: { name: "notes.pdf", mime_type: "application/pdf", size_bytes: 2048 }, duration_minutes: null, created_at: "2026-12-17T10:00:00Z", interactive: false };
    const item = toLearnItem("c1", listed, 2);
    assert.equal(item.courseId, "c1");
    assert.equal(item.moduleId, "sec1");
    assert.equal(item.order, 2);
    assert.equal(item.published, true);
    assert.equal(item.description, "");
    assert.equal(item.fileName, "notes.pdf");
    assert.equal(item.fileSize, 2048);
    assert.equal(item.body, undefined);
    assert.equal(toLearnItem("c1", { ...listed, type: "text", file: null }, 0, "Read this").body, "Read this");
  });
});

describe("Platform Settings on the server", () => {
  const saved = fromApi({ platform_name: "Katon360 Classroom", support_email: "info@techmawu.com", allow_self_registration: false, maintenance_mode: false, max_upload_mb: 200, max_class_capacity: 200, max_vacation_class_capacity: 1000, recording_retention_days: 365, mooc_recommendations: true, tutor_general_knowledge: true, updated_at: null });

  test("reads the server's names as cp's", () => {
    assert.equal(saved.platformName, "Katon360 Classroom");
    assert.equal(saved.maxUploadMb, 200);
  });

  test("sends only what changed, trimmed", () => {
    assert.deepEqual(toPatch(saved, { ...saved }), {});
    assert.deepEqual(toPatch(saved, { ...saved, platformName: " Katon360 Classroom ", maintenanceMode: true, maxUploadMb: 50 }), { platform_name: "Katon360 Classroom", maintenance_mode: true, max_upload_mb: 50 });
    assert.deepEqual(toPatch(saved, { ...saved, maxClassCapacity: 300, maxVacationClassCapacity: 2500 }), { max_class_capacity: 300, max_vacation_class_capacity: 2500 });
  });
});

describe("chats from the server (spec section 41.2)", () => {
  const person = (id: string, key: string) => ({ id, name: `Person ${id}`, username: `cp${id}`, role: { key, name: key }, portal: key, avatar_color: null, email: null, phone: null });
  const chat = {
    id: "chat1",
    school: { id: "s1", name: "Ridgeview", short_name: "RV" },
    others: [person("t1", "teacher")],
    muted: true,
    hidden: false,
    unread: 2,
    last_message_at: "2026-12-19T10:00:00Z",
    last: { id: "m9", sender_id: "t1", body: "", files: 2, meeting_id: null, sent_at: "2026-12-19T10:00:00Z" },
  };
  const message = (sender: string, read: boolean) => ({ id: "m1", sender_id: sender, body: "Hello", sent_at: "2026-12-19T09:00:00Z", reply_to_id: null, meeting_id: null, call: null, pinned_at: null, files: [{ id: "f1", name: "Homework.pdf", mime_type: "application/pdf", size_bytes: 10, ready: true }], reactions: [{ user_id: "t1", emoji: "👍" }], read });

  test("a chat keeps the reader's mute and hide, and the demo's role ids for lib/chat's rules", () => {
    const entry = toChatEntry(chat, "me");
    assert.deepEqual(entry.conversation.participantIds, ["me", "t1"]);
    assert.deepEqual(entry.conversation.mutedBy, ["me"]);
    assert.deepEqual(entry.conversation.hiddenBy, []);
    assert.equal(entry.conversation.schoolId, "s1");
    assert.equal(entry.others[0]!.roleId, "role_teacher");
    assert.equal(entry.unread, 2);
    // Files have no names in the list: the paperclip and the count stand in.
    assert.equal(entry.last?.attachments?.[0]?.name, "📎 2");
    assert.equal(toChatEntry({ ...chat, last: null }, "me").last, undefined);
  });

  test("read ticks: one's own message read by the others, someone else's read by the reader", () => {
    assert.deepEqual(toChatMessage(message("me", true), "chat1", "me", ["t1"]).readBy, ["me", "t1"]);
    assert.deepEqual(toChatMessage(message("me", false), "chat1", "me", ["t1"]).readBy, ["me"]);
    assert.deepEqual(toChatMessage(message("t1", true), "chat1", "me", ["t1"]).readBy, ["t1", "me"]);
    assert.deepEqual(toChatMessage(message("t1", false), "chat1", "me", ["t1"]).readBy, ["t1"]);
  });

  test("files open through the message that carries them", () => {
    const m = toChatMessage(message("t1", true), "chat1", "me", ["t1"]);
    assert.deepEqual(m.attachments, [{ id: "f1", name: "Homework.pdf", mime: "application/pdf", size: 10, messageId: "m1" }]);
    assert.deepEqual(m.reactions, [{ userId: "t1", emoji: "👍" }]);
    assert.equal(m.replyToId, undefined);
  });

  test("a meeting posted last shows as one in the chat list", () => {
    const entry = toChatEntry({ ...chat, last: { ...chat.last, files: 0, meeting_id: "mt1" } }, "me");
    assert.equal(entry.last?.meetingId, "mt1");
    assert.equal(entry.last?.attachments, undefined);
  });

  test("a meeting keeps its child's name, which the reader's browser may not know (spec section 41.2.2)", () => {
    const meeting = {
      id: "mt1",
      conversation_id: "chat1",
      requested_by: "me",
      awaiting_id: "t1",
      title: "Term report",
      note: null,
      student: { id: "st1", name: "Ama Mensah" },
      starts_at: "2027-01-12T12:00:00Z",
      minutes: 20,
      place: "school",
      status: "requested",
      reason: null,
      created_at: "2027-01-11T08:00:00Z",
    };
    const m = toChatMeeting(meeting, "s1");
    assert.equal(m.studentId, "st1");
    assert.equal(m.studentName, "Ama Mensah");
    assert.equal(m.place, "school");
    assert.equal(m.status, "requested");
    assert.equal(m.awaitingId, "t1");
    assert.equal(m.schoolId, "s1");
    assert.equal(m.note, undefined);
    assert.equal(toChatMeeting({ ...meeting, student: null }, "s1").studentName, undefined);
  });
});

describe("class and subject pictures", () => {
  test("a form's picture value says what to send", () => {
    assert.deepEqual(thumbnailChange(undefined, "data:image/jpeg;base64,AAA"), { put: "data:image/jpeg;base64,AAA" });
    assert.deepEqual(thumbnailChange("https://files.example/a.jpg", "data:image/jpeg;base64,BBB"), { put: "data:image/jpeg;base64,BBB" });
    assert.equal(thumbnailChange("https://files.example/a.jpg", "https://files.example/a.jpg"), null);
    assert.equal(thumbnailChange("https://files.example/a.jpg", ""), "remove");
    assert.equal(thumbnailChange(undefined, ""), null);
  });

  test("classes and subjects from the server carry their picture", () => {
    const at = { schoolId: "sch1", sessionId: "s1" };
    const cls = toClass(at, { id: "cls1", session_id: "s1", name: "2A1", level: "SHS 2", programme: { id: "p1", name: "Science" }, class_teacher: null, thumbnail_url: "https://files.example/2a1.jpg", capacity: 45, status: "active", counts: { students: 0, subjects: 0 } } as unknown as Parameters<typeof toClass>[1]);
    const subject = toSubject(at, { id: "sub1", catalogue_id: null, name: "Physics", code: "PHY", description: null, color: "#123456", thumbnail_url: null, programme: null } as unknown as Parameters<typeof toSubject>[1]);
    assert.equal(cls.thumbnailUrl, "https://files.example/2a1.jpg");
    assert.equal(subject.thumbnailUrl, undefined);
  });
});
