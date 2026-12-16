"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { TutorChat } from "@/components/student/tutor-chat";
import { useSchoolData } from "@/lib/queries";

export default function StudentTutorPage() {
  return (
    <Suspense>
      <Tutor />
    </Suspense>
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
