"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { StatusBadge } from "@/components/common/status-badge";
import { ImportWizard, type ImportIssue } from "@/components/tables/import-wizard";
import { downloadTemplate } from "@/lib/import-files";
import { capitals } from "@/lib/import-text";
import { CLASS_COLUMNS, useClassImport, type ClassImportRow, type SessionSetup } from "@/lib/sources/class-import";
import { SignInSlipsDialog } from "@/components/school/sign-in-slips";
import { useCurrentUser } from "@/lib/session";
import { useStudentImport, type StudentImportResult } from "@/lib/sources/student-import";
import { TEACHER_COLUMNS, tidyTeacherRow, useTeacherImport, type TeacherRow } from "@/lib/sources/teacher-import";
import { PROGRAMME_COLUMNS, SUBJECT_COLUMNS, useProgrammeImport, useSubjectImport, type ProgrammeRow, type SubjectRow } from "@/lib/sources/platform-catalogue";
import type { StudentRules } from "@/lib/students";
import { useRun } from "@/lib/use-run";
import { requiredStudentColumns, rowIndex, studentAliases, studentColumns, studentHeadings, tidyStudentRow, type StudentRow } from "@/lib/student-import";
import type { ID, SchoolClass } from "@/lib/types";

/**
 * Bulk imports from Excel (spec section 23). Used by school administrators for their
 * own school, and by the Super Administrator for any school (students, teachers) and the
 * platform catalogue (programmes, subjects).
 */

const status = (issues: ImportIssue[]) => (issues.length ? <StatusBadge tone={issues.every((i) => i.kind === "warning") ? "amber" : "red"}>{issues.map((i) => i.message).join(", ")}</StatusBadge> : <StatusBadge status="ready">Ready</StatusBadge>);

export function TemplateButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" onClick={onClick}>
      <Download /> Download template
    </Button>
  );
}

function Done({ count, label, note, action, viewHref, viewLabel, onAgain }: { count: number; label: string; note: string | string[]; action?: React.ReactNode; viewHref?: string; viewLabel?: string; onAgain: () => void }) {
  const router = useRouter();
  return (
    <Card>
      <CardContent className="py-8 text-center">
        <p className="text-lg font-semibold">
          {count} {label}
        </p>
        {[note].flat().map((n) => (
          <p key={n} className="text-sm text-muted-foreground">
            {n}
          </p>
        ))}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {action}
          <Button variant="outline" onClick={onAgain}>
            Import another file
          </Button>
          {viewHref && <Button variant={action ? "outline" : "default"} onClick={() => router.push(viewHref)}>{viewLabel}</Button>}
        </div>
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------------ students

/** The columns depend on the school's level (spec section 23.2). */
export function studentTemplate(rules: StudentRules, classes: SchoolClass[]) {
  const year = new Date().getFullYear();
  const age = rules.ownNumber === "required" ? 19 : !rules.fullDetails ? 16 : rules.jhsIndex === "none" ? 8 : 13;
  const pupils: Partial<StudentRow>[] = [
    { student_number: "10293001", first_name: "AKOSUA", last_name: "MENSAH", gender: "F", date_of_birth: `${year - age}-04-12`, guardian_name: "YAW MENSAH", guardian_phone: "233245550101" },
    { student_number: "10293002", first_name: "KWABENA", last_name: "ASARE", gender: "M", date_of_birth: `${year - age}-08-30`, guardian_name: "AMA ASARE", guardian_phone: "233205550192" },
  ];
  const columns = studentColumns(rules);
  const shared: Partial<StudentRow> = { admission_year: String(year), class: classes[0]?.name ?? "", jhs_index_number: rules.indexNumber && rules.ownNumber === "none" ? "0012345678" : "" };
  // The second student has no index number, to show it can be left empty.
  void downloadTemplate("students-import-template", "students", studentHeadings(rules), pupils.map((p, i) => columns.map((c) => ({ ...p, ...shared, ...(i ? { jhs_index_number: "" } : {}) })[c] ?? "")), [], { class: classes.map((c) => c.name) });
}

/** Phone numbers in the students and teachers files (lib/import-text.ts, importPhone). */
export const IMPORT_PHONE_HELP = "Phone numbers can be typed with or without the country code or the first 0. The country code is added for you.";

/** What to tell administrators about the file for their school's level. */
export function studentImportHelp(rules: StudentRules): string {
  if (rules.mixed) return "Include every student's class: the school runs more than one category, and the class decides what each student needs. Add exam numbers and school IDs for the students who have them.";
  if (rules.fullDetails) return "Include each pupil's class, gender, date of birth and guardian phone, which tell pupils apart. Exam numbers and your own school IDs are optional. Student IDs are generated automatically.";
  if (rules.ownNumber === "required") return "Include each student's own student number from your institution. No exam index number is needed.";
  if (rules.ownNumber === "none") return "Add the JHS index number (10 digits, or 14 in special cases) with the admission year, or your own school ID, for students who have one. For anyone without either, include gender, date of birth and guardian phone, which tell students apart. Student IDs are generated automatically.";
  return "Add the BECE index number and admission year for students who have them. Use your own student numbers, or leave them blank to have Student IDs generated.";
}

/** Students for one school, placed into that session's classes by class name. The columns and checks follow the school's level. */
export function StudentImport({ schoolId, sessionId, classes, viewHref }: { schoolId: ID; sessionId: ID | null; classes: SchoolClass[]; viewHref?: string }) {
  const [autoEnroll, setAutoEnroll] = useState(true);
  const [done, setDone] = useState<StudentImportResult | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; waiting?: boolean } | null>(null);
  const [slips, setSlips] = useState(false);
  const me = useCurrentUser();
  const [, run] = useRun();
  const { rules, countryId, rulesFor, validate, check, start } = useStudentImport(schoolId, sessionId, classes);

  if (done !== null) {
    const { invited, waiting, skipped } = done;
    return (
      <>
        <Done
          count={done.created}
          label="students created"
          note={[
            ...(invited ? [invited === 1 ? "1 student was invited by email." : `${invited} students were invited by email.`] : []),
            ...(waiting ? [waiting === 1 ? "1 student has no email and needs a sign-in slip to sign in." : `${waiting} students have no email and need a sign-in slip to sign in.`] : []),
            ...(skipped ? [skipped === 1 ? "1 record was left out: the student was already registered." : `${skipped} records were left out: the students were already registered.`] : []),
          ]}
          action={
            waiting > 0 &&
            me?.can("users.update") && (
              <Button onClick={() => setSlips(true)}>
                <KeyRound /> Create sign-in slips
              </Button>
            )
          }
          viewHref={viewHref}
          viewLabel="View students"
          onAgain={() => setDone(null)}
        />
        <SignInSlipsDialog open={slips} onOpenChange={setSlips} schoolId={schoolId} target={done.slips} />
      </>
    );
  }
  return (
    <ImportWizard<StudentRow>
      kind="students"
      columns={studentHeadings(rules)}
      requiredColumns={requiredStudentColumns(rules, classes.length > 0)}
      aliases={studentAliases(rules)}
      prepare={(typed) => {
        const r = tidyStudentRow(typed, countryId);
        return { ...r, index_number: rowIndex(r, rulesFor(r.class ?? "")) };
      }}
      validate={validate}
      check={check}
      progress={progress}
      entityLabel="students"
      previewColumns={[
        ...(rules.ownNumber !== "none" ? [{ key: "student_number", label: "Student number" }] : []),
        ...(rules.ownId ? [{ key: "school_system_id", label: "School ID" }] : []),
        { key: "first_name", label: "First name" },
        { key: "middle_name", label: "Middle name" },
        { key: "last_name", label: "Last name" },
        ...(rules.jhsIndex !== "none" ? [{ key: "jhs_index_number", label: rules.exam.name }] : []),
        ...(rules.indexNumber || (rules.mixed && rules.jhsIndex !== "none") ? [{ key: "admission_year", label: "Admission year" }, { key: "index_number", label: "Index number" }] : []),
        ...(rules.fullDetails || rules.mixed ? [{ key: "date_of_birth", label: "Date of birth" }] : []),
        { key: "gender", label: "Gender" },
        { key: "class", label: "Class" },
        { key: "guardian_phone", label: "Guardian phone" },
      ]}
      renderStatus={status}
      extraOptions={
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={autoEnroll} onCheckedChange={(c) => setAutoEnroll(!!c)} /> Register imported students for all subjects taught in their class
        </label>
      }
      onConfirm={async (rows, approved) => {
        const ok = await run(async () => {
          const result = await start(rows, { approved, registerSubjects: autoEnroll, onProgress: (n, total, waiting) => setProgress({ done: n, total, waiting }) });
          toast.success(`${result.created} students imported`);
          setDone(result);
        });
        setProgress(null);
        return ok;
      }}
    />
  );
}

// ------------------------------------------------------------------ teachers

export function teacherTemplate() {
  void downloadTemplate("teachers-import-template", "teachers", TEACHER_COLUMNS, [["Mrs.", "ABENA", "", "OWUSU", "F", "abena.owusu@school.edu.gh", "233245550110", "", "English Language"], ["Mr.", "KOFI", "", "ASANTE", "M", "kofi.asante@school.edu.gh", "233205550120", "", "Physics, Chemistry"]]);
}

/** Teachers for one school. They're invited by email; subjects and classes are assigned afterwards (spec section 20). */
export function TeacherImport({ schoolId, viewHref }: { schoolId: ID; viewHref?: string }) {
  const [done, setDone] = useState<number | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; waiting?: boolean } | null>(null);
  const [, run] = useRun();
  const { countryId, validate, check, start } = useTeacherImport(schoolId);

  if (done !== null) return <Done count={done} label="teachers created" note="They've been invited by email. Assign their subjects and classes from the school's Subjects page." viewHref={viewHref} viewLabel="View teachers" onAgain={() => setDone(null)} />;
  return (
    <ImportWizard<TeacherRow>
      kind="teachers"
      columns={[...TEACHER_COLUMNS]}
      requiredColumns={["first_name", "last_name", "email"]}
      aliases={{ first_name: ["firstname", "given_name"], middle_name: ["middlename", "other_names", "othernames"], last_name: ["lastname", "surname"], staff_id: ["staff_number", "staff_no", "staffid"], specialization: ["specialisation", "subjects", "subject"], phone: ["phone_number", "mobile", "telephone"] }}
      prepare={(r) => tidyTeacherRow(r, countryId)}
      validate={validate}
      check={check}
      progress={progress}
      entityLabel="teachers"
      previewColumns={[
        { key: "title", label: "Title" },
        { key: "first_name", label: "First name" },
        { key: "middle_name", label: "Middle name" },
        { key: "last_name", label: "Last name" },
        { key: "email", label: "Email" },
        { key: "phone", label: "Phone" },
        { key: "staff_id", label: "Staff ID" },
        { key: "specialization", label: "Specialisation" },
      ]}
      renderStatus={status}
      onConfirm={async (rows) => {
        const ok = await run(async () => {
          const { created } = await start(rows, (n, total, waiting) => setProgress({ done: n, total, waiting }));
          toast.success(`${created} teachers imported`);
          setDone(created);
        });
        setProgress(null);
        return ok;
      }}
    />
  );
}

// ------------------------------------------------------------------ classes

/** The year group, programme and class teacher are chosen from lists of what the school has. */
export function classTemplate({ levels, programmes, teachers }: SessionSetup) {
  const level = levels[0] ?? "";
  void downloadTemplate(
    "classes-import-template",
    "classes",
    CLASS_COLUMNS,
    ["A", "B"].map((letter, i) => [`${level} ${letter}`.trim(), level, (programmes[i] ?? programmes[0])?.name ?? "", "45", ""]),
    teachers.length ? [{ sheet: "Teachers", rows: [["Staff ID", "Name"], ...teachers.map((t) => [t.staffNumber, t.name])] }] : [],
    { year_group: levels, programme: programmes.map((p) => p.name), class_teacher: teachers.map((t) => t.staffNumber) },
  );
}

/** Classes for one session of a school (spec section 23.3). */
export function ClassImport({ schoolId, sessionId, viewHref }: { schoolId: ID; sessionId: ID; viewHref?: string }) {
  const [done, setDone] = useState<number | null>(null);
  const [, run] = useRun();
  const source = useClassImport(schoolId, sessionId);

  if (done !== null) return <Done count={done} label="classes created" note="Give each class its subjects and teachers from the class's own page. Students can be imported into them now." viewHref={viewHref} viewLabel="View classes" onAgain={() => setDone(null)} />;
  return (
    <ImportWizard<ClassImportRow>
      kind="classes"
      columns={[...CLASS_COLUMNS]}
      requiredColumns={["class", "year_group", "programme", "capacity"]}
      aliases={{ class: ["class_name", "name"], year_group: ["level", "year", "form", "grade"], programme: ["program", "programme_name", "programme_code"], capacity: ["size", "class_size"], class_teacher: ["form_teacher", "teacher", "staff_id", "class_teacher_staff_id"] }}
      validate={source.validate}
      check={source.check}
      entityLabel="classes"
      previewColumns={[
        { key: "class", label: "Class" },
        { key: "year_group", label: "Year group" },
        { key: "programme", label: "Programme" },
        { key: "capacity", label: "Capacity" },
        { key: "class_teacher", label: "Class teacher" },
      ]}
      renderStatus={status}
      onConfirm={(rows) =>
        run(async () => {
          const n = await source.run(rows);
          toast.success(`${n} classes imported`);
          setDone(n);
        })
      }
    />
  );
}

// ------------------------------------------------------------------ catalogue programmes & subjects

/*
 * Programmes and subjects are imported into one country's catalogue only (spec section 17.1).
 * That country's schools then choose from it; nothing is added to a school directly. A code or
 * name already in that country's catalogue is a duplicate. A code left out is made from the name.
 */

export function programmeTemplate() {
  void downloadTemplate("programmes-import-template", "programmes", PROGRAMME_COLUMNS, [["HOSP", "Hospitality and Tourism", "Catering, front office and tourism with work placements."], ["", "Creative Arts and Design", "Music, drama, dance and digital design."]]);
}
export function subjectTemplate() {
  void downloadTemplate("subjects-import-template", "subjects", SUBJECT_COLUMNS, [["ROBO", "Robotics", "elective", "STEM; GSCI", "Building and programming simple robots."], ["", "Entrepreneurship", "elective", "BUS", "Starting and running a small business."]]);
}

export function ProgrammeImport({ countryId, viewHref }: { countryId: ID; viewHref?: string }) {
  const [done, setDone] = useState<number | null>(null);
  const [, run] = useRun();
  const source = useProgrammeImport(countryId);

  if (done !== null) return <Done count={done} label="programmes added to the catalogue" note="Every school can now choose them." viewHref={viewHref} viewLabel="View catalogue" onAgain={() => setDone(null)} />;
  return (
    <ImportWizard<ProgrammeRow>
      kind="programmes"
      columns={[...PROGRAMME_COLUMNS]}
      requiredColumns={["name"]}
      aliases={{ name: ["programme", "programme_name", "program", "title"], code: ["programme_code", "short_code"] }}
      prepare={(r) => capitals(r, ["code"])}
      validate={source.validate}
      check={source.check}
      entityLabel="programmes"
      previewColumns={[
        { key: "code", label: "Code" },
        { key: "name", label: "Name" },
        { key: "description", label: "Description" },
      ]}
      renderStatus={status}
      onConfirm={(rows) =>
        run(async () => {
          const n = await source.run(rows);
          toast.success(`${n} programmes imported`);
          setDone(n);
        })
      }
    />
  );
}

/** Catalogue subjects. Electives list the catalogue programme codes they usually belong to ("GSCI; STEM"). */
export function SubjectImport({ countryId, viewHref }: { countryId: ID; viewHref?: string }) {
  const [done, setDone] = useState<number | null>(null);
  const [, run] = useRun();
  const source = useSubjectImport(countryId);

  if (done !== null) return <Done count={done} label="subjects added to the catalogue" note="Every school can now choose them." viewHref={viewHref} viewLabel="View catalogue" onAgain={() => setDone(null)} />;
  return (
    <ImportWizard<SubjectRow>
      kind="subjects"
      columns={[...SUBJECT_COLUMNS]}
      requiredColumns={["name"]}
      aliases={{ name: ["subject", "subject_name", "title"], code: ["subject_code", "short_code"], category: ["type", "core_elective"], programme_codes: ["programmes", "programme", "programme_code"] }}
      prepare={(r) => capitals(r, ["code", "programme_codes"])}
      validate={source.validate}
      check={source.check}
      entityLabel="subjects"
      previewColumns={[
        { key: "code", label: "Code" },
        { key: "name", label: "Name" },
        { key: "category", label: "Category" },
        { key: "programme_codes", label: "Programmes" },
      ]}
      renderStatus={status}
      onConfirm={(rows) =>
        run(async () => {
          const n = await source.run(rows);
          toast.success(`${n} subjects imported`);
          setDone(n);
        })
      }
    />
  );
}
