import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { badNames, capitals, importPhone, phoneFits } from "@/lib/import-text";
import { withPlus } from "@/lib/phone";
import { tidyStudentRow, type StudentRow } from "@/lib/student-import";

describe("cells of an uploaded file", () => {
  test("phone numbers are digits only, with the country code", () => {
    const same = { gh: ["+233 24 555 0110", "233 24 555 0110", "024 555 0110", "245550110", "+233 (0)24-555-0110", "00233245550110"], mz: ["84 123 4567", "+258841234567"], ng: ["0803 123 4567"], ci: ["07 12 34 56 78"] };
    const kept = { gh: "233245550110", mz: "258841234567", ng: "2348031234567", ci: "2250712345678" };
    for (const [country, typed] of Object.entries(same))
      for (const t of typed) {
        const cleaned = importPhone(t, country);
        assert.equal(cleaned, kept[country as keyof typeof kept], t);
        assert.equal(importPhone(cleaned, country), cleaned);
        assert.ok(phoneFits(cleaned));
      }
    // The same number as three schools type it.
    for (const t of ["0500010186", "500010186", "+233500010186"]) assert.equal(importPhone(t, "gh"), "233500010186", t);
    assert.equal(importPhone("+44 20 7946 0000", "gh"), "442079460000");
    // Still read as a foreign number afterwards, not as a Ghanaian one.
    assert.equal(withPlus("442079460000"), "+442079460000");
    for (const bad of ["024 555", "02455501101", "+233 24 555", "ask Ama", "024 555 0110 / 020 111 2222"]) assert.ok(!phoneFits(importPhone(bad, "gh")), bad);
  });

  test("names and codes are in capitals; an email is left alone and no column is added", () => {
    assert.deepEqual(capitals({ first_name: " joão  da silva ", email: "Ama@example.test" }, ["first_name", "last_name"]), { first_name: "JOÃO DA SILVA", email: "Ama@example.test" });
    const row = { first_name: "ama", last_name: "mensah", guardian_phone: "024 555 0101", email: "ama@example.test" } as StudentRow;
    assert.deepEqual(tidyStudentRow(row, "gh"), { first_name: "AMA", last_name: "MENSAH", guardian_phone: "233245550101", email: "ama@example.test" });
  });

  test("what was typed in the wrong column isn't a name", () => {
    const bad = (first_name: string) => badNames({ first_name }, { first_name: "first name" }).map((i) => i.message);
    for (const name of ["MENSAH-OWUSU", "N'GORAN", "MR. & MRS. MENSAH (JNR)", ""]) assert.deepEqual(bad(name), [], name);
    for (const name of ["0245550110", "KOFI 2"]) assert.deepEqual(bad(name), ["First name must be letters only"], name);
    for (const name of ["ama@example.test", '=HYPERLINK("x")', "---"]) assert.deepEqual(bad(name), ["Invalid first name"], name);
  });
});
