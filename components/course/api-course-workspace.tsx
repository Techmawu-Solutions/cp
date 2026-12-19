"use client";

import { Suspense } from "react";
import { useRouter } from "next/navigation";
import { CircleHelp, Library, NotebookPen, Plus, Target, Users } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { PageLoading } from "@/components/api/load-state";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { ModuleList } from "@/components/course/module-list";
import { UrlTabs } from "@/components/common/url-tabs";
import { AssessmentsTable } from "@/components/assessment/assessments-table";
import { ApiGradebook } from "@/components/assessment/api-gradebook";
import { CourseAnnouncements } from "@/components/announcements/announcements";
import { ApiLiveClasses } from "@/components/live/api-live";
import { CourseRecordings } from "@/components/live/api-recordings";
import { ApiError } from "@/lib/api/client";
import { useApiLearnCourse } from "@/lib/api/learn";
import { useApiCourseSource } from "@/lib/sources/courses";
import { useAssessmentList } from "@/lib/sources/assessments";
import { useCurrentUser, useScope } from "@/lib/session";

/**
 * A course on the server (spec section 29): its sections and content, its
 * assessments and gradebook, and its announcements. The other tabs (live classes, analytics) come as
 * their parts of the platform move to the server.
 */
export function ApiCourseWorkspace({ courseId, base }: { courseId: string; base: "/teacher" | "/school" }) {
  const { session } = useScope();
  const me = useCurrentUser();
  const editableSession = useSessionEditable();
  const { state, course, lessons } = useApiCourseSource(courseId);
  const assessments = useAssessmentList({ courseId });
  const back = base === "/teacher" ? "/teacher/subjects" : "/school/courses";

  if (state.error instanceof ApiError && state.error.status === 404)
    return <EmptyState title="Course not found in this session" description="Courses belong to one academic session. Switch session on the Academic Sessions page, or go back." action={<LinkButton href={back}>Back</LinkButton>} className="mt-8" />;
  if (state.pending || state.error || !course) return <PageLoading state={state} />;

  // Every action checks the user's role permissions, teachers included (spec section 10).
  const canEdit = editableSession && !!me?.can(["modules.create", "modules.update", "modules.delete", "content.create", "content.update", "content.delete", "content.publish"]);
  const canCreateAssessment = editableSession && !!me?.can("assessments.create");
  const canGrade = editableSession && !!me?.can("assessments.grade");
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
      <Suspense>
        <UrlTabs
          tabs={[
            { value: "content", label: "Content" },
            { value: "assessments", label: assessments.state.pending ? "Assessments" : `Assessments (${assessments.rows.length})` },
            ...(me?.can("assessments.view") ? [{ value: "grades", label: "Grades" }] : []),
            { value: "announcements", label: "Announcements" },
            ...(me?.can("live_classes.view") ? [{ value: "live", label: "Live classes" }] : []),
          ]}
        >
          {(tab) =>
            tab === "live" && me?.can("live_classes.view") ? (
              <>
                <ApiLiveClasses courseId={course.id} />
                <CourseRecordings courseId={course.id} />
              </>
            ) : tab === "announcements" ? (
              <CourseAnnouncements courseId={course.id} courseTitle={course.title} />
            ) : tab === "grades" && me?.can("assessments.view") ? (
              <ApiGradebook courseId={course.id} title={course.title} editable={canGrade} />
            ) : tab === "assessments" ? (
              <CourseAssessments courseId={course.id} base={base} canCreate={canCreateAssessment} source={assessments} />
            ) : (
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
                <ClassLibraryNote courseId={course.id} subjectName={course.subjectName} level={course.classLevel} />
              </div>
            )
          }
        </UrlTabs>
      </Suspense>
    </>
  );
}

/** The course's assignments, quizzes and assessments, and the links to make new ones. */
function CourseAssessments({ courseId, base, canCreate, source }: { courseId: string; base: "/teacher" | "/school"; canCreate: boolean; source: ReturnType<typeof useAssessmentList> }) {
  const router = useRouter();
  if (source.state.pending || source.state.error) return <PageLoading state={source.state} />;
  return (
    <div className="space-y-3">
      {canCreate && (
        <div className="flex flex-wrap justify-end gap-2">
          <LinkButton variant="outline" href={`/teacher/assessments/new?course=${courseId}&type=assignment`}>
            <NotebookPen /> New assignment
          </LinkButton>
          <LinkButton variant="outline" href={`/teacher/assessments/new?course=${courseId}&type=quiz`}>
            <CircleHelp /> New quiz
          </LinkButton>
          <LinkButton href={`/teacher/assessments/new?course=${courseId}&type=test`}>
            <Plus /> New assessment
          </LinkButton>
        </div>
      )}
      <AssessmentsTable rows={source.rows} info={source.info} onRowClick={(a) => router.push(`${base}/assessments/${a.id}`)} />
    </div>
  );
}

/**
 * The class library for this course's subject and level (spec section 25.3),
 * as the student preview shows it: students see it after the teacher's sections.
 */
function ClassLibraryNote({ courseId, subjectName, level }: { courseId: string; subjectName: string; level: string }) {
  const { schoolId, sessionId } = useScope();
  const topics = useApiLearnCourse(schoolId, sessionId, courseId).data?.library ?? [];
  if (!topics.length) return null;
  const count = topics.reduce((n, t) => n + t.items.length, 0);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-primary/30 bg-primary/5 p-4">
      <Library className="size-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">Class library from Katon360 Classroom</p>
        <p className="text-sm text-muted-foreground">
          {topics.length} topic{topics.length === 1 ? "" : "s"} · {count} material{count === 1 ? "" : "s"} for {subjectName}, {level}: {topics.map((t) => t.title).join(", ")}. Students see them after your sections, and they count towards progress.
        </p>
      </div>
      <LinkButton href={`/learn/${courseId}`} variant="outline" size="sm">
        Preview as a student
      </LinkButton>
    </div>
  );
}
