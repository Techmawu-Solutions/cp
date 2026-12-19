"use client";

import { Suspense } from "react";
import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { ReportCardWorkspace, ReportCardsOffline } from "@/components/report-cards/report-card-workspace";
import { usesApi } from "@/lib/api/mode";
import { useScope } from "@/lib/session";

/** A teacher's part in report cards (spec section 38.3): their class's entries and their subjects' comments. */
export default function TeacherReportCardsPage() {
  const { session } = useScope();
  return (
    <>
      <PageHeader title="Report Cards" description={`Your part in the terminal reports for ${session.label}: comments for your subjects, and the entries for the class you are the class teacher of.`} />
      <SessionBanner />
      {usesApi("school") ? (
        <Suspense>
          <ReportCardWorkspace base="/teacher/report-cards" />
        </Suspense>
      ) : (
        <ReportCardsOffline />
      )}
    </>
  );
}
