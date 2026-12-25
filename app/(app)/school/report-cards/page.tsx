"use client";

import { Suspense } from "react";
import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { RequirePermission } from "@/components/layout/app-shell";
import { ReportCardWorkspace, ReportCardsOffline } from "@/components/report-cards/report-card-workspace";
import { useTenant } from "@/lib/session";
import { usesApi } from "@/lib/api/mode";

/** Preparing and publishing the session's report cards, class by class (spec section 38.3). */
export default function SchoolReportCardsPage() {
  const vacation = useTenant().school?.kind === "vacation";
  return (
    <RequirePermission perm="report_cards.manage">
      <PageHeader title="Report Cards" description={vacation ? "The batch's reports: check each class, add the coordinator's remarks and publish before closing the batch." : "Terminal reports: check each class, add the head's remarks and publish."} breadcrumbs={[{ label: "Academic" }, { label: "Report Cards" }]} />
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
