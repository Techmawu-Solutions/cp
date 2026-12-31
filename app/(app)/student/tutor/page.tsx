"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { ApiTutorChat } from "@/components/student/api-tutor-chat";
import { TutorChat } from "@/components/student/tutor-chat";
import { usesApi } from "@/lib/api/mode";

export default function StudentTutorPage() {
  return (
    <Suspense>
      {usesApi("school") ? <ApiTutor /> : <Tutor />}
    </Suspense>
  );
}

function ApiTutor() {
  const query = useSearchParams();
  return (
    <>
      <PageHeader title="Katon AI Tutor" description={"Help with the subjects you're registered for."} />
      <SessionBanner />
      <ApiTutorChat initialCourseId={query.get("course") ?? undefined} ask={query.has("ask")} />
    </>
  );
}

function Tutor() {
  const query = useSearchParams();
  return (
    <>
      <PageHeader title="Katon AI Tutor" description={"Help with the subjects you're registered for."} />
      <SessionBanner />
      <TutorChat initialCourseId={query.get("course") ?? undefined} ask={query.has("ask")} />
    </>
  );
}
