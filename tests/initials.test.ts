import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { personInitials, schoolInitials } from "@/lib/helpers";

describe("initials shown when there is no photo", () => {
  test("a person's are their first name and last name", () => {
    assert.equal(personInitials("Ama Mensah"), "AM");
    assert.equal(personInitials("ERIC KWAME DZONTOH"), "ED");
    assert.equal(personInitials("Mr. Eric Kwame Dzontoh"), "ED");
    assert.equal(personInitials("Rev. Dr. Kofi Boateng"), "KB");
    assert.equal(personInitials("Élise Ábalo (You)"), "ÉÁ");
  });
  test("one name gives one letter, and an unknown name what it has", () => {
    assert.equal(personInitials("Drake"), "D");
    assert.equal(personInitials("?"), "?");
    assert.equal(personInitials(""), "");
  });
  test("a school's are its first two words", () => assert.equal(schoolInitials("Mfantsipim Boys School"), "MB"));
});
