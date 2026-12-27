"use client";

import Link from "next/link";
import { ArrowRight, Hourglass, Sparkles, Video } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/common/empty-state";
import { useTenant } from "@/lib/session";
import { useLiveNow } from "@/lib/live";
import { LiveBadge } from "@/components/classroom/live-badge";
import { LinkButton } from "@/components/common/link-button";
import { cn } from "@/lib/utils";
import { PageLoading } from "@/components/api/load-state";
import type { LearningSource, WaitingRow } from "@/lib/sources/learning";
import { Cover } from "@/components/academic/thumbnail";

/** Cards in rows, the last row in the middle of the page rather than at its left. */
export const CENTRED_CARDS = "flex flex-wrap justify-center gap-3";
export const CENTRED_CARD = "w-full sm:w-[calc((100%-0.75rem)/2)] xl:w-[calc((100%-1.5rem)/3)]";

/** The student's subjects with their progress; the page passes its source so it reads them once. */
export function StudentCourseGrid({ source, showContinue }: { source: LearningSource; showContinue?: boolean }) {
  const { byCourse } = useLiveNow();
  const { school } = useTenant();
  if (source.state.pending || source.state.error) return <PageLoading state={source.state} />;
  if (source.rows.length === 0 && source.waiting.length === 0) return <EmptyState title="You're not registered for any subjects yet" description="Your school registers you for subjects at the start of each session." />;
  return (
    <div className={CENTRED_CARDS}>
      {source.rows.map((c) => {
        const p = c.progress;
        const live = byCourse.get(c.id);
        return (
          <Card key={c.id} className={cn(CENTRED_CARD, live && "ring-2 ring-red-500/60")}>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <Cover size="tile" url={c.subjectThumbnail} color={c.subjectColor} name={c.subjectName} />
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
      {source.waiting.map((w) => (
        <WaitingCard key={w.key} row={w} />
      ))}
    </div>
  );
}

/** A registered subject with no teacher yet: shown, so a paid student sees what they paid for, but with nothing to open. */
export function WaitingCard({ row }: { row: WaitingRow }) {
  return (
    <Card className={CENTRED_CARD}>
      <CardContent className="space-y-2">
        <div className="flex items-center gap-3">
          <Cover size="tile" url={row.subjectThumbnail} color={row.subjectColor} name={row.subjectName} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{row.subjectName}</p>
            <p className="text-sm text-muted-foreground" data-no-translate>
              {row.className}
            </p>
          </div>
        </div>
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <Hourglass className="mt-0.5 size-3.5 shrink-0" /> Your teacher is being assigned. This subject opens here as soon as they are.
        </p>
      </CardContent>
    </Card>
  );
}
