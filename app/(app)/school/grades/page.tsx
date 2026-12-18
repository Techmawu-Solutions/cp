"use client";

import { useState } from "react";
import { PageHeader } from "@/components/common/page-header";
import { AppSelect } from "@/components/common/app-select";
import { EmptyState } from "@/components/common/empty-state";
import { PageLoading } from "@/components/api/load-state";
import { Gradebook } from "@/components/assessment/gradebook";
import { ApiGradebook } from "@/components/assessment/api-gradebook";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { RequirePermission } from "@/components/layout/app-shell";
import { usesApi } from "@/lib/api/mode";
import { useSchoolData } from "@/lib/queries";
import { useCoursesSource } from "@/lib/sources/courses";
import { useCurrentUser, useScope } from "@/lib/session";

export default function SchoolGradesPage() {
  const { session } = useScope();
  return (
    <RequirePermission perm={["assessments.grade", "assessments.export"]}>
      <PageHeader title="Grades" description={`Gradebooks for every class and subject in ${session.label}. Grades keep their academic-session context.`} />
      <SessionBanner />
      {usesApi("school") ? <ServerGrades /> : <DemoGrades />}
    </RequirePermission>
  );
}

function DemoGrades() {
  const d = useSchoolData();
  const me = useCurrentUser();
  const editable = useSessionEditable();
  const [classId, setClassId] = useState("");
  const [courseId, setCourseId] = useState("");
  const cls = d.byId.class.get(classId) ?? d.classes[0];
  const courses = d.courses.filter((c) => c.classId === cls?.id).sort((a, b) => a.title.localeCompare(b.title));
  const course = courses.find((c) => c.id === courseId) ?? courses[0];
  return (
    <>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <AppSelect className="sm:w-48" value={cls?.id} onChange={(v) => (setClassId(v), setCourseId(""))} options={d.classes.map((c) => ({ value: c.id, label: c.name }))} placeholder="Class" />
        <AppSelect className="sm:w-72" value={course?.id} onChange={setCourseId} options={courses.map((c) => ({ value: c.id, label: d.byId.subject.get(c.subjectId)?.name ?? c.title }))} placeholder="Subject" />
      </div>
      {course ? <Gradebook key={course.id} course={course} data={d} editable={editable && !!me?.can("assessments.grade")} /> : <EmptyState title="No courses for this class" />}
    </>
  );
}

function ServerGrades() {
  const { state, rows } = useCoursesSource(false);
  const me = useCurrentUser();
  const editable = useSessionEditable();
  const [classId, setClassId] = useState("");
  const [courseId, setCourseId] = useState("");
  if (state.pending || state.error) return <PageLoading state={state} />;
  const classes = [...new Map(rows.map((c) => [c.classId, c.className])).entries()].sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }));
  const clsId = classes.some(([id]) => id === classId) ? classId : classes[0]?.[0];
  const courses = rows.filter((c) => c.classId === clsId).sort((a, b) => a.subjectName.localeCompare(b.subjectName));
  const course = courses.find((c) => c.id === courseId) ?? courses[0];
  return (
    <>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <AppSelect className="sm:w-48" value={clsId} onChange={(v) => (setClassId(v), setCourseId(""))} options={classes.map(([value, label]) => ({ value, label }))} placeholder="Class" />
        <AppSelect className="sm:w-72" value={course?.id} onChange={setCourseId} options={courses.map((c) => ({ value: c.id, label: c.subjectName }))} placeholder="Subject" />
      </div>
      {course ? <ApiGradebook key={course.id} courseId={course.id} title={course.title} editable={editable && !!me?.can("assessments.grade")} /> : <EmptyState title="No courses for this class" />}
    </>
  );
}
