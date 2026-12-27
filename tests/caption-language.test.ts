import { test } from "node:test";
import assert from "node:assert/strict";
import { captionLanguage } from "@/lib/interactive-video/player";

test("captions follow the reader's language, then English, then the first there is", () => {
  assert.equal(captionLanguage(["ar", "en", "fr"], "fr"), "fr");
  assert.equal(captionLanguage(["ar", "en-GB", "pt-BR"], "pt"), "pt-BR");
  assert.equal(captionLanguage(["ar", "en-GB"], "es"), "en-GB");
  assert.equal(captionLanguage(["ar", "bg"], "en"), "ar");
  assert.equal(captionLanguage([], "en"), undefined);
  assert.equal(captionLanguage(["ar", "en"], ""), "en");
});
