import { test } from "node:test";
import assert from "node:assert/strict";
import { askContactsAgain, contactsMayInterrupt, contactsPutOff, putOffContacts } from "@/lib/contact-prompt";

const store = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
};

test("Not now lasts for that person until the next sign-in", () => {
  const s = store();
  assert.equal(contactsPutOff("a", s), false);
  putOffContacts("a", s);
  assert.equal(contactsPutOff("a", s), true);
  assert.equal(contactsPutOff("b", s), false);
  askContactsAgain(s);
  assert.equal(contactsPutOff("a", s), false);
});

test("it asks again when the browser blocks storage", () => {
  putOffContacts("a", null);
  assert.equal(contactsPutOff("a", null), false);
});

test("an assessment is never interrupted", () => {
  assert.equal(contactsMayInterrupt("/student/assessments/abc"), false);
  assert.equal(contactsMayInterrupt("/student/dashboard"), true);
});
