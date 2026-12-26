import type { DB } from "@/lib/data/seed";
import type { Enrollment, ID, PastEnrollment, SchoolClass } from "@/lib/types";

/**
 * A Vacation Classes subject shared between teachers by programme (spec section
 * 49.1.5; cpback TeachingGroups). Students stay in their year group; only their
 * registration for that subject points to a teaching group, which has its own
 * course, live classes and marks and is never listed as a class.
 */

const NAME_MAX = 60;

/** Classes people see and count: not teaching groups. */
export const realClasses = <T extends Pick<SchoolClass, "groupOf">>(classes: T[]): T[] => classes.filter((c) => !c.groupOf);

/** "SHS 1 – General Science, Home Economics", or with codes when that is too long. */
export function groupName(className: string, programmes: { name: string; code: string }[]): string {
  const sorted = [...programmes].sort((a, b) => a.name.localeCompare(b.name));
  const full = `${className} – ${sorted.map((p) => p.name).join(", ")}`;
  return full.length <= NAME_MAX ? full : `${className} – ${sorted.map((p) => p.code).join(", ")}`.slice(0, NAME_MAX);
}

/** The class a student has the subject in: their programme's teaching group, or the year group itself. */
export function classForSubject(classes: SchoolClass[], homeId: ID, subjectId: ID, programmeId: ID | undefined): ID {
  if (!programmeId) return homeId;
  return classes.find((c) => c.groupOf === homeId && c.groupFor?.some((g) => g.subjectId === subjectId && g.programmeIds.includes(programmeId)))?.id ?? homeId;
}

type Data = Pick<DB, "classes" | "placements" | "enrollments" | "pastEnrollments" | "vacationRegistrations">;

/**
 * Puts each student's registrations where their programme has them. In a batch
 * that has started, the one left behind is kept as a past one, so work done
 * there stays with the student. Null when nothing changes.
 */
export function settled(db: Data, session: { id: ID; startDate: string }, studentIds: ID[], today: string): Pick<DB, "enrollments" | "pastEnrollments"> | null {
  const groups = new Set(db.classes.filter((c) => c.sessionId === session.id && c.groupOf).map((c) => c.id));
  if (groups.size === 0) return null;
  const who = new Set(studentIds);
  const home = new Map(db.placements.filter((p) => p.sessionId === session.id).map((p) => [p.studentId, p.classId]));
  const programme = new Map(db.vacationRegistrations.filter((r) => r.sessionId === session.id).map((r) => [r.studentId, r.programmeId]));
  const past: PastEnrollment[] = [];
  let changed = false;
  const enrollments = db.enrollments.map((e): Enrollment => {
    const at = home.get(e.studentId);
    if (e.sessionId !== session.id || !who.has(e.studentId) || !at || (e.classId !== at && !groups.has(e.classId))) return e;
    const classId = classForSubject(db.classes, at, e.subjectId, programme.get(e.studentId));
    if (classId === e.classId) return e;
    changed = true;
    if (today <= session.startDate || e.enrolledAt.slice(0, 10) >= today) return { ...e, classId };
    past.push({ ...e, id: `${e.id}_${past.length}_${Date.now().toString(36)}`, until: today });
    return { ...e, classId, from: today, enrolledAt: new Date().toISOString() };
  });
  return changed ? { enrollments, pastEnrollments: [...db.pastEnrollments, ...past] } : null;
}
