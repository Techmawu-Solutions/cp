"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { AssessmentBuilder, type BuilderValues } from "@/components/assessment/assessment-builder";
import { useSessionEditable } from "@/components/academic/session-banner";
import { useSchoolData } from "@/lib/queries";
import { useMyTeacher, useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import { publishAssessment } from "@/lib/actions";
import { uid } from "@/lib/helpers";
import { PageLoading } from "@/components/api/load-state";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { questionBody, toAssessment, useApiAssessment, useApiAssessments, useRefreshAssessments } from "@/lib/api/assessments";
import { toCourse, useApiCourses } from "@/lib/api/courses";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, scope } from "@/lib/api/workspace";
import { placeNewAssessment } from "@/lib/sources/course-content";
import { loadState } from "@/lib/sources/load";
import type { Assessment } from "@/lib/types";

export default function NewAssessmentPage() {
  return <Suspense>{usesApi("school") ? <ServerBuilder /> : <Builder />}</Suspense>;
}

/**
 * Made from a course's Add content (spec section 26): the new assessment goes
 * into the section it was asked for, when it stays in that course, and the
 * teacher goes back to where they started. Returns where to go, or null.
 */
async function placeFromAddContent(params: { get(name: string): string | null }, courseId: string, at: { schoolId: string | null; sessionId: string | null }, a: Pick<Assessment, "id" | "title" | "type" | "courseId">): Promise<string | null> {
  const section = params.get("section");
  if (!section || params.get("course") !== courseId) return null;
  try {
    await placeNewAssessment(at, section, a);
  } catch (e) {
    toast.error(e instanceof ApiError ? `Saved, but it couldn't be added to the course: ${e.message}` : "Saved, but it couldn't be added to the course. Add it from Add content.");
    return null;
  }
  const from = params.get("from");
  return from && from.startsWith("/teacher/") ? from : `/teacher/courses/${courseId}`;
}

/** The values a new assessment starts with, by type (and the course asked for, when it's one of the teacher's). */
function startingValues(type: Assessment["type"], courseId: string, defaultDue: string, title: string): BuilderValues {
  return {
    courseId,
    title,
    description: "",
    type,
    totalMarks: type === "quiz" ? 10 : type === "test" ? 50 : 20,
    durationMinutes: type === "quiz" ? 15 : type === "test" || type === "examination" ? 60 : undefined,
    dueDate: defaultDue,
    questions: [],
    shuffleQuestions: type !== "assignment" && type !== "project",
    shuffleOptions: type !== "assignment" && type !== "project",
  };
}

const valuesOf = (a: Assessment): BuilderValues => ({
  courseId: a.courseId,
  title: a.title,
  description: a.description,
  type: a.type,
  totalMarks: a.totalMarks,
  durationMinutes: a.durationMinutes,
  dueDate: a.dueDate,
  questions: a.questions,
  shuffleQuestions: a.shuffleQuestions,
  shuffleOptions: a.shuffleOptions,
});

const LABELS = {
  assignment: "Assignment",
  quiz: "Quiz",
  test: "Test",
  project: "Project",
  examination: "Examination",
} as const;

/** What the server is sent for an assessment. */
const bodyOf = (v: BuilderValues, publish: boolean) => ({
  title: v.title,
  description: v.description.trim() || null,
  type: v.type,
  total_marks: v.questions.length ? null : v.totalMarks,
  duration_minutes: v.durationMinutes ?? null,
  due_at: v.dueDate,
  shuffle_questions: !!v.shuffleQuestions,
  shuffle_options: !!v.shuffleOptions,
  publish,
  questions: v.questions.map(questionBody),
});

/** The classes a new assessment is for: every course ticked, or the one chosen (spec section 36). */
const coursesFor = (v: BuilderValues) => (v.courseIds?.length ? v.courseIds : [v.courseId]);

/** Default due date: a week from when the builder opened, end of day. */
function useDefaultDue() {
  const [due] = useState(() => {
    const d = new Date(Date.now() + 7 * 86_400_000);
    d.setHours(23, 59, 0, 0);
    return d.toISOString();
  });
  return due;
}

/**
 * The builder on the server: the courses are the ones the server lists (a
 * teacher's own), and saving sends the whole form; pictures go as data URLs
 * and kept ones by their file id.
 */
function ServerBuilder() {
  const params = useSearchParams();
  const router = useRouter();
  const { schoolId, sessionId } = useScope();
  const editable = useSessionEditable();
  const defaultDue = useDefaultDue();
  const refresh = useRefreshAssessments();
  const client = useQueryClient();
  const [saving, setSaving] = useState(false);
  const editId = params.get("edit");
  const courses = useApiCourses(schoolId, sessionId);
  const editing = useApiAssessment(schoolId, sessionId, editId);
  // The titles there already, so a new one gets the next number. Without them it just starts empty.
  const list = useApiAssessments(schoolId, sessionId);
  const type = (params.get("type") as Assessment["type"]) ?? "assignment";
  const courseParam = params.get("course");
  const state = loadState(true, courses, ...(editId ? [editing] : []));

  if (!editable) return <EmptyState title="This session is closed" description="Switch to the active session to create assessments." className="mt-8" />;
  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!editId && list.isPending) return <PageLoading state={{ ...state, pending: true }} />;
  const myCourses = (courses.data ?? []).map((c) => toCourse({ schoolId: schoolId!, sessionId: sessionId! }, c));
  if (myCourses.length === 0) return <EmptyState title="You have no courses this session" className="mt-8" />;
  const was = editing.data ? toAssessment(schoolId!, editing.data) : undefined;
  const initial = was ? valuesOf(was) : startingValues(type, courseParam && myCourses.some((c) => c.id === courseParam) ? courseParam : myCourses.length === 1 ? myCourses[0]!.id : "", defaultDue, params.get("title") ?? "");

  return (
    <>
      <PageHeader title={was ? `Edit ${was.title}` : `Create ${LABELS[initial.type]}`} breadcrumbs={[{ label: "Assessments", href: "/teacher/assessments" }, { label: was ? "Edit" : "Create" }]} />
      <AssessmentBuilder key={was?.id ?? type} courses={myCourses} initial={initial} lockedCourse={!!was} existing={was || !list.data ? undefined : list.data.map((a) => toAssessment(schoolId!, a))} saving={saving} onCancel={() => router.back()} onSave={(v, publish) => void save(v, publish)} />
    </>
  );

  async function save(v: BuilderValues, publish: boolean) {
    if (saving) return;
    setSaving(true);
    const body = bodyOf(v, publish);
    const headers = scope(schoolId!, sessionId);
    const targets = coursesFor(v);
    if (!was && targets.length > 1) return void saveForClasses(targets, body, headers, publish);
    try {
      const saved = was
        ? (
            await unwrap(
              api.PUT("/v1/assessments/{assessment}", {
                params: { path: { assessment: was.id } },
                headers,
                body,
              }),
            )
          ).data
        : (
            await unwrap(
              api.POST("/v1/courses/{course}/assessments", {
                params: { path: { course: v.courseId } },
                headers,
                body,
              }),
            )
          ).data;
      const placedIn = !was && (await placeFromAddContent(params, v.courseId, { schoolId, sessionId }, { id: saved.id, title: v.title, type: v.type, courseId: v.courseId }));
      await refresh(schoolId);
      if (placedIn) await refreshSchool(client, schoolId!);
      toast.success(placedIn ? (publish ? "Published and added to the course" : "Saved as draft and added to the course — students see it once it's published") : publish ? "Published" : "Saved as draft");
      router.push(placedIn || `/teacher/assessments/${saved.id}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "The assessment couldn't be saved. Try again.");
      setSaving(false);
    }
  }

  /** One copy for each class, saved one after another; any that fail are named, and the rest stay saved. */
  async function saveForClasses(targets: string[], body: ReturnType<typeof bodyOf>, headers: ReturnType<typeof scope>, publish: boolean) {
    const failed: string[] = [];
    let placedIn: string | null = null;
    for (const courseId of targets) {
      try {
        const saved = (await unwrap(api.POST("/v1/courses/{course}/assessments", { params: { path: { course: courseId } }, headers, body }))).data;
        placedIn ??= await placeFromAddContent(params, courseId, { schoolId, sessionId }, { id: saved.id, title: body.title, type: body.type, courseId });
      } catch (e) {
        failed.push(`${courses.data?.find((c) => c.id === courseId)?.title ?? courseId}: ${e instanceof ApiError ? e.message : "couldn't be saved"}`);
      }
    }
    await refresh(schoolId);
    if (placedIn) await refreshSchool(client, schoolId!);
    const done = targets.length - failed.length;
    if (done === 0) {
      toast.error(failed.join(" · "));
      setSaving(false);
      return;
    }
    if (failed.length) toast.error(`Saved for ${done} of ${targets.length} classes. Not saved: ${failed.join(" · ")}`);
    else toast.success(publish ? `Published for ${done} classes` : `Saved as draft for ${done} classes`);
    router.push(placedIn || "/teacher/assessments");
  }
}

/** Assignment / Quiz / Assessment builders (spec section 64 screens 29–31). */
function Builder() {
  const params = useSearchParams();
  const router = useRouter();
  const d = useSchoolData();
  const teacher = useMyTeacher();
  const editable = useSessionEditable();
  const myCourses = d.courses.filter((c) => c.teacherId === teacher?.id);
  const editing = params.get("edit") ? d.byId.assessment.get(params.get("edit")!) : undefined;
  const type = (params.get("type") as Assessment["type"]) ?? "assignment";
  const courseParam = params.get("course");
  const defaultDue = useDefaultDue();

  if (!teacher) return <EmptyState title="Only teachers can create assessments" className="mt-8" />;
  if (!editable) return <EmptyState title="This session is closed" description="Switch to the active session to create assessments." className="mt-8" />;
  if (myCourses.length === 0) return <EmptyState title="You have no courses this session" className="mt-8" />;

  const initial: BuilderValues = editing ? valuesOf(editing) : startingValues(type, courseParam && myCourses.some((c) => c.id === courseParam) ? courseParam : myCourses.length === 1 ? myCourses[0]!.id : "", defaultDue, params.get("title") ?? "");
  const label = LABELS[initial.type];

  return (
    <>
      <PageHeader title={editing ? `Edit ${editing.title}` : `Create ${label}`} breadcrumbs={[{ label: "Assessments", href: "/teacher/assessments" }, { label: editing ? "Edit" : "Create" }]} />
      <AssessmentBuilder
        key={editing?.id ?? type}
        courses={myCourses}
        initial={initial}
        lockedCourse={!!editing}
        existing={editing ? undefined : d.assessments}
        onCancel={() => router.back()}
        onSave={(values, publish) => {
          const st = useStore.getState();
          const v: BuilderValues = { ...values };
          delete v.courseIds;
          const status: Assessment["status"] = publish ? "published" : "draft";
          const targets = coursesFor(values);
          if (!editing && targets.length > 1) {
            // One copy for each class, with its own questions so marking one never touches another.
            for (const courseId of targets) {
              const course = d.byId.course.get(courseId)!;
              const copy: Assessment = { id: uid("asm"), schoolId: course.schoolId, sessionId: course.sessionId, subjectId: course.subjectId, classId: course.classId, teacherId: course.teacherId, status, createdAt: new Date().toISOString(), ...v, courseId, questions: v.questions.map((q) => ({ ...q, id: uid("q") })) };
              st.insert("assessments", copy);
              st.audit({ schoolId: course.schoolId, action: "Assessment created", target: `${v.title} (${course.title})`, category: "assessment" });
              if (publish) publishAssessment(copy);
            }
            toast.success(publish ? `Published for ${targets.length} classes — students notified` : `Saved as draft for ${targets.length} classes`);
            router.push("/teacher/assessments");
            return;
          }
          const course = d.byId.course.get(v.courseId)!;
          let saved: Assessment;
          if (editing) {
            saved = { ...editing, ...v, status };
            st.update("assessments", editing.id, { ...v, status });
          } else {
            saved = {
              id: uid("asm"),
              schoolId: course.schoolId,
              sessionId: course.sessionId,
              subjectId: course.subjectId,
              classId: course.classId,
              teacherId: course.teacherId,
              status,
              createdAt: new Date().toISOString(),
              ...v,
            };
            st.insert("assessments", saved);
            st.audit({
              schoolId: course.schoolId,
              action: "Assessment created",
              target: `${v.title} (${course.title})`,
              category: "assessment",
            });
          }
          if (publish) publishAssessment(saved);
          void placeFromAddContent(params, v.courseId, { schoolId: course.schoolId, sessionId: course.sessionId }, saved).then((placedIn) => {
            toast.success(placedIn ? (publish ? "Published and added to the course — students notified" : "Saved as draft and added to the course — students see it once it's published") : publish ? "Published — students notified" : "Saved as draft");
            router.push(placedIn || `/teacher/assessments/${saved.id}`);
          });
        }}
      />
    </>
  );
}
