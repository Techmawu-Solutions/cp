import { documentKind, type DocumentKind } from "@/lib/document-kind";
import type { ClassMaterialType } from "@/lib/types";

/** The group for materials that belong to no subject, such as a timetable. */
export const GENERAL = "general";

export interface MaterialGroup<M> {
  id: string;
  name: string;
  materials: M[];
}

/** A student's class materials by subject, by name, with those of no subject last. Each group keeps the order it is given. */
export function groupBySubject<M extends { subject: { id: string; name: string } | null }>(materials: M[]): MaterialGroup<M>[] {
  const groups = new Map<string, MaterialGroup<M>>();
  for (const m of materials) {
    const id = m.subject?.id ?? GENERAL;
    const group = groups.get(id) ?? { id, name: m.subject?.name ?? "General", materials: [] };
    group.materials.push(m);
    groups.set(id, group);
  }
  return [...groups.values()].sort((a, b) => Number(a.id === GENERAL) - Number(b.id === GENERAL) || a.name.localeCompare(b.name));
}

/** The folders inside a subject, in the order they are shown. Excel and CSV files are both sheets. */
const FOLDERS = [
  ["video", "Videos"],
  ["pdf", "PDF files"],
  ["pptx", "PowerPoint slides"],
  ["docx", "Word documents"],
  ["sheet", "Excel sheets"],
  ["image", "Images"],
  ["text", "Text files"],
  ["unsupported", "Other files"],
  ["link", "Links"],
] as const satisfies [ClassMaterialType | DocumentKind, string][];

const folderOf = (m: { type: ClassMaterialType; fileName?: string }): string => {
  if (m.type !== "document") return m.type;
  const kind = documentKind(m.fileName ?? "");
  return kind === "csv" ? "sheet" : kind;
};

/** One subject's materials by type; only types that have materials. Each folder keeps the order it is given. */
export function groupByType<M extends { type: ClassMaterialType; fileName?: string }>(materials: M[]): MaterialGroup<M>[] {
  return FOLDERS.map(([id, name]) => ({ id, name, materials: materials.filter((m) => folderOf(m) === id) })).filter((g) => g.materials.length > 0);
}
