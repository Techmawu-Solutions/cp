"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { ApiTutorChat } from "@/components/student/api-tutor-chat";
import { TutorChat } from "@/components/student/tutor-chat";
import { usesApi } from "@/lib/api/mode";
import { useSchoolData } from "@/lib/queries";
import { useAcademicSession, useTenant } from "@/lib/session";

export default function StudentTutorPage() {
  return (
    <Suspense>
      {usesApi("school") ? <ApiTutor /> : <Tutor />}
    </Suspense>
  );
}

function ApiTutor() {
  const { schoolId } = useTenant();
  const session = useAcademicSession(schoolId);
  const course = useSearchParams().get("course") ?? undefined;
  return (
    <>
      <PageHeader title="Katon AI Tutor" description={`Help with the subjects you're registered for in ${session.label}.`} />
      <SessionBanner />
      <ApiTutorChat initialCourseId={course} />
    </>
  );
}

function Tutor() {
  const d = useSchoolData();
  const course = useSearchParams().get("course") ?? undefined;
  return (
    <>
      <PageHeader title="Katon AI Tutor" description={`Help with the subjects you're registered for in ${d.session.label}.`} />
      <SessionBanner />
      <TutorChat initialCourseId={course} />
    </>
  );
}
