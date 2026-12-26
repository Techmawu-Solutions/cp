import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { PRIVACY, TERMS } from "@/lib/legal";

describe("Privacy Policy and Terms of Service (spec section 50.3)", () => {
  // The translation script can't see text that comes from a list, so this checks it.
  for (const lang of ["fr", "pt", "es"])
    test(`fully translated: ${lang}`, () => {
      const dict = JSON.parse(readFileSync(`lib/i18n/dict/${lang}.json`, "utf8")) as Record<string, string>;
      const texts = [...PRIVACY, ...TERMS].flatMap((b) => Object.values(b) as string[]);
      assert.deepEqual(texts.filter((t) => !dict[t]), []);
    });
});
