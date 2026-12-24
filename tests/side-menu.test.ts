import assert from "node:assert/strict";
import { test } from "node:test";
import { activeLink, filterNav, FIXED_ORDER, NAV, navSections, SECTIONS } from "@/lib/nav";
import type { Portal } from "@/lib/session";

const all = () => true;

test("the Super Admin menu keeps the order the product owner chose", () => {
  const menu = filterNav(NAV["super-admin"], all, { fixedOrder: FIXED_ORDER.has("super-admin") });
  assert.deepEqual(menu.map((i) => i.label), ["Dashboard", "Schools", "Academic", "Import Data", "Content", "Analytics", "Assessments", "Live Classroom", "Access Control", "System", "Users", "Vacation Classes"]);
  assert.deepEqual(menu.find((i) => i.label === "Schools")!.children!.map((c) => c.label), ["Add School", "All Schools", "Import Schools", "School Administrators"], "pages inside a section still read A–Z");
  assert.deepEqual(navSections("super-admin", menu).at(-1)!, { title: "Settings", items: ["Access Control", "System", "Users"].map((l) => menu.find((i) => i.label === l)!) });
});

test("the other menus read A–Z inside each section, Dashboard first", () => {
  const groups = navSections("school", filterNav(NAV.school, all, { fixedOrder: FIXED_ORDER.has("school") }));
  assert.equal(groups[0]!.items[0]!.label, "Dashboard");
  for (const g of groups.slice(1)) {
    const labels = g.items.map((i) => i.label);
    assert.deepEqual(labels, [...labels].sort((a, b) => a.localeCompare(b)), `${g.title} reads A–Z`);
  }
  assert.deepEqual(groups.map((g) => g.title), [null, "Classes & Content", "People", "Teaching & Assessment", "Communication", "Reports & Records", "Settings"]);
});

test("every page in every menu sits in a section, apart from the portal's home pages", () => {
  const home = new Set(["Dashboard", "My Children", "Vacation Classes"]);
  for (const portal of Object.keys(NAV) as Portal[]) {
    const named = new Set(SECTIONS[portal].flatMap(([, labels]) => labels));
    const loose = NAV[portal].filter((i) => !named.has(i.label) && !home.has(i.label)).map((i) => i.label);
    assert.deepEqual(loose, [], `${portal}: give these a section in SECTIONS`);
  }
});

test("Messages are left out of every menu: the top bar opens them", () => {
  const links = (items: typeof NAV.school): string[] => items.flatMap((i) => [i.href, ...links(i.children ?? [])]);
  for (const portal of Object.keys(NAV) as Portal[]) assert.ok(!links(NAV[portal]).includes("/messages"), portal);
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
