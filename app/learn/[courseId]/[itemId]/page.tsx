"use client";

import { useEffect, useMemo } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { ContentViewer } from "@/components/course/content-viewer";
import { useLearnCourse } from "@/components/learn/use-learn-course";
import { useApiItemFile } from "@/lib/api/courses";
import { useApiLearnItem, useApiLibraryFile, useApiLibraryItem } from "@/lib/api/learn";
import { useScope } from "@/lib/session";
import { useRun } from "@/lib/use-run";
import { sectionPrefix, sectionTerm } from "@/lib/helpers";
import { isLibrarySection } from "@/lib/library";

/** One piece of course content in the learning area, with previous / next through the course. */
export default function LearnItemPage() {
  const { courseId, itemId } = useParams<{ courseId: string; itemId: string }>();
  const c = useLearnCourse(courseId);
  const { schoolId, sessionId } = useScope();
  const [, run] = useRun();
  const idx = c?.items.findIndex((i) => i.id === itemId) ?? -1;
  const listed = c?.items[idx];
  const onServer = !!c?.onServer;
  const fromLibrary = !!c?.library.has(itemId);
  // On the server the course list leaves out a lesson's text and a document's address; they're read when the item opens.
  const own = onServer && !fromLibrary;
  const lesson = useApiLearnItem(schoolId, sessionId, itemId, own && listed?.type === "text");
  const ownFile = useApiItemFile(schoolId, sessionId, itemId, own && listed?.type === "document");
  // The class library's materials have addresses of their own, in this course (spec section 25.3).
  const shared = onServer && fromLibrary;
  const libraryLesson = useApiLibraryItem(schoolId, sessionId, courseId, itemId, shared && listed?.type === "text");
  const libraryFile = useApiLibraryFile(schoolId, sessionId, courseId, itemId, shared && listed?.type === "document");
  const file = fromLibrary ? libraryFile : ownFile;
  const body = fromLibrary ? libraryLesson.data?.body : lesson.data?.body;
  const item = useMemo(() => (listed && body != null ? { ...listed, body } : listed), [listed, body]);
  // Previews and closed sessions record nothing (spec section 6.5).
  const recorder = c?.recorder ?? undefined;
  const completed = !!item && !!c?.done.has(item.id);
  const complete = c?.complete;

  // Reading-type content counts as complete once opened; videos when they finish or are marked.
  useEffect(() => {
    if (item && recorder && complete && !completed && (item.type === "link" || item.type === "document")) complete(item.id).catch(() => {});
  }, [item, recorder, complete, completed]);

  if (!c || !complete) return null;
  if (!item) return <EmptyState title="This item isn't available" description="It may have been hidden or moved by your teacher." action={<LinkButton href={`/learn/${courseId}`}>Back to course</LinkButton>} className="mt-8" />;
  const section = c.sections.find((m) => m.id === item.moduleId);
  const prefix = section ? (isLibrarySection(section.id) ? "Class library" : sectionPrefix(sectionTerm(c.course), c.sections.indexOf(section), section.title)) : null;

  return (
    <>
      <p className="mb-3 text-xs text-muted-foreground">
        {prefix && `${prefix} · `}
        {section?.title} · Item {idx + 1} of {c.items.length}
      </p>
      <ContentViewer
        item={item}
        prev={c.items[idx - 1]}
        next={c.items[idx + 1]}
        hrefFor={(i) => `/learn/${courseId}/${i.id}`}
        completed={completed}
        protect={!c.preview}
        learnerId={recorder}
        questions={c.interactive.has(item.id)}
        serverFile={onServer && item.type === "document" ? { url: file.data?.url, canDownload: file.data?.can_download ?? false, problem: file.error?.message } : undefined}
        onComplete={
          recorder
            ? () => {
                if (completed) return;
                void run(async () => {
                  await complete(item.id);
                  toast.success("Marked as complete");
                });
              }
            : undefined
        }
      />
    </>
  );
}
