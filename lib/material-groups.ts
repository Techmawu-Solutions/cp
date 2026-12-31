/** The group for materials that belong to no subject, such as a timetable. */
export const GENERAL = "general";

export interface SubjectGroup<M> {
  id: string;
  name: string;
  materials: M[];
}

/** A student's class materials by subject, by name, with those of no subject last. Each group keeps the order it is given. */
export function groupBySubject<M extends { subject: { id: string; name: string } | null }>(materials: M[]): SubjectGroup<M>[] {
  const groups = new Map<string, SubjectGroup<M>>();
  for (const m of materials) {
    const id = m.subject?.id ?? GENERAL;
    const group = groups.get(id) ?? { id, name: m.subject?.name ?? "General", materials: [] };
    group.materials.push(m);
    groups.set(id, group);
  }
  return [...groups.values()].sort((a, b) => Number(a.id === GENERAL) - Number(b.id === GENERAL) || a.name.localeCompare(b.name));
}
