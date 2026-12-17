"use client";

import { useState } from "react";
import { PageHeader } from "@/components/common/page-header";
import { AppSelect } from "@/components/common/app-select";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { PageLoading } from "@/components/api/load-state";
import { ModuleList } from "@/components/course/module-list";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { useCoursesSource } from "@/lib/sources/courses";

/** Content Builder / Module Builder (spec section 64 screens 27–28). */
export default function TeacherContentPage() {
  const { state, rows } = useCoursesSource(true);
  const editable = useSessionEditable();
  const [courseId, setCourseId] = useState("");
  if (state.pending || state.error) return <PageLoading state={state} />;
  const course = rows.find((c) => c.id === courseId) ?? rows[0];
  return (
    <>
      <PageHeader
        title="Content"
        description="Build modules and add lessons, videos, documents and external resources."
        actions={course && <LinkButton variant="outline" href={`/teacher/courses/${course.id}`}>Open course workspace</LinkButton>}
      />
      <SessionBanner />
      {!course ? (
        <EmptyState title="No courses assigned" />
      ) : (
        <>
          <AppSelect className="mb-4 sm:w-80" value={course.id} onChange={setCourseId} options={rows.map((c) => ({ value: c.id, label: c.title }))} />
          <ModuleList key={course.id} course={course} mode={editable ? "edit" : "view"} itemHref={(it) => `/teacher/courses/${course.id}/items/${it.id}`} />
        </>
      )}
    </>
  );
}
