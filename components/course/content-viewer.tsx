"use client";

import { ScormPlayer } from "@/components/course/scorm-player";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, Download, ExternalLink, FileWarning } from "lucide-react";
import { DocumentViewer } from "@/components/media/document-viewer";
import { useCanDownloadRecording } from "@/lib/recording-access";
import { useCurrentUser, useTenant } from "@/lib/session";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { RichText } from "@/components/common/rich-text";
import { LinkButton } from "@/components/common/link-button";
import { VideoPlayer } from "@/components/media/video-player";
import { ResourceViewer } from "@/components/course/resource-viewer";
import { contentMeta } from "@/components/course/content-meta";
import { OPEN_COPY, assessmentHref, isAssessmentItem, isAssessmentItemType } from "@/lib/assessment-items";
import { InteractiveVideoPlayer } from "@/components/interactive-video/interactive-video-player";
import { useLessonVideo } from "@/components/interactive-video/use-lesson-video";
import { useUploadUrl } from "@/lib/file-registry";
import { fmtBytes, fmtDate } from "@/lib/helpers";
import type { ContentItem, ID } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface ServerFile {
  url?: string;
  canDownload: boolean;
  /** Why it can't open: still being checked, refused, or not allowed. */
  problem?: string;
}

/**
 * LessonViewer (spec section 57) — renders any content type. Students get
 * "Mark as complete" and previous/next navigation through the course.
 */
export function ContentViewer({
  item,
  prev,
  next,
  hrefFor,
  completed,
  onComplete,
  protect,
  learnerId,
  serverFile,
  questions,
}: {
  item: ContentItem;
  prev?: ContentItem;
  next?: ContentItem;
  hrefFor: (i: ContentItem) => string;
  completed?: boolean;
  onComplete?: () => void;
  /** Viewer is a student: apply the school's download restrictions and watermark videos. */
  protect?: boolean;
  /** The student whose answers and progress an interactive video records; staff and previews record nothing. */
  learnerId?: ID;
  /** A document's file on the server: where it opens for now, or why it can't. */
  serverFile?: ServerFile;
  /** The server says this video has questions: it completes through them, never by hand or when it ends. */
  questions?: boolean;
}) {
  const M = contentMeta(item);
  const me = useCurrentUser();
  const { school } = useTenant();
  const stored = useUploadUrl(item.id);
  const fileUrl = serverFile ? serverFile.url : (stored ?? (item.url?.startsWith("blob:") ? undefined : item.url));
  const isMp4 = !!item.url && /\.(mp4|webm|ogg)(\?|$)/i.test(item.url);
  const rules = school?.contentProtection;
  const canDownloadDocs = serverFile ? serverFile.canDownload : !protect || rules?.documentDownloads !== false;
  // Class recordings follow the recording rules for every viewer (teachers need an administrator's permission);
  // other videos are protected for students only.
  const canDownloadRec = useCanDownloadRecording(school?.id);
  const isRecording = item.type === "recording";
  const canDownloadVideo = isRecording ? canDownloadRec : !protect || !!rules?.recordingDownloads;
  const watermark = (protect || !canDownloadVideo) && me ? `${me.user.name} · ${me.user.username ?? me.user.email}` : undefined;
  // A video with published questions plays in the interactive player (spec section 26.3).
  const { video: interactive, pending: videoPending } = useLessonVideo(item, learnerId);
  const answersCount = !!interactive || !!questions;
  // An assignment, quiz or assessment opens on its own page, and completes when the work is handed in (spec section 26).
  const assessment = isAssessmentItem(item);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-start gap-3">
        <span className="mt-1 flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <M.icon className={cn("size-5", M.color)} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">
            {M.label}
            {item.durationMinutes ? ` · ${item.durationMinutes} min` : ""} · Added {fmtDate(item.createdAt)}
          </p>
          <h1 className="text-xl font-semibold sm:text-2xl">{item.title}</h1>
          {item.description && <p className="text-sm text-muted-foreground">{item.description}</p>}
        </div>
      </div>

      {item.type === "text" && item.body && (
        <Card>
          <CardContent className="py-2">
            <RichText text={item.body} />
          </CardContent>
        </Card>
      )}

      {interactive && <InteractiveVideoPlayer key={interactive.set.id} asset={interactive.asset} set={interactive.set} interactions={interactive.interactions} book={interactive.book} protect={!canDownloadVideo} watermark={watermark} />}

      {videoPending && <div className="aspect-video w-full animate-pulse rounded-xl bg-muted" aria-label="Loading the video" />}

      {!interactive &&
        !videoPending &&
        (item.type === "video" || item.type === "recording") &&
        item.url &&
        (isMp4 ? (
          <>
            <VideoPlayer src={item.url} title={item.title} onEnded={questions ? undefined : onComplete} protect={!canDownloadVideo} watermark={watermark} />
            {canDownloadVideo && (
              <a href={item.url} download className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
                <Download /> Download video
              </a>
            )}
          </>
        ) : (
          // The viewer turns the link into the provider's player itself; passing the original keeps it recognised.
          <ResourceViewer url={item.url} title={item.title} />
        ))}

      {item.type === "link" && item.url && <ResourceViewer url={item.url} title={item.title} />}

      {item.type === "scorm" && item.scorm && <ScormPlayer item={item} />}

      {assessment && (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-5">
            <p className="text-sm text-muted-foreground">
              {me?.portal === "student" ? "Open it to see the questions and hand in your work. This item is complete once you've handed it in." : "Students open it from here once it's published. Its questions, submissions and marks are on its own page."}
            </p>
            <LinkButton href={assessmentHref(me?.portal, item.refId!)}>
              <ExternalLink /> {isAssessmentItemType(item.type) && OPEN_COPY[item.type].label}
            </LinkButton>
          </CardContent>
        </Card>
      )}

      {item.type === "document" &&
        (fileUrl ? (
          <DocumentViewer url={fileUrl} fileName={item.fileName ?? item.title} allowDownload={canDownloadDocs} />
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center py-10 text-center">
              <FileWarning className="size-8 text-muted-foreground" />
              <p className="mt-3 font-medium">{item.fileName ?? item.title}</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                {item.fileSize ? `${fmtBytes(item.fileSize)} · ` : ""}
                {serverFile ? (serverFile.problem ?? "Opening the file…") : "The file for this item hasn't been uploaded in this browser. In production it opens here from storage."}
              </p>
            </CardContent>
          </Card>
        ))}

      <div className="flex flex-wrap items-center gap-2 border-t pt-4">
        {prev ? (
          <LinkButton href={hrefFor(prev)} variant="outline" className="max-w-[45%]">
            <ArrowLeft /> <span className="truncate">{prev.title}</span>
          </LinkButton>
        ) : (
          <span />
        )}
        <div className="flex-1" />
        {onComplete &&
          (completed ? (
            <span className="flex items-center gap-1.5 text-sm font-medium text-emerald-600">
              <CheckCircle2 className="size-4" /> Completed
            </span>
          ) : item.type === "scorm" ? (
            // SCORM lessons complete from the package's own reporting (spec section 26.2).
            <span className="text-xs text-muted-foreground">Completes when you finish the package</span>
          ) : assessment ? (
            <span className="text-xs text-muted-foreground">Completes when you hand in the work</span>
          ) : answersCount ? (
            <span className="text-xs text-muted-foreground">Completes when you&apos;ve watched the video and answered its required questions</span>
          ) : (
            <Button variant="secondary" onClick={onComplete}>
              <CheckCircle2 /> Mark as complete
            </Button>
          ))}
        {next && (
          <Link href={hrefFor(next)} onClick={() => onComplete && !completed && item.type !== "video" && item.type !== "scorm" && !assessment && onComplete()} className="inline-flex max-w-[45%] items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/85">
            <span className="truncate">{next.title}</span> <ArrowRight className="size-4 shrink-0" />
          </Link>
        )}
      </div>
    </div>
  );
}
