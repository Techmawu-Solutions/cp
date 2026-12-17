import type { ImportIssue } from "@/components/tables/import-wizard";

/** A file's rows on their way to the server: only the columns it reads, and only the cells with something in them. */
export const filledCells = (rows: Partial<Record<string, string>>[], columns: readonly string[]): Record<string, string>[] => rows.map((r) => Object.fromEntries(columns.flatMap((c) => (r[c] ? [[c, r[c]]] : []))));

/** The server names only the rows it has something to say about; the preview wants an answer for each. */
export function issuesByRow(found: { row: number; issues: ImportIssue[] }[], rows: number): ImportIssue[][] {
  const byRow = new Map(found.map((f) => [f.row, f.issues]));
  return Array.from({ length: rows }, (_, i) => byRow.get(i) ?? []);
}
