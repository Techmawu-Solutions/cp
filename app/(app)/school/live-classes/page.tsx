"use client";

import { ApiLiveClasses } from "@/components/live/api-live";
import { usesApi } from "@/lib/api/mode";
import { Suspense, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/common/page-header";
import { UrlTabs } from "@/components/common/url-tabs";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { RequirePermission } from "@/components/layout/app-shell";
import { LiveAttendanceTable, LiveSessionsTable, RecordingsGrid } from "@/components/classroom/live-tables";
import { ScheduleLiveDialog } from "@/components/classroom/schedule-live-dialog";
import { SchoolLiveReports } from "@/components/classroom/live-reports";
import { useSchoolData } from "@/lib/queries";
import { useCurrentUser } from "@/lib/session";

export default function SchoolLivePage() {
  return usesApi("school") ? <ApiSchoolLivePage /> : <DemoSchoolLivePage />;
}

/** On the server (cpback Phase 6a): the classes from the server; recordings and reports come later. */
function ApiSchoolLivePage() {
  return (
    <RequirePermission perm="live_classes.view">
      <PageHeader title="Live Classes" description="Every live class at the school: schedule, observe and check attendance." />
      <SessionBanner />
      <ApiLiveClasses />
    </RequirePermission>
  );
}

function DemoSchoolLivePage() {
  const d = useSchoolData();
  const me = useCurrentUser();
  const editable = useSessionEditable();
  const [open, setOpen] = useState(false);
  return (
    <RequirePermission perm="live_classes.view">
      <PageHeader
        title="Live Classes"
        description={`Virtual classes, recordings and live attendance for ${d.session.label}.`}
        actions={
          editable &&
          me?.can("live_classes.schedule") && (
            <Button onClick={() => setOpen(true)}>
              <CalendarPlus /> Schedule
            </Button>
          )
        }
      />
      <SessionBanner />
      <Suspense>
        <UrlTabs tabs={[{ value: "sessions", label: "Live Sessions" }, { value: "recordings", label: "Recording Library" }, { value: "attendance", label: "Attendance" }, { value: "reports", label: "Reports" }]}>
          {(tab) => (tab === "sessions" ? <LiveSessionsTable rows={d.liveSessions} joinable reports /> : tab === "recordings" ? <RecordingsGrid rows={d.recordings} /> : tab === "reports" ? <SchoolLiveReports /> : <LiveAttendanceTable rows={d.attendance.filter((a) => a.kind === "live")} />)}
        </UrlTabs>
      </Suspense>
      <ScheduleLiveDialog open={open} onOpenChange={setOpen} courses={d.courses} />
    </RequirePermission>
  );
}
