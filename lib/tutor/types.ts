/**
 * Katon AI Tutor (spec section 30.3): what a tutor engine is given and what it
 * returns. Kept free of React and the store so engines can be tested on their
 * own and the same shape can travel to the Laravel API later.
 */

/**
 * Where a piece of work stands for this student, for the tutor:
 * - open: still to do, or done but not marked yet: hints only;
 * - revealed: closed, or marked for this student: full answers allowed.
 */
export type TutorWorkState = "open" | "revealed";

export interface TutorLesson {
  id: string;
  title: string;
  /** The course section it sits in. */
  section: string;
  /** Plain text the tutor may read: the description and, for text lessons, the body. */
  text: string;
  href: string;
}

export interface TutorQuestion {
  id: string;
  /** 1-based, as the student sees it when questions aren't shuffled. */
  number: number;
  type: string;
  prompt: string;
  options?: string[];
  /** Only for revealed work: never sent for work that is still open. */
  correct?: string;
  /** Only for revealed work. */
  studentAnswer?: string;
  /** Only for revealed, auto-marked questions. */
  gotItRight?: boolean;
}

export interface TutorWork {
  id: string;
  title: string;
  type: string;
  state: TutorWorkState;
  dueDate: string;
  href: string;
  /** For a SCORM package's score: the lesson that holds the package. */
  lessonId?: string;
  questions: TutorQuestion[];
  /** The teacher's feedback, once marked. */
  feedback?: string;
}

/** How the student likes things explained (asked once, spec section 30.3.1). */
export type TutorStyle = "steps" | "examples" | "short";
/** What they want help with most (asked once). */
export type TutorGoal = "lessons" | "work" | "exams" | "ahead";
/** How they feel about this subject (asked once per subject). */
export type TutorConfidence = "hard" | "okay" | "confident";

/**
 * What the tutor knows about the student before it starts (spec section 30.3.1):
 * what they told it, and what the platform already knows about them in this
 * subject. Never their full name, contact details or other subjects' marks.
 */
export interface TutorLearner {
  style?: TutorStyle;
  goal?: TutorGoal;
  confidence?: TutorConfidence;
  /** In their own words: what they find hard in this subject. */
  struggles?: string;
  lessonsDone: number;
  lessonsTotal: number;
  /** The first lesson, in course order, they haven't finished. */
  nextLessonId?: string;
  /** Average mark on marked work in this subject, as a whole percentage; absent until something is marked. */
  average?: number;
  /** How many pieces of work that average comes from. */
  marked: number;
  /** Questions they got wrong in work that is closed or marked, most recent work first. */
  missed: { workId: string; workTitle: string; number: number; prompt: string }[];
  /** Work still to do or not yet marked, due within two weeks (or overdue by up to a week), soonest first. */
  dueSoon: { workId: string; title: string; dueDate: string; submitted: boolean }[];
}

/** Everything the tutor knows about one subject the student is registered in. */
export interface TutorContext {
  studentFirstName: string;
  level?: string;
  subject: string;
  courseId: string;
  courseTitle: string;
  lessons: TutorLesson[];
  work: TutorWork[];
  learner?: TutorLearner;
}

export interface TutorTurn {
  role: "student" | "tutor";
  text: string;
  kind?: TutorReplyKind;
}

export interface TutorRequest {
  context: TutorContext;
  /** Earlier turns in this subject's chat, oldest first. */
  history: TutorTurn[];
  message: string;
}

export type TutorRef = { kind: "lesson" | "work"; id: string; title: string; href: string };

/**
 * explain: teaches from the lessons · hint: guides on open work without the answer ·
 * answer: goes through revealed work · quiz: asks the student a question ·
 * help: what the tutor can do · off_topic: not about this subject.
 */
export type TutorReplyKind = "explain" | "hint" | "answer" | "quiz" | "help" | "off_topic";

export interface TutorReply {
  /** Lesson markup: paragraphs, "- " bullets and **bold**. */
  text: string;
  refs: TutorRef[];
  kind: TutorReplyKind;
  /** Which engine wrote it: "stand-in", or the model behind the server engine. */
  engine: string;
}

/**
 * A tutor engine. The prototype uses the stand-in on the device; production
 * sends the student's message to the Laravel API, which builds the context
 * itself and asks the model (lib/tutor/remote.ts).
 */
export interface TutorEngine {
  id: string;
  reply(request: TutorRequest): Promise<TutorReply>;
}
