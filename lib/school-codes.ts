import { z } from "zod";
import { DEFAULT_COUNTRY, countryById, countryOf } from "@/lib/data/geography";
import type { Country, School, SchoolType } from "@/lib/types";

/**
 * A school's official codes (spec sections 4.1 and 5). Every school has the code
 * its own education ministry gave it, kept in `emisCode`: the GES EMIS code in
 * Ghana, the Código da Escola in Mozambique. Schools in the West African
 * countries where WAEC runs the exams can have a WAEC code as well.
 */
const rulesOf = (countryId: string | undefined): Country => countryById(countryId) ?? countryById(DEFAULT_COUNTRY)!;

/** What is wrong with a ministry code in this country's format, or null. */
export function ministryCodeProblem(code: string, countryId: string | undefined): string | null {
  if ((countryId ?? DEFAULT_COUNTRY) === "gh") return /^\d{6,10}$/.test(code) ? null : "GES EMIS codes are 6–10 digits";
  // No national format is enforced: only what is safe to type on the sign-in page.
  return /^[a-z\d][a-z\d/-]{2,19}$/i.test(code) ? null : "Enter the 3–20 letters and digits of the school code";
}

/** Whether a school in this country with these categories has to give a WAEC code, may, or has none. */
export function waecNeed(country: Pick<Country, "waec">, categories: readonly SchoolType[]): "required" | "optional" | "none" {
  if (!country.waec) return "none";
  return categories.some((c) => country.waec!.includes(c)) ? "required" : "optional";
}

export const waecCodeProblem = (code: string) => (/^\d{7}$/.test(code) ? null : "WAEC codes are 7 digits");

export interface TakenCodes {
  waec: Set<string>;
  emis: Set<string>;
}

export const takenSchoolCodes = (schools: School[], exceptId?: string): TakenCodes => {
  const others = schools.filter((s) => s.id !== exceptId);
  return { waec: new Set(others.map((s) => s.waecCode).filter(Boolean)), emis: new Set(others.map((s) => s.emisCode).filter(Boolean)) };
};

/** The two code fields of a school form, checked the way the chosen country's codes work. */
export function schoolCodeFields(countryId: string | undefined, categories: readonly SchoolType[], taken: TakenCodes) {
  const country = rulesOf(countryId);
  const need = waecNeed(country, categories);
  const check = (problem: (v: string) => string | null) =>
    z
      .string()
      .trim()
      .superRefine((v, ctx) => {
        const message = problem(v);
        if (message) ctx.addIssue({ code: "custom", message });
      });
  return {
    waecCode: check((v) => (need === "none" || (need === "optional" && !v) ? null : (waecCodeProblem(v) ?? (taken.waec.has(v) ? "Another school already uses this WAEC code" : null)))),
    emisCode: check((v) => ministryCodeProblem(v, countryId) ?? (taken.emis.has(v) || taken.waec.has(v) ? `Another school already uses this ${country.schoolCodeLabel}` : null)),
  };
}

/** "WAEC 0010712 · GES EMIS code 7102003" in Ghana, "Código da Escola 11020034" in Mozambique. */
export function schoolCodesText(school: Pick<School, "countryId" | "regionId" | "waecCode" | "emisCode">): string {
  const country = countryOf(school);
  return `${country.waec ? `WAEC ${school.waecCode || "—"} · ` : ""}${country.schoolCodeLabel} ${school.emisCode || "—"}`;
}
