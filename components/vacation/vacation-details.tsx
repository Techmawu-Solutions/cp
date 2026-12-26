"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { countryOf } from "@/lib/data/geography";
import { DEFAULT_LEVELS, levelsOf } from "@/lib/promotion";
import type { School, SchoolType } from "@/lib/types";

const STAGES: { type: SchoolType; label: string }[] = [
  { type: "Primary", label: "Basic school" },
  { type: "JHS", label: "JHS" },
  { type: "SHS", label: "SHS" },
];

/**
 * What a country's Vacation Classes are, in place of a school's profile: they belong to
 * the platform, not to a school, so there is no WAEC or ministry code, ownership or district.
 * Students come from any school in the country, at any level taught here.
 */
export function VacationDetails({ school }: { school: School }) {
  const country = countryOf(school);
  const levels = levelsOf(school);
  const stages = STAGES.map((s) => ({ ...s, levels: levels.filter((l) => DEFAULT_LEVELS[s.type].includes(l)) })).filter((s) => s.levels.length > 0);
  const other = levels.filter((l) => !STAGES.some((s) => DEFAULT_LEVELS[s.type].includes(l)));
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>Vacation Classes details</CardTitle>
        <CardDescription>
          {`Vacation Classes belong to the platform, not to a school, so they have no WAEC or ministry code. Students join from any school in ${country.name}. The Super Administrator set these up when Vacation Classes were turned on.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Name</dt>
            <dd className="font-medium" data-no-translate>
              {school.name}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Country</dt>
            <dd className="font-medium">{country.name}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Email</dt>
            <dd className="font-medium" data-no-translate>
              {school.email || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Phone</dt>
            <dd className="font-medium" data-no-translate>
              {school.phone || "—"}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">Year groups taught</dt>
            <dd className="mt-1.5 space-y-2">
              {stages.map((s) => (
                <div key={s.type} className="flex flex-wrap items-center gap-1.5">
                  <span className="w-28 shrink-0 font-medium">{s.label}</span>
                  {s.levels.map((l) => (
                    <Badge key={l} variant="secondary" data-no-translate>
                      {l}
                    </Badge>
                  ))}
                </div>
              ))}
              {other.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="w-28 shrink-0 font-medium">Other</span>
                  {other.map((l) => (
                    <Badge key={l} variant="secondary" data-no-translate>
                      {l}
                    </Badge>
                  ))}
                </div>
              )}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}
