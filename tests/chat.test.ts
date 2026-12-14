import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { callLabel, canSeeContact, canStartCall, catchUp, clashingMeeting, formal, freeSlots, linksIn, meetingHoursProblem, meetingPhase, meetingTimeProblem, parseMessage, plainText, presenceOf, previewOf, startsGroup, tidy } from "@/lib/chat";
import type { Message } from "@/lib/types";

const msg = (id: string, senderId: string, body: string, sentAt: string, more: Partial<Message> = {}): Message => ({ id, conversationId: "c", senderId, body, sentAt, readBy: [senderId], ...more });
const local = (d: number, h: number, m = 0) => new Date(2027, 0, d, h, m).toISOString(); // 1 January 2027 is a Friday

describe("message text", () => {
  test("bold, italic, code and links", () => {
    const [b] = parseMessage("See **page 4**, *today*: `x = 1` at https://example.com/a.");
    assert.equal(b!.kind, "text");
    const kinds = b!.kind === "text" ? b!.lines[0]!.map((x) => x.kind) : [];
    assert.deepEqual(kinds, ["text", "bold", "text", "italic", "text", "code", "text", "link", "text"]);
  });
  test("a full stop after an address isn't part of it", () => assert.deepEqual(linksIn("Read https://example.com/a."), [{ text: "https://example.com/a", href: "https://example.com/a" }]));
  test("only web addresses become links", () => assert.deepEqual(linksIn("[click](javascript:alert(1)) and [ok](https://a.gh)"), [{ text: "ok", href: "https://a.gh" }]));
  test("lists and code blocks", () => assert.deepEqual(parseMessage("Bring:\n- a pen\n- a ruler\n```\nprint(1)\n```").map((b) => b.kind), ["text", "list", "code"]));
  test("stars used for sums stay as typed", () => assert.equal(plainText("2 * 3 * 4"), "2 * 3 * 4"));
  test("one plain line for the list of conversations", () => assert.equal(plainText("**Bring:**\n- a pen\n- a ruler"), "Bring: a pen a ruler"));
});

describe("who can do what", () => {
  test("contact details are for staff, never a student's", () => {
    assert.ok(canSeeContact("role_teacher", "role_school_admin"));
    assert.ok(canSeeContact("role_teacher", "role_guardian"));
    assert.ok(!canSeeContact("role_teacher", "role_student"));
    assert.ok(!canSeeContact("role_student", "role_teacher"));
    assert.ok(!canSeeContact("role_guardian", "role_teacher"));
  });
  test("only staff start a call", () => {
    assert.ok(canStartCall("role_teacher"));
    assert.ok(!canStartCall("role_student"));
    assert.ok(!canStartCall("role_guardian"));
  });
  test("presence follows the last activity", () => {
    const now = Date.parse(local(4, 12));
    assert.equal(presenceOf({ id: "u", lastActive: local(4, 11, 58) }, now), "online");
    assert.equal(presenceOf({ id: "u", lastActive: local(4, 11, 30) }, now), "away");
    assert.equal(presenceOf({ id: "u", lastActive: local(3, 12) }, now), "offline");
    assert.equal(presenceOf({ id: "me" }, now, "me"), "online");
  });
});

describe("meetings", () => {
  const meeting = (over = {}) => ({ id: "m1", status: "accepted" as const, startsAt: local(5, 14), minutes: 20, ...over });
  test("can be joined from ten minutes before until it ends", () => {
    assert.equal(meetingPhase(meeting(), Date.parse(local(5, 13, 49))), "upcoming");
    assert.equal(meetingPhase(meeting(), Date.parse(local(5, 13, 50))), "now");
    assert.equal(meetingPhase(meeting(), Date.parse(local(5, 14, 20))), "ended");
  });
  test("a request nobody answered in time lapses", () => {
    assert.equal(meetingPhase(meeting({ status: "requested" }), Date.parse(local(5, 13))), "waiting");
    assert.equal(meetingPhase(meeting({ status: "requested" }), Date.parse(local(5, 15))), "unanswered");
  });
  test("overlapping times clash, touching and cancelled ones don't", () => {
    assert.ok(clashingMeeting([meeting()], local(5, 14, 10), 30));
    assert.ok(!clashingMeeting([meeting()], local(5, 14, 20), 30));
    assert.ok(!clashingMeeting([meeting({ status: "cancelled" })], local(5, 14), 30));
    assert.ok(!clashingMeeting([meeting()], local(5, 14), 30, "m1"), "a meeting doesn't clash with itself");
  });
  test("free times come from the weekly hours, without taken or past ones", () => {
    const hours = { minutes: 20, windows: [{ day: 2, from: "14:00", to: "15:10" }] }; // Tuesdays
    const days = freeSlots(hours, [meeting({ startsAt: local(5, 14, 20) })], Date.parse(local(4, 9)), 14);
    assert.deepEqual(days.map((d) => d.slots), [[local(5, 14), local(5, 14, 40)], [local(12, 14), local(12, 14, 20), local(12, 14, 40)]]);
    assert.deepEqual(freeSlots(hours, [], Date.parse(local(5, 14, 30)), 1).flatMap((d) => d.slots), [local(5, 14, 40)]);
  });
  test("times have to be ahead and not too far off", () => {
    const now = Date.parse(local(5, 12));
    assert.ok(meetingTimeProblem("", now));
    assert.ok(meetingTimeProblem(local(5, 11), now));
    assert.ok(meetingTimeProblem(local(200, 11), now));
    assert.equal(meetingTimeProblem(local(6, 11), now), null);
  });
  test("weekly hours can't end before they start or overlap", () => {
    assert.ok(meetingHoursProblem([{ day: 1, from: "15:00", to: "14:00" }]));
    assert.ok(meetingHoursProblem([{ day: 1, from: "14:00", to: "15:00" }, { day: 1, from: "14:30", to: "16:00" }]));
    assert.equal(meetingHoursProblem([{ day: 1, from: "14:00", to: "15:00" }, { day: 2, from: "14:30", to: "16:00" }]), null);
  });
});

describe("catching up and tidying", () => {
  const rows = [msg("1", "me", "Good morning", local(4, 8)), msg("2", "them", "Can you send the list?", local(4, 9)), msg("3", "them", "It is due on Friday.", local(4, 10), { attachments: [{ id: "a", name: "a.pdf", mime: "application/pdf", size: 1 }] })];
  test("what came in since the reader last wrote", () => {
    const c = catchUp(rows, "me");
    assert.deepEqual([c.count, c.questions.map((m) => m.id), c.dates.map((m) => m.id), c.files], [2, ["2"], ["3"], 1]);
  });
  test("tidy fixes spacing, capitals and the last full stop", () => assert.equal(tidy("hello  sir , i will come tomorrow"), "Hello sir, I will come tomorrow."));
  test("formal rewrites short forms", () => assert.equal(formal("hi sir, i can't come. thanks"), "Good day sir, I cannot come. Thank you."));
  test("messages in quick succession share a heading", () => {
    assert.ok(startsGroup(undefined, rows[0]!));
    assert.ok(startsGroup(rows[0], rows[1]!));
    assert.ok(!startsGroup(rows[2], msg("4", "them", "And the maps", local(4, 10, 3))));
    assert.ok(startsGroup(rows[2], msg("5", "them", "Later", local(4, 10, 6))));
  });
});

describe("chat list previews", () => {
  test("calls read from the reader's side; meetings and files have their own line", () => {
    const call = msg("1", "me", "", local(4, 9), { call: { status: "missed", seconds: 0 } });
    assert.equal(callLabel(call, "me"), "No answer");
    assert.equal(callLabel(call, "you"), "Missed call");
    assert.deepEqual(previewOf(call, "you"), { text: "Missed call", own: false });
    assert.deepEqual(previewOf(msg("2", "you", "", local(4, 9), { meetingId: "m" }), "me"), { text: "Meeting request", own: false });
    assert.deepEqual(previewOf(msg("3", "you", "**Due** on Friday", local(4, 9)), "me"), { text: "Due on Friday", own: true });
    assert.deepEqual(previewOf(msg("4", "you", "", local(4, 9), { attachments: [{ id: "f", name: "notes.pdf", mime: "application/pdf", size: 1 }] }), "me"), { text: "notes.pdf", own: true });
    assert.deepEqual(previewOf(undefined, "me"), { text: "No messages yet", own: false });
  });
});
