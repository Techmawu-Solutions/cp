import type { Country, SchoolType, SessionType } from "@/lib/types";

/**
 * Academic years (spec section 6.1). Most countries' school year runs from
 * September into the next year and is named by both ("2026/2027"). Where it
 * follows the calendar year, as in Mozambique, it is named by one ("2027").
 */

/** Problem with an academic year's name, or null. */
export function yearNameProblem(name: string): string | null {
  if (/^\d{4}$/.test(name)) return null;
  if (!/^\d{4}\/\d{4}$/.test(name)) return "Use the format 2026/2027, or 2027 if the year starts and ends in 2027";
  return Number(name.slice(5)) === Number(name.slice(0, 4)) + 1 ? null : "The second year must follow the first";
}

export const isCalendarYearName = (name: string) => /^\d{4}$/.test(name);

/**
 * Semesters or terms for a new school, by its country and what it teaches (spec
 * section 6.3): in Ghana, SHS runs semesters and basic schools run terms. A
 * school runs one structure at a time, so one that mixes both starts with terms.
 */
export const structureFor = (country: Pick<Country, "semesterCategories">, categories: readonly SchoolType[]): "semester" | "term" => (categories.every((c) => country.semesterCategories.includes(c)) ? "semester" : "term");

/** Whether these categories include some that run semesters and some that run terms. */
export const mixesStructures = (country: Pick<Country, "semesterCategories">, categories: readonly SchoolType[]) => categories.some((c) => country.semesterCategories.includes(c)) && structureFor(country, categories) === "term";

export interface SuggestedYear {
  name: string;
  startDate: string;
  endDate: string;
  type: SessionType;
  sessions: { name: string; startDate: string; endDate: string }[];
}

/** A year and its sessions with usual dates, for the school to adjust. */
export function suggestYear(startYear: number, type: SessionType, calendarYear = false): SuggestedYear {
  const y = startYear;
  const span = (name: string, from: string, to: string, fromYear = y, toYear = fromYear) => ({ name, startDate: `${fromYear}-${from}`, endDate: `${toYear}-${to}` });
  if (calendarYear)
    return {
      name: String(y),
      startDate: `${y}-02-01`,
      endDate: `${y}-12-17`,
      type,
      sessions:
        type === "vacation"
          ? [span("First Vacation Classes", "05-03", "05-14"), span("Second Vacation Classes", "08-09", "08-20")]
          : type === "semester"
            ? [span("Semester 1", "02-01", "06-18"), span("Semester 2", "07-12", "11-19")]
            : [span("Term 1", "02-01", "04-30"), span("Term 2", "05-17", "08-06"), span("Term 3", "08-23", "11-12")],
    };
  return {
    name: `${y}/${y + 1}`,
    startDate: `${y}-09-01`,
    endDate: `${y + 1}-07-31`,
    type,
    sessions:
      type === "vacation"
        ? [span("Christmas Vacation Classes", "12-14", "01-08", y, y + 1), span("Easter Vacation Classes", "04-06", "04-24", y + 1), span("Long Vacation Classes", "07-27", "08-28", y + 1)]
        : type === "semester"
          ? [span("Semester 1", "09-01", "12-18"), span("Semester 2", "01-11", "07-23", y + 1)]
          : [span("Term 1", "09-08", "12-11"), span("Term 2", "01-11", "04-09", y + 1), span("Term 3", "04-26", "07-30", y + 1)],
  };
}
