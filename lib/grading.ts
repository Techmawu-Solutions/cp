/**
 * Grading schemes (spec section 38.2): how a percentage is shown as a grade.
 * Each country has a scheme, and a school may use its own. A "bands" scheme
 * gives the label of the highest band the percentage reaches (Ghana's WAEC A1
 * to F9); a "scale" scheme shows it as a mark out of scaleMax, passing from
 * scalePass (Mozambique's 0 to 20). A country with no scheme uses WAEC bands.
 * The server keeps the schemes (cpback Grading); grades are worked out here.
 */

import { countryIdOf } from "@/lib/data/geography";
import type { ID, School, StoredGradingScheme } from "@/lib/types";

export interface GradingBand {
  /** The band runs from here up to the next band. */
  minPercent: number;
  label: string;
  remark: string;
  passing: boolean;
}

export interface GradingScheme {
  kind: "bands" | "scale";
  /** Highest first, the last from 0%. Empty for a scale. */
  bands: GradingBand[];
  scaleMax?: number;
  scalePass?: number;
}

export interface Grade {
  letter: string;
  remark: string;
  passing: boolean;
}

export const MAX_BANDS = 20;

const band = (minPercent: number, label: string, remark: string, passing = true): GradingBand => ({ minPercent, label, remark, passing });

/** WASSCE bands (cpback Grading::WAEC_BANDS). */
export const WAEC: GradingScheme = {
  kind: "bands",
  bands: [band(80, "A1", "Excellent"), band(70, "B2", "Very Good"), band(65, "B3", "Good"), band(60, "C4", "Credit"), band(55, "C5", "Credit"), band(50, "C6", "Credit"), band(45, "D7", "Pass"), band(40, "E8", "Pass"), band(0, "F9", "Fail", false)],
};

/** Marks out of 20, passing from 10, as Mozambican secondary schools grade. */
export const OUT_OF_20: GradingScheme = { kind: "scale", bands: [], scaleMax: 20, scalePass: 10 };

/** The mark a percentage gives on a scale, to the nearest whole mark. */
export const scaleMark = (scheme: GradingScheme, percent: number) => Math.round((Math.max(0, Math.min(100, percent)) / 100) * (scheme.scaleMax ?? 20));

export function gradeWith(scheme: GradingScheme, percent: number): Grade {
  if (scheme.kind === "scale") {
    const mark = scaleMark(scheme, percent);
    const passing = mark >= (scheme.scalePass ?? 0);
    return { letter: String(mark), remark: passing ? "Pass" : "Fail", passing };
  }
  const bands = [...scheme.bands].sort((a, b) => b.minPercent - a.minPercent);
  const hit = bands.find((b) => percent >= b.minPercent) ?? bands.at(-1);
  return hit ? { letter: hit.label, remark: hit.remark, passing: hit.passing } : { letter: "", remark: "", passing: false };
}

/** Every grade the scheme gives, best first: for charts of how a class did. */
export function gradeLabels(scheme: GradingScheme): string[] {
  if (scheme.kind === "scale") return Array.from({ length: (scheme.scaleMax ?? 20) + 1 }, (_, i) => String((scheme.scaleMax ?? 20) - i));
  return [...scheme.bands].sort((a, b) => b.minPercent - a.minPercent).map((b) => b.label);
}

/** One line about the scheme, e.g. "A1 to F9" or "Marks out of 20, pass from 10". */
export function describeScheme(scheme: GradingScheme): string {
  if (scheme.kind === "scale") return `Marks out of ${scheme.scaleMax}, pass from ${scheme.scalePass}`;
  const labels = gradeLabels(scheme);
  return labels.length > 1 ? `${labels[0]} to ${labels.at(-1)}` : (labels[0] ?? "");
}

/** What's wrong with a scheme before it is saved (the server checks the same: SaveGradingScheme), or null. */
export function schemeProblem(scheme: GradingScheme): string | null {
  if (scheme.kind === "scale") {
    const max = scheme.scaleMax;
    const pass = scheme.scalePass;
    if (max == null || !Number.isInteger(max) || max < 2 || max > 100) return "Choose a top mark from 2 to 100.";
    if (pass == null || !(pass > 0) || pass > max) return `The pass mark must be above 0 and no more than ${max}.`;
    return null;
  }
  const bands = scheme.bands;
  if (bands.some((b) => !b.label.trim())) return "Each band needs a grade.";
  if (bands.length < 2 || bands.length > MAX_BANDS) return `Use from 2 to ${MAX_BANDS} bands.`;
  if (bands.some((b) => !(b.minPercent >= 0 && b.minPercent <= 100))) return "Each band starts somewhere from 0% to 100%.";
  if (new Set(bands.map((b) => b.minPercent)).size !== bands.length) return "Each band needs a different lowest percentage.";
  if (!bands.some((b) => b.minPercent === 0)) return "One band must start at 0%, so every score has a grade.";
  if (new Set(bands.map((b) => b.label.trim().toLowerCase())).size !== bands.length) return "Each band needs a different grade.";
  return null;
}

/** A stored scheme without its owner. */
export const bareScheme = (g: StoredGradingScheme | undefined): GradingScheme | null =>
  g ? { kind: g.kind, bands: g.bands, ...(g.scaleMax != null ? { scaleMax: g.scaleMax } : {}), ...(g.scalePass != null ? { scalePass: g.scalePass } : {}) } : null;

/** The scheme a school's grades are shown in, from the demo store: its own, else its country's, else WAEC. */
export function schemeOfSchool(db: { gradingSchemes: StoredGradingScheme[]; schools: Pick<School, "id" | "countryId" | "regionId">[] }, schoolId: ID | null | undefined): GradingScheme {
  const own = bareScheme(db.gradingSchemes.find((g) => g.schoolId === schoolId));
  if (own) return own;
  const school = db.schools.find((s) => s.id === schoolId);
  return (school && bareScheme(db.gradingSchemes.find((g) => g.countryId === countryIdOf(school)))) || WAEC;
}

/** The scheme as it is kept: bands trimmed and highest first; a scale without bands. */
export function tidyScheme(scheme: GradingScheme): GradingScheme {
  if (scheme.kind === "scale") return { kind: "scale", bands: [], scaleMax: scheme.scaleMax, scalePass: scheme.scalePass };
  return { kind: "bands", bands: scheme.bands.map((b) => ({ ...b, label: b.label.trim(), remark: b.remark.trim() })).sort((a, b) => b.minPercent - a.minPercent) };
}
