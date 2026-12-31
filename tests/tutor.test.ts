import { test, describe } from "node:test";
import assert from "node:assert/strict";
import type { Assessment, ContentItem, Course, CourseModule, Submission } from "@/lib/types";
import { buildTutorContext } from "@/lib/tutor/context";
import { firstQuestion } from "@/lib/tutor/first-question";
import { standInReply } from "@/lib/tutor/stand-in";
import { htmlStringsIn, packageText } from "@/lib/tutor/package-text";
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";

const course = { id: "c1", title: "ICT — SHS 1A" } as Course;
const modules = [{ id: "m1", title: "Module 1 — Networks" }] as CourseModule[];
const items = [
  {
    id: "l1",
    moduleId: "m1",
    courseId: "c1",
    type: "text",
    title: "Computer networks",
    description: "What a network is.",
    body: "## What is a network?\n\nA computer network connects two or more computers so they can share data and resources.\n\n## Types of network\n\n- A LAN covers a small area such as a school.\n- A WAN covers a large area such as a country.",
    learningOutcomes: ["SECRET OUTCOME FOR TEACHERS"],
    learningIndicators: ["SECRET INDICATOR"],
  },
  { id: "q-item", moduleId: "m1", courseId: "c1", type: "quiz", title: "Networks quiz", refId: "a-open" },
] as ContentItem[];

const question = (id: string) => ({ id, type: "mcq" as const, prompt: "Which network covers a small area such as a school?", marks: 1, options: ["WAN", "LAN", "Internet"], answer: "1" });
const assessment = (id: string, status: Assessment["status"], title: string): Assessment =>
  ({ id, courseId: "c1", title, type: "quiz", status, dueDate: "2099-01-01T00:00:00Z", questions: [question(`${id}-q1`)] }) as unknown as Assessment;
const open = assessment("a-open", "published", "Networks quiz");
const closed = assessment("a-closed", "closed", "Old networks test");
const marked = assessment("a-marked", "published", "Marked networks check");

const subs: Record<string, Submission> = {
  "a-marked": { id: "s1", assessmentId: "a-marked", studentId: "st", submittedAt: "", answers: { "a-marked-q1": "0" }, score: 0, status: "graded" },
  "a-open": { id: "s2", assessmentId: "a-open", studentId: "st", submittedAt: "", answers: { "a-open-q1": "1" }, score: null, status: "submitted" },
};

const ctx = buildTutorContext({ studentFirstName: "Ama", subject: "ICT", course, modules, items, assessments: [open, closed, marked], submissionFor: (a) => subs[a.id] });
const ask = (message: string, history: Parameters<typeof standInReply>[0]["history"] = []) => standInReply({ context: ctx, history, message });

describe("Katon AI Tutor context", () => {
  test("open work carries no answers, even after the student hands it in", () => {
    const w = ctx.work.find((x) => x.id === "a-open")!;
    assert.equal(w.state, "open");
    assert.deepEqual(Object.keys(w.questions[0]!).sort(), ["id", "number", "options", "prompt", "type"]);
    assert.ok(!JSON.stringify(w).includes('"correct"'));
  });

  test("closed work and work marked for the student are revealed", () => {
    const c = ctx.work.find((x) => x.id === "a-closed")!;
    const m = ctx.work.find((x) => x.id === "a-marked")!;
    assert.equal(c.state, "revealed");
    assert.equal(c.questions[0]!.correct, "LAN");
    assert.equal(m.questions[0]!.studentAnswer, "WAN");
    assert.equal(m.questions[0]!.gotItRight, false);
  });

  test("teachers' outcomes and indicators never reach the tutor, and work items aren't lessons", () => {
    const all = JSON.stringify(ctx);
    assert.ok(!all.includes("SECRET"));
    assert.deepEqual(ctx.lessons.map((l) => l.id), ["l1"]);
    assert.equal(ctx.lessons[0]!.href, "/learn/c1/l1");
  });
});

describe("Katon AI Tutor stand-in", () => {
  test("explains from the lesson and links it", () => {
    const r = ask("What is a LAN?");
    assert.equal(r.kind, "explain");
    assert.match(r.text, /small area such as a school/);
    assert.equal(r.refs[0]?.id, "l1");
  });

  test("a lesson question is explained even when a quiz asks something like it", () => {
    assert.equal(ask("Explain which network covers a small area").kind, "explain");
    assert.equal(ask("Which network covers a small area such as a school? It's in the Networks quiz").kind, "hint");
  });

  test("gives a hint, never the answer, on open work", () => {
    const r = ask("Help me with question 1 of the Networks quiz");
    assert.equal(r.kind, "hint");
    assert.match(r.text, /still open/);
    assert.ok(!/Correct answer/.test(r.text));
    assert.ok(r.refs.some((x) => x.kind === "lesson" && x.id === "l1"));
  });

  test("tells numbered pieces of work apart", () => {
    const two = { ...open, id: "a-two", title: "Quiz 2 — Networks" } as Assessment;
    const one = { ...closed, id: "a-one", title: "Quiz 1" } as Assessment;
    const c = buildTutorContext({ studentFirstName: "Ama", subject: "ICT", course, modules, items, assessments: [one, two], submissionFor: () => undefined });
    const r = standInReply({ context: c, history: [], message: "Help me with question 1 of Quiz 2 — Networks" });
    assert.equal(r.kind, "hint");
    assert.ok(r.refs.some((x) => x.id === "a-two"));
  });

  test("goes through the answers once work is closed or marked", () => {
    const r = ask("Go through the Marked networks check");
    assert.equal(r.kind, "answer");
    assert.match(r.text, /Correct answer: \*\*LAN\*\*/);
    assert.match(r.text, /Your answer: WAN \(not quite\)/);
  });

  test("quizzes from revealed work and checks the reply", () => {
    const q = ask("quiz me");
    assert.equal(q.kind, "quiz");
    const r = ask("B", [{ role: "student", text: "quiz me" }, { role: "tutor", text: q.text, kind: "quiz" }]);
    assert.match(r.text, /^Right!/);
  });

  test("without marked work, quizzes from the lessons and shows what they say", () => {
    const lessonsOnly = { ...ctx, work: ctx.work.filter((w) => w.state === "open") };
    const q = standInReply({ context: lessonsOnly, history: [], message: "quiz me" });
    assert.match(q.text, /In your own words, answer: "What is a network\?"/);
    const r = standInReply({ context: lessonsOnly, history: [{ role: "tutor", text: q.text, kind: "quiz" }], message: "Computers joined together" });
    assert.match(r.text, /connects two or more computers/);
    assert.ok(!/LAN covers/.test(r.text));
  });

  test("stays within the subject", () => {
    const r = ask("Who won the football match yesterday?");
    assert.equal(r.kind, "off_topic");
    assert.match(r.text, /only help with what's in your ICT lessons/);
  });

  test("says hello and what it can do", () => {
    assert.equal(ask("Hi").kind, "help");
  });
});

describe("Ask Katon AI Tutor on a subject asks the first question (spec section 30.3)", () => {
  test("about the lesson they have reached", () => {
    const r = ask(firstQuestion("ICT", "Computer networks"));
    assert.equal(r.kind, "explain");
    assert.match(r.text, /connects two or more computers/);
    assert.match(r.text, /Check yourself/);
  });

  test("for a practice question when no lesson is left", () => {
    assert.equal(firstQuestion("ICT"), "Quiz me on ICT");
    assert.equal(ask(firstQuestion("ICT")).kind, "quiz");
  });
});

describe("Katon AI Tutor and SCORM", () => {
  const files = unzipSync(new Uint8Array(readFileSync("public/samples/scorm-computer-basics.zip")));
  const text = packageText(files, [
    { title: "Parts of a computer", href: "lesson.html" },
    { title: "Quick check", href: "quiz.html" },
  ]);

  test("reads the slides a package draws with JavaScript", () => {
    assert.match(text, /## Parts of a computer/);
    assert.match(text, /## Input devices/);
    assert.match(text, /The CPU \(Central Processing Unit\) carries out instructions/);
    assert.match(text, /- |hard disk drives/);
  });

  test("never reads a package's answer data, only HTML written as text", () => {
    assert.ok(!text.includes("Computer Power Unit"));
    assert.ok(!text.includes("Which of these is an input device?"));
    assert.deepEqual(htmlStringsIn('var a = [["Q?",["A","B"],1]]; var p = "<p>Shown</p>";'), ["<p>Shown</p>"]);
  });

  test("a SCORM lesson is taught from, and its score item gets no answers", () => {
    const scormItem = { id: "sc1", moduleId: "m1", courseId: "c1", type: "scorm", title: "Computer Basics (interactive)", description: "An interactive lesson.", refId: "a-sc", scorm: { version: "1.2", versionLabel: "SCORM 1.2", identifier: "x", scos: [] } } as unknown as ContentItem;
    const grade = { id: "a-sc", courseId: "c1", title: "Computer Basics (interactive)", type: "quiz", status: "published", dueDate: "2099-01-01T00:00:00Z", questions: [], scormContentId: "sc1" } as unknown as Assessment;
    const c = buildTutorContext({ studentFirstName: "Ama", subject: "ICT", course, modules, items: [scormItem], assessments: [grade], submissionFor: () => undefined, packageText: { sc1: text } });
    assert.equal(c.lessons[0]?.id, "sc1");
    const explained = standInReply({ context: c, history: [], message: "What does RAM do?" });
    assert.equal(explained.kind, "explain");
    assert.match(explained.text, /RAM holds the programs and data/);
    const about = standInReply({ context: c, history: [], message: "Help me with Computer Basics (interactive)" });
    assert.equal(about.kind, "hint");
    assert.match(about.text, /interactive activity/);
    assert.match(about.text, /- Input devices/);
  });
});

describe("Katon AI Tutor gets to know the student first (spec section 30.3.1)", () => {
  const now = Date.parse("2098-12-25T00:00:00Z");
  const withMarks = { ...marked, totalMarks: 4 } as Assessment;
  const markedSubs: Record<string, Submission> = { ...subs, "a-marked": { ...subs["a-marked"]!, score: 3 } };
  const known = (intake: Parameters<typeof buildTutorContext>[0]["intake"]) =>
    buildTutorContext({ studentFirstName: "Ama", subject: "ICT", course, modules, items, assessments: [open, closed, withMarks], submissionFor: (a) => markedSubs[a.id], intake, doneItemIds: new Set<string>(), now });

  test("the platform side: lessons, marks, questions got wrong, work due soon", () => {
    const l = known({ style: "short", goal: "exams", confidence: "hard", struggles: "  subnets  " }).learner!;
    assert.deepEqual([l.lessonsDone, l.lessonsTotal, l.nextLessonId], [0, 1, "l1"]);
    assert.equal(l.average, 75);
    assert.equal(l.marked, 1);
    assert.deepEqual(l.missed.map((m) => m.workTitle), ["Marked networks check"], "only marked or closed work; the closed test was never answered");
    assert.deepEqual(l.dueSoon.map((d) => [d.title, d.submitted]), [["Networks quiz", true]], "open work due within two weeks, the marked one left out");
    assert.equal(l.struggles, "subnets");
  });

  test("open work's answers stay out of the learner picture too", () => {
    const all = JSON.stringify(known({ goal: "exams" }).learner);
    assert.ok(!all.includes("LAN"), "no correct answers in what the learner picture carries");
  });

  test("the first message says where they stand and starts with what they want", () => {
    const r = standInReply({ context: known({ style: "steps", goal: "exams", confidence: "hard", struggles: "subnets" }), history: [], message: "" });
    assert.equal(r.kind, "help");
    assert.match(r.text, /averages \*\*75%\*\*/);
    assert.match(r.text, /wrong in Marked networks check/);
    assert.match(r.text, /"subnets"/);
    assert.match(r.text, /quiz me/);
    assert.match(r.text, /step by step/);
    const lessons = standInReply({ context: known({ goal: "lessons" }), history: [], message: "" });
    assert.match(lessons.text, /next lesson, \*\*Computer networks\*\*/);
    assert.equal(lessons.refs[0]?.id, "l1");
  });

  test("explanations follow the style they chose", () => {
    const say = (style: "steps" | "short" | "examples") => standInReply({ context: known({ style }), history: [], message: "Explain types of network" }).text;
    assert.match(say("steps"), /\*\*Step 1\.\*\*/);
    assert.equal((say("short").match(/^- /gm) ?? []).length, 2);
    assert.match(say("examples"), /everyday life/);
  });

  test("practice starts with a question they got wrong", () => {
    const r = standInReply({ context: known({ goal: "exams" }), history: [], message: "quiz me" });
    assert.match(r.text, /one you got wrong before \(from \*\*Marked networks check\*\*\)/);
  });
});
