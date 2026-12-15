import type { School } from "@/lib/types";
import { countryOf, districtById } from "@/lib/data/geography";
import { waecNeed } from "@/lib/school-codes";

/** Profile fields a school must have before setup can continue (spec section 5.2). */
export const REQUIRED_PROFILE_FIELDS: { key: keyof School; label: string }[] = [
  { key: "waecCode", label: "WAEC code" },
  { key: "emisCode", label: "GES EMIS code" },
  { key: "regionId", label: "Region" },
  { key: "districtId", label: "District" },
  { key: "address", label: "Address" },
  { key: "phone", label: "Phone" },
  { key: "email", label: "Email" },
];

export function missingProfileFields(school: School): { key: keyof School; label: string }[] {
  // The platform-run Vacation Classes workspace has no WAEC or ministry registration.
  if (school.kind === "vacation") return [];
  // Each country names its own code and divisions, and only some schools need a WAEC code (spec section 4.1).
  const country = countryOf(school);
  const labels: Partial<Record<keyof School, string>> = { emisCode: country.schoolCodeLabel, regionId: country.regionLabel, districtId: country.districtLabel };
  return REQUIRED_PROFILE_FIELDS.filter(({ key }) => {
    if (key === "waecCode" && waecNeed(country, school.categories) !== "required") return false;
    const v = school[key];
    if (typeof v !== "string" || v.trim() === "") return true;
    // A district that doesn't belong to the school's region counts as missing.
    if (key === "districtId") return districtById(v)?.regionId !== school.regionId;
    return false;
  }).map((f) => ({ ...f, label: labels[f.key] ?? f.label }));
}
