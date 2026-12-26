"use client";

import { ServerTeacherClassesPage } from "@/components/api/remaining-pages";
import { usesApi } from "@/lib/api/mode";
import { Suspense } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Cover } from "@/components/academic/thumbnail";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { UrlTabs } from "@/components/common/url-tabs";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { AttendanceRegister } from "@/components/classroom/attendance-register";
import { useTeacherData } from "@/lib/teacher";
import { useLiveNow } from "@/lib/live";
import { LiveBadge } from "@/components/classroom/live-badge";

/** Teacher: My Classes — the classes taught, plus the register for form classes. */
export default function TeacherClassesPage() {
  return usesApi("school") ? <ServerTeacherClassesPage /> : <DemoTeacherClassesPage />;
}

function DemoTeacherClassesPage() {
  const t = useTeacherData();
  const editable = useSessionEditable();
  const { d } = t;
  const { byCourse } = useLiveNow();
  const classIds = [...new Set(t.courses.map((c) => c.classId))];
  return (
    <>
      <PageHeader title="My Classes" description={`Classes you teach${t.formClasses.length ? ` · class teacher of ${t.formClasses.map((c) => c.name).join(", ")}` : ""}.`} />
      <SessionBanner />
      <Suspense>
        <UrlTabs tabs={[{ value: "classes", label: "Classes" }, ...(t.formClasses.length ? [{ value: "register", label: "Class register" }] : [])]}>
          {(tab) =>
            tab === "register" ? (
              <AttendanceRegister classes={t.formClasses} editable={editable} />
            ) : classIds.length === 0 ? (
              <EmptyState title="No classes assigned" />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {classIds.map((cid) => {
                  const cls = d.byId.class.get(cid)!;
                  const mine = t.courses.filter((c) => c.classId === cid);
                  return (
                    <Card key={cid} className={cn({ "overflow-hidden pt-0": !!cls.thumbnailUrl })}>
                      {cls.thumbnailUrl && <Cover url={cls.thumbnailUrl} name={cls.name} className="aspect-auto h-28" />}
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          {cls.name} {cls.classTeacherId === t.teacher?.id && <Badge variant="secondary">Form class</Badge>}
                        </CardTitle>
                        <CardDescription>
                          {d.byId.programme.has(cls.programmeId) && <>{d.byId.programme.get(cls.programmeId)!.name} · </>}{d.placements.filter((p) => p.classId === cid).length} students
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-1.5">
                        {mine.map((c) => (
                          <Link key={c.id} href={`/teacher/courses/${c.id}`} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm hover:bg-muted">
                            <span className="flex items-center gap-2">
                              <span className="size-2 rounded-full" style={{ background: d.byId.subject.get(c.subjectId)?.color }} />
                              {d.byId.subject.get(c.subjectId)?.name}
                            </span>
                            <span className="flex items-center gap-2 text-xs text-muted-foreground">
                              {byCourse.has(c.id) && <LiveBadge />}
                              {t.studentsOf(c.id).length} students
                            </span>
                          </Link>
                        ))}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )
          }
        </UrlTabs>
      </Suspense>
    </>
  );
}
