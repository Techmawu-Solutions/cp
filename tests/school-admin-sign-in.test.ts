import assert from "node:assert/strict";
import { test } from "node:test";
import { createSeed } from "@/lib/data/seed";
import { resolveSignIn, schoolCodeNames, signInNameFor } from "@/lib/usernames";

const seed = createSeed();
const ridgeview = seed.schools.find((s) => s.id === "sch_ridgeview")!;

test("school code names follow the school's country and the codes it has", () => {
  assert.equal(schoolCodeNames(ridgeview), "WAEC code / GES EMIS code");
  assert.equal(schoolCodeNames({ ...ridgeview, waecCode: "" }), "GES EMIS code");
  assert.equal(schoolCodeNames({ ...ridgeview, countryId: "mz", waecCode: "", emisCode: "11020034" }), "Código da Escola");
  assert.equal(schoolCodeNames({ ...ridgeview, countryId: "ng", waecCode: "1234567", emisCode: "NG-0042" }), "WAEC code / NEMIS school code");
});

test("a school administrator is signed in (or switched to) with the school's code, not their email", () => {
  const admin = seed.users.find((u) => u.email === "admin@ridgeview.edu.gh")!;
  const name = signInNameFor(admin, seed.schools);
  assert.notEqual(name, admin.email);
  const match = resolveSignIn(name, seed);
  assert.ok(match.ok && match.userIds.includes(admin.id));

  const refused = resolveSignIn(admin.email!, seed);
  assert.ok(!refused.ok);
  assert.match(refused.error, /official code \(WAEC code \/ GES EMIS code\)/);
  assert.doesNotMatch(refused.error, /in Ghana/);
});

test("everyone else switches with their email", () => {
  const teacher = seed.users.find((u) => u.email === "eric.dzontoh@ridgeview.edu.gh")!;
  assert.equal(signInNameFor(teacher, seed.schools), teacher.email);
});
