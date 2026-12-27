import { test } from "node:test";
import assert from "node:assert/strict";
import { withoutNotifications } from "@/lib/notification-list";
import type { AppNotification } from "@/lib/types";

const n = (id: string, userId: string | null): AppNotification => ({ id, userId, schoolId: "s1", kind: "system", title: id, body: "", createdAt: "2026-12-27T10:00:00Z", readBy: [] });

test("deleting removes a person's own notification and only hides a whole-school one", () => {
  const left = withoutNotifications([n("mine", "ama"), n("everyone", null), n("kofis", "kofi"), n("other", "ama")], ["mine", "everyone", "kofis"], "ama");
  assert.deepEqual(left.map((x) => x.id), ["everyone", "kofis", "other"]);
  assert.deepEqual(left[0].hiddenBy, ["ama"]);
  assert.equal(left[1].hiddenBy, undefined);
  assert.deepEqual(withoutNotifications(left, ["everyone"], "ama")[0].hiddenBy, ["ama"]);
});
