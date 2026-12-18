"use client";

import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { paths } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { useApiCountries, type ApiCountry } from "@/lib/api/schools";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { saveGradingScheme } from "@/lib/actions";
import { COUNTRIES, countryIdOf } from "@/lib/data/geography";
import { bareScheme as strip, gradeWith, schemeOfSchool, tidyScheme, WAEC, type Grade, type GradingScheme } from "@/lib/grading";
import { loadState, READY, Refused, type LoadState } from "@/lib/sources/load";
import { useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { ID } from "@/lib/types";

/*
 * Grading schemes (spec section 38.2): the one a school's grades are shown
 * in, a school's own, and each country's. In the demo they're in the store;
 * on the server, GET grading and countries/{country}/grading.
 */

type ApiScheme = paths["/v1/grading"]["get"]["responses"][200]["content"]["application/json"]["data"]["country"];

const fromApi = (s: ApiScheme): GradingScheme => ({
  kind: s.kind,
  bands: s.bands.map((b) => ({ minPercent: b.min_percent, label: b.label, remark: b.remark, passing: b.passing })),
  ...(s.scale_max != null ? { scaleMax: s.scale_max } : {}),
  ...(s.scale_pass != null ? { scalePass: s.scale_pass } : {}),
});

const toApi = (s: GradingScheme) => {
  const t = tidyScheme(s);
  return { kind: t.kind, scale_max: t.scaleMax ?? null, scale_pass: t.scalePass ?? null, bands: t.bands.map((b) => ({ min_percent: b.minPercent, label: b.label, remark: b.remark, passing: b.passing })) };
};

export interface Grading {
  scheme: GradingScheme;
  grade: (percent: number) => Grade;
}

const grading = (scheme: GradingScheme): Grading => ({ scheme, grade: (p) => gradeWith(scheme, p) });

/** The scheme a school's grades are shown in: its own, or its country's. `schoolId` defaults to the school on screen (the demo also takes a parent's child's school). */
export const useGrading: (schoolId?: ID | null) => Grading = usesApi("school") ? useApiGrading : useDemoGrading;

function useDemoGrading(schoolId?: ID | null): Grading {
  const here = useScope().schoolId;
  const id = schoolId ?? here;
  const gradingSchemes = useStore((s) => s.gradingSchemes);
  const schools = useStore((s) => s.schools);
  return useMemo(() => grading(schemeOfSchool({ gradingSchemes, schools }, id)), [gradingSchemes, schools, id]);
}

function useSchoolScheme() {
  const { schoolId, sessionId } = useScope();
  return useQuery({
    queryKey: schoolKey(schoolId, "grading"),
    queryFn: async () => (await unwrap(api.GET("/v1/grading", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId,
    staleTime: 10 * 60_000,
    retry: retryUnlessRefused,
  });
}

function useApiGrading(): Grading {
  const { data } = useSchoolScheme();
  return useMemo(() => grading(data ? fromApi(data.own ?? data.country) : WAEC), [data]);
}

/** School Settings: the school's own scheme, if any, and its country's. */
export interface SchoolGradingSource {
  state: LoadState;
  own: GradingScheme | null;
  country: GradingScheme;
  /** null goes back to the country's. */
  save: (scheme: GradingScheme | null) => Promise<void>;
}

export const useSchoolGrading: () => SchoolGradingSource = usesApi("school") ? useApiSchoolGrading : useDemoSchoolGrading;

function useDemoSchoolGrading(): SchoolGradingSource {
  const { schoolId } = useScope();
  const schemes = useStore((s) => s.gradingSchemes);
  const school = useStore((s) => s.schools.find((x) => x.id === schoolId));
  return {
    state: READY,
    own: strip(schemes.find((g) => g.schoolId === schoolId)),
    country: strip(school ? schemes.find((g) => g.countryId === countryIdOf(school)) : undefined) ?? WAEC,
    save: async (scheme) => {
      const r = saveGradingScheme({ schoolId: schoolId! }, scheme);
      if (!r.ok) throw new Refused(r.error);
    },
  };
}

function useApiSchoolGrading(): SchoolGradingSource {
  const { schoolId, sessionId } = useScope();
  const q = useSchoolScheme();
  const client = useQueryClient();
  const headers = scope(schoolId!, sessionId);
  return {
    state: loadState(!!schoolId, q),
    own: q.data?.own ? fromApi(q.data.own) : null,
    country: q.data ? fromApi(q.data.country) : WAEC,
    save: async (scheme) => {
      try {
        if (scheme) await unwrap(api.PUT("/v1/grading", { headers, body: toApi(scheme) }));
        else await unwrap(api.DELETE("/v1/grading", { headers }));
      } finally {
        await client.invalidateQueries({ queryKey: schoolKey(schoolId, "grading") });
      }
    },
  };
}

/** A country's scheme on the platform's Grading Schemes page. `set` is false while it uses the WAEC bands by default. */
export interface CountryGradingSource {
  state: LoadState;
  scheme: GradingScheme;
  set: boolean;
  save: (scheme: GradingScheme) => Promise<void>;
}

export const useCountryGrading: (countryId: ID) => CountryGradingSource = usesApi("schools") && usesApi("school") ? useApiCountryGrading : useDemoCountryGrading;

function useDemoCountryGrading(countryId: ID): CountryGradingSource {
  const stored = useStore((s) => s.gradingSchemes.find((g) => g.countryId === countryId));
  return {
    state: READY,
    scheme: strip(stored) ?? WAEC,
    set: !!stored,
    save: async (scheme) => {
      const r = saveGradingScheme({ countryId }, scheme);
      if (!r.ok) throw new Refused(r.error);
    },
  };
}

const serverId = (countries: ApiCountry[] | undefined, countryId: ID) => countries?.find((c) => c.code === COUNTRIES.find((x) => x.id === countryId)?.code)?.id;

function useApiCountryGrading(countryId: ID): CountryGradingSource {
  const countries = useApiCountries();
  const id = serverId(countries.data, countryId);
  const key = ["countries", id ?? null, "grading"];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => (await unwrap(api.GET("/v1/countries/{country}/grading", { params: { path: { country: id! } } }))).data,
    enabled: !!id,
    retry: retryUnlessRefused,
  });
  const client = useQueryClient();
  return {
    state: loadState(true, countries, q),
    scheme: q.data ? fromApi(q.data.scheme) : WAEC,
    set: !!q.data?.set,
    save: async (scheme) => {
      if (!id) throw new Refused("This country isn't set up on the platform yet.");
      try {
        await unwrap(api.PUT("/v1/countries/{country}/grading", { params: { path: { country: id } }, body: toApi(scheme) }));
      } finally {
        await client.invalidateQueries({ queryKey: key });
        // Schools' pages show grades in their country's scheme.
        await client.invalidateQueries({ queryKey: ["school"] });
      }
    },
  };
}
