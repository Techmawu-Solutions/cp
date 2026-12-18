"use client";

import { useState } from "react";
import { PageHeader } from "@/components/common/page-header";
import { AppSelect } from "@/components/common/app-select";
import { EmptyState } from "@/components/common/empty-state";
import { PageLoading } from "@/components/api/load-state";
import { Gradebook } from "@/components/assessment/gradebook";
import { ApiGradebook } from "@/components/assessment/api-gradebook";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { usesApi } from "@/lib/api/mode";
import { useCoursesSource } from "@/lib/sources/courses";
import { useCurrentUser } from "@/lib/session";
import { useTeacherData } from "@/lib/teacher";

/** Gradebook (spec section 38). */
export default function TeacherGradesPage() {
  return (
    <>
      <PageHeader title="Gradebook" description="Scores for every assessment. Export to Excel or CSV, or print." />
      <SessionBanner />
      {usesApi("school") ? <ServerGrades /> : <DemoGrades />}
    </>
  );
}

function DemoGrades() {
  const t = useTeacherData();
  const editable = useSessionEditable();
  const [courseId, setCourseId] = useState("");
  const course = t.courses.find((c) => c.id === courseId) ?? t.courses[0];
  if (!course) return <EmptyState title="No courses assigned" />;
  return (
    <>
      <AppSelect className="mb-4 sm:w-80" value={course.id} onChange={setCourseId} options={t.courses.map((c) => ({ value: c.id, label: c.title }))} />
      <Gradebook key={course.id} course={course} data={t.d} editable={editable} />
    </>
  );
}

function ServerGrades() {
  const { state, rows } = useCoursesSource(true);
  const me = useCurrentUser();
  const editable = useSessionEditable();
  const [courseId, setCourseId] = useState("");
  if (state.pending || state.error) return <PageLoading state={state} />;
  const course = rows.find((c) => c.id === courseId) ?? rows[0];
  if (!course) return <EmptyState title="No courses assigned" />;
  return (
    <>
      <AppSelect className="mb-4 sm:w-80" value={course.id} onChange={setCourseId} options={rows.map((c) => ({ value: c.id, label: c.title }))} />
      <ApiGradebook key={course.id} courseId={course.id} title={course.title} editable={editable && !!me?.can("assessments.grade")} />
    </>
  );
}
