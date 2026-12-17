"use client";

import { Target, Users } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { PageLoading } from "@/components/api/load-state";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { ModuleList } from "@/components/course/module-list";
import { ApiError } from "@/lib/api/client";
import { useApiCourseSource } from "@/lib/sources/courses";
import { useCurrentUser, useScope } from "@/lib/session";

/**
 * A course on the server (spec section 29): its sections and content. The
 * other tabs (assessments, grades, live classes, analytics) come as their
 * parts of the platform move to the server.
 */
export function ApiCourseWorkspace({ courseId, base }: { courseId: string; base: "/teacher" | "/school" }) {
  const { session } = useScope();
  const me = useCurrentUser();
  const editableSession = useSessionEditable();
  const { state, course, lessons } = useApiCourseSource(courseId);
  const back = base === "/teacher" ? "/teacher/subjects" : "/school/courses";

  if (state.error instanceof ApiError && state.error.status === 404)
    return <EmptyState title="Course not found in this session" description="Courses belong to one academic session. Switch session on the Academic Sessions page, or go back." action={<LinkButton href={back}>Back</LinkButton>} className="mt-8" />;
  if (state.pending || state.error || !course) return <PageLoading state={state} />;

  // Every action checks the user's role permissions, teachers included (spec section 10).
  const canEdit = editableSession && !!me?.can(["modules.create", "modules.update", "modules.delete", "content.create", "content.update", "content.delete", "content.publish"]);
  const todo = lessons.total - lessons.complete;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: base === "/teacher" ? "My Subjects" : "Courses", href: back }, { label: course.title }]}
        title={
          <span className="flex items-center gap-3">
            <span className="size-3 rounded-full" style={{ background: course.subjectColor }} />
            {course.subjectName} — {course.className}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-3">
            <span className="flex items-center gap-1">
              <Users className="size-3.5" /> {course.students} Students
            </span>
            <span>{course.teacherName}</span>
            <span>{session.label}</span>
          </span>
        }
      />
      <SessionBanner />
      <div className="space-y-3">
        {lessons.total > 0 && (
          <p className="flex flex-wrap items-center gap-1.5 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
            <Target className="size-4 text-primary" />
            {todo === 0
              ? `Every lesson has learning outcomes and indicators (${lessons.total} lessons).`
              : `${todo} of ${lessons.total} lessons still need learning outcomes and indicators — add them with Edit on each lesson.`}
            <span className="text-xs">Students don&apos;t see these.</span>
          </p>
        )}
        <ModuleList course={course} mode={canEdit ? "edit" : "view"} itemHref={(it) => `${base}/courses/${course.id}/items/${it.id}`} />
      </div>
    </>
  );
}
