import assert from "node:assert/strict";
import { test } from "node:test";
import { EVERYONE, EVERY_SCHOOL, NO_FILTERS, anyFilter, filterQuery, platformAudienceProblem, platformBody, schoolAudienceProblem } from "../lib/announcements";

test("a school's announcement needs someone to go to", () => {
  assert.equal(schoolAudienceProblem(EVERYONE), null);
  assert.match(schoolAudienceProblem({ ...EVERYONE, to: [] })!, /who gets/);
  assert.match(schoolAudienceProblem({ ...EVERYONE, by: "years" })!, /year group/);
  assert.equal(schoolAudienceProblem({ ...EVERYONE, by: "classes", ids: ["c1"] }), null);
});

test("chosen schools and places never mix, so what the form hides doesn't count", () => {
  const both = { ...EVERY_SCHOOL, countryIds: ["gh"], schools: [{ id: "s1", name: "Ridgeview" }] };
  assert.deepEqual(platformBody({ ...both, pick: true }), { to: ["administrators"], school_ids: ["s1"] });
  assert.deepEqual(platformBody(both), { to: ["administrators"], country_ids: ["gh"], region_ids: [], district_ids: [], kinds: [], ownership: null });
  // Choosing schools with none chosen must not reach every school.
  assert.match(platformAudienceProblem({ ...EVERY_SCHOOL, pick: true })!, /at least one school/);
});

test("filters: empty ones are left out, and days cover the whole day on the reader's clock", () => {
  assert.ok(!anyFilter(NO_FILTERS));
  assert.deepEqual(filterQuery(NO_FILTERS), { search: undefined, to: undefined, status: undefined, since: undefined, until: undefined });
  const q = filterQuery({ ...NO_FILTERS, search: " trip ", since: "2026-12-27", until: "2026-12-27" });
  assert.equal(q.search, "trip");
  assert.equal(Date.parse(q.until!) - Date.parse(q.since!), 86_399_000);
  assert.equal(filterQuery({ ...NO_FILTERS, since: "27/12" }).since, undefined);
});
