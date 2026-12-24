import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanGroupLink, groupLinksFor, type BatchGroupLink } from "../lib/group-links";

test("a WhatsApp link must be a group invite, and is tidied", () => {
  assert.equal(cleanGroupLink("whatsapp", " chat.whatsapp.com/AbCdEf1234567890?mode=ac_t "), "https://chat.whatsapp.com/AbCdEf1234567890");
  for (const bad of ["https://wa.me/233241234567", "https://chat.whatsapp.com/", "https://chat.whatsapp.com.evil.example/AbCdEf1234567890", "javascript:alert(1)"]) assert.equal(cleanGroupLink("whatsapp", bad), null);
});

test("a Katon Chat link is any secure address, but not a WhatsApp one", () => {
  assert.equal(cleanGroupLink("katon_chat", "https://chat.katon.example/c/abc"), "https://chat.katon.example/c/abc");
  for (const bad of ["http://chat.katon.example/x", "https://chat.whatsapp.com/AbCdEf1234567890", "javascript:alert(1)", `https://a.example/${"x".repeat(150)}`]) assert.equal(cleanGroupLink("katon_chat", bad), null);
});

test("the class's link wins, then the programme's, then everyone's, for each app on its own", () => {
  const links: BatchGroupLink[] = [
    { app: "whatsapp", url: "all" },
    { app: "whatsapp", url: "science", programmeId: "p1" },
    { app: "whatsapp", url: "1a", classId: "c1" },
    { app: "katon_chat", url: "katon" },
  ];
  const urls = (classId?: string, programmeId?: string) => groupLinksFor(links, classId, programmeId).map((l) => l.url);
  assert.deepEqual(urls("c1", "p1"), ["1a", "katon"]);
  assert.deepEqual(urls("c2", "p1"), ["science", "katon"]);
  assert.deepEqual(urls("c3", "p2"), ["all", "katon"]);
  assert.deepEqual(urls(undefined, "p1"), ["all", "katon"]);
  assert.deepEqual(groupLinksFor([]), []);
});
