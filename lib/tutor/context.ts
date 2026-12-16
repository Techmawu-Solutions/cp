import type { Assessment, ContentItem, Course, CourseModule, Submission } from "@/lib/types";
import { answerText, correctText, isFullyCorrect, optionText } from "@/lib/questions";
import type { TutorConfidence, TutorContext, TutorGoal, TutorLearner, TutorLesson, TutorStyle, TutorWork } from "@/lib/tutor/types";

/**
 * Builds what the tutor may know about one subject (spec section 30.3).
 *
 * The hints-only rule is applied here, not left to the engine: for work that is
 * still open, the answers are never put in the context, so no engine can give
 * them away. Teachers' learning outcomes and indicators are staff-only (section
 * 25.2) and are left out too.
 */
export function buildTutorContext(input: {
  studentFirstName: string;
  level?: string;
  subject: string;
  course: Course;
  modules: CourseModule[];
  /** The published items the student can open, in course order. */
  items: ContentItem[];
  /** The course's assessments that count for the student (their class window applied). */
  assessments: Assessment[];
  submissionFor: (a: Assessment) => Submission | undefined;
  /** The text read from SCORM lessons' packages, by item (lib/tutor/scorm.ts). */
  packageText?: Record<string, string>;
  /** What the student told the tutor, and the lessons they've finished (spec section 30.3.1). */
  intake?: TutorIntake;
  doneItemIds?: ReadonlySet<string>;
  now?: number;
}): TutorContext {
  const section = new Map(input.modules.map((m) => [m.id, m.title]));
  // Items that only stand for work, a live class or a recording aren't lessons; a SCORM
  // package is a lesson even when its score goes to the gradebook.
  const lessons: TutorLesson[] = input.items
    .filter((i) => !i.refId || i.type === "scorm")
    .map((i) => ({
      id: i.id,
      title: i.title,
      section: section.get(i.moduleId) ?? "",
      text: [i.description, i.type === "text" ? i.body : undefined, i.type === "scorm" ? input.packageText?.[i.id] : undefined].filter(Boolean).join("\n\n"),
      href: `/learn/${input.course.id}/${i.id}`,
    }));
  const work: TutorWork[] = input.assessments.map((a) => {
    const sub = input.submissionFor(a);
    const revealed = isRevealed(a, sub);
    return {
      id: a.id,
      title: a.title,
      // A SCORM package's score: its questions are inside the package, not here.
      type: a.scormContentId ? "scorm" : a.type,
      lessonId: a.scormContentId,
      state: revealed ? "revealed" : "open",
      dueDate: a.dueDate,
      href: `/student/assessments/${a.id}`,
      feedback: revealed ? sub?.feedback : undefined,
      questions: a.questions.map((q, n) => {
        const options = q.options?.length ? q.options.map((_, i) => optionText(q, i)) : undefined;
        if (!revealed) return { id: q.id, number: n + 1, type: q.type, prompt: q.prompt, options };
        const raw = sub?.answers[q.id];
        return {
          id: q.id,
          number: n + 1,
          type: q.type,
          prompt: q.prompt,
          options,
          correct: correctText(q) ?? undefined,
          studentAnswer: raw ? answerText(q, raw) : undefined,
          gotItRight: raw ? (isFullyCorrect(q, raw) ?? undefined) : undefined,
        };
      }),
    };
  });
  const learner = buildLearner({ items: input.items, assessments: input.assessments, submissionFor: input.submissionFor, intake: input.intake, doneItemIds: input.doneItemIds, now: input.now, work });
  return { studentFirstName: input.studentFirstName, level: input.level, subject: input.subject, courseId: input.course.id, courseTitle: input.course.title, lessons, work, learner };
}

/** What the student says about themselves before tutoring starts. */
export interface TutorIntake {
  style?: TutorStyle;
  goal?: TutorGoal;
  confidence?: TutorConfidence;
  struggles?: string;
}

const DAY = 86_400_000;

/**
 * What the tutor knows about the student in one subject before it starts (spec
 * section 30.3.1): what they told it, plus what the platform already knows: lessons
 * finished, marks, the questions they got wrong in marked work, and work due soon.
 * Only this subject's records: never other subjects' marks or contact details.
 */
export function buildLearner(input: {
  items: ContentItem[];
  assessments: Assessment[];
  submissionFor: (a: Assessment) => Submission | undefined;
  intake?: TutorIntake;
  doneItemIds?: ReadonlySet<string>;
  now?: number;
  /** The work as the tutor sees it, when already built (wrong answers come from revealed work only). */
  work?: TutorWork[];
}): TutorLearner {
  const now = input.now ?? Date.now();
  const lessonItems = input.items.filter((i) => !i.refId || i.type === "scorm");
  const marks = input.assessments.flatMap((a) => {
    const sub = input.submissionFor(a);
    return sub?.score != null && a.totalMarks > 0 ? [Math.min(100, (sub.score / a.totalMarks) * 100)] : [];
  });
  const byId = new Map(input.assessments.map((a) => [a.id, a]));
  const work = input.work ?? [];
  const missed = work
    .filter((w) => w.state === "revealed")
    .sort((a, b) => (byId.get(b.id)?.dueDate ?? "").localeCompare(byId.get(a.id)?.dueDate ?? ""))
    .flatMap((w) => w.questions.filter((q) => q.gotItRight === false).map((q) => ({ workId: w.id, workTitle: w.title, number: q.number, prompt: q.prompt })))
    .slice(0, 6);
  const dueSoon = input.assessments
    .filter((a) => {
      const sub = input.submissionFor(a);
      const due = Date.parse(a.dueDate);
      return a.status === "published" && sub?.score == null && due <= now + 14 * DAY && due >= now - 7 * DAY;
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5)
    .map((a) => ({ workId: a.id, title: a.title, dueDate: a.dueDate, submitted: !!input.submissionFor(a) }));
  return {
    ...input.intake,
    struggles: input.intake?.struggles?.trim() || undefined,
    lessonsDone: lessonItems.filter((i) => input.doneItemIds?.has(i.id)).length,
    lessonsTotal: lessonItems.length,
    nextLessonId: lessonItems.find((i) => !input.doneItemIds?.has(i.id))?.id,
    average: marks.length ? Math.round(marks.reduce((a, b) => a + b, 0) / marks.length) : undefined,
    marked: marks.length,
    missed,
    dueSoon,
  };
}

/** Full answers once the work is closed, or once it has been marked for this student. */
export const isRevealed = (a: Pick<Assessment, "status">, sub: Pick<Submission, "score"> | undefined) => a.status === "closed" || sub?.score != null;
