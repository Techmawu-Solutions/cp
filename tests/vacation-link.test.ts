import { test, describe } from "node:test";
import assert from "node:assert/strict";
import type { DB } from "@/lib/data/seed";
import type { School, Student, User } from "@/lib/types";
import { checkStudentRows, type StudentRow } from "@/lib/student-import";
import { studentRules } from "@/lib/students";
import { resolveSignIn } from "@/lib/usernames";
import { couldLinkVacation, findVacationAccounts, joinedAccounts, ownExamNumber, type Person } from "@/lib/vacation-link";

const schools = [
  { id: "ridge", name: "Ridgeview SHS", shortName: "Ridgeview", categories: ["SHS"], countryId: "gh" },
  { id: "vac", name: "Vacation Classes", shortName: "Vacation", kind: "vacation", categories: ["SHS"], countryId: "gh" },
  { id: "mz", name: "Escola", shortName: "Escola", categories: ["SHS"], countryId: "mz" },
] as unknown as School[];
const user = (u: Partial<User>) => ({ id: "ama", name: "Ama Mensah", roleId: "role_student", schoolId: "vac", status: "active", email: "ama@example.test", username: "KTNC9", ...u }) as User;
const record = (s: Partial<Student>) => ({ id: "v1", userId: "ama", schoolId: "vac", studentNumber: "V-1", firstName: "AMA", lastName: "MENSAH", dateOfBirth: "2010-04-12", guardianPhone: "0245550101", jhsIndexNumber: "1020304050", admissionYear: 2026, status: "active", ...s }) as Student;
const person = (p: Partial<Person>): Person => ({ index: "102030405026", firstName: "Ama", lastName: "Mensah", dateOfBirth: "2010-04-12", guardianPhone: "0209990000", email: "", ...p });
const find = (p: Partial<Person>, users = [user({})], students = [record({})], school = "ridge") => findVacationAccounts([person(p)], school, { users, students, schools })[0]!;

describe("a student who already has a Vacation Classes account", () => {
  test("is matched only when index number, name and birthday all agree", () => {
    assert.deepEqual(find({ email: "AMA@example.test" }), { userId: "ama", maybe: false, email: false });
    assert.deepEqual(find({ lastName: "Owusu" }), { userId: undefined, maybe: true, email: false });
    assert.deepEqual(find({ dateOfBirth: "2010-04-13" }), { userId: undefined, maybe: true, email: false });
    assert.deepEqual(find({ index: "102030405025" }), { userId: undefined, maybe: false, email: false });
    assert.deepEqual(find({ index: "", guardianPhone: "+233 24 555 0101" }), { userId: undefined, maybe: true, email: false });
    assert.deepEqual(find({ index: "", firstName: "Efua", email: "ama@example.test" }), { userId: undefined, maybe: false, email: true });
  });

  test("isn't matched once a school has them, when closed, or from another country", () => {
    const none = { userId: undefined, maybe: false, email: false };
    assert.deepEqual(find({}, [user({ schoolId: "ridge" })], [record({}), record({ id: "s1", schoolId: "ridge" })]), none);
    assert.deepEqual(find({}, [user({ status: "disabled" })]), none);
    assert.deepEqual(find({}, undefined, undefined, "mz"), none);
  });

  test("shows as a note that doesn't stop the import", () => {
    const issues = checkStudentRows([{ first_name: "Ama", last_name: "Mensah", date_of_birth: "2010-04-12", admission_year: "2026", jhs_index_number: "1020304050", email: "ama@example.test" } as StudentRow], { rules: studentRules(schools[0]!), schoolId: "ridge", students: [record({})], schools, users: [user({})], emails: new Set(["ama@example.test"]), isClass: () => true, hasClasses: false })[0]!;
    assert.deepEqual(issues.map((i) => [i.message, i.kind]), [["Has a Vacation Classes account: your school will be added to it", "warning"]]);
  });
});

describe("joining two accounts", () => {
  const mine = user({ id: "kid", schoolId: "ridge", email: undefined, username: "KTNC10" });
  const home = record({ id: "s1", userId: "kid", schoolId: "ridge", indexNumber: "102030405026" });

  test("is offered to a school's student with no Vacation Classes record", () => {
    assert.equal(couldLinkVacation(mine, [home], schools), true);
    assert.equal(couldLinkVacation(mine, [home, record({ userId: "kid" })], schools), false);
    assert.equal(couldLinkVacation(user({}), [record({})], schools), false);
    assert.equal(couldLinkVacation({ ...mine, roleId: "role_teacher" }, [home], schools), false);
  });

  test("moves everything to the school's account, and the old username still signs in", () => {
    const db = {
      users: [mine, user({ phone: "0241112222" })],
      students: [home, record({})],
      vacationRegistrations: [{ id: "r1", userId: "ama" }, { id: "r2", userId: "amanda" }],
      conversations: [{ id: "c1", participantIds: ["ama", "kid", "t1"], hiddenFor: { ama: true } }],
      activationCodes: [{ id: "a1", userId: "ama" }],
      passwords: { ama: "x", kid: "y" },
    } as unknown as DB;
    const after = { ...db, ...joinedAccounts(db, "kid", "ama") };
    assert.deepEqual(after.users.map((u) => [u.id, u.email, u.phone, u.formerUsernames]), [["kid", "ama@example.test", "0241112222", ["KTNC9"]]]);
    assert.deepEqual(after.students.map((s) => s.userId), ["kid", "kid"]);
    assert.deepEqual(after.vacationRegistrations.map((r) => r.userId), ["kid", "amanda"]);
    assert.deepEqual(after.conversations[0], { id: "c1", participantIds: ["kid", "t1"], hiddenFor: { kid: true } });
    assert.deepEqual([after.activationCodes, after.passwords], [[], { kid: "y" }]);
    assert.deepEqual(resolveSignIn("ktnc9", { users: after.users, students: after.students, teachers: [], schools }), { ok: true, userIds: ["kid"], via: "platform" });
  });

  test("the index number can be read off either record", () => {
    assert.deepEqual(ownExamNumber(user({}), [record({})], schools), { name: "JHS index number", value: "102030405026" });
    assert.deepEqual(ownExamNumber(mine, [home], schools), { name: "JHS index number", value: "102030405026" });
    assert.equal(ownExamNumber(mine, [record({ userId: "kid", jhsIndexNumber: undefined })], schools), null);
  });
});
