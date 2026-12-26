import type { Assessment, AssessmentType, ID, Submission } from "@/lib/types";

/**
 * Badges for quizzes, tests and examinations (spec section 38.6). They are
 * worked out from the marks and never stored, so a corrected mark corrects
 * the badge. The server has the same rule in BadgeLevel.php.
 */
export type BadgeLevel = "bronze" | "silver" | "gold";

export interface EarnedBadge {
  assessmentId: ID;
  title: string;
  type: string;
  subjectName: string;
  subjectColor: string;
  level: BadgeLevel;
  percent: number;
  earnedOn: string;
}

/** Highest first: the lowest percentage that earns each badge. */
export const BADGE_LEVELS: { level: BadgeLevel; from: number }[] = [
  { level: "gold", from: 85 },
  { level: "silver", from: 70 },
  { level: "bronze", from: 50 },
];

const BADGE_TYPES: AssessmentType[] = ["quiz", "test", "examination"];

/** The badge a mark earns, if any. */
export function badgeFor(work: Pick<Assessment, "type" | "totalMarks">, score: number | null | undefined): BadgeLevel | null {
  if (score == null || work.totalMarks <= 0 || !BADGE_TYPES.includes(work.type)) return null;
  return BADGE_LEVELS.find((b) => score * 100 >= work.totalMarks * b.from)?.level ?? null;
}

/** What a student is told the moment a quiz marks itself. */
export const BADGE_EARNED: Record<BadgeLevel, string> = {
  bronze: "You earned a Bronze badge",
  silver: "You earned a Silver badge",
  gold: "You earned a Gold badge",
};

/** One student's badges from the demo's own data, newest first. */
export function earnedBadges(studentId: ID, assessments: Assessment[], submissions: Submission[], subjects: { id: ID; name: string; color: string }[]): EarnedBadge[] {
  const work = new Map(assessments.map((a) => [a.id, a]));
  const subject = new Map(subjects.map((s) => [s.id, s]));
  return submissions
    .filter((s) => s.studentId === studentId)
    .flatMap((s) => {
      const a = work.get(s.assessmentId);
      const level = a && a.status !== "draft" ? badgeFor(a, s.score) : null;
      if (!a || !level) return [];
      const of = subject.get(a.subjectId);
      return [{ assessmentId: a.id, title: a.title, type: a.type, subjectName: of?.name ?? "", subjectColor: of?.color ?? "", level, percent: Math.round((s.score! / a.totalMarks) * 1000) / 10, earnedOn: s.gradedAt ?? s.submittedAt }];
    })
    .sort((x, y) => y.earnedOn.localeCompare(x.earnedOn));
}
