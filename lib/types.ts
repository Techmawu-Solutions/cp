import type { GraphSpec } from "@/lib/graph-math";
import type { GradingScheme } from "@/lib/grading";
import type { TutorConfidence, TutorGoal, TutorStyle } from "@/lib/tutor/types";
/**
 * Core data entities (spec sections 58–60).
 *
 * Every tenant-owned record carries `schoolId`; every academic record also
 * carries `sessionId` so data from different academic years never mixes
 * (spec section 7, section 60). The mock store is shaped the way the future Laravel API
 * will respond, so swapping it for real endpoints is a data-layer change only.
 */

export type ID = string;

export type SchoolStatus = "active" | "suspended" | "pending" | "archived";
/** School category (level). "Primary" is shown as "Basic School (Primary 1–6)". */
export type SchoolType = "SHS" | "JHS" | "Primary" | "TVET" | "College" | "University";
/** Public (government) or private school — spec section 5. */
export type SchoolOwnership = "public" | "private";

/**
 * How students move on at the end of a year (spec section 22.4). "cohort": a class
 * moves up a year group together (Basic, JHS, SHS, most TVET). "credit": each student
 * progresses on their own results and registers for courses every semester
 * (universities, most colleges).
 */
export type ProgressionModel = "cohort" | "credit";

/**
 * A country the platform serves (spec section 4.1). Each names its own first- and
 * second-level divisions: Region / District in Ghana, State / LGA in Nigeria.
 */
export interface Country {
  id: ID;
  /** ISO 3166-1 alpha-2, e.g. GH. */
  code: string;
  name: string;
  /** ISO 4217, e.g. GHS. */
  currency: string;
  regionLabel: string;
  districtLabel: string;
  /** Part of the continent, which groups the countries in lists. */
  subregion: string;
  /**
   * The school categories that sit WAEC exams and so must have a WAEC code. Other
   * categories may add one. Null where WAEC doesn't operate: it has five members,
   * all in West Africa (Ghana, Nigeria, Sierra Leone, Liberia and The Gambia).
   */
  waec: SchoolType[] | null;
  /** Junior high pupils sit the BECE, whose index number follows them to senior high (Ghana). */
  bece: boolean;
  /** What the country calls its education ministry's school number. It is kept in School.emisCode. */
  schoolCodeLabel: string;
  /** International dialling code, e.g. "+233". */
  dialCode: string;
  /** Fewest and most digits after the dialling code. */
  phoneDigits: [number, number];
  /** Local numbers start with a 0 that is dropped after the dialling code (024… is +233 24…). */
  trunkZero: boolean;
  /** The school year runs February to December and is named by one year ("2027"), not two ("2027/2028"). */
  calendarYear: boolean;
  /** The school categories that run semesters here; the others run terms (spec section 6.3). */
  semesterCategories: SchoolType[];
  /** IANA time zone, e.g. Africa/Accra. */
  timezone: string;
}

export interface Region {
  id: ID;
  countryId: ID;
  name: string;
  capital: string;
}

export interface District {
  id: ID;
  regionId: ID;
  name: string;
}

export interface School {
  id: ID;
  name: string;
  shortName: string;
  /** The categories the school runs, in SCHOOL_CATEGORIES order: at least one, e.g. Basic and JHS. */
  categories: SchoolType[];
  ownership: SchoolOwnership;
  /** Defaults to the country of the school's region; Ghana when neither is set (spec section 4.1). */
  countryId?: ID;
  /** Only in WAEC countries, and empty there for a school without one. */
  waecCode: string;
  /** The ministry's school number: GES EMIS code in Ghana, NEMIS school code in Nigeria… */
  emisCode: string;
  regionId: ID;
  districtId: ID;
  address: string;
  phone: string;
  email: string;
  website?: string;
  /** The sender ID of the school's texts, exactly as typed; undefined = the country's (spec section 5). */
  smsName?: string;
  /** What the school calls the junior high exam number, outside Ghana; undefined = the usual name (lib/exam-number.ts). */
  examNumberName?: string;
  logoColor: string;
  /** Uploaded logo as a data URL (production: a storage URL). Shown in place of the initials badge. */
  logoUrl?: string;
  /** Interface colours chosen by the school (spec section 5.2 branding). */
  branding?: SchoolBranding;
  /** Staff member chosen as head of school (spec section 5.3). */
  headUserId?: ID;
  headName?: string;
  headTitle?: string;
  /** Signature and stamp pictures for printed documents (demo: data URLs). */
  signatureUrl?: string;
  stampUrl?: string;
  /** What students may download. Recordings default to watch-only. */
  contentProtection?: ContentProtection;
  status: SchoolStatus;
  dateOnboarded: string;
  /** "semester" (2 per year) or "term" (3 per year) — spec section 6.3 */
  sessionStructure: SessionType;
  /** The platform-run Vacation Classes workspace is a tenant of kind "vacation" (spec section 49.1); there is one per country where it runs. */
  kind?: "school" | "vacation";
  /** Vacation Classes: SMS a student's guardian when they miss or leave a live class (spec section 49.1.8). */
  guardianAlerts?: GuardianAlertSettings;
  /** Vacation Classes: the coordinator's own words once a place is confirmed; null = the standard message (spec section 49.1.4.7). */
  registrationMessage?: { email: string | null; sms: string | null };
  /**
   * Parents and guardians may sign in and follow their wards (spec section 22.3).
   * Set by the Super Administrator when the school is onboarded; the school cannot change it.
   * Undefined means off.
   */
  parentAccess?: boolean;
  /**
   * Katon AI Tutor for the school's students (spec section 30.3). Set by the Super
   * Administrator; the school cannot change it. Undefined means off.
   */
  aiTutor?: boolean;
  /** Set by the Super Administrator; undefined means the categories' default (lib/promotion.ts). */
  progressionModel?: ProgressionModel;
  /**
   * The school's year groups, lowest first (spec section 22.4). The last one is the
   * school's only final year: students who complete it graduate. Undefined means the
   * categories' default ladder (lib/promotion.ts).
   */
  levels?: string[];
  /**
   * Headline counts for schools whose individual records aren't loaded in the
   * prototype. National/regional analytics aggregate these; the demo tenants
   * compute theirs from real records instead.
   */
  stats: SchoolStats;
}

export interface GuardianAlertSettings {
  enabled: boolean;
  /** Text the guardian if the student hasn't joined this many minutes after the class started. */
  lateAfterMinutes: number;
  /** Text the guardian if the student leaves and stays away this many minutes while the class is still on. */
  awayMinutes: number;
}

export interface SchoolBranding {
  /** Buttons, links and highlights, as #rrggbb. */
  primary?: string;
  /** Sidebar background, as #rrggbb; unset keeps the default light/dark sidebar. */
  sidebar?: string;
}

export interface ContentProtection {
  /** Students may download class recordings (default false: watch on the platform only). */
  recordingDownloads: boolean;
  /** Teachers may download their class recordings (default false: watch-only, unless allowed per teacher or by role). */
  teacherRecordingDownloads?: boolean;
  /** Students may download course documents (default true). */
  documentDownloads: boolean;
}

export interface SchoolStats {
  students: number;
  teachers: number;
  activeStudents: number;
  activeTeachers: number;
  liveClasses: number;
  assignments: number;
  quizzes: number;
  engagement: number;
}

export type SessionType = "semester" | "term" | "vacation";
export type SessionStatus = "active" | "upcoming" | "closed";

export interface AcademicYear {
  id: ID;
  schoolId: ID;
  name: string; // "2026/2027"
  startDate: string;
  endDate: string;
}

export interface AcademicSession {
  id: ID;
  schoolId: ID;
  academicYearId: ID;
  type: SessionType;
  name: string; // "Semester 1" / "Term 2"
  startDate: string;
  endDate: string;
  status: SessionStatus;
  /** Vacation Classes run in batches (cohorts); each batch is one session of the vacation workspace. */
  batch?: VacationBatch;
}

/** A vacation batch (spec section 49.1.7): registration window and, once closed, how it was wound up. */
export interface VacationBatch {
  number: number;
  /** Registration window (YYYY-MM-DD); registration is open between these dates. */
  registrationOpens?: string;
  registrationCloses?: string;
  closeout?: BatchCloseout;
  /** Teacher pay (spec section 49.1.5): pay per hour of live class held, unless a teacher has their own rate. */
  teacherHourlyRate?: number;
  /** Whether the public Vacation Classes page lists the batch's teachers; unset = yes. */
  showTeachers?: boolean;
  /** The fewest subjects a registration needs, compulsory ones included (spec section 49.1.3); unset = 1. */
  minSubjects?: number;
  /** A percentage added to every subject fee (spec section 49.1.3); unset = none. Families see only the fee with it. */
  markupPercent?: number;
  /** A price for a number of subjects instead of a fee for each (spec section 49.1.3), and those prices without the markup. */
  priceBy?: "subject" | "bundle";
  bundlePlans?: { classId: ID | null; extra: number; sizes: { subjects: number; price: number }[] }[];
  /** WhatsApp and Katon Chat groups students join once registered (spec section 49.1.4.5). */
  groupLinks?: import("@/lib/group-links").BatchGroupLink[];
}

export interface BatchCloseout {
  closedAt: string;
  closedBy: string;
  /** Students keep read-only access to this batch (recordings, grades) until then; null = no time limit. */
  accessUntil: string | null;
  studentsCompleted: number;
  unpaidCancelled: number;
  teachersReleased: number;
  teachersDeactivated: number;
  reportsSent: boolean;
  /** Batch whose registration the students were invited to. */
  invitedTo?: ID;
}

export type RecordStatus = "active" | "inactive";

/**
 * Platform catalogue (spec section 17.1): the programmes and subjects schools select
 * from, so names and codes are consistent across every tenant.
 */
/** Each country has its own catalogue (spec section 17.1); undefined means Ghana, the first country. */
export interface CatalogueProgramme {
  id: ID;
  countryId?: ID;
  name: string;
  code: string;
  description: string;
  active: boolean;
}

export interface CatalogueSubject {
  id: ID;
  countryId?: ID;
  name: string;
  code: string;
  description: string;
  category: "core" | "elective";
  /** Catalogue programme codes this elective usually belongs to. */
  programmeCodes: string[];
  /** The kinds of school that teach it; empty or missing for every kind. */
  schoolCategories?: SchoolType[];
  active: boolean;
}

/** A school's request for a programme/subject missing from the catalogue (spec section 17.2). */
export interface CatalogueRequest {
  id: ID;
  kind: "programme" | "subject";
  name: string;
  code: string;
  description: string;
  reason: string;
  schoolId: ID;
  requestedBy: ID; // user ID
  status: "pending" | "approved" | "declined";
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: ID;
  note?: string;
  catalogueId?: ID;
}

export interface Programme {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  catalogueId?: ID;
  name: string;
  code: string;
  description: string;
  status: RecordStatus;
  /** Vacation Classes: the row a year group for every programme belongs to, never one a student chooses (spec section 49.1.4). */
  coversAll?: boolean;
}

export interface SchoolClass {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  programmeId: ID;
  name: string;
  level: string;
  classTeacherId?: ID;
  capacity: number;
  status: RecordStatus;
  /** Cover picture (spec section 18): a data URL in the demo, a file address from cpback. */
  thumbnailUrl?: string;
  /** Vacation Classes: the programmes a year group for all programmes is offered to; empty or undefined for every one (spec section 49.1.4). */
  programmeIds?: ID[];
  /** Vacation Classes: the full class this one was made by itself to continue (spec section 49.1.4.2). */
  overflowOf?: ID;
  /** Vacation Classes: a teaching group of this year group, for subjects split by programme. Never listed as a class (spec section 49.1.5). */
  groupOf?: ID;
  /** Which programmes' students have which subject in this teaching group. */
  groupFor?: { subjectId: ID; programmeIds: ID[] }[];
}

export interface Subject {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  catalogueId?: ID;
  programmeId?: ID;
  name: string;
  code: string;
  description: string;
  color: string;
  /** Cover picture (spec section 19): a data URL in the demo, a file address from cpback. */
  thumbnailUrl?: string;
}

/** Teacher ↔ subject ↔ class (spec section 20). One row per class taught. */
export interface TeachingAssignment {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  subjectId: ID;
  classId: ID;
  teacherId: ID;
}

export type RoleKey = "super_admin" | "country_admin" | "school_admin" | "teacher" | "student" | string;

export interface Role {
  id: ID;
  key: RoleKey;
  name: string;
  description: string;
  /** Built-in roles can have permissions edited but cannot be deleted. */
  system: boolean;
  /** Platform roles are not scoped to a school. */
  scope: "platform" | "school";
  permissions: string[];
}

export interface User {
  id: ID;
  /** The parts joined (lib/names.ts), for display and search. Forms ask for the parts. */
  name: string;
  /** A person's name in parts, as forms ask for it. Absent on older demo records, which have only name. */
  firstName?: string;
  middleName?: string;
  lastName?: string;
  /** Absent for students who have none: they start with a sign-in slip instead (spec section 10.1). Never made up. */
  email?: string;
  /**
   * Platform username — generated by the system, unique platform-wide and never
   * changed; other products integrate against it (spec section 10.1). Filled in by the
   * store on insert.
   */
  username?: string;
  /** Those of Vacation Classes accounts joined with this one; they still sign in (spec section 10.1.1). */
  formerUsernames?: string[];
  /** The student has said whether they have a Vacation Classes account of their own to join with this one. */
  vacationLinkAsked?: boolean;
  phone?: string;
  /** Every user has exactly one role (spec section 9). */
  roleId: ID;
  /** null for platform-level users (Super Admin, country administrators, national officers). */
  schoolId: ID | null;
  /**
   * Platform users only: the one country they are limited to (spec section 9.2).
   * Set for country administrators; absent means every country.
   */
  countryId?: ID;
  status: "active" | "invited" | "disabled";
  /** Email alerts (e.g. a live class starting). Undefined means on. */
  emailNotifications?: boolean;
  lastActive?: string;
  /** When the account was made. Filled in by the store on insert. */
  createdAt?: string;
  avatarColor: string;
  /** Profile photo as a data URL in the demo, or a short-lived address on the server. */
  avatarUrl?: string;
}

/**
 * One-time code a student without an email uses to choose their first password
 * (spec section 10.1). The code itself is shown once, when it is issued. A user
 * has at most one.
 */
export interface ActivationCode {
  id: ID;
  userId: ID;
  codeHash: string;
  createdAt: string;
  expiresAt: string;
  issuedBy: ID | null;
  /** Wrong tries since it was issued; too many lock it. */
  attempts: number;
  usedAt?: string;
}

export type Gender = "M" | "F";

export interface Student {
  id: ID;
  userId: ID;
  schoolId: ID;
  studentNumber: string;
  /** School username: WAEC code, sequence within the admission year and the year, e.g. 0010712-0042-26 (matches the Student ID when that uses the WAEC code). Absent until the school has a WAEC code (spec section 10.1). */
  schoolUsername?: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  gender: Gender;
  dateOfBirth: string;
  guardianName: string;
  guardianPhone: string;
  /** The ID the school's own management system gave the student, if it uses one; unique within the school (spec section 22.1). */
  schoolSystemId?: string;
  /** The junior high exam number: 10 digits in Ghana (the JHS index number), or 14 in special cases, other formats elsewhere. Optional (lib/exam-number.ts). */
  jhsIndexNumber?: string;
  /** Year the student was admitted, e.g. 2026. */
  admissionYear?: number;
  /** JHS index + two-digit admission year (12 digits), or 14 digits already complete; unique platform-wide (lib/students.ts). */
  indexNumber?: string;
  /** `transferred`: moved to another school (spec section 22.6). The record stays here, read-only. */
  status: "active" | "withdrawn" | "graduated" | "transferred";
  /** Transfer out: the day the transfer took effect (YYYY-MM-DD) and the transfer. */
  transferredOn?: string;
  transferOutId?: ID;
  /** Transfer in: the transfer this record was admitted from. */
  transferInId?: ID;
  /** Graduation (spec section 22.4): the day the student completed the school, YYYY-MM-DD. */
  graduatedOn?: string;
  /** "Class of 2027". */
  cohortLabel?: string;
  /** Alumni keep read-only access until this day (YYYY-MM-DD); absent means none. */
  alumniAccessUntil?: string;
  /**
   * Katon360 Classroom Open recommendations (spec section 49.2): catalogue subject codes the
   * student is curious about beyond their own subjects, and own subjects they
   * don't want recommendations for.
   */
  moocInterests?: string[];
  moocHidden?: string[];
  createdAt: string;
}

export type GuardianRelationship = "mother" | "father" | "guardian" | "other";

/** A parent or guardian account linked to a student (spec section 22.3). One account can follow several wards. */
export interface GuardianLink {
  id: ID;
  schoolId: ID;
  /** The parent's user account (role "guardian"). */
  guardianUserId: ID;
  studentId: ID;
  relationship: GuardianRelationship;
  createdAt: string;
}

/** Student ↔ class placement for a given session: the class they are in now. Earlier classes of the session are in ClassMove. */
export interface ClassPlacement {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  studentId: ID;
  classId: ID;
}

/**
 * A student moved to another class part-way through a session (spec section 22.5).
 * Work due before `movedOn` counts in the old class, work due from it in the new one.
 */
export interface ClassMove {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  studentId: ID;
  fromClassId: ID;
  toClassId: ID;
  /** The student's first day in the new class (YYYY-MM-DD). */
  movedOn: string;
  reason?: string;
  createdAt: string;
  createdBy: ID;
}

/**
 * A subject registration a student had in a class they have since moved out of
 * (spec section 22.5). Kept so their earlier work still counts in that class's
 * gradebook and on their record.
 */
export interface PastEnrollment extends Enrollment {
  /** The day they moved out (YYYY-MM-DD): work due before it counts. */
  until: string;
  /** None when only the subject's teaching group changed (spec section 49.1.5). */
  moveId?: ID;
}

/** One session of a transfer transcript: what the sending school shares (spec section 22.6). */
export interface TranscriptSession {
  session: string;
  className: string;
  subjects: { name: string; percent: number | null; grade?: string }[];
  /** Share of finished live classes attended, 0–100. */
  liveAttendance: number | null;
}

/**
 * A student moving to another school (spec section 22.6). The sending school
 * releases them with a one-time transfer code; the receiving school enters it
 * to admit them, which creates its own student record for the same account.
 */
/** A student's conversation with Katon AI Tutor about one subject (spec section 30.3); one per course. Private to the student. */
export interface TutorChat {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  studentId: ID;
  courseId: ID;
  /** Asked before the first chat in the subject (spec section 30.3.1). */
  confidence?: TutorConfidence;
  /** In the student's own words: what they find hard in the subject. */
  struggles?: string;
  createdAt: string;
  updatedAt: string;
}

/** What a student told Katon AI Tutor about how they learn; asked once, for every subject (spec section 30.3.1). */
export interface TutorProfile {
  id: ID;
  schoolId: ID;
  studentId: ID;
  style: TutorStyle;
  goal: TutorGoal;
  createdAt: string;
  updatedAt: string;
}

export interface TutorMessage {
  id: ID;
  chatId: ID;
  role: "student" | "tutor";
  text: string;
  /** The tutor's reply type: explain, hint, answer, quiz, help or off_topic. */
  kind?: string;
  /** Lessons and work the reply points to. */
  refs?: { kind: "lesson" | "work"; id: ID; title: string; href: string }[];
  /** Which engine wrote a tutor reply: "stand-in" on the device, or the model behind the server. */
  engine?: string;
  createdAt: string;
}

export interface StudentTransfer {
  id: ID;
  userId: ID;
  fromSchoolId: ID;
  fromStudentId: ID;
  /** The receiving school when it is on the platform; only that school can use the code. */
  toSchoolId?: ID;
  toSchoolName: string;
  /** The day the transfer takes effect (YYYY-MM-DD): work due from it no longer counts at the sending school. */
  transferredOn: string;
  reason?: string;
  /** The class they were in when they left. */
  lastClassName?: string;
  /** Only the hash is kept; a lost slip means issuing a new code. */
  codeHash: string;
  codeExpiresAt: string;
  /** Wrong dates of birth with the right code; too many lock it. */
  attempts: number;
  status: "pending" | "accepted" | "cancelled";
  /** Shared with the receiving school only when the sending school chose to include it. */
  transcript?: TranscriptSession[];
  /** What cancelling puts back on the account. */
  previousUserStatus: "active" | "invited" | "disabled";
  createdAt: string;
  createdBy: ID;
  acceptedAt?: string;
  acceptedBy?: ID;
  /** The receiving school's record. */
  toStudentId?: ID;
  cancelledAt?: string;
  cancelledBy?: ID;
}

export interface Teacher {
  id: ID;
  userId: ID;
  schoolId: ID;
  /** Staff ID collected from the teacher; also a sign-in name (spec section 10.1). */
  staffNumber: string;
  title: "Mr." | "Mrs." | "Ms." | "Dr." | "Rev.";
  firstName: string;
  middleName?: string;
  lastName: string;
  gender: Gender;
  specialization: string;
  phone: string;
  status: "active" | "on_leave" | "inactive";
  /** Granted by a school administrator: this teacher may download class recordings (default: watch-only). */
  canDownloadRecordings?: boolean;
}

export type PromotionOutcome = "promote" | "repeat" | "graduate" | "leave";

/**
 * Moving a school's students into a new academic year (spec section 22.4): every
 * student of the source session gets an outcome. Nothing in the source session
 * changes; the run creates class places and subject registrations in the target
 * session, and can be undone until that session becomes active.
 */
export interface PromotionRun {
  id: ID;
  schoolId: ID;
  fromSessionId: ID;
  toSessionId: ID;
  status: "applied" | "undone";
  /** For the students who graduate in this run. */
  graduatedOn?: string;
  cohortLabel?: string;
  alumniAccessUntil?: string;
  outcomes: PromotionStudentOutcome[];
  createdAt: string;
  createdBy: ID;
  undoneAt?: string;
  undoneBy?: ID;
}

export interface PromotionStudentOutcome {
  studentId: ID;
  fromClassId: ID;
  outcome: PromotionOutcome;
  /** The class in the target session (promote and repeat). */
  toClassId?: ID;
  /** What undo puts back. */
  previousStatus: Student["status"];
  previousUserStatus: User["status"];
}

/** Student subject registration (spec section 21). */
export interface Enrollment {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  studentId: ID;
  classId: ID;
  subjectId: ID;
  enrolledAt: string;
  /**
   * Set when the student joined the class part-way through the session, by a class
   * change or a transfer (YYYY-MM-DD): work due before this day doesn't count for them.
   */
  from?: string;
  /** Set when the student transferred to another school part-way through (spec section 22.6): work due from this day doesn't count. */
  until?: string;
}

/** A course is one subject taught to one class in one session (spec section 24). */
export interface Course {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  subjectId: ID;
  classId: ID;
  teacherId: ID;
  title: string;
  description: string;
  /** What the teacher calls the course's sections (Moodle-style). Defaults to "Section". */
  sectionLabel?: SectionLabel;
}

export type SectionLabel = "Section" | "Module" | "Topic" | "Week" | "Unit";

/** A course section (Moodle's "section" / "topic"): a titled group of content items. */
export interface CourseModule {
  id: ID;
  courseId: ID;
  title: string;
  description: string;
  order: number;
  published: boolean;
  /** With `published`, students see it only from this time (scheduled release). */
  availableFrom?: string;
}

export type ContentType =
  | "text"
  | "video"
  | "assignment"
  | "quiz"
  | "assessment"
  | "link"
  | "document"
  | "live"
  | "recording"
  | "scorm";

export interface ContentItem {
  id: ID;
  moduleId: ID;
  courseId: ID;
  type: ContentType;
  title: string;
  description: string;
  body?: string;
  url?: string;
  fileName?: string;
  fileSize?: number;
  durationMinutes?: number;
  /** Links an item to an Assessment / LiveSession / Recording record. */
  refId?: ID;
  order: number;
  published: boolean;
  /** With `published`, students see it only from this time (scheduled release). */
  availableFrom?: string;
  /** SCORM package details, for type "scorm" (spec section 26.2). */
  scorm?: ScormPackageInfo;
  /** The video asset behind a video lesson that has (or had) interactive questions (spec section 26.3). */
  videoId?: ID;
  /**
   * The teacher's learning outcomes and learning indicators for this lesson
   * (spec section 25.2). For teachers and administrators only — never shown to students.
   */
  learningOutcomes?: string[];
  learningIndicators?: string[];
  /** When the outcomes/indicators were last saved, and by which user. */
  outcomesUpdatedAt?: string;
  outcomesUpdatedBy?: ID;
  createdAt: string;
}

/**
 * The Katon360 Classroom library (spec section 25.3): learning materials the Super
 * Administrator publishes for a catalogue subject at one level. Every class at
 * that level taking the subject — in every school — sees them inside its course.
 */
export interface LibraryTopic {
  id: ID;
  /** Catalogue subject code, e.g. "MATH" (spec section 17.1). */
  subjectCode: string;
  /** Level code: BASIC1–BASIC6, JHS1–JHS3, SHS1–SHS3. */
  level: string;
  title: string;
  description: string;
  order: number;
  published: boolean;
  createdAt: string;
}

/** Documents are one type; what kind (PDF, slides, Word…) comes from the file (spec section 26). */
export type LibraryMaterialType = "text" | "video" | "document" | "link";

export interface LibraryMaterial {
  id: ID;
  topicId: ID;
  type: LibraryMaterialType;
  title: string;
  description: string;
  body?: string;
  url?: string;
  fileName?: string;
  fileSize?: number;
  durationMinutes?: number;
  order: number;
  published: boolean;
  createdAt: string;
  createdBy?: ID;
}

export type ClassMaterialType = "video" | "document" | "link";

/**
 * A video, document or link for chosen classes (spec section 25.4). A school
 * administrator adds one for their school's classes; a country administrator
 * for classes in many of the country's schools (`ownerSchoolId` null).
 */
/** A country's grading scheme, or one school's own (spec section 38.2): exactly one of countryId and schoolId. */
export interface StoredGradingScheme extends GradingScheme {
  id: ID;
  countryId?: ID;
  schoolId?: ID;
}

export interface ClassMaterial {
  id: ID;
  countryId: ID;
  /** The school that added it; null when the country office did. */
  ownerSchoolId: ID | null;
  /** Catalogue subject code: the material also shows in that subject's course. */
  subjectCode?: string;
  type: ClassMaterialType;
  title: string;
  description: string;
  url?: string;
  fileName?: string;
  fileSize?: number;
  /** Classes in any of the schools; a school taking it off its classes removes its own. */
  classIds: ID[];
  createdAt: string;
  createdBy?: ID;
}

/** A SCORM 1.2 / 2004 package as read from its imsmanifest.xml (spec section 26.2). */
export interface ScormPackageInfo {
  version: "1.2" | "2004";
  versionLabel: string;
  identifier: string;
  scos: { id: string; title: string; href: string; isAsset?: boolean; masteryScore?: number; scaledPassingScore?: number; completionThreshold?: number; launchData?: string }[];
  /** On the server: the gradebook switch, and how many lessons (the lessons themselves come with the player). */
  countsInGradebook?: boolean;
  lessons?: number;
}

/**
 * One learner's SCORM run-time data for one SCO (spec section 26.2): the full CMI data
 * model as the package set it, plus the headline results the platform reports.
 */
export interface ScormAttempt {
  id: ID;
  contentId: ID;
  courseId: ID;
  schoolId: ID;
  studentId: ID;
  userId: ID;
  scoId: string;
  version: "1.2" | "2004";
  /** CMI element → value, exactly as stored by the SCO (cmi.core.lesson_status, cmi.suspend_data…). */
  cmi: Record<string, string>;
  /** Normalised results. */
  completion: "not attempted" | "incomplete" | "completed" | "unknown";
  success: "passed" | "failed" | "unknown";
  /** 0–100 when the SCO reported a score. */
  scorePercent?: number;
  totalSeconds: number;
  sessions: number;
  firstLaunchedAt: string;
  updatedAt: string;
  completedAt?: string;
}

export type AssessmentType = "quiz" | "assignment" | "test" | "project" | "examination";
export type QuestionType =
  | "mcq"
  | "multi_select"
  | "true_false"
  | "fill_blank"
  | "numeric"
  | "matching"
  | "ordering"
  | "drag_words"
  | "short_answer"
  | "long_answer"
  | "essay"
  | "file";

/** See lib/questions.ts for how each type is answered and marked. */
export interface Question {
  id: ID;
  type: QuestionType;
  prompt: string;
  marks: number;
  /** Choices (mcq, multi_select), or the items in their correct order (ordering). */
  options?: string[];
  /** Index into options for mcq; "true"/"false"; text for short/fill ("a|b" accepts either); a number for numeric. */
  answer?: string;
  /** Correct option indices (multi_select) or the word for each blank, in order (drag_words). */
  answers?: string[];
  /** Extra wrong words in the word bank (drag_words). */
  distractors?: string[];
  /** Accepted ± difference for numeric answers. */
  tolerance?: number;
  /** Picture shown with the question (data URL in the prototype; a storage URL in production). */
  image?: string;
  /** Description of the picture for screen readers. */
  imageAlt?: string;
  /** Picture for each option (mcq, multi_select), parallel to `options`; an option may be picture-only. */
  optionImages?: (string | null)[];
  pairs?: { left: string; right: string }[];
  /** On the server: the stored picture behind `image`, sent back to keep it (a new picture is sent as a data URL). */
  imageFileId?: ID;
  /** A student's copy on the server (drag_words): the word bank, already shuffled, in place of answers and distractors. */
  bank?: string[];
  /** The question in the bank this one was copied from, unchanged since (spec section 37.3). */
  bankId?: ID;
}

export type Difficulty = "easy" | "medium" | "hard";

/** A question kept to use again (spec section 37.3). It belongs to a subject, by its code, so it stays from session to session. */
export interface BankQuestion {
  id: ID;
  schoolId: ID;
  ownerUserId: ID;
  subjectCode: string;
  subjectName: string;
  level?: string;
  topic?: string;
  difficulty: Difficulty;
  /** With the school's other teachers of the subject. */
  shared: boolean;
  question: Question;
  createdAt: string;
}

export interface Assessment {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  courseId: ID;
  subjectId: ID;
  classId: ID;
  teacherId: ID;
  title: string;
  description: string;
  type: AssessmentType;
  totalMarks: number;
  durationMinutes?: number;
  dueDate: string;
  status: "draft" | "published" | "closed";
  questions: Question[];
  /** Each student sees the questions in their own order. */
  shuffleQuestions?: boolean;
  /** Each student sees multiple choice / multiple select options in their own order. */
  shuffleOptions?: boolean;
  /** Set when this grade item records the score of a SCORM package (spec section 26.2); it has no questions of its own. */
  scormContentId?: ID;
  createdAt: string;
}

export interface Submission {
  id: ID;
  assessmentId: ID;
  studentId: ID;
  submittedAt: string;
  answers: Record<ID, string>;
  fileName?: string;
  text?: string;
  /** Auto-marked score for objective questions; null until graded. */
  score: number | null;
  feedback?: string;
  /** The teacher's marks on the student's PDF or picture (spec section 37.2); shown to the student once graded. */
  marks?: DocumentMark[];
  gradedAt?: string;
  status: "submitted" | "graded" | "late";
}

/**
 * A mark a teacher puts on a submitted document: a comment on a spot or an area,
 * or a tick or cross. Places are fractions of the page (0–1), so marks stay put
 * at any size.
 */
export interface DocumentMark {
  id: ID;
  /** 1-based page of the document; a picture has one page. */
  page: number;
  x: number;
  y: number;
  /** An area comment's size; a spot comment, tick or cross has none. */
  w?: number;
  h?: number;
  kind: "comment" | "tick" | "cross";
  text?: string;
  createdAt: string;
}

export type LiveStatus = "scheduled" | "live" | "ended" | "cancelled";

export interface LiveSession {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  courseId: ID;
  subjectId: ID;
  classId: ID;
  teacherId: ID;
  title: string;
  /** What the class covers and how students should prepare (shown in the lobby and class lists). */
  description?: string;
  scheduledAt: string;
  /** Planned length; the scheduler sets it from the chosen start and end times. */
  durationMinutes: number;
  /** Minutes the teacher added while the class ran; the planned length stays as it was. */
  extendedMinutes?: number;
  status: LiveStatus;
  startedAt?: string;
  endedAt?: string;
  recordingId?: ID;
  waitingRoom: boolean;
  /** What members (students) may do in the room; the host can change these during class. Defaults: both allowed. */
  controls?: LiveControls;
  /** Users the host removed. They can't rejoin until the host lets them back in. */
  removedUserIds?: ID[];
  /** Breaks taken during the class. Not counted in class length, recording or attendance minutes. */
  pauses?: { from: string; to: string }[];
  /** Set while the class is paused for a break; `pausedUntil` is when the teacher expects to resume. */
  pausedAt?: string | null;
  pausedUntil?: string | null;
  /** A class continued in several sittings: part number, and the part it continues. */
  part?: number;
  continuationOf?: ID;
  continuedBy?: ID;
  /** Breakout rounds held during the class. */
  breakouts?: { startedAt: string; endedAt: string; groups: number }[];
}

export interface LiveControls {
  /** Members may turn their camera on. Turning this off stops every member's video. */
  allowVideo: boolean;
  /** Members may unmute themselves. The host can still mute anyone. */
  allowUnmute: boolean;
}

export interface Recording {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  liveSessionId: ID;
  courseId: ID;
  classId: ID;
  subjectId: ID;
  teacherId: ID;
  title: string;
  date: string;
  durationSeconds: number;
  sizeMb: number;
  status: "processing" | "ready";
  views: number;
  url: string;
}

export type AttendanceStatus = "present" | "late" | "absent" | "excused";

export interface AttendanceRecord {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  classId: ID;
  studentId: ID;
  date: string;
  kind: "physical" | "live" | "activity";
  liveSessionId?: ID;
  /** Live classes: first join and last leave. */
  joinTime?: string;
  leaveTime?: string;
  /** Live classes: minutes actually in the room (sum of all segments). */
  durationMinutes?: number;
  /** Live classes: each time the student was in the room, when they dropped out and rejoined. */
  segments?: { joinTime: string; leaveTime: string }[];
  status: AttendanceStatus;
}

export type NotificationKind =
  | "assignment"
  | "quiz"
  | "material"
  | "live_upcoming"
  | "live_starting"
  | "graded"
  | "announcement"
  | "recording"
  | "meeting"
  | "system";

export interface AppNotification {
  id: ID;
  /** Target user; null + schoolId = broadcast to a school. */
  userId: ID | null;
  schoolId: ID | null;
  kind: NotificationKind;
  title: string;
  body: string;
  href?: string;
  createdAt: string;
  readBy: ID[];
  /** Who deleted a whole-school one from their own list; it stays for everyone else. */
  hiddenBy?: ID[];
}

/**
 * An email the platform sent. The prototype has no mail server, so this is
 * the outbox the Laravel backend will hand to its mailer.
 */
export interface EmailMessage {
  id: ID;
  userId: ID;
  schoolId: ID | null;
  to: string;
  subject: string;
  body: string;
  kind: NotificationKind;
  href?: string;
  sentAt: string;
}

/**
 * An SMS the platform sent (spec section 49.1.8). The prototype has no SMS
 * gateway, so this is the outbox the backend hands to its SMS provider.
 */
export interface SmsMessage {
  id: ID;
  schoolId: ID;
  studentId: ID;
  /** Absent for a sign-in code. */
  liveSessionId?: ID;
  kind: "live_absent" | "live_left_early" | "signin_code";
  to: string;
  /** A sign-in code is blanked out here: it is only in the text itself. */
  body: string;
  sentAt: string;
  status: "sent" | "failed";
}

/** Direct messages (spec section 41.2). Participants always share a school. */
export interface Conversation {
  id: ID;
  schoolId: ID | null;
  participantIds: ID[]; // user IDs
  subject?: string;
  createdAt: string;
  lastMessageAt: string;
  /** People who get no unread count for it. */
  mutedBy?: ID[];
  /** People who took it off their list. A new message from the other person puts it back. */
  hiddenBy?: ID[];
}

/** A file sent in a message. The file itself is kept by lib/file-registry.ts under this id. */
export interface ChatAttachment {
  id: ID;
  name: string;
  mime: string;
  size: number;
  /** On the server: the message it was sent in, which a file is opened through. */
  messageId?: ID;
}

export interface Message {
  id: ID;
  conversationId: ID;
  senderId: ID;
  /** Text with **bold**, *italic*, `code`, lists and links. May be empty when there are files, a call or a meeting. */
  body: string;
  sentAt: string;
  readBy: ID[];
  attachments?: ChatAttachment[];
  replyToId?: ID;
  reactions?: { userId: ID; emoji: string }[];
  /** Pinned for everyone in the conversation. */
  pinnedAt?: string;
  /** A call the sender made: how it ended and how long it lasted. */
  call?: { status: "completed" | "missed"; seconds: number };
  /** The meeting this message announces (ChatMeeting). */
  meetingId?: ID;
}

/**
 * A meeting arranged in a conversation (spec section 41.2.2): a parent or student
 * with a teacher, or any two people who can message each other. Whoever didn't
 * propose the current time answers it.
 */
export interface ChatMeeting {
  id: ID;
  schoolId: ID | null;
  conversationId: ID;
  requestedBy: ID;
  /** Who has to answer the time on offer. Changes sides when another time is suggested. */
  awaitingId: ID;
  title: string;
  note?: string;
  /** The child a parent's meeting is about. */
  studentId?: ID;
  /** The child's name, as the server sends it. */
  studentName?: string;
  startsAt: string;
  minutes: number;
  place: "online" | "school";
  status: "requested" | "accepted" | "declined" | "cancelled";
  /** Why it was declined or cancelled. */
  reason?: string;
  createdAt: string;
}

/** When a member of staff takes meetings each week; parents and students pick from the free times (spec section 41.2.2). */
export interface MeetingHours {
  id: ID;
  schoolId: ID;
  userId: ID;
  /** Day of the week (0 = Sunday) with a start and end in the school's time, "14:00". */
  windows: { day: number; from: string; to: string }[];
  /** Length of each meeting. */
  minutes: number;
}

/**
 * Forums are one per course — i.e. per subject × class × session (spec section 41.3) —
 * so `courseId` is the forum. Access = teaching or being enrolled in that course.
 */
export interface ForumThread {
  id: ID;
  courseId: ID;
  schoolId: ID;
  sessionId: ID;
  authorId: ID; // user ID
  title: string;
  body: string;
  createdAt: string;
  lastActivityAt: string;
  pinned: boolean;
  locked: boolean;
  isQuestion: boolean;
  acceptedPostId?: ID;
  readBy: ID[];
}

export interface ForumPost {
  id: ID;
  threadId: ID;
  authorId: ID;
  body: string;
  createdAt: string;
}

export interface Announcement {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  courseId?: ID;
  authorId: ID;
  title: string;
  body: string;
  createdAt: string;
}

export interface SchoolEvent {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  title: string;
  date: string;
  kind: "event" | "holiday" | "exam";
}

export interface AuditLog {
  id: ID;
  at: string;
  actorId: ID;
  actorName: string;
  schoolId: ID | null;
  action: string;
  target: string;
  category: "school" | "user" | "academic" | "rbac" | "lms" | "assessment" | "live" | "system";
}

// ------------------------------------------------------------------ Vacation Classes (spec section 49.1)

/** Fee for one subject in a vacation session. */
export interface VacationPrice {
  id: ID;
  sessionId: ID;
  subjectId: ID;
  fee: number; // GHS
  /** Vacation classes (levels) this subject is offered to. */
  classIds: ID[];
  /** Every registration in those classes includes it, at this fee, whatever bundle or subjects they pick (spec section 49.1.3). */
  compulsory?: boolean;
  /** Set when the batch prices by the number of subjects: true takes no place in a bundle; false with no fee isn't on offer by subject. */
  free?: boolean;
  /** What a dearer subject adds to the price of a bundle. */
  surcharge?: number;
}

/** A set of subjects sold together. Its price is the sum of its subjects' fees (spec section 49.1.3). */
export interface VacationBundle {
  id: ID;
  sessionId: ID;
  name: string;
  description: string;
  /** Class (level cohort) the bundle is for; empty = any level. */
  classIds: ID[];
  subjectIds: ID[];
  /** The sum of its subjects' fees when last saved; read it through quote(), which works it out from today's fees. */
  price: number; // GHS
  active: boolean;
  featured: boolean;
  /** Deleted by the coordinator; kept so students who chose it still have its name. */
  deletedAt?: string;
}

/** Mobile money differs by country (spec section 49.1.3): MTN, Telecel and AirtelTigo in Ghana; M-Pesa, e-Mola and mKesh in Mozambique. */
export type PaymentMethod = "momo_mtn" | "momo_telecel" | "momo_airteltigo" | "mpesa" | "emola" | "mkesh" | "card" | "cash";

/** An incentive for a vacation batch, such as free internet data (spec section 49.1.6). */
/** A student's own referral code, or one the coordinator made (spec section 49.1.4.6). */
export interface VacationReferralCode {
  id: ID;
  schoolId: ID;
  code: string;
  /** The student it belongs to. */
  userId?: ID;
  /** Who it is for, when the coordinator made it. */
  name?: string;
  active: boolean;
  createdAt: string;
}

export interface VacationIncentive {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  name: string;
  kind: "data" | "other";
  quantity?: number;
  unit?: string;
  description?: string;
  active: boolean;
  createdAt: string;
}

/** One teacher's own hourly rate for a vacation batch (spec section 49.1.5). */
export interface VacationTeacherRate {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  teacherId: ID;
  hourlyRate: number;
}

export type TeacherPayMethod = "mobile_money" | "bank" | "cash" | "other";

/** Money paid to a vacation teacher for a batch, recorded by hand. */
export interface VacationTeacherPayout {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  teacherId: ID;
  amount: number;
  method: TeacherPayMethod;
  reference?: string;
  note?: string;
  /** YYYY-MM-DD */
  paidOn: string;
  recordedBy?: string;
  createdAt: string;
}

/** Who is owed or has received a vacation incentive. */
export interface VacationIncentiveAward {
  id: ID;
  schoolId: ID;
  incentiveId: ID;
  registrationId: ID;
  studentId: ID;
  status: "pending" | "issued" | "cancelled";
  reference?: string;
  note?: string;
  issuedAt?: string;
  issuedBy?: ID;
  createdAt: string;
}

export interface VacationRegistration {
  id: ID;
  sessionId: ID;
  userId: ID;
  /** Student record inside the vacation workspace. */
  studentId: ID;
  classId: ID;
  /** The student's own programme, when their year group has programmes (spec section 49.1.4). */
  programmeId?: ID;
  bundleId?: ID;
  /** How many subjects were paid for as a bundle, in a batch that prices by the number of subjects. */
  bundleSize?: number;
  subjectIds: ID[];
  amount: number;
  status: "awaiting_payment" | "paid" | "cancelled" | "refunded";
  /** "existing" = already had an account (school-onboarded or earlier vacation). */
  source: "existing" | "new";
  homeSchoolId?: ID;
  homeSchoolName?: string;
  /** Level of the student's current school (new students state it; existing ones inherit it). */
  homeSchoolType?: SchoolType;
  createdAt: string;
  payment?: { method: PaymentMethod; reference: string; paidAt: string; phone?: string; last4?: string };
  /** Subjects added after paying, each lot with its own payment (spec section 49.1.4.8). They are in subjectIds and amount too. */
  additions?: { id: ID; subjectIds: ID[]; amount: number; addedAt: string; payment?: { method: PaymentMethod; reference: string; paidAt: string; phone?: string; last4?: string } }[];
  /** Who referred them, and how they heard about us (spec section 49.1.4.6). */
  referralCodeId?: ID;
  heardFrom?: string;
  heardFromOther?: string;
}

export interface LessonProgress {
  studentId: ID;
  contentId: ID;
  completedAt: string;
}

export interface PlatformSettings {
  platformName: string;
  supportEmail: string;
  allowSelfRegistration: boolean;
  maintenanceMode: boolean;
  maxUploadMb: number;
  /** The largest class capacity a school may set (spec section 18). Undefined (older demo data) means 200. */
  maxClassCapacity?: number;
  /** The same for a Vacation Classes workspace, whose classes are much larger. Undefined means 1000. */
  maxVacationClassCapacity?: number;
  recordingRetentionDays: number;
  /** Students see subject-matched courses from Katon360 Classroom Open (spec section 49.2). Undefined means on. */
  moocRecommendations?: boolean;
  /**
   * Countries where Vacation Classes run (spec section 49.1.0). Each has its own vacation workspace.
   * Turning a country off takes it off the public page and stops new registrations; nothing is deleted.
   * Undefined means Ghana only.
   */
  vacationCountries?: ID[];
}

// ---------------------------------------------------------------- whiteboard / flip charts (spec section 32)

export type StrokeKind = "pen" | "line" | "arrow" | "rect" | "ellipse" | "triangle" | "text" | "math" | "graph" | "image";

/** One item on the whiteboard: a pen stroke, a shape, a text label, a graph or a picture. */
export interface Stroke {
  id: string;
  /** User who drew it. */
  by: string;
  /** Default "pen". */
  kind?: StrokeKind;
  color: string;
  /** Line width (or text size) per 1000 px of board width, so boards of any size match. */
  size: number;
  eraser?: boolean;
  /** A see-through highlighter stroke (pen only). */
  highlight?: boolean;
  /**
   * In 0–1 board coordinates (the board is 16:9): pen — x0, y0, x1, y1…;
   * shapes — the two corners of the drag; text and maths — top-left; graph and
   * picture — x, y, width, height of its box.
   */
  pts: number[];
  text?: string;
  /** LaTeX for a "math" item. */
  tex?: string;
  graph?: GraphSpec;
  /**
   * An "image" item's picture. The prototype keeps it as a data URL;
   * production uploads it and keeps the file's address.
   */
  src?: string;
}

/** A whiteboard (flip chart) page. */
export interface BoardPage {
  id: string;
  strokes: Stroke[];
  /** A document page or picture under the annotations (e.g. an imported PDF page). */
  background?: PageBackground;
}

/**
 * The picture a page is drawn on (spec section 32 annotate PDFs). The prototype keeps
 * it as a JPEG data URL; production stores it and keeps the link.
 */
export interface PageBackground {
  url: string;
  /** Pixel size, for fitting it on the 16:9 board. */
  w: number;
  h: number;
  /** Where it came from, e.g. "worksheet.pdf · page 3 (top half)". */
  label?: string;
}

/**
 * A teacher's saved flip chart: whiteboard pages kept as editable items, so
 * they can be reopened in another class and carried on.
 */
export interface FlipChart {
  id: ID;
  schoolId: ID;
  /** The teacher's user id. */
  ownerUserId: ID;
  title: string;
  subjectId?: ID;
  pages: BoardPage[];
  /** The live class it was last saved from. */
  sourceLiveId?: ID;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Interactive video (spec section 26.3). The video is an ordinary asset; its
// questions are timestamped records in an interaction set, one set per lesson
// and version. Nothing is burnt into the file. Logic: lib/interactive-video/.
// ---------------------------------------------------------------------------

export type VideoProvider = "file" | "youtube" | "vimeo";

export interface VideoCaptionTrack {
  /** BCP 47 language: "en", "fr"… */
  language: string;
  label: string;
  /** A WebVTT file. */
  url: string;
  isDefault?: boolean;
}

/** A video lessons can use. Owned by one school; any of its courses can reuse it. */
export interface VideoAsset {
  id: ID;
  schoolId: ID;
  title: string;
  description?: string;
  provider: VideoProvider;
  /** The file's address, or the YouTube / Vimeo link. */
  url: string;
  /** The YouTube / Vimeo video id. */
  providerRef?: string;
  /** Interaction timestamps are checked against it. */
  durationSeconds: number;
  thumbnailUrl?: string;
  captions?: VideoCaptionTrack[];
  /** What is said in the video: read by question suggestion, shown to students as a transcript. */
  transcript?: string;
  createdBy?: ID;
  createdAt: string;
}

export type InteractionSetStatus = "draft" | "published" | "archived";

/** The questions one lesson puts on its video. Drafts are edited; publishing archives the previous version. */
export interface VideoInteractionSet {
  id: ID;
  schoolId: ID;
  courseId: ID;
  contentId: ID;
  videoId: ID;
  version: number;
  status: InteractionSetStatus;
  /** Students can't seek past a required question they haven't answered. */
  preventSkipping: boolean;
  /** How much of the video must be watched (with every required question answered) to complete the lesson. */
  completionPercent: number;
  /** The version this draft was copied from. */
  basedOnSetId?: ID;
  createdBy?: ID;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  publishedBy?: ID;
}

export type VideoInteractionType = "mcq" | "true_false" | "multi_select" | "poll" | "short_answer";
export type InteractionDisplay = "center" | "bottom" | "side";

export interface VideoInteractionOption {
  id: ID;
  text: string;
  /** Always false for polls. */
  correct: boolean;
  /** Why this option is right or wrong. */
  feedback?: string;
}

/** One question, poll or checkpoint at a moment in the video. */
export interface VideoInteraction {
  id: ID;
  setId: ID;
  type: VideoInteractionType;
  /** Seconds from the start: 0 to the video's duration. */
  timestamp: number;
  /** Order among interactions at the same moment. */
  order: number;
  /** Overlay heading; "Quick check" when empty. */
  title?: string;
  question: string;
  description?: string;
  /** Answer options. True / false has two: True and False. */
  options: VideoInteractionOption[];
  /** Short answer: what the teacher looks for when reviewing. */
  modelAnswer?: string;
  /** Shown with the feedback. */
  explanation?: string;
  /** 0 for polls. */
  points: number;
  required: boolean;
  allowRetry: boolean;
  /** null = unlimited. Ignored when retry is off (one attempt). */
  maxAttempts: number | null;
  showFeedback: boolean;
  pauseVideo: boolean;
  /** Carry on playing after the answer, without a "Continue" button. */
  resumeAfterSubmit: boolean;
  displayPosition: InteractionDisplay;
  /** AI suggestions get here only once a teacher accepts them. */
  source: "teacher" | "ai";
  /** The concept or learning outcome it checks, for mastery and review later. */
  concept?: string;
}

/** A student's answer: option ids for choice types and polls, text for short answer. */
export interface VideoInteractionResponse {
  optionIds?: ID[];
  text?: string;
}

/** One submitted answer, scored by the platform (never by what the browser claims). */
export interface VideoInteractionAttempt {
  id: ID;
  schoolId: ID;
  setId: ID;
  interactionId: ID;
  studentId: ID;
  /** From 1, per student and question. */
  attemptNumber: number;
  /** Made once per answer by the browser and resent on retry, so a double submit lands on one attempt. */
  clientAttemptId: string;
  response: VideoInteractionResponse;
  /** null for polls, and for short answers until reviewed. */
  correct: boolean | null;
  pointsEarned: number | null;
  pointsPossible: number;
  review: "auto" | "pending" | "reviewed";
  reviewedBy?: ID;
  reviewedAt?: string;
  reviewFeedback?: string;
  /** Where the student was in the video. */
  videoSeconds?: number;
  responseMs?: number;
  startedAt?: string;
  submittedAt: string;
}

/** One student's progress through one version of a lesson's questions. */
export interface VideoProgress {
  id: ID;
  schoolId: ID;
  setId: ID;
  contentId: ID;
  studentId: ID;
  startedAt: string;
  /** Where "Resume" starts, in seconds. */
  lastPosition: number;
  furthestPosition: number;
  /** Time spent playing, rewatches included. */
  watchSeconds: number;
  /** Parts actually played, as merged [start, end] pairs in seconds. */
  watchedRanges: [number, number][];
  completionPercent: number;
  /** Questions that reached the screen, and optional ones the student skipped. */
  encountered: ID[];
  skipped: ID[];
  status: "in_progress" | "completed";
  completedAt?: string;
  lastActivityAt: string;
}

/** A question a generator (an AI reading the transcript) suggested. A teacher must accept it. */
export interface VideoAiSuggestion {
  id: ID;
  schoolId: ID;
  videoId: ID;
  setId?: ID;
  generator: string;
  status: "pending" | "accepted" | "dismissed";
  suggestion: Omit<VideoInteraction, "id" | "setId" | "order" | "source">;
  /** The part of the transcript it came from. */
  rationale?: string;
  requestedBy?: ID;
  decidedBy?: ID;
  decidedAt?: string;
  acceptedAsId?: ID;
  createdAt: string;
}

/**
 * xAPI-style learning event ("student answered question"), written with attempts
 * and progress. The feed a mastery model and spaced-repetition review will use.
 */
export interface LearningEvent {
  id: ID;
  schoolId: ID;
  studentId: ID;
  courseId?: ID;
  contentId?: ID;
  verb: "started" | "answered" | "skipped" | "reviewed" | "completed";
  objectType: "video" | "video_interaction";
  objectId: ID;
  concept?: string;
  correct?: boolean | null;
  score?: number | null;
  maxScore?: number;
  attemptNumber?: number;
  responseMs?: number;
  at: string;
}
