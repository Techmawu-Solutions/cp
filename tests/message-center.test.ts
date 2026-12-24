import assert from "node:assert/strict";
import { test } from "node:test";
import { fillFields, plan, smsParts, unknownField, whatsAppUrl, type PlanPerson } from "@/lib/message-center";

test("a text's cost follows the phone network's alphabet, as on the server", () => {
  assert.equal(smsParts("a".repeat(160)), 1);
  assert.equal(smsParts("a".repeat(161)), 2);
  assert.equal(smsParts("€".repeat(81)), 2);
  assert.equal(smsParts("é".repeat(160)), 1);
  assert.equal(smsParts("ã".repeat(71)), 2);
  assert.equal(smsParts("😀".repeat(35)), 1);
});

test("fields are filled in, empty ones leave no gaps, unknown ones are caught", () => {
  assert.equal(fillFields("Dear {name}, {class} today.", { name: "Ama", class: "" }), "Dear Ama, today.");
  assert.equal(unknownField("Hi {fist_name}", ["first_name"]), "fist_name");
  assert.equal(unknownField("Hi {first_name}", ["first_name"]), null);
});

test("a parent of two gets the same words once, different words twice", () => {
  const child = (id: string, first_name: string): PlanPerson => ({ party: `guardian:${id}`, name: "Esi", phone: "+233 24 400 0001", email: null, vars: { first_name } });
  const people = [child("1", "Ama"), child("2", "Kofi")];
  const count = (body: string) => plan(people, { channels: ["sms", "email"], subject: "x", body });
  assert.equal(count("PTA on Friday").items.sms!.length, 1);
  assert.equal(count("{first_name} was absent").items.sms!.length, 2);
  assert.deepEqual(count("PTA").missing, { sms: [], email: ["Esi", "Esi"] });
});

test("a WhatsApp link opens the right chat with the words ready", () => {
  assert.equal(whatsAppUrl("+233 24 400 0001", "Hi Ama & Kofi"), "https://wa.me/233244000001?text=Hi%20Ama%20%26%20Kofi");
});
