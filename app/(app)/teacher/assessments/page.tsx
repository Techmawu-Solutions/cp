"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { LinkButton } from "@/components/common/link-button";
import { AssessmentsTable } from "@/components/assessment/assessments-table";
import { SessionBanner } from "@/components/academic/session-banner";
import { PageLoading } from "@/components/api/load-state";
import { useAssessmentList } from "@/lib/sources/assessments";
import { useCurrentUser, useScope } from "@/lib/session";

export default function TeacherAssessmentsPage() {
  return (
    <Suspense>
      <List />
    </Suspense>
  );
}

function List() {
  const type = useSearchParams().get("type");
  const { session } = useScope();
  const list = useAssessmentList({ mine: true, type });
  const user = useCurrentUser();
  const router = useRouter();
  const title = type === "assignment" ? "Assignments" : type === "quiz" ? "Quizzes" : "Assessments";
  return (
    <>
      <PageHeader
        title={title}
        description={`Your ${title.toLowerCase()} for ${session.label}.`}
        actions={
          user?.can("assessments.create") && (
            <LinkButton href={`/teacher/assessments/new${type ? `?type=${type}` : ""}`}>
              <Plus /> New {type ?? "assessment"}
            </LinkButton>
          )
        }
      />
      <SessionBanner />
      {list.state.pending || list.state.error ? <PageLoading state={list.state} /> : <AssessmentsTable key={type ?? "all"} rows={list.rows} info={list.info} onRowClick={(a) => router.push(`/teacher/assessments/${a.id}`)} />}
    </>
  );
}
