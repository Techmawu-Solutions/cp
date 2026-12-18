"use client";

import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { AssessmentsTable } from "@/components/assessment/assessments-table";
import { SessionBanner } from "@/components/academic/session-banner";
import { RequirePermission } from "@/components/layout/app-shell";
import { PageLoading } from "@/components/api/load-state";
import { useAssessmentList } from "@/lib/sources/assessments";
import { useScope } from "@/lib/session";

export default function SchoolAssessmentsPage() {
  const { session } = useScope();
  const list = useAssessmentList({});
  const router = useRouter();
  return (
    <RequirePermission perm="assessments.view">
      <PageHeader title="Assessments" description={`All assignments, quizzes, tests and exams in ${session.label}.`} breadcrumbs={[{ label: "Assessments" }]} />
      <SessionBanner />
      {list.state.pending || list.state.error ? <PageLoading state={list.state} /> : <AssessmentsTable rows={list.rows} info={list.info} onRowClick={(a) => router.push(`/school/assessments/${a.id}`)} />}
    </RequirePermission>
  );
}
