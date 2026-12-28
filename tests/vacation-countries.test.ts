import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { countryById } from "@/lib/data/geography";
import { createSeed } from "@/lib/data/seed";
import { outsideCountry, schoolInCountry } from "@/lib/country-scope";
import { fmtMoney, momoNumberOk, moneyOf, paymentMethodsFor, vacationCountryIds, vacationLabel, vacationRunsIn, vacationSchool, vacationSchoolOfSession, vacationSchools } from "@/lib/vacation";

const db = createSeed();
const gh = countryById("gh")!;
const mz = countryById("mz")!;

describe("Vacation Classes runs per country (spec section 49.1.0)", () => {
  test("the seed runs it in Ghana only, with Ghana's own workspace", () => {
    assert.deepEqual(vacationCountryIds(db.settings), ["gh"]);
    assert.ok(vacationRunsIn(db.settings, "gh"));
    assert.ok(!vacationRunsIn(db.settings, "mz"));
    const ws = vacationSchools(db);
    assert.equal(ws.length, 1);
    assert.equal(vacationSchool(db, "gh")?.id, ws[0]!.id);
    assert.equal(vacationSchool(db, "mz"), undefined);
  });

  test("settings saved before the switch existed mean Ghana only", () => {
    assert.deepEqual(vacationCountryIds({}), ["gh"]);
    assert.ok(!vacationRunsIn({ vacationCountries: [] }, "gh"));
  });

  test("a batch belongs to its country's workspace", () => {
    const ws = vacationSchool(db, "gh")!;
    const batch = db.academicSessions.find((s) => s.schoolId === ws.id)!;
    assert.equal(vacationSchoolOfSession(db, batch.id)?.id, ws.id);
    const schoolSession = db.academicSessions.find((s) => db.schools.find((x) => x.id === s.schoolId)?.kind !== "vacation")!;
    assert.equal(vacationSchoolOfSession(db, schoolSession.id), undefined, "an ordinary school's session is not a batch");
  });

  test("the workspace is named after its country", () => {
    assert.equal(vacationLabel(vacationSchool(db, "gh")!), "Vacation Classes · Ghana");
    assert.equal(vacationLabel({ countryId: "mz", regionId: "" }), "Vacation Classes · Mozambique");
  });

  test("country administrators don't manage it: the switch is the platform's", () => {
    assert.ok(outsideCountry("/super-admin/vacation", "gh", db.schools));
    assert.ok(!schoolInCountry(vacationSchool(db, "gh")!, "gh"));
  });
});

describe("prices and payment follow the country", () => {
  test("amounts are shown in the workspace's currency", () => {
    assert.equal(fmtMoney(1200), "GHS 1,200");
    assert.equal(fmtMoney(102.5), "GHS 102.50");
    assert.equal(moneyOf(vacationSchool(db, "gh"))(450), "GHS 450");
    assert.equal(moneyOf({ countryId: "mz", regionId: "" })(1500), "MZN 1,500");
    assert.equal(moneyOf({ countryId: "mz", regionId: "" }).currency, "MZN");
  });

  test("each country offers its own mobile money, then a card", () => {
    assert.deepEqual(paymentMethodsFor("gh"), ["momo_mtn", "momo_telecel", "momo_airteltigo", "card"]);
    assert.deepEqual(paymentMethodsFor("mz"), ["mpesa", "emola", "mkesh", "card"]);
    assert.deepEqual(paymentMethodsFor("ci"), ["card"], "no mobile money set up yet: card only");
  });

  test("mobile money numbers are checked in the country's own form", () => {
    assert.ok(momoNumberOk(gh, "024 123 4567"));
    assert.ok(momoNumberOk(gh, "+233241234567"));
    assert.ok(!momoNumberOk(gh, "241234567"), "Ghana numbers start with 0");
    assert.ok(!momoNumberOk(gh, "0241234"));
    assert.ok(momoNumberOk(mz, "84 123 4567"));
    assert.ok(momoNumberOk(mz, "+258 84 123 4567"));
    assert.ok(!momoNumberOk(mz, "84 123 45"));
  });
});
