import Papa from "papaparse";
import { downloadBlob } from "@/lib/helpers";

/**
 * Only files that came from here can be uploaded (spec section 23.1). Every
 * template is an Excel file with a hidden sheet naming what it is for, and an
 * upload without it is refused. Nobody filling in the file sees the sheet, so
 * it can't be deleted by mistake. A CSV file has nowhere to hide it, so there
 * are no CSV templates.
 *
 * The first templates had the mark as a last heading instead. Those, Excel or
 * CSV, are still read.
 *
 * It keeps out other people's lists and mix-ups between templates. It is not a
 * lock, and the rows are still checked as always.
 */
export const IMPORT_FILES = {
  schools: "schools",
  students: "students",
  teachers: "teachers",
  classes: "classes",
  programmes: "programmes",
  subjects: "subjects",
  questions: "questions",
  referral_codes: "referral codes",
  vacation_group: "vacation group registration",
  school_vacation_group: "your school's vacation group registration",
} as const;

export type ImportFile = keyof typeof IMPORT_FILES;

const MARK = "katon360_template_";
const NOT_OURS = "This file wasn't downloaded from Katon360 Classroom. Download the template on this page, copy your rows into it without changing the headings, and upload that file.";

/** The hidden sheet's name. */
const MARK_SHEET = "Katon360";

/** What says the file came from here, and what it is for. */
export const templateMark = (kind: ImportFile) => `${MARK}${kind}`;

/** Columns of numbers that aren't amounts: in an ordinary column Excel drops their first 0 and shows long ones as 2.335E+11. */
const AS_TEXT = /(^|_)(phone|number|id|code|username|class_teacher)$/;

/** The sheet to fill in, with those columns as Text from top to bottom and every column wide enough to read. */
function formatColumns(sheet: string, styles: string, columns: readonly string[]): { sheet: string; styles: string } {
  const text = Number(/<cellXfs count="(\d+)"/.exec(styles)?.[1]);
  const newStyles = styles.replace(/<cellXfs count="\d+"/, `<cellXfs count="${text + 1}"`).replace("</cellXfs>", '<xf numFmtId="49" applyNumberFormat="1"/></cellXfs>');
  const isText = columns.map((c) => AS_TEXT.test(c));
  const cols = columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(16, c.length + 4)}" customWidth="1"${isText[i] ? ` style="${text}"` : ""}/>`).join("");
  const letters = new Set(columns.flatMap((_, i) => (isText[i] ? [letterOf(i)] : [])));
  const newSheet = sheet
    .replace("<sheetData>", `<cols>${cols}</cols><sheetData>`)
    // The example rows have cells of their own, which need the format too. The headings keep their bold.
    .replace(/<c r="([A-Z]+)(\d+)"(?! s=)/g, (cell, letter: string) => (letters.has(letter) ? `${cell} s="${text}"` : cell));
  if (!text || newStyles === styles || newSheet === sheet) throw new Error("The template's columns weren't formatted.");
  return { sheet: newSheet, styles: newStyles };
}

/** The sheet the drop-down lists take their choices from. */
const CHOICES_SHEET = "Choices";

/** A drop-down list in each of these columns. Excel warns about anything else typed there but takes it; the upload checks it. */
function addDropdowns(sheet: string, columns: readonly string[], choices: [column: string, values: string[]][]): string {
  if (!choices.length) return sheet;
  const lists = choices.map(([column, values], i) => {
    const cells = letterOf(columns.indexOf(column));
    const from = letterOf(i);
    return `<dataValidation type="list" errorStyle="warning" allowBlank="1" showErrorMessage="1" errorTitle="Not in the list" error="Choose one from the list, so it matches what the school has." sqref="${cells}2:${cells}${LAST_ROW}"><formula1>${CHOICES_SHEET}!$${from}$2:$${from}$${values.length + 1}</formula1></dataValidation>`;
  });
  const listed = sheet.replace("</sheetData>", `</sheetData><dataValidations count="${lists.length}">${lists.join("")}</dataValidations>`);
  if (listed === sheet) throw new Error("The template's lists weren't added.");
  return listed;
}

/** The last row an import takes: 10,000 below the headings. */
const LAST_ROW = 10001;

/** An Excel template: the sheet to fill in, any sheets to look things up in, and our hidden one. `choices`: the columns filled in from a drop-down list, and what is in it. */
export async function templateFile(kind: ImportFile, columns: readonly string[], rows: readonly (readonly (string | number)[])[] = [], lookups: { sheet: string; rows: string[][] }[] = [], choices: Record<string, string[]> = {}): Promise<Blob> {
  const lists = Object.entries(choices).filter(([column, values]) => columns.includes(column) && values.length > 0);
  const longest = Math.max(0, ...lists.map(([, values]) => values.length));
  const [{ default: writeXlsxFile }, { strFromU8, strToU8, unzipSync, zipSync }] = await Promise.all([import("write-excel-file/universal"), import("fflate")]);
  const table = (all: readonly (readonly (string | number)[])[]) => all.map((r, i) => r.map((value) => (i === 0 ? { value, fontWeight: "bold" as const } : { value })));
  const plain = await writeXlsxFile([
    { sheet: "Template", data: table([columns, ...rows]) },
    ...lookups.map((l) => ({ sheet: l.sheet, data: table(l.rows) })),
    ...(lists.length ? [{ sheet: CHOICES_SHEET, data: table([lists.map(([column]) => column), ...Array.from({ length: longest }, (_, i) => lists.map(([, values]) => values[i] ?? ""))]) }] : []),
    { sheet: MARK_SHEET, data: [[{ value: templateMark(kind) }]] },
  ]).toBlob();
  // The writer can't hide a sheet, so the workbook says it afterwards. "veryHidden" keeps it out of Excel's Unhide list too.
  const parts = unzipSync(new Uint8Array(await plain.arrayBuffer()));
  const book = strFromU8(parts["xl/workbook.xml"]!);
  const hidden = book.replace(`name="${MARK_SHEET}"`, `name="${MARK_SHEET}" state="veryHidden"`);
  if (hidden === book) throw new Error("The template's hidden sheet wasn't written.");
  parts["xl/workbook.xml"] = strToU8(hidden);
  const formatted = formatColumns(strFromU8(parts["xl/worksheets/sheet1.xml"]!), strFromU8(parts["xl/styles.xml"]!), columns);
  parts["xl/worksheets/sheet1.xml"] = strToU8(addDropdowns(formatted.sheet, columns, lists));
  parts["xl/styles.xml"] = strToU8(formatted.styles);
  return new Blob([zipSync(parts) as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/** Downloads a template; without rows it is headings only. */
export const downloadTemplate = async (filename: string, ...template: Parameters<typeof templateFile>) => downloadBlob(await templateFile(...template), `${filename}.xlsx`);

/** Why a file with these marks (among its snake_case headings and hidden sheet) can't be uploaded here; null when it can. */
function wrongFile(found: readonly string[], kind: ImportFile): string | null {
  const marks = found.filter((h) => h.startsWith(MARK)).map((h) => h.slice(MARK.length));
  if (marks.includes(kind)) return null;
  const other = marks.find((m): m is ImportFile => m in IMPORT_FILES);
  // Whole sentences, so each language has its own.
  if (other) return `This template is for something else: ${IMPORT_FILES[other]}. Download the template on this page and use that one.`;
  return NOT_OURS;
}

/** The row without the first templates' marked heading, which is not data. */
const withoutMark = (row: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(row).filter(([k]) => !k.startsWith(MARK)));

const normalizeHeader = (h: string) =>
  h
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

/** Refuses a file that isn't our own template for this import (spec section 23.1). */
function ours(found: string[], kind: ImportFile) {
  const problem = wrongFile(found, kind);
  if (problem) throw new Error(problem);
}

/** Where the rows and columns of a file are, as Excel shows them, so a mistake can name its cell. */
export interface FilePlaces {
  /** The row number of each row read. */
  lines: number[];
  /** The letter of each heading. */
  columns: Record<string, string>;
}

const PLACES = new WeakMap<object, FilePlaces>();

/** The places of rows parseFile gave back. */
export const placesOf = (rows: Record<string, string>[]): FilePlaces => PLACES.get(rows) ?? { lines: rows.map((_, i) => i + 2), columns: {} };

/** 0 → A, 25 → Z, 26 → AA. */
const letterOf = (i: number): string => (i < 26 ? "" : letterOf(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

function placed(all: { line: number; row: Record<string, string> }[], keys: string[]): Record<string, string>[] {
  const kept = all.map(({ line, row }) => ({ line, row: withoutMark(row) })).filter(({ row }) => Object.values(row).some(Boolean));
  const rows = kept.map((k) => k.row);
  PLACES.set(rows, { lines: kept.map((k) => k.line), columns: Object.fromEntries(keys.map((k, i) => [k, letterOf(i)])) });
  return rows;
}

/** Reads the first sheet of an .xlsx, or one of the first .csv templates, into rows keyed by snake_case headers. Only our template for `kind` is read. */
export async function parseFile(file: File, kind: ImportFile): Promise<Record<string, string>[]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { default: readXlsxFile } = await import("read-excel-file/browser");
    const sheets = await readXlsxFile(file);
    const mark = sheets.find((s) => s.sheet === MARK_SHEET)?.data[0]?.[0];
    const [header = [], ...body] = sheets.find((s) => s.sheet !== MARK_SHEET)?.data ?? [];
    const keys = header.map((h) => normalizeHeader(String(h ?? "")));
    ours([...keys, String(mark ?? "")], kind);
    // Counted before empty rows are left out, so row 9 here is row 9 in Excel.
    return placed(
      body.map((r, n) => ({ line: n + 2, row: Object.fromEntries(keys.map((k, i) => [k, r[i] == null ? "" : r[i] instanceof Date ? (r[i] as Date).toISOString().slice(0, 10) : String(r[i]).trim()])) })),
      keys,
    );
  }
  const text = await file.text();
  const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true, transformHeader: normalizeHeader });
  const headers = parsed.meta.fields ?? [];
  if (!headers.some((h) => h.startsWith(MARK))) throw new Error("CSV files can't be uploaded. Download the Excel template on this page, copy your rows into it and upload that file.");
  ours(headers, kind);
  return placed(
    parsed.data.map((r, n) => ({ line: n + 2, row: Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v ?? "").trim()])) })),
    headers,
  );
}
