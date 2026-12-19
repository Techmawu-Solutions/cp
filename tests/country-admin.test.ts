import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { COUNTRY_ADMIN_ROLE, countryScopeOf, logsInCountry, outsideCountry, platformWideFor, schoolInCountry } from "@/lib/country-scope";
import { countryIdOf, districtsOf, regionsOf } from "@/lib/data/geography";
import { createSeed } from "@/lib/data/seed";
import { filterNav, FIXED_ORDER, NAV } from "@/lib/nav";
import { DEFAULT_ROLE_PERMISSIONS } from "@/lib/permissions";

const db = createSeed();
const ghSchool = db.schools.find((s) => countryIdOf(s) === "gh")!;
const mzSchool = db.schools.find((s) => countryIdOf(s) === "mz")!;

describe("who is limited to a country", () => {
  test("only platform users with a country are limited; school users have a school instead", () => {
    assert.equal(countryScopeOf({ schoolId: null, countryId: "gh" }), "gh");
    assert.equal(countryScopeOf({ schoolId: null }), null);
    assert.equal(countryScopeOf({ schoolId: "sch_ridgeview", countryId: "gh" }), null);
    assert.equal(countryScopeOf(null), null);
  });

  test("the seed has a country administrator for each country the platform serves", () => {
    const admins = db.users.filter((u) => u.roleId === COUNTRY_ADMIN_ROLE);
    assert.deepEqual(admins.map((u) => u.countryId).sort(), ["gh", "mz"]);
    assert.ok(admins.every((u) => u.schoolId === null));
    const role = db.roles.find((r) => r.id === COUNTRY_ADMIN_ROLE)!;
    assert.equal(role.scope, "platform");
    assert.ok(role.system, "built in, so it can't be deleted");
  });

  test("the role sets up schools but can't delete them or see every country", () => {
    const perms = DEFAULT_ROLE_PERMISSIONS.country_admin!;
    for (const p of ["schools.create", "schools.update", "schools.suspend", "users.create", "analytics.national", "class_materials.manage"]) assert.ok(perms.includes(p), p);
    for (const p of ["schools.delete", "users.delete", "analytics.global", "library.manage", "students.view"]) assert.ok(!perms.includes(p), p);
  });
});

describe("pages a country administrator may open", () => {
  const open = (path: string) => !outsideCountry(path, "gh", db.schools);

  test("their own schools, places and analytics", () => {
    assert.ok(open("/super-admin/dashboard"));
    assert.ok(open("/super-admin/schools"));
    assert.ok(open("/super-admin/schools/new"));
    assert.ok(open("/super-admin/schools/import"));
    assert.ok(open(`/super-admin/schools/${ghSchool.id}`));
    assert.ok(open("/super-admin/administrators"));
    assert.ok(open("/super-admin/audit-logs"));
    assert.ok(open("/super-admin/analytics/countries/gh"));
    assert.ok(open(`/super-admin/analytics/regions/${regionsOf("gh")[0]!.id}`));
    assert.ok(open(`/super-admin/analytics/districts/${districtsOf(regionsOf("gh")[0]!.id)[0]!.id}`));
    assert.ok(open(`/super-admin/analytics/schools/${ghSchool.id}`));
  });

  test("never another country's school or place, by address either", () => {
    assert.ok(!open(`/super-admin/schools/${mzSchool.id}`));
    assert.ok(!open(`/super-admin/analytics/schools/${mzSchool.id}`));
    assert.ok(!open("/super-admin/analytics/countries/mz"));
    assert.ok(!open(`/super-admin/analytics/regions/${regionsOf("mz")[0]!.id}`));
    assert.ok(!open(`/super-admin/analytics/districts/${districtsOf(regionsOf("mz")[0]!.id)[0]!.id}`));
    assert.ok(!open("/super-admin/schools/sch_does_not_exist"), "an unknown school is refused, not shown");
  });

  test("never the platform-wide pages, whatever permissions the role is given", () => {
    for (const p of ["/super-admin/roles", "/super-admin/permissions", "/super-admin/role-assignments", "/super-admin/settings", "/super-admin/emails", "/super-admin/sms", "/super-admin/push", "/super-admin/users", "/super-admin/country-administrators", "/super-admin/catalogue", "/super-admin/content", "/super-admin/vacation", "/super-admin/analytics/countries"]) {
      assert.ok(!open(p), p);
    }
  });

  test("on the server, platform-wide pages stay closed by address; schools are the server's to refuse", () => {
    for (const path of ["/super-admin/roles", "/super-admin/permissions", "/super-admin/role-assignments", "/super-admin/users", "/super-admin/country-administrators", "/super-admin/emails", "/super-admin/sms"]) assert.ok(platformWideFor(path, "gh"), path);
    for (const path of ["/super-admin/administrators", "/super-admin/audit-logs", "/super-admin/schools", "/super-admin/schools/U2Nob29sOjE", "/super-admin/analytics/countries/gh", "/super-admin/dashboard"]) assert.ok(!platformWideFor(path, "gh"), path);
    assert.ok(!platformWideFor("/super-admin/roles", null));
  });

  test("the platform administrator is not limited", () => {
    assert.ok(!outsideCountry(`/super-admin/schools/${mzSchool.id}`, null, db.schools));
    assert.ok(!outsideCountry("/super-admin/roles", null, db.schools));
    assert.ok(schoolInCountry(mzSchool, null));
    assert.ok(!schoolInCountry(mzSchool, "gh"));
  });
});

describe("a country administrator's menu", () => {
  const can = (perms: string[]) => (need: string[]) => need.some((p) => perms.includes(p));
  const menu = filterNav(NAV["super-admin"], can(DEFAULT_ROLE_PERMISSIONS.country_admin!), { countryId: "gh", fixedOrder: FIXED_ORDER.has("super-admin") });
  const section = (label: string) => menu.find((i) => i.label === label);

  test("has schools, grading, class materials, national analytics and the audit trail, and nothing platform-wide", () => {
    assert.deepEqual(menu.map((i) => i.label), ["Dashboard", "Schools", "Academic", "Content", "Analytics", "System"]);
    // Academic holds only their country's grading (spec section 38.2).
    assert.deepEqual(section("Academic")!.children!.map((c) => c.href), ["/super-admin/grading"]);
    // Content holds only their class materials (spec section 25.4); the rest is platform-wide.
    assert.deepEqual(section("Content")!.children!.map((c) => c.href), ["/super-admin/class-materials"]);
    assert.deepEqual(section("Schools")!.children!.map((c) => c.label), ["Add School", "All Schools", "Import Schools", "School Administrators"]);
    assert.deepEqual(section("System")!.children!.map((c) => c.label), ["Audit Logs", "Messages", "Notifications"]);
    const national = section("Analytics")!.children!.find((c) => c.label === "National");
    assert.equal(national?.href, "/super-admin/analytics/countries/gh", "the link points at their own country");
    assert.ok(!section("Analytics")!.children!.some((c) => c.label === "Global" || c.label === "Countries"));
  });

  test("stays limited even if the role were given every permission", () => {
    const wide = filterNav(NAV["super-admin"], () => true, { countryId: "gh", fixedOrder: true });
    assert.ok(!wide.some((i) => ["Access Control", "Users", "Vacation Classes", "Import Data"].includes(i.label)), wide.map((i) => i.label).join());
    assert.deepEqual(wide.find((i) => i.label === "Academic")!.children!.map((c) => c.href), ["/super-admin/grading"]);
    assert.deepEqual(wide.find((i) => i.label === "Content")!.children!.map((c) => c.href), ["/super-admin/class-materials"]);
  });

  test("the platform administrator's menu has no National link but does list country administrators", () => {
    const full = filterNav(NAV["super-admin"], () => true, { fixedOrder: true });
    assert.ok(!full.find((i) => i.label === "Analytics")!.children!.some((c) => c.label === "National"));
    assert.ok(full.find((i) => i.label === "Users")!.children!.some((c) => c.href === "/super-admin/country-administrators"));
  });
});

test("a country administrator's audit trail: their schools and their own changes", () => {
  const logs = [
    { id: "1", schoolId: ghSchool.id, actorId: "usr_x" },
    { id: "2", schoolId: mzSchool.id, actorId: "usr_x" },
    { id: "3", schoolId: null, actorId: "usr_country_gh" },
    { id: "4", schoolId: null, actorId: "usr_super" },
  ];
  assert.deepEqual(logsInCountry(logs, db.schools, "gh", "usr_country_gh").map((l) => l.id), ["1", "3"]);
  assert.equal(logsInCountry(logs, db.schools, null, "usr_super").length, 4);
});
