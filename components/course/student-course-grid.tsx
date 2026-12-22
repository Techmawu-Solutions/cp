"use client";

import Link from "next/link";
import { ArrowRight, Sparkles, Video } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/common/empty-state";
import { useTenant } from "@/lib/session";
import { useLiveNow } from "@/lib/live";
import { LiveBadge } from "@/components/classroom/live-badge";
import { LinkButton } from "@/components/common/link-button";
import { cn } from "@/lib/utils";
import { PageLoading } from "@/components/api/load-state";
import type { LearningSource } from "@/lib/sources/learning";
import { Cover } from "@/components/academic/thumbnail";

/** The student's subjects with their progress; the page passes its source so it reads them once. */
export function StudentCourseGrid({ source, showContinue }: { source: LearningSource; showContinue?: boolean }) {
  const { byCourse } = useLiveNow();
  const { school } = useTenant();
  if (source.state.pending || source.state.error) return <PageLoading state={source.state} />;
  if (source.rows.length === 0) return <EmptyState title="You're not registered for any subjects yet" description="Your school registers you for subjects at the start of each session." />;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {source.rows.map((c) => {
        const p = c.progress;
        const live = byCourse.get(c.id);
        return (
          <Card key={c.id} className={cn("overflow-hidden pt-0", live && "ring-2 ring-red-500/60")}>
            {c.subjectThumbnail ? <Cover url={c.subjectThumbnail} name={c.subjectName} className="aspect-auto h-28" /> : <div className="h-2" style={{ background: c.subjectColor }} />}
            <CardContent className="space-y-3">
              <div className="flex items-start gap-2">
                <Link href={`/learn/${c.id}`} className="block min-w-0 flex-1">
                  <p className="font-semibold hover:underline">{c.subjectName}</p>
                  <p className="text-sm text-muted-foreground">{c.teacherName}</p>
                </Link>
                {live && <LiveBadge liveId={live.id} />}
              </div>
              {live && (
                <LinkButton href={`/classroom/${live.id}/lobby`} size="sm" className="w-full bg-red-600 text-white hover:bg-red-500">
                  <Video /> Join live class: <span className="truncate">{live.title}</span>
                </LinkButton>
              )}
              <div>
                <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                  <span>
                    {p.done}/{p.total} completed
                  </span>
                  <span className="tabular-nums">{p.percent.toFixed(0)}%</span>
                </div>
                <Progress value={p.percent} />
              </div>
              {showContinue && p.next && (
                <Link href={`/learn/${c.id}/${p.next.id}`} className="flex items-center gap-1 text-sm text-primary hover:underline">
                  <span className="truncate">Next: {p.next.title}</span> <ArrowRight className="size-3.5 shrink-0" />
                </Link>
              )}
              {school?.aiTutor && (
                <Link href={`/student/tutor?course=${c.id}`} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-primary hover:underline">
                  <Sparkles className="size-3.5 shrink-0" /> Ask Katon AI Tutor
                </Link>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
