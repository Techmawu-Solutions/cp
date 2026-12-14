import assert from "node:assert/strict";
import { test } from "node:test";
import { activeLink, filterNav, FIXED_ORDER, NAV } from "@/lib/nav";

const all = () => true;

test("the Super Admin menu keeps the order the product owner chose", () => {
  const menu = filterNav(NAV["super-admin"], all, { fixedOrder: FIXED_ORDER.has("super-admin") });
  assert.deepEqual(menu.map((i) => i.label), ["Dashboard", "Schools", "Academic", "Import Data", "Content", "Analytics", "Assessments", "Live Classroom", "Access Control", "System", "Users", "Vacation Classes"]);
  assert.deepEqual(menu.find((i) => i.label === "Schools")!.children!.map((c) => c.label), ["Add School", "All Schools", "Import Schools", "School Administrators"], "pages inside a section still read A–Z");
});

test("the other menus still read A–Z after Dashboard", () => {
  const [first, ...rest] = filterNav(NAV.school, all, { fixedOrder: FIXED_ORDER.has("school") }).map((i) => i.label);
  assert.equal(first, "Dashboard");
  assert.deepEqual(rest, [...rest].sort((a, b) => a.localeCompare(b)));
});

test("only the closest link in a section is highlighted", () => {
  const section = (label: string) => NAV["super-admin"].find((i) => i.label === label)!.children!;
  const label = (name: string, path: string, search = "") => activeLink(section(name), path, search)?.label;
  assert.equal(label("Schools", "/super-admin/schools/new"), "Add School");
  assert.equal(label("Schools", "/super-admin/schools"), "All Schools");
  assert.equal(label("Schools", "/super-admin/schools/sch_1"), "All Schools");
  assert.equal(label("Analytics", "/super-admin/analytics/regions"), "Regions");
  assert.equal(label("Users", "/super-admin/users", "role=teacher"), "Teachers");
  assert.equal(label("Users", "/super-admin/users"), "All Users");
  assert.equal(label("Schools", "/super-admin/users"), undefined);
});
