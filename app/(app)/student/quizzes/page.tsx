"use client";

import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { PageLoading } from "@/components/api/load-state";
import { StudentWorkList } from "@/components/assessment/student-work-list";
import { useStudentWork } from "@/lib/sources/student-work";

export default function StudentQuizzesPage() {
  const work = useStudentWork();
  return (
    <>
      <PageHeader title="Quizzes" description="Timed quizzes are marked automatically when you submit." />
      <SessionBanner />
      {work.state.pending || work.state.error ? <PageLoading state={work.state} /> : <StudentWorkList rows={work.rows.filter((r) => r.a.type === "quiz")} />}
    </>
  );
}
