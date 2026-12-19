import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { joinName, nameBody, nameFields, namePartsOf, splitName } from "@/lib/names";

describe("names in three parts", () => {
  test("the full name is the parts joined, skipping an empty middle name", () => {
    assert.equal(joinName({ firstName: " Kofi ", middleName: "", lastName: "Mensah" }), "Kofi Mensah");
    assert.equal(joinName({ firstName: "Kofi", middleName: "Yaw  Ofori", lastName: "Mensah" }), "Kofi Yaw Ofori Mensah");
  });

  test("a name typed whole splits on the first and last word", () => {
    assert.deepEqual(splitName("Ama Serwaa Owusu Boateng"), { firstName: "Ama", middleName: "Serwaa Owusu", lastName: "Boateng" });
    assert.deepEqual(splitName("Ama Boateng"), { firstName: "Ama", middleName: "", lastName: "Boateng" });
    assert.deepEqual(splitName("Ama"), { firstName: "Ama", middleName: "", lastName: "" });
  });

  test("a user's own parts win over splitting their name", () => {
    assert.deepEqual(namePartsOf({ name: "Mr. Eric Dzontoh", firstName: "Eric", lastName: "Dzontoh" }), { firstName: "Eric", middleName: "", lastName: "Dzontoh" });
    assert.deepEqual(namePartsOf({ name: "Efua Ama Boateng" }), { firstName: "Efua", middleName: "Ama", lastName: "Boateng" });
  });

  test("saving tidies the parts; the API gets null for no middle name", () => {
    assert.deepEqual(nameFields({ firstName: " Esi ", middleName: " ", lastName: "Asare " }), { firstName: "Esi", middleName: "", lastName: "Asare", name: "Esi Asare" });
    assert.deepEqual(nameBody({ firstName: "Esi", middleName: " ", lastName: "Asare" }), { first_name: "Esi", middle_name: null, last_name: "Asare" });
  });
});
