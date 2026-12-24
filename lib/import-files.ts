import Papa from "papaparse";

/**
 * Only files that came from here can be uploaded (spec section 23.1). Every
 * template carries one more heading at the end, naming what it is for, and an
 * upload without it is refused. A heading is used because it survives saving
 * in Excel, Google Sheets or LibreOffice, and changing between Excel and CSV.
 *
 * It keeps out other people's lists and mix-ups between templates. It is not a
 * lock: someone who copies the heading into their own file gets past it, and
 * the rows are still checked as always.
 */
export const IMPORT_FILES = {
  schools: "schools",
  students: "students",
  teachers: "teachers",
  programmes: "programmes",
  subjects: "subjects",
  questions: "questions",
  referral_codes: "referral codes",
  vacation_group: "vacation group registration",
  school_vacation_group: "your school's vacation group registration",
} as const;

export type ImportFile = keyof typeof IMPORT_FILES;

const MARK = "katon360_template_";

/** The heading that says the file came from here, and what it is for. */
export const templateMark = (kind: ImportFile) => `${MARK}${kind}`;

/** A template's headings, with ours at the end. */
export const templateHeader = (kind: ImportFile, columns: readonly string[]): string[] => [...columns, templateMark(kind)];

/** Why a file with these (snake_case) headings can't be uploaded here; null when it can. */
export function wrongFile(headers: readonly string[], kind: ImportFile): string | null {
  const marks = headers.filter((h) => h.startsWith(MARK)).map((h) => h.slice(MARK.length));
  if (marks.includes(kind)) return null;
  const other = marks.find((m): m is ImportFile => m in IMPORT_FILES);
  // Whole sentences, so each language has its own.
  if (other) return `This template is for something else: ${IMPORT_FILES[other]}. Download the template on this page and use that one.`;
  return "This file wasn't downloaded from Katon360 Classroom. Download the template on this page, copy your rows into it without changing the headings, and upload that file.";
}

/** The row without our heading, which is not data. */
export const withoutMark = (row: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(row).filter(([k]) => !k.startsWith(MARK)));

const normalizeHeader = (h: string) =>
  h
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

/** Refuses a file that isn't our own template for this import (spec section 23.1). */
function ours(headers: string[], kind: ImportFile) {
  const problem = wrongFile(headers, kind);
  if (problem) throw new Error(problem);
}

/** Reads the first sheet of an .xlsx, or a .csv, into rows keyed by snake_case headers. Only our template for `kind` is read. */
export async function parseFile(file: File, kind: ImportFile): Promise<Record<string, string>[]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { default: readXlsxFile } = await import("read-excel-file/browser");
    const sheets = await readXlsxFile(file);
    const data = sheets[0]?.data ?? [];
    const [header, ...body] = data;
    if (!header) return [];
    const keys = header.map((h) => normalizeHeader(String(h ?? "")));
    ours(keys, kind);
    return body
      .filter((r) => r.some((c) => c != null && String(c).trim() !== ""))
      .map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] == null ? "" : r[i] instanceof Date ? (r[i] as Date).toISOString().slice(0, 10) : String(r[i]).trim()])))
      .map(withoutMark)
      .filter((r) => Object.values(r).some(Boolean));
  }
  const text = await file.text();
  const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true, transformHeader: normalizeHeader });
  if (!parsed.meta.fields?.length) return [];
  ours(parsed.meta.fields, kind);
  return parsed.data
    .map((r) => withoutMark(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v ?? "").trim()]))))
    .filter((r) => Object.values(r).some(Boolean));
}
