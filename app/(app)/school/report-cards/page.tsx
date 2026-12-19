"use client";

import { Suspense } from "react";
import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { RequirePermission } from "@/components/layout/app-shell";
import { ReportCardWorkspace, ReportCardsOffline } from "@/components/report-cards/report-card-workspace";
import { usesApi } from "@/lib/api/mode";
import { useScope } from "@/lib/session";

/** Preparing and publishing the session's report cards, class by class (spec section 38.3). */
export default function SchoolReportCardsPage() {
  const { session } = useScope();
  return (
    <RequirePermission perm="report_cards.manage">
      <PageHeader title="Report Cards" description={`Terminal reports for ${session.label}: check each class, add the head's remarks and publish.`} breadcrumbs={[{ label: "Academic" }, { label: "Report Cards" }]} />
      <SessionBanner />
      {usesApi("school") ? (
        <Suspense>
          <ReportCardWorkspace base="/school/report-cards" />
        </Suspense>
      ) : (
        <ReportCardsOffline />
      )}
    </RequirePermission>
  );
}
