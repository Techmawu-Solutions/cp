import assert from "node:assert/strict";
import { test } from "node:test";
import { byDistrict, byRegion } from "@/lib/analytics";
import { COUNTRIES, DISTRICTS, DISTRICT_SPELLINGS, REGIONS, REGION_SPELLINGS, countryIdOf, districtById, districtsOf, findDistrict, findRegion, regionById, regionsOf } from "@/lib/data/geography";
import { createSeed } from "@/lib/data/seed";

const counts = (countryId: string) => [regionsOf(countryId).length, regionsOf(countryId).flatMap((r) => districtsOf(r.id)).length];

test("every country has all its regions and districts", () => {
  assert.deepEqual(Object.fromEntries(COUNTRIES.map((c) => [c.name, counts(c.id)])), {
    Ghana: [16, 261],
    Mozambique: [11, 161],
    Nigeria: [37, 774],
    // 111 departments, with Abidjan's 13 communes in place of the Abidjan department.
    "Côte d'Ivoire": [33, 123],
  });
  assert.ok(REGIONS.every((r) => districtsOf(r.id).length > 0 && r.capital));
});

test("districts sit in the region they belong to", () => {
  const perRegion = (countryId: string) => Object.fromEntries(regionsOf(countryId).map((r) => [r.name, districtsOf(r.id).length]));
  assert.deepEqual(perRegion("gh"), { "Greater Accra": 29, Ashanti: 43, Central: 22, Eastern: 33, Western: 14, "Western North": 9, Volta: 18, Oti: 9, Northern: 16, Savannah: 7, "North East": 6, "Upper East": 15, "Upper West": 11, Bono: 12, "Bono East": 11, Ahafo: 6 });
  const ng = perRegion("ng");
  assert.deepEqual([ng.Lagos, ng.Kano, ng.Oyo, ng.Bayelsa, ng["Federal Capital Territory"]], [20, 44, 33, 8, 6]);
  for (const [district, region, country] of [["Guan", "Oti", "gh"], ["Juaben", "Ashanti", "gh"], ["Ikorodu", "Lagos", "ng"], ["Nsukka", "Enugu", "ng"], ["Daloa", "Haut-Sassandra", "ci"], ["Ouellé", "Iffou", "ci"]] as const) {
    assert.equal(regionById(findDistrict(district, undefined, country)!.regionId)?.name, region, district);
  }
});

test("names are found the way schools write them", () => {
  const found = (name: string, country: string, region?: string) => findDistrict(name, region && findRegion(region, country)?.id, country)?.name;
  assert.equal(found("Sunyani Municipal Assembly", "gh"), "Sunyani Municipal");
  assert.equal(found("Kumasi Metropolitan", "gh"), "Kumasi Metro");
  assert.equal(found("ga-west", "gh", "Greater Accra Region"), "Ga West");
  assert.equal(found("Akwapim North", "gh"), "Akuapem North");
  assert.equal(found("Kassena Nankana East", "gh"), "Kassena-Nankana");
  assert.equal(found("Obio-Akpor LGA", "ng", "Rivers State"), "Obio/Akpor");
  assert.equal(found("Egbado South", "ng"), "Yewa South");
  assert.equal(found("bouake", "ci", "Région du Gbêkê"), "Bouaké");
  assert.equal(found("Cocody", "ci", "District Autonome d'Abidjan"), "Cocody");
  assert.equal(findRegion("FCT", "ng")?.name, "Federal Capital Territory");
  assert.equal(findRegion("San Pedro", "ci")?.name, "San-Pédro");
  // Two states have a Surulere; without the state it could be either.
  assert.equal(found("Surulere", "ng"), undefined);
  assert.equal(found("Surulere", "ng", "Oyo"), "Surulere");
  assert.equal(found("Municipal", "gh"), undefined);
});

test("each place can be told apart, and other spellings lead to a real one", () => {
  for (const d of DISTRICTS) assert.equal(findDistrict(d.name, d.regionId)?.id, d.id, d.id);
  for (const r of REGIONS) assert.equal(findRegion(r.name, r.countryId)?.id, r.id, r.id);
  const known = (name: string) => DISTRICTS.some((d) => findDistrict(name, d.regionId) !== undefined);
  for (const [other, name] of Object.entries(DISTRICT_SPELLINGS)) assert.ok(known(other) && known(name), `${other} → ${name}`);
  for (const other of Object.keys(REGION_SPELLINGS)) assert.ok(findRegion(other), other);
});

test("in the demo, every sample school has a real place, and only places with schools are compared", () => {
  const db = createSeed();
  for (const s of db.schools) {
    if (!s.districtId) continue;
    assert.equal(districtById(s.districtId)?.regionId, s.regionId, s.name);
    assert.equal(regionById(s.regionId)?.countryId, countryIdOf(s), s.name);
  }
  assert.ok(byRegion(db, "ng").every((r) => r.schools > 0) && byRegion(db, "ng").length === 5);
  assert.equal(byDistrict(db, undefined, "mz").length, 161);
});
