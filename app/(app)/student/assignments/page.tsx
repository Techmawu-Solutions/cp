"use client";

import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { PageLoading } from "@/components/api/load-state";
import { StudentWorkList } from "@/components/assessment/student-work-list";
import { useStudentWork } from "@/lib/sources/student-work";

export default function StudentAssignmentsPage() {
  const work = useStudentWork();
  const rows = work.rows.filter((r) => r.a.type !== "quiz");
  const todo = rows.filter((r) => r.state === "todo" || r.state === "overdue").length;
  return (
    <>
      <PageHeader title="Assignments" description={`${todo} to do · assignments, tests, projects and exams across your subjects.`} />
      <SessionBanner />
      {work.state.pending || work.state.error ? <PageLoading state={work.state} /> : <StudentWorkList rows={rows} />}
    </>
  );
}
