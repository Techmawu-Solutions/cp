import type { DB } from "@/lib/data/seed";
import type { ID, SchoolClass } from "@/lib/types";

/**
 * When a Vacation Classes class is full, the student goes to the next one for
 * the same year group and programme, made when there is none (spec section
 * 49.1.4.2; cpback OverflowClasses). The demo keeps prices on the first class
 * only: `overflowOf` says which one a made class continues.
 */

const NAME_MAX = 60;

/** SCI 1 is followed by SCI 2; a class without a number of its own ("SHS 1A", or "SHS 1", where the number is the year group) is followed by "SHS 1 – Group 2". */
export function nextClassName(name: string, level: string, taken: string[]): string {
  const used = new Set(taken.map((t) => t.toLowerCase()));
  const m = name.toLowerCase().endsWith(level.toLowerCase()) ? null : /^(.*[\s-])(\d{1,2})$/.exec(name);
  const before = m ? m[1]! : name;
  let n = m ? Number(m[2]) + 1 : 2;
  for (; ; n++) {
    const end = m ? `${n}` : ` – Group ${n}`;
    const next = before.slice(0, NAME_MAX - end.length) + end;
    if (!used.has(next.toLowerCase())) return next;
  }
}

/** Another group of a full year group is that year group to its students: "SHS 1 – Group 2" is SHS 1 (cpback SchoolClass::nameForStudents). */
export function studentClassName(classes: SchoolClass[], id: ID): string | undefined {
  const cls = classes.find((c) => c.id === id);
  const first = classes.find((c) => c.id === cls?.overflowOf)?.name;
  return first && cls?.name.startsWith(`${first} – `) ? first : cls?.name;
}

/** Classes students and prices know: not those made because another was full, nor teaching groups. */
export const firstClasses = <T extends Pick<SchoolClass, "overflowOf" | "groupOf">>(classes: T[]): T[] => classes.filter((c) => !c.overflowOf && !c.groupOf);

type Data = Pick<DB, "classes" | "placements" | "vacationPrices">;

/** The class with a place for someone who chose `chosenId` and these subjects, or the one to add. */
export function classWithRoom(db: Data, chosenId: ID, subjectIds: ID[], programmeId?: ID): { classId: ID } | { add: Omit<SchoolClass, "id"> } {
  const chosen = db.classes.find((c) => c.id === chosenId);
  if (!chosen) return { classId: chosenId };
  const room = (c: SchoolClass) => db.placements.filter((p) => p.classId === c.id).length < c.capacity;
  const offers = (c: SchoolClass) =>
    db.vacationPrices.filter((p) => p.sessionId === c.sessionId && subjectIds.includes(p.subjectId)).every((p) => p.classIds.length === 0 || p.classIds.includes(c.overflowOf ?? c.id));
  const here = db.classes.filter((c) => c.sessionId === chosen.sessionId);
  const next = room(chosen) ? chosen : here.find((c) => !c.groupOf && c.id !== chosen.id && c.level === chosen.level && c.programmeId === chosen.programmeId && c.status === "active" && room(c) && offers(c) && (!programmeId || !c.programmeIds?.length || c.programmeIds.includes(programmeId)));
  if (next) return { classId: next.id };
  const first = here.find((c) => c.id === chosen.overflowOf) ?? chosen;
  return { add: { ...first, name: nextClassName(first.name, first.level, here.map((c) => c.name)), classTeacherId: undefined, status: "active", overflowOf: first.id } };
}
