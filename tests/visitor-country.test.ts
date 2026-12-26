import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { endedText, registrationEnded } from "@/lib/vacation-registration";
import { chooseCountry, countryOfTimeZone } from "@/lib/visitor-country";

const offered = [{ id: "gh" }, { id: "mz" }];

describe("the country the Vacation Classes page opens on (spec section 49.1.0)", () => {
  test("a time zone gives its country, and any other zone none", () => {
    assert.equal(countryOfTimeZone("Africa/Accra"), "gh");
    assert.equal(countryOfTimeZone("Africa/Maputo"), "mz");
    assert.equal(countryOfTimeZone("Europe/London"), undefined);
    assert.equal(countryOfTimeZone(undefined), undefined);
  });

  test("the first wish on offer wins, in capitals or not", () => {
    assert.equal(chooseCountry(offered, [null, "MZ", "gh"])?.id, "mz");
  });

  test("a country where it doesn't run is passed over, and the first is used when nothing fits", () => {
    assert.equal(chooseCountry(offered, ["ng", undefined, "mz"])?.id, "mz");
    assert.equal(chooseCountry(offered, ["ng"])?.id, "gh");
    assert.equal(chooseCountry([], ["gh"]), undefined);
  });
});

describe("after registration ends (spec section 49.1.2)", () => {
  test("only a server that says so ends registration, and the notice names the day", () => {
    assert.equal(registrationEnded({}), false);
    assert.equal(registrationEnded({ registration: { open: true, opens_on: null, closes_on: "2026-12-25" } }), false);
    const ended = { registration: { open: false, opens_on: "2026-12-01", closes_on: "2026-12-25" } };
    assert.equal(registrationEnded(ended), true);
    assert.equal(endedText(ended), "Registration ended on 25 December 2026");
  });
});
