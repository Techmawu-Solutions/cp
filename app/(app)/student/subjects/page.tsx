"use client";

import { Users, UserSquare2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { StudentCourseGrid } from "@/components/course/student-course-grid";
import { useCurrentUser } from "@/lib/session";
import { useLearningSource, useMyClass } from "@/lib/sources/learning";

/** Student: My Subjects (spec section 30.0): their class, how far they've got, and each subject to go on with. */
export default function StudentSubjectsPage() {
  const source = useLearningSource();
  const me = useCurrentUser();
  const own = useMyClass();
  const cls = me?.can("classes.view") ? own : null;
  const ready = !source.state.pending && !source.state.error;
  return (
    <>
      <PageHeader title="My Subjects" description="Pick up where you left off in any subject." />
      <SessionBanner />
      {ready && (cls || source.rows.length > 0) && (
        <Card className="mb-4">
          <CardContent className="space-y-3">
            {cls && (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-sm">
                <p className="text-base font-semibold" data-no-translate>
                  {cls.name}
                  {cls.programme && cls.programme !== cls.name && <span className="font-normal text-muted-foreground"> · {cls.programme}</span>}
                </p>
                {cls.classTeacher && (
                  <span className="flex items-center gap-2">
                    <UserSquare2 className="size-4 shrink-0 text-muted-foreground" />
                    <span>
                      <span className="text-muted-foreground">Class teacher</span> <span data-no-translate>{cls.classTeacher}</span>
                    </span>
                  </span>
                )}
                <span className="flex items-center gap-2">
                  <Users className="size-4 shrink-0 text-muted-foreground" /> {cls.students === 1 ? "1 student" : `${cls.students} students`}
                </span>
              </div>
            )}
            {source.rows.length > 0 && (
              <div className="flex items-center gap-4">
                <span className="shrink-0 text-sm text-muted-foreground">Overall progress</span>
                <Progress value={source.overall} className="flex-1" />
                <span className="font-semibold tabular-nums">{source.overall.toFixed(0)}%</span>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      <StudentCourseGrid source={source} />
    </>
  );
}
