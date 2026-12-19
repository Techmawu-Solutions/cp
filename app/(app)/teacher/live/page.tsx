"use client";

import { ApiLiveClasses } from "@/components/live/api-live";
import { ApiRecordingsGrid } from "@/components/live/api-recordings";
import { ApiLiveReports } from "@/components/live/api-reports";
import { usesApi } from "@/lib/api/mode";
import { Suspense, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/common/page-header";
import { UrlTabs } from "@/components/common/url-tabs";
import { FlipChartLibrary } from "@/components/classroom/flip-chart-library";
import { ApiFlipChartLibrary } from "@/components/live/api-flip-charts";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { LiveAttendanceTable, LiveSessionsTable, RecordingsGrid } from "@/components/classroom/live-tables";
import { ScheduleLiveDialog } from "@/components/classroom/schedule-live-dialog";
import { SchoolLiveReports } from "@/components/classroom/live-reports";
import { useTeacherData } from "@/lib/teacher";
import { useCurrentUser } from "@/lib/session";
import type { LiveSession } from "@/lib/types";

export default function TeacherLivePage() {
  return usesApi("school") ? <ApiTeacherLivePage /> : <DemoTeacherLivePage />;
}

/** On the server (cpback Phase 6): the classes, their recordings and the delivery and attendance reports. */
function ApiTeacherLivePage() {
  const me = useCurrentUser();
  const canRecordings = !!me?.can("live_classes.recordings");
  return (
    <>
      <PageHeader title="Live Classes" description="Schedule, start and review your virtual classes." />
      <SessionBanner />
      <Suspense>
        <UrlTabs tabs={[{ value: "sessions", label: "Sessions" }, ...(canRecordings ? [{ value: "recordings", label: "Recordings" }] : []), { value: "reports", label: "Reports" }, { value: "flipcharts", label: "Flip charts" }]}>
          {(tab) => (tab === "recordings" && canRecordings ? <ApiRecordingsGrid /> : tab === "reports" ? <ApiLiveReports /> : tab === "flipcharts" ? <ApiFlipChartLibrary /> : <ApiLiveClasses />)}
        </UrlTabs>
      </Suspense>
    </>
  );
}

function DemoTeacherLivePage() {
  const t = useTeacherData();
  const editable = useSessionEditable();
  const me = useCurrentUser();
  const canSchedule = editable && !!me?.can("live_classes.schedule");
  const canRecordings = !!me?.can("live_classes.recordings");
  const [open, setOpen] = useState(false);
  const [rescheduling, setRescheduling] = useState<LiveSession | null>(null);
  const liveIds = new Set(t.liveSessions.map((l) => l.id));
  return (
    <>
      <PageHeader
        title="Live Classes"
        description="Schedule, start and review your virtual classes."
        actions={
          canSchedule && (
            <Button onClick={() => setOpen(true)}>
              <CalendarPlus /> Schedule live class
            </Button>
          )
        }
      />
      <SessionBanner />
      <Suspense>
        <UrlTabs tabs={[{ value: "sessions", label: "Sessions" }, ...(canRecordings ? [{ value: "recordings", label: "Recordings" }] : []), { value: "attendance", label: "Attendance" }, { value: "reports", label: "Reports" }, { value: "flipcharts", label: "Flip charts" }]}>
          {(tab) => (tab === "sessions" ? <LiveSessionsTable rows={t.liveSessions} joinable reports onReschedule={canSchedule ? setRescheduling : undefined} /> : tab === "recordings" && canRecordings ? <RecordingsGrid rows={t.recordings} /> : tab === "reports" ? t.teacher && <SchoolLiveReports teacherId={t.teacher.id} showTeacher={false} /> : tab === "flipcharts" ? <FlipChartLibrary courses={t.courses} /> : <LiveAttendanceTable rows={t.d.attendance.filter((a) => a.liveSessionId && liveIds.has(a.liveSessionId))} />)}
        </UrlTabs>
      </Suspense>
      <ScheduleLiveDialog open={open} onOpenChange={setOpen} courses={t.courses} />
      {rescheduling && <ScheduleLiveDialog key={rescheduling.id} open onOpenChange={(o) => !o && setRescheduling(null)} courses={t.courses} live={rescheduling} />}
    </>
  );
}
