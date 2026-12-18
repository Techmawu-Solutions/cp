"use client";

import { useParams } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { PageLoading } from "@/components/api/load-state";
import { ContentViewer } from "@/components/course/content-viewer";
import { ScormResults } from "@/components/course/scorm-results";
import { LessonOutcomes } from "@/components/course/lesson-outcomes";
import { InteractiveVideoResults } from "@/components/interactive-video/interactive-video-results";
import { toCourse, toItem, toSection, useApiCourse, useApiItemFile } from "@/lib/api/courses";
import { usesApi } from "@/lib/api/mode";
import { parseVideoUrl } from "@/lib/interactive-video/engine";
import { isLesson } from "@/lib/outcomes";
import { loadState } from "@/lib/sources/load";
import { useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import { useSchoolData } from "@/lib/queries";

/** A lesson as staff see it, with its outcomes and, for a video, its questions' results. */
export const StaffItemPage: (props: { base: "/teacher" | "/school" }) => React.ReactNode = usesApi("school") ? ApiStaffItemPage : DemoStaffItemPage;

function DemoStaffItemPage({ base }: { base: "/teacher" | "/school" }) {
  const { id, itemId } = useParams<{ id: string; itemId: string }>();
  const d = useSchoolData();
  const modules = useStore((s) => s.modules);
  const contents = useStore((s) => s.contents);
  const course = d.byId.course.get(id);
  const item = contents.find((c) => c.id === itemId && c.courseId === id);
  if (!course || !item) return <EmptyState title="Content not found" />;
  const ordered = modules
    .filter((m) => m.courseId === id)
    .sort((a, b) => a.order - b.order)
    .flatMap((m) => contents.filter((c) => c.moduleId === m.id).sort((a, b) => a.order - b.order));
  const idx = ordered.findIndex((c) => c.id === itemId);
  const href = (i: { id: string }) => `${base}/courses/${id}/items/${i.id}`;
  return (
    <>
      <PageHeader breadcrumbs={[{ label: course.title, href: `${base}/courses/${id}?tab=content` }, { label: modules.find((m) => m.id === item.moduleId)?.title ?? "Module" }, { label: item.title }]} title="" className="mb-2" />
      <ContentViewer item={item} prev={ordered[idx - 1]} next={ordered[idx + 1]} hrefFor={href} />
      {item.type === "scorm" && item.scorm && <ScormResults item={item} />}
      {item.type === "video" && item.url && parseVideoUrl(item.url) && (
        <div className="mx-auto mt-6 max-w-4xl">
          <InteractiveVideoResults item={item} editHref={`${href(item)}/interactive`} />
        </div>
      )}
      {isLesson(item) && <LessonOutcomes item={item} />}
    </>
  );
}

function ApiStaffItemPage({ base }: { base: "/teacher" | "/school" }) {
  const { id, itemId } = useParams<{ id: string; itemId: string }>();
  const { schoolId, sessionId } = useScope();
  const q = useApiCourse(schoolId, sessionId, id);
  const sections = q.data?.sections ?? [];
  const ordered = sections.flatMap((s) => (s.items ?? []).map((it, i) => toItem(it, i)));
  const item = ordered.find((c) => c.id === itemId);
  const file = useApiItemFile(schoolId, sessionId, itemId, item?.type === "document");
  const state = loadState(!!sessionId, q);
  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!q.data || !item) return <EmptyState title="Content not found" />;
  const course = toCourse({ schoolId: schoolId!, sessionId: sessionId! }, q.data);
  const section = sections.findIndex((s) => s.id === item.moduleId);
  const idx = ordered.findIndex((c) => c.id === itemId);
  const href = (i: { id: string }) => `${base}/courses/${id}/items/${i.id}`;
  return (
    <>
      <PageHeader breadcrumbs={[{ label: course.title, href: `${base}/courses/${id}` }, { label: section >= 0 ? toSection(id, sections[section]!, section).title : "Module" }, { label: item.title }]} title="" className="mb-2" />
      <ContentViewer
        item={item}
        prev={ordered[idx - 1]}
        next={ordered[idx + 1]}
        hrefFor={href}
        serverFile={item.type === "document" ? { url: file.data?.url, canDownload: file.data?.can_download ?? false, problem: file.error?.message } : undefined}
      />
      {item.type === "video" && item.url && parseVideoUrl(item.url) && (
        <div className="mx-auto mt-6 max-w-4xl">
          <InteractiveVideoResults item={item} editHref={`${href(item)}/interactive`} />
        </div>
      )}
      {isLesson(item) && <LessonOutcomes item={item} />}
    </>
  );
}
