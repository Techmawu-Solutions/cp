import type { Assessment, ContentItem, ContentType } from "@/lib/types";

/**
 * Assignments, quizzes and assessments in a course's sections (spec section
 * 26): an item that places one of the course's own assessments, opened from
 * the course and completed when the student hands the work in. cpback keeps
 * the same rules (ContentItem::ASSESSMENT_TYPES and typeFor).
 */
export const ASSESSMENT_ITEM_TYPES = ["assignment", "quiz", "assessment"] as const satisfies readonly ContentType[];

export type AssessmentItemType = (typeof ASSESSMENT_ITEM_TYPES)[number];

export const isAssessmentItemType = (t: ContentType): t is AssessmentItemType => (ASSESSMENT_ITEM_TYPES as readonly ContentType[]).includes(t);

/** An item that opens an assessment. */
export const isAssessmentItem = (item: Pick<ContentItem, "type" | "refId">): boolean => isAssessmentItemType(item.type) && !!item.refId;

/** The item type an assessment is placed as: tests, projects and examinations are "assessment". */
export const itemTypeFor = (type: Assessment["type"]): AssessmentItemType => (type === "quiz" || type === "assignment" ? type : "assessment");

/** The builder's assessment type for a new one made from Add content. */
export const builderTypeFor = (type: AssessmentItemType): Assessment["type"] => (type === "assessment" ? "test" : type);

/** Where an assessment opens for whoever is looking. */
export const assessmentHref = (portal: string | undefined, id: string): string => (portal === "student" ? `/student/assessments/${id}` : portal === "school" ? `/school/assessments/${id}` : `/teacher/assessments/${id}`);

/*
 * What the pages say for each kind, written out whole so every language gets
 * the whole sentence (the translator never translates a word put into one).
 * The refusals match what cpback says.
 */
type Copy = Record<AssessmentItemType, { label: string }>;
export const WHICH_COPY: Copy = { assignment: { label: "Which assignment" }, quiz: { label: "Which quiz" }, assessment: { label: "Which test, project or exam" } };
export const CREATE_COPY: Copy = { assignment: { label: "Create a new assignment" }, quiz: { label: "Create a new quiz" }, assessment: { label: "Create a new test" } };
export const OPEN_COPY: Copy = { assignment: { label: "Open the assignment" }, quiz: { label: "Open the quiz" }, assessment: { label: "Open the assessment" } };
export const LOADING_COPY: Copy = { assignment: { label: "Loading this course's assignments…" }, quiz: { label: "Loading this course's quizzes…" }, assessment: { label: "Loading this course's assessments…" } };
export const NONE_LEFT_COPY: Copy = {
  assignment: { label: "Every one of this course's assignments is already in it, or it has none yet." },
  quiz: { label: "Every one of this course's quizzes is already in it, or it has none yet." },
  assessment: { label: "Every one of this course's assessments is already in it, or it has none yet." },
};
export const CHOOSE_COPY: Copy = { assignment: { label: "Choose an assignment, or create a new one" }, quiz: { label: "Choose a quiz, or create a new one" }, assessment: { label: "Choose a test, project or exam, or create a new test" } };
export const DRAFT_COPY: Copy = { assignment: { label: "Draft assignment" }, quiz: { label: "Draft quiz" }, assessment: { label: "Draft assessment" } };
export const REFUSED_COPY: Copy = { assignment: { label: "Choose one of this course's assignments." }, quiz: { label: "Choose one of this course's quizzes." }, assessment: { label: "Choose one of this course's assessments." } };
