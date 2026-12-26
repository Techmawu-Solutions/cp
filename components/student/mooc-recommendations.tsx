"use client";

import { ResourceViewer } from "@/components/course/resource-viewer";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Clock, Download, GraduationCap, PlayCircle, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/common/link-button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useStudentData } from "@/lib/student";
import { MOOC_NAME, catalogueSubjectName, levelCode, moocCourseUrl, moocLessonUrl, recommendMooc, subjectCode, type MoocRecommendation } from "@/lib/mooc";
import { usePlatformInfo } from "@/lib/sources/platform";
import { usesApi } from "@/lib/api/mode";
import { asRecommendation, useApiRecommendations, useSaveSubjectInterests } from "@/lib/api/recommendations";
import { useScope } from "@/lib/session";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { useStore } from "@/lib/store";
import { toast } from "sonner";
import { errorText } from "@/lib/errors";

/**
 * The student's Katon360 Classroom Open recommendations (spec section 49.2): their own
 * subjects (minus hidden ones) plus extra interests, at their class level.
 */
export interface MoocRecommendationsView {
  enabled: boolean;
  student: boolean;
  level: string | null;
  subjects: { code: string; name: string }[];
  interests: string[];
  hidden: string[];
  recs: MoocRecommendation[];
  state: LoadState;
  save: (patch: { moocInterests?: string[]; moocHidden?: string[] }) => void;
}

function useDemoMoocRecommendations(): MoocRecommendationsView {
  const s = useStudentData();
  const enabled = usePlatformInfo().moocRecommendations;
  const { d, student, courses, classId } = s;
  return useMemo(() => {
    const cls = d.byId.class.get(classId ?? "");
    const level = levelCode(cls?.level) ?? levelCode(cls?.name) ?? null;
    const subjects = [...new Map(courses.map((c) => d.byId.subject.get(c.subjectId)).filter((x) => !!x).map((x) => [subjectCode(x!), x!.name])).entries()].map(([code, name]) => ({ code, name }));
    const interests = student?.moocInterests ?? [];
    const hidden = student?.moocHidden ?? [];
    const recs = recommendMooc({ subjects: subjects.map((x) => x.code), interests, hidden, level, limit: 24 });
    return {
      enabled: enabled && !!student,
      student: !!student,
      level,
      subjects,
      interests,
      hidden,
      recs,
      state: READY,
      save: (patch) => {
        if (student) useStore.getState().update("students", student.id, patch);
      },
    };
  }, [d, student, courses, classId, enabled]);
}

function useApiMoocRecommendations(): MoocRecommendationsView {
  const { schoolId, sessionId } = useScope();
  const q = useApiRecommendations(schoolId, sessionId);
  const saveMut = useSaveSubjectInterests(schoolId, sessionId);
  const data = q.data;
  return useMemo(() => {
    const recs = (data?.items ?? []).map(asRecommendation);
    return {
      enabled: !!data?.enabled,
      student: true,
      level: data?.level ?? null,
      subjects: data?.subjects ?? [],
      interests: data?.interests ?? [],
      hidden: data?.hidden ?? [],
      recs,
      state: loadState(!!schoolId && !!sessionId, q),
      save: (patch) => {
        if (!data) return;
        saveMut.mutate(
          { interests: patch.moocInterests ?? data.interests, hidden: patch.moocHidden ?? data.hidden },
          { onError: (e) => toast.error(errorText(e, "That didn't work. Try again.")) },
        );
      },
    };
  }, [data, q, saveMut, schoolId, sessionId]);
}

export const useMoocRecommendations: () => MoocRecommendationsView = usesApi("school") ? useApiMoocRecommendations : useDemoMoocRecommendations;

/** One recommended course, with the reason it was recommended. */
export function MoocCourseTile({ rec, onOpen }: { rec: MoocRecommendation; onOpen: () => void }) {
  const c = rec.course;
  return (
    <button type="button" onClick={onOpen} className="group flex h-full flex-col gap-2 rounded-xl border p-3 text-left transition-colors hover:border-primary/40 hover:bg-muted/40">
      <span className="text-xs text-muted-foreground">{c.provider}</span>
      <span className="font-semibold leading-snug group-hover:underline">{c.title}</span>
      <span className="flex items-start gap-1.5 text-xs text-primary">
        <Sparkles className="mt-0.5 size-3.5 shrink-0" /> {rec.reason.text}
      </span>
      <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
        {c.free && <Badge variant="secondary">Free</Badge>}
        <Badge variant="outline">
          <Clock /> {c.hours} h
        </Badge>
        {c.offline && (
          <Badge variant="outline">
            <Download /> {c.sizeMb ? <>Offline · {c.sizeMb} MB</> : "Offline"}
          </Badge>
        )}
        {c.exam && <Badge variant="outline">{c.exam}</Badge>}
      </span>
    </button>
  );
}

/** Preview before leaving for Katon360 Classroom Open. Only the subject and level travel in the link. */
export function MoocPreviewDialog({ rec, level, onClose }: { rec: MoocRecommendation | null; level: string | null; onClose: () => void }) {
  const c = rec?.course;
  const courseUrl = rec ? moocCourseUrl(rec, level) : null;
  const lessonUrl = rec ? moocLessonUrl(rec, level) : null;
  return (
    <Dialog open={!!rec} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {rec && c && (
          <>
            <DialogHeader>
              <DialogTitle>{c.title}</DialogTitle>
              <DialogDescription>
                {c.provider} · on {MOOC_NAME}
              </DialogDescription>
            </DialogHeader>
            <p className="flex items-start gap-1.5 rounded-lg bg-primary/5 p-2.5 text-sm text-primary">
              <Sparkles className="mt-0.5 size-4 shrink-0" /> {rec.reason.text}
            </p>
            <p className="text-sm">{c.summary}</p>
            {c.intro && (
              // Plays inside Katon360 Classroom; the student doesn't have to leave to see what the course is like.
              <div>
                <ResourceViewer url={`https://www.youtube.com/watch?v=${c.intro.youtubeId}`} title={c.intro.title} />
                <p className="mt-1 text-xs text-muted-foreground">
                  {c.intro.lesson ? "Lesson 1 of this course:" : "A taster, not part of the course:"} <span data-no-translate>{`${c.intro.title} · ${c.intro.channel}`}</span>
                </p>
              </div>
            )}
            {lessonUrl && (
              <a href={lessonUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border p-2.5 text-sm hover:border-primary/40 hover:bg-accent">
                <PlayCircle className="size-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{c.intro?.lesson ? "Watch this lesson on Katon360 Classroom Open" : "Watch the first lesson on Katon360 Classroom Open"}</span>
                  <span className="block text-xs text-muted-foreground">With its questions, notes and practice. Opens in a new tab.</span>
                </span>
                <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
              </a>
            )}
            <div>
              <p className="mb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">What you&apos;ll learn</p>
              <ol className="space-y-1 text-sm">
                {c.outline.map((o, i) => (
                  <li key={o} className="flex gap-2">
                    <span className="w-4 shrink-0 text-muted-foreground tabular-nums">{i + 1}.</span> {o}
                  </li>
                ))}
              </ol>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <Fact icon={<GraduationCap className="size-4" />} label="Level" value={c.level[0]!.toUpperCase() + c.level.slice(1)} />
              <Fact icon={<Clock className="size-4" />} label="Time" value={`About ${c.hours} hours`} />
              <Fact icon={<BookOpen className="size-4" />} label="Cost" value={c.free ? "Free" : "Paid"} />
              <Fact icon={<Download className="size-4" />} label="Offline" value={c.offline ? `Yes · ${c.sizeMb} MB` : "Online only"} />
            </dl>
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
              {MOOC_NAME} is a separate learning platform. Only the subject{rec.subject ? ` (${catalogueSubjectName(rec.subject)})` : ""} and your year group are shared — not your name, school or grades. Work there doesn&apos;t count towards your school grades.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
              {courseUrl ? (
                <LinkButton href={courseUrl} target="_blank" rel="noreferrer">
                  Open on {MOOC_NAME} <ArrowUpRight />
                </LinkButton>
              ) : (
                <Button disabled title={`${MOOC_NAME} isn't connected to this site yet`}>
                  {MOOC_NAME} coming soon
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Fact({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border p-2">
      <span className="text-muted-foreground">{icon}</span>
      <span>
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="font-medium">{value}</dd>
      </span>
    </div>
  );
}

/** Dashboard card: the top three recommendations. */
export function MoocRecommendationsCard({ className }: { className?: string }) {
  const m = useMoocRecommendations();
  const [open, setOpen] = useState<MoocRecommendation | null>(null);
  if (!m.enabled || m.recs.length === 0) return null;
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" /> Go further with {MOOC_NAME}
        </CardTitle>
        <CardDescription>Free courses matched to your subjects</CardDescription>
        <CardAction>
          <Link href="/student/explore" className="text-xs text-primary hover:underline">
            Explore all
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-3">
        {m.recs.slice(0, 3).map((r) => (
          <MoocCourseTile key={r.course.id} rec={r} onOpen={() => setOpen(r)} />
        ))}
      </CardContent>
      <MoocPreviewDialog rec={open} level={m.level} onClose={() => setOpen(null)} />
    </Card>
  );
}
