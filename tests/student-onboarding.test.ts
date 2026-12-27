import { test, describe } from "node:test";
import assert from "node:assert/strict";
import type { ActivationCode, School, SchoolType, Student, User } from "@/lib/types";
import { ACTIVATION_TRIES, checkActivationCode, hashActivationCode, makeActivationCode, needsActivation, newPasswordProblem, typedCode } from "@/lib/activation";
import { cleanExamNumber, examNumberOf, examNumberProblem, fullExamNumber } from "@/lib/exam-number";
import { checkStudentRows, parseBirthDate, requiredStudentColumns, studentAliases, studentColumns, studentHeadings, type StudentRow } from "@/lib/student-import";
import { examAnswers, pupilKey, studentByNumber, studentRules } from "@/lib/students";

const schools = [
  { id: "basic", shortName: "Adabraka Basic", categories: ["Primary"] },
  { id: "jhs", shortName: "Osu JHS", categories: ["JHS"] },
  { id: "shs", shortName: "Ridgeview", categories: ["SHS"] },
  { id: "uni", shortName: "Volta Uni", categories: ["University"] },
] as unknown as School[];
const year = String(new Date().getFullYear());
const row = (r: Partial<StudentRow>) => ({ first_name: "Ama", last_name: "Boateng", gender: "F", date_of_birth: "2016-04-12", guardian_phone: "024 555 0101", class: "Basic 4", ...r }) as StudentRow;
const student = (s: Partial<Student>) => ({ id: "s1", schoolId: "basic", studentNumber: "0010001-0001-26", firstName: "Ama", lastName: "Boateng", dateOfBirth: "2016-04-12", guardianPhone: "+233 24 555 0101", status: "active", ...s }) as Student;
const check = (schoolId: string, rows: StudentRow[], students: Student[] = [], more: { emails?: Set<string>; hasClasses?: boolean } = {}) =>
  checkStudentRows(rows, { rules: studentRules(schools.find((s) => s.id === schoolId)!), schoolId, students, schools, emails: new Set(), isClass: (n) => n === "Basic 4", hasClasses: true, ...more });
const messages = (issues: { message: string }[]) => issues.map((i) => i.message);

describe("what each school level must provide", () => {
  test("no school needs the BECE index number or its own system's ID", () => {
    const required = (type: SchoolType) => requiredStudentColumns(studentRules({ categories: [type] }), true);
    for (const type of ["Primary", "JHS", "SHS", "TVET", "College", "University"] as const) assert.ok(!required(type).some((c) => c === "jhs_index_number" || c === "school_system_id"), type);
    assert.ok(!studentColumns(studentRules({ categories: ["Primary"] })).includes("jhs_index_number"));
    assert.ok(studentColumns(studentRules({ categories: ["JHS"] })).includes("jhs_index_number"));
  });

  test("a basic school that runs JHS classes can record the index", () => {
    assert.equal(studentRules({ categories: ["Primary"], levels: ["Basic 6", "JHS 1"] }).jhsIndex, "optional");
  });

  test("a school with no classes yet doesn't have to name one", () => {
    assert.ok(!requiredStudentColumns(studentRules({ categories: ["Primary"] }), false).includes("class"));
    assert.deepEqual(messages(check("basic", [row({ class: "Basic 4" })], [], { hasClasses: false })[0]!), ["Place in a class later"]);
  });
});

describe("student import checks", () => {
  test("a basic school pupil passes with no index number", () => {
    assert.deepEqual(check("basic", [row({})]), [[]]);
  });

  test("basic and JHS rows need class, gender, birthday and guardian phone", () => {
    assert.deepEqual(messages(check("jhs", [row({ class: "", gender: "", date_of_birth: "", guardian_phone: "" })])[0]!), ["Missing gender", "Missing date of birth", "Missing guardian phone", "Missing class"]);
  });

  test("a senior high row needs an index number, a school ID or enough details", () => {
    const bare = { class: "", gender: "", date_of_birth: "", guardian_phone: "" };
    assert.deepEqual(check("shs", [row({ class: "" })]), [[]]);
    assert.deepEqual(messages(check("shs", [row(bare)])[0]!), ["Missing gender", "Missing date of birth", "Missing guardian phone"]);
    assert.deepEqual(check("shs", [row({ ...bare, school_system_id: "SIS-1" })]), [[]]);
    assert.deepEqual(messages(check("shs", [row({ ...bare, jhs_index_number: "0012345678" })])[0]!), ["Missing admission year"]);
    assert.deepEqual(check("shs", [row({ class: "", jhs_index_number: "N/A", school_system_id: "-" })]), [[]]);
    assert.deepEqual(check("shs", [row({ class: "", jhs_index_number: "0012345678", admission_year: year })]), [[]]);
  });

  test("a JHS pupil's index is checked within the school, and the same child can be admitted to an SHS", () => {
    const pupil = student({ schoolId: "jhs", jhsIndexNumber: "0012345678", status: "graduated" });
    assert.deepEqual(messages(check("jhs", [row({ first_name: "Esi", jhs_index_number: "0012345678" })], [pupil])[0]!), ["Already registered: Ama Boateng"]);
    assert.deepEqual(check("shs", [row({ class: "", jhs_index_number: "0012345678", admission_year: year })], [pupil]), [[]]);
  });

  test("the same name, birthday and guardian phone is held for a person to decide", () => {
    const here = check("basic", [row({ guardian_phone: "0245550101", first_name: "AMA" })], [student({})])[0]!;
    assert.deepEqual([here[0]!.kind, here[0]!.message], ["review", "Possibly already registered: Ama Boateng (Adabraka Basic)"]);
    assert.equal(check("basic", [row({}), row({})])[0]![0]!.kind, "review");
    // A twin shares everything but the first name.
    assert.deepEqual(check("basic", [row({ first_name: "Akua" })], [student({})]), [[]]);
  });

  test("a university needs its own student number, once each", () => {
    const uni = (n: string) => row({ class: "", student_number: n });
    assert.deepEqual(messages(check("uni", [uni("")])[0]!), ["Missing student number"]);
    assert.deepEqual(messages(check("uni", [uni("ug10"), row({ class: "", first_name: "Yaw", student_number: "UG10" })])[0]!), ["Same student number twice in this file"]);
    assert.deepEqual(messages(check("uni", [uni("UG7")], [student({ id: "x", schoolId: "uni", studentNumber: "ug7", firstName: "Kofi" })])[0]!), ["Student number already used at this school"]);
  });

  test("an email already in use is caught", () => {
    assert.deepEqual(messages(check("basic", [row({ email: "Ama@x.com" })], [], { emails: new Set(["ama@x.com"]) })[0]!), ["A user with this email already exists"]);
  });
});

test("birth dates are read day first, and impossible ones refused", () => {
  assert.equal(parseBirthDate("2016-04-12"), "2016-04-12");
  assert.equal(parseBirthDate("12/04/2016"), "2016-04-12");
  assert.equal(parseBirthDate("25/12/2016"), "2016-12-25");
  assert.equal(parseBirthDate("12 April 2016"), "2016-04-12");
  for (const bad of ["31/02/2016", "2016-13-01", "soon", "", undefined]) assert.equal(parseBirthDate(bad), null, String(bad));
});

test("a pupil key needs every detail", () => {
  assert.equal(pupilKey({ firstName: "Ama", lastName: "Boateng", dateOfBirth: "", guardianPhone: "0245550101" }), null);
  assert.equal(pupilKey({ firstName: "Ama", lastName: "Boateng", dateOfBirth: "2016-04-12", guardianPhone: "" }), null);
});

describe("sign-in slip codes", () => {
  test("the dash appears after the fourth character, and can be deleted", () => {
    let shown = "";
    const seen = [..."abcd2345"].map((c) => (shown = typedCode(shown + c, shown)));
    assert.deepEqual(seen, ["A", "AB", "ABC", "ABCD-", "ABCD-2", "ABCD-23", "ABCD-234", "ABCD-2345"]);
    assert.equal(typedCode("ABCD--", "ABCD-"), "ABCD-", "a dash typed as well is not doubled");
    assert.equal(typedCode("ABCD", "ABCD-"), "ABCD", "deleting the dash doesn't bring it back");
    assert.equal(typedCode("ABCD2", "ABCD"), "ABCD-2");
    assert.equal(typedCode("abcd 2345"), "ABCD-2345", "pasted with a space");
    assert.equal(typedCode("ABCD-23456", "ABCD-2345"), "ABCD-2345", "no ninth character");
  });

  const now = Date.parse("2026-12-14T09:00:00Z");
  const code = makeActivationCode();
  const record: ActivationCode = { id: "a", userId: "u1", codeHash: hashActivationCode("u1", code), createdAt: "2026-12-14T08:00:00Z", expiresAt: "2026-12-28T08:00:00Z", issuedBy: null, attempts: 0 };

  test("codes are easy to read and differ", () => {
    const many = Array.from({ length: 500 }, makeActivationCode);
    for (const c of many) assert.match(c, /^[A-HJKMNP-TV-Z2-9]{4}-[A-HJKMNP-TV-Z2-9]{4}$/);
    assert.equal(new Set(many).size, 500);
  });

  test("the right code works however it is typed", () => {
    assert.equal(checkActivationCode(record, code, now), "ok");
    assert.equal(checkActivationCode(record, ` ${code.toLowerCase().replace("-", " ")}`, now), "ok");
  });

  test("wrong, used, expired and locked codes are refused", () => {
    assert.equal(checkActivationCode(undefined, code, now), "wrong");
    assert.equal(checkActivationCode(record, "AAAA-AAAA", now), "wrong");
    assert.equal(checkActivationCode({ ...record, userId: "u2" }, code, now), "wrong");
    assert.equal(checkActivationCode({ ...record, usedAt: "2026-12-14T08:30:00Z" }, code, now), "used");
    assert.equal(checkActivationCode(record, code, Date.parse("2026-12-29T00:00:00Z")), "expired");
    assert.equal(checkActivationCode({ ...record, attempts: ACTIVATION_TRIES }, code, now), "locked");
    // Whether a code was used or has expired is only told to someone who has it.
    assert.equal(checkActivationCode({ ...record, usedAt: "2026-12-14T08:30:00Z" }, "AAAA-AAAA", now), "wrong");
  });

  test("only a student with no email and no password needs a slip", () => {
    const user: User = { id: "u1", name: "Ama", roleId: "role_student", schoolId: "basic", status: "invited", avatarColor: "#000000" };
    assert.equal(needsActivation(user, {}), true);
    assert.equal(needsActivation(user, { u1: "secret" }), false);
    assert.equal(needsActivation({ ...user, email: "a@b.com" }, {}), false);
    assert.equal(needsActivation({ ...user, status: "active" }, {}), false);
  });

  test("basic school pupils may choose a PIN; others need a fuller password", () => {
    assert.equal(newPasswordProblem("482915", true), null);
    assert.ok(newPasswordProblem("4829", true));
    assert.ok(newPasswordProblem("48291557", false));
    assert.equal(newPasswordProblem("sunny2026", false), null);
  });
});

describe("the school's own IDs and exam numbers", () => {
  test("a school ID is used once in the school and once in the file", () => {
    const mine = student({ schoolId: "shs", schoolSystemId: "SIS-9" });
    const ids = (...list: string[]) => check("shs", list.map((id, i) => row({ class: "", first_name: `Ama${"abcd"[i]}`, school_system_id: id })), [mine]).map(messages);
    assert.deepEqual(ids("sis-9", "X7", "x7", "S1"), [["School ID already used at this school"], ["Same school ID twice in this file"], ["Same school ID twice in this file"], []]);
    // Another school's IDs are its own.
    assert.deepEqual(check("jhs", [row({ first_name: "Kojo", school_system_id: "SIS-9" })], [mine]), [[]]);
  });

  test("headings and other names for them follow the school", () => {
    assert.ok(studentHeadings(studentRules({ categories: ["SHS"] })).includes("jhs_index_number"));
    assert.ok(studentHeadings(studentRules({ categories: ["SHS"], countryId: "ng" })).includes("exam_number"));
    assert.ok(studentHeadings(studentRules({ categories: ["SHS"] })).includes("school_id"));
    assert.ok(!studentHeadings(studentRules({ categories: ["University"] })).includes("school_id"));
    assert.ok(studentAliases(studentRules({ categories: ["SHS"] })).school_system_id!.includes("student_id"));
    assert.ok(studentAliases(studentRules({ categories: ["University"] })).student_number!.includes("student_id"));
  });

  test("each country's exam number has its own format", () => {
    const [gh, ci] = [examNumberOf("gh"), examNumberOf("ci")];
    assert.equal(cleanExamNumber(gh, "12345678"), "0012345678");
    assert.equal(cleanExamNumber(gh, "001234567826", "2026"), "0012345678");
    assert.equal(cleanExamNumber(gh, "1020304050 26", "2026"), "1020304050");
    assert.equal(fullExamNumber("1020304050", "2026"), "102030405026");
    // 14 digits are complete: no year is added.
    assert.equal(examNumberProblem(gh, "10203040506070"), null);
    assert.equal(fullExamNumber("10203040506070", 2026), "10203040506070");
    assert.equal(examNumberProblem(gh, "12345"), "JHS index number must be 10 digits, or 14 in special cases");
    assert.equal(examNumberProblem(gh, "102030405025"), "JHS index number doesn't end with the admission year");
    // Letters are refused, never dropped.
    assert.equal(examNumberProblem(gh, cleanExamNumber(gh, "A1020304050")), "JHS index number must be numbers only");
    assert.deepEqual(examAnswers(gh, "SHS", "1020304050", "2026"), { number: "1020304050", admissionYear: 2026 });
    assert.deepEqual(examAnswers(gh, "SHS", "1020304050", ""), { problem: "Enter the year you were admitted to senior high" });
    assert.deepEqual(examAnswers(gh, "JHS", "1020304050"), { number: "1020304050", admissionYear: undefined });
    assert.equal(cleanExamNumber(ci, " 12345678  a "), "12345678 A");
    assert.equal(examNumberProblem(ci, "12345678 A"), null);
    assert.ok(examNumberProblem(ci, "??"));
  });
});

describe("a student who only knows a number", () => {
  const two = [
    { id: "a", name: "St. Mary's Senior High School", shortName: "St. Mary's", waecCode: "0010001", categories: ["SHS"] },
    { id: "b", name: "Lakeside Senior High School", shortName: "Lakeside", categories: ["SHS"] },
    { id: "v", name: "Vacation Classes", shortName: "Vacation", kind: "vacation", categories: ["SHS"] },
  ] as unknown as School[];
  const people = [
    student({ id: "1", userId: "u1", schoolId: "a", schoolSystemId: "S-1", jhsIndexNumber: "0012345678", indexNumber: "001234567826" }),
    student({ id: "2", userId: "u2", schoolId: "b", schoolSystemId: "s-1", studentNumber: "0010002-0001-26" }),
    student({ id: "3", userId: "u3", schoolId: "b", schoolSystemId: "S-3", status: "withdrawn" }),
    student({ id: "4", userId: "u1", schoolId: "v", studentNumber: "V-1", jhsIndexNumber: "0012345678" }),
  ];
  const find = (typed: string, school: string) => studentByNumber(typed, school, people, two)?.id;

  test("is found by exam number, index number or either ID in the school they chose", () => {
    for (const typed of ["0012345678", "0012 345 678", "001234567826", "s-1"]) assert.equal(find(typed, "a"), "1", typed);
    for (const typed of ["0010002-0001-26", "S-1"]) assert.equal(find(typed, "b"), "2", typed);
  });

  test("isn't found without a school, at another one, or once they have left", () => {
    assert.equal(find("0012345678", ""), undefined);
    assert.equal(find("0012345678", "b"), undefined);
    assert.equal(find("S-3", "b"), undefined);
    assert.equal(find("V-1", "v"), undefined);
    assert.equal(find(" ", "a"), undefined);
  });
});
