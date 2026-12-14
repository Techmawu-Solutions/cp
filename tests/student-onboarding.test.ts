import { test, describe } from "node:test";
import assert from "node:assert/strict";
import type { ActivationCode, School, SchoolType, Student, User } from "@/lib/types";
import { ACTIVATION_TRIES, checkActivationCode, hashActivationCode, makeActivationCode, needsActivation, newPasswordProblem } from "@/lib/activation";
import { checkStudentRows, parseBirthDate, requiredStudentColumns, studentColumns, type StudentRow } from "@/lib/student-import";
import { pupilKey, studentRules } from "@/lib/students";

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
  test("only senior high schools need the BECE index number", () => {
    const required = (type: SchoolType) => requiredStudentColumns(studentRules({ categories: [type] }), true);
    assert.ok(required("SHS").includes("jhs_index_number"));
    for (const type of ["Primary", "JHS", "TVET", "College", "University"] as const) assert.ok(!required(type).includes("jhs_index_number"), type);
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

  test("a senior high row still needs its index number and year", () => {
    assert.deepEqual(messages(check("shs", [row({ class: "" })])[0]!), ["Missing admission year", "Missing JHS index number"]);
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
