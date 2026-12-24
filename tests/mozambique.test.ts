import assert from "node:assert/strict";
import { test } from "node:test";
import { isCalendarYearName, mixesStructures, structureFor, suggestYear, yearNameProblem } from "@/lib/academic-year";
import { COUNTRIES, DISTRICTS, REGIONS, countryById, countryIdOf, districtsOf, findDistrict, findRegion, regionTitle, regionsOf } from "@/lib/data/geography";
import { createSeed } from "@/lib/data/seed";
import { schoolCodeFields, schoolCodesText } from "@/lib/school-codes";
import { missingProfileFields } from "@/lib/school-profile";
import { studentRules } from "@/lib/students";
import { requiredStudentColumns, studentColumns } from "@/lib/student-import";

const none = { waec: new Set<string>(), emis: new Set<string>() };

test("Mozambique has its 11 provinces, 154 districts and Maputo City's 7", () => {
  const provinces = regionsOf("mz");
  assert.equal(provinces.length, 11);
  assert.equal(provinces.flatMap((p) => districtsOf(p.id)).length, 161);
  const counts = Object.fromEntries(provinces.map((p) => [p.name, districtsOf(p.id).length]));
  assert.deepEqual(counts, { "Cabo Delgado": 17, Gaza: 14, Inhambane: 14, Manica: 12, Maputo: 8, Nampula: 23, Niassa: 16, Sofala: 13, Tete: 15, "Zambézia": 22, "Maputo City": 7 });
});

test("region and district ids are unique, and each belongs to something real", () => {
  assert.equal(new Set(REGIONS.map((r) => r.id)).size, REGIONS.length);
  assert.equal(new Set(DISTRICTS.map((d) => d.id)).size, DISTRICTS.length);
  assert.ok(REGIONS.every((r) => COUNTRIES.some((c) => c.id === r.countryId)));
  assert.ok(DISTRICTS.every((d) => REGIONS.some((r) => r.id === d.regionId)));
});

test("province and district names are found the way schools write them", () => {
  assert.equal(findRegion("Zambezia", "mz")?.id, "mz-za");
  assert.equal(findRegion("Província de Gaza", "mz")?.id, "mz-ga");
  assert.equal(findRegion("Maputo Province", "mz")?.id, "mz-mp");
  assert.equal(findRegion("Cidade de Maputo", "mz")?.id, "mz-mc");
  assert.equal(findRegion("Volta Region", "gh")?.id, "vol");
  assert.equal(findRegion("Gaza", "gh"), undefined);
  assert.equal(findDistrict("chokwe", "mz-ga")?.name, "Chókwè");
  assert.equal(findDistrict("Cidade da Beira", "mz-so")?.name, "Beira");
  assert.equal(findDistrict("Mandlakaze", undefined, "mz")?.name, "Manjacaze");
  assert.equal(findDistrict("Beira", undefined, "gh"), undefined);
  assert.equal(regionTitle(findRegion("Gaza", "mz")!), "Gaza Province");
  assert.equal(regionTitle(findRegion("Maputo City", "mz")!), "Maputo City");
});

test("every Mozambican district has sample schools, with a school code and no WAEC code", () => {
  const schools = createSeed().schools.filter((s) => countryIdOf(s) === "mz");
  const covered = new Set(schools.map((s) => s.districtId));
  assert.ok(regionsOf("mz").flatMap((p) => districtsOf(p.id)).every((d) => covered.has(d.id)));
  assert.ok(schools.every((s) => s.waecCode === "" && s.emisCode !== "" && missingProfileFields(s).length === 0));
  assert.equal(new Set(schools.map((s) => `${s.districtId}|${s.name}`)).size, schools.length);
  assert.match(schoolCodesText(schools[0]!), /^Código da Escola \d+$/);
});

test("Mozambique asks for its own code and Ghana for WAEC and GES EMIS codes", () => {
  const mz = schoolCodeFields("mz", ["SHS"], { waec: new Set(["0010712"]), emis: new Set(["MZ-55"]) });
  assert.ok(mz.waecCode.safeParse("").success);
  assert.ok(mz.emisCode.safeParse("11/0203").success);
  assert.ok(!mz.emisCode.safeParse("").success);
  assert.ok(!mz.emisCode.safeParse("MZ-55").success);
  // The same number as another school's WAEC code would make sign-in ambiguous.
  assert.ok(!mz.emisCode.safeParse("0010712").success);
  const gh = schoolCodeFields("gh", ["SHS"], none);
  assert.ok(!gh.waecCode.safeParse("").success);
  assert.ok(gh.waecCode.safeParse("0010712").success);
  assert.ok(!gh.emisCode.safeParse("MZ-55").success);
});

test("no Mozambican level needs an exam number, and junior high and above can record one", () => {
  for (const type of ["Primary", "JHS", "SHS", "TVET", "College", "University"] as const) {
    const rules = studentRules({ categories: [type], countryId: "mz" });
    assert.equal(studentColumns(rules).includes("jhs_index_number"), ["JHS", "SHS", "TVET"].includes(type), type);
    assert.ok(!requiredStudentColumns(rules, true).includes("jhs_index_number"), type);
    assert.equal(rules.exam.name, "National exam number");
    assert.equal(rules.indexNumber, false);
  }
  assert.ok(requiredStudentColumns(studentRules({ categories: ["SHS"], countryId: "mz" }), true).includes("guardian_phone"));
  assert.equal(studentRules({ categories: ["SHS"] }).exam.name, "JHS index number");
});

test("a calendar-year school year is named by one year and its terms stay inside it", () => {
  assert.equal(yearNameProblem("2027"), null);
  assert.equal(yearNameProblem("2026/2027"), null);
  assert.ok(yearNameProblem("2026/2028"));
  assert.ok(yearNameProblem("27"));
  assert.ok(isCalendarYearName("2027") && !isCalendarYearName("2026/2027"));
  for (const calendar of [true, false])
    for (const type of ["term", "semester"] as const) {
      const y = suggestYear(2027, type, calendar);
      assert.equal(y.sessions.length, type === "term" ? 3 : 2);
      y.sessions.forEach((s, i) => assert.ok(s.startDate < s.endDate && s.startDate >= y.startDate && s.endDate <= y.endDate && (!i || s.startDate > y.sessions[i - 1]!.endDate)));
    }
});

test("semesters or terms follow the country and what the school teaches", () => {
  const [gh, mz] = [countryById("gh")!, countryById("mz")!];
  assert.equal(structureFor(gh, ["SHS"]), "semester");
  assert.equal(structureFor(gh, ["SHS", "TVET"]), "semester");
  assert.equal(structureFor(gh, ["Primary", "JHS"]), "term");
  assert.equal(structureFor(gh, ["JHS", "SHS"]), "term");
  assert.equal(structureFor(mz, ["SHS"]), "term");
  assert.equal(structureFor(mz, ["University"]), "semester");
  assert.ok(mixesStructures(gh, ["JHS", "SHS"]));
  assert.ok(!mixesStructures(gh, ["Primary", "JHS"]) && !mixesStructures(gh, ["SHS"]) && !mixesStructures(gh, []));
  assert.ok(createSeed().schools.filter((s) => s.kind !== "vacation").every((s) => s.sessionStructure === structureFor(countryById(countryIdOf(s))!, s.categories)));
});
