"use client";

import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { SessionBanner } from "@/components/academic/session-banner";
import { PageLoading } from "@/components/api/load-state";
import { useCoursesSource, type CourseRow } from "@/lib/sources/courses";
import { useScope } from "@/lib/session";
import { useLiveNow } from "@/lib/live";
import { LiveBadge } from "@/components/classroom/live-badge";
import { cn } from "@/lib/utils";
import { Cover } from "@/components/academic/thumbnail";

/** Teacher: My Subjects — each subject/class pair is a course workspace (spec section 29). */
export default function TeacherSubjectsPage() {
  const { session } = useScope();
  const { state, rows } = useCoursesSource(true);
  const { byCourse } = useLiveNow();
  if (state.pending || state.error) return <PageLoading state={state} />;
  const bySubject = new Map<string, CourseRow[]>();
  rows.forEach((c) => bySubject.set(c.subjectId, [...(bySubject.get(c.subjectId) ?? []), c]));
  return (
    <>
      <PageHeader title="My Subjects" description={`Subjects you teach in ${session.label}.`} />
      <SessionBanner />
      {rows.length === 0 && <EmptyState title="No subjects assigned" description="Your school administrator assigns subjects to teachers." />}
      <div className="space-y-6">
        {[...bySubject.entries()].map(([subjectId, courses]) => {
          const subject = courses[0]!;
          return (
            <section key={subjectId}>
              <h2 className="mb-2 flex items-center gap-2 font-semibold">
                {subject.subjectThumbnail ? <Cover size="icon" url={subject.subjectThumbnail} name={subject.subjectName} className="size-6" /> : <span className="size-3 rounded-full" style={{ background: subject.subjectColor }} />} {subject.subjectName}
                <span className="text-sm font-normal text-muted-foreground">· {courses.length} classes</span>
                {courses.some((c) => byCourse.has(c.id)) && <LiveBadge />}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {courses.map((c) => (
                  <Link key={c.id} href={`/teacher/courses/${c.id}`}>
                    <Card className={cn("h-full transition-shadow hover:shadow-md hover:ring-primary/30", { "overflow-hidden pt-0": !!c.subjectThumbnail, "ring-2 ring-red-500/60": byCourse.has(c.id) })}>
                      {c.subjectThumbnail && <Cover url={c.subjectThumbnail} name={c.subjectName} className="aspect-auto h-24" />}
                      <CardContent className="space-y-3">
                        <div>
                          <p className="flex items-start justify-between gap-2 font-semibold">
                            {c.subjectName} — {c.className}
                            {byCourse.has(c.id) && <LiveBadge label="Live now" />}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {c.assessments === null ? `${c.students} Students · ${c.sections} modules` : `${c.students} Students · ${c.sections} modules · ${c.assessments} assessments`}
                          </p>
                        </div>
                        <div>
                          <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                            <span>Published content</span>
                            <span>
                              {c.publishedItems}/{c.items}
                            </span>
                          </div>
                          <Progress value={c.items ? (c.publishedItems / c.items) * 100 : 0} />
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
