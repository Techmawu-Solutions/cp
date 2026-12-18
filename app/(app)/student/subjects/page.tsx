"use client";

import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { StudentCourseGrid } from "@/components/course/student-course-grid";
import { useScope } from "@/lib/session";
import { useLearningSource } from "@/lib/sources/learning";

export default function StudentSubjectsPage() {
  const { session } = useScope();
  const source = useLearningSource();
  return (
    <>
      <PageHeader title="My Subjects" description={`Subjects you're registered for in ${session.label}.`} />
      <SessionBanner />
      <StudentCourseGrid source={source} />
    </>
  );
}
