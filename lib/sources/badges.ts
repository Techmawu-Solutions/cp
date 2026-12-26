"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { earnedBadges, type EarnedBadge } from "@/lib/badges";
import { loadState } from "@/lib/sources/load";
import { useMyStudent, useTenant } from "@/lib/session";
import { useStore } from "@/lib/store";

/** The signed-in student's badges in every session (spec section 38.6), from the server or the demo. */
export function useMyBadges() {
  const live = usesApi("school");
  const { schoolId } = useTenant();
  const student = useMyStudent();
  const assessments = useStore((s) => s.assessments);
  const submissions = useStore((s) => s.submissions);
  const subjects = useStore((s) => s.subjects);
  const q = useQuery({
    queryKey: schoolKey(schoolId, "my-badges"),
    queryFn: async () => (await unwrap(api.GET("/v1/me/badges", { headers: scope(schoolId!) }))).data,
    enabled: live && !!schoolId,
    retry: retryUnlessRefused,
    // A mark given a moment ago may have earned or changed a badge.
    refetchOnMount: "always",
  });
  const badges = useMemo<EarnedBadge[]>(() => {
    if (!live) return student ? earnedBadges(student.id, assessments, submissions, subjects) : [];
    return (q.data ?? []).map((b) => ({ assessmentId: b.assessment_id, title: b.title, type: b.type, subjectName: b.subject_name, subjectColor: b.subject_color, level: b.level, percent: b.percent, earnedOn: b.earned_on }));
  }, [live, q.data, student, assessments, submissions, subjects]);
  return { badges, state: loadState(live, q) };
}
