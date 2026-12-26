"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { askForPasswordHelp } from "@/lib/actions";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { API_MODE } from "@/lib/api/mode";
import { COUNTRIES, DEFAULT_COUNTRY, DISTRICTS, REGIONS, countryIdOf } from "@/lib/data/geography";
import { useStore } from "@/lib/store";
import type { ID } from "@/lib/types";

/** The schools a student who can't sign in chooses theirs from, one country at a time. */
export interface SchoolChoices {
  loading: boolean;
  failed: boolean;
  /** The country listed: the one asked for, else the visitor's own when it can be told. */
  country: string | null;
  countries: { code: string; name: string }[];
  schools: { id: ID; name: string; place: string }[];
}

/** A student without a usable email asks their school for a new password (spec section 10.1). Answers with a problem to show, or null once passed on. */
export const usePasswordHelp: () => (username: string, schoolId: ID) => Promise<string | null> = API_MODE ? useApiSource : useDemoSource;

export const useSchoolChoices: (country: string | null) => SchoolChoices = API_MODE ? useApiChoices : useDemoChoices;

function useDemoSource() {
  return async (username: string, schoolId: ID) => {
    askForPasswordHelp(username, schoolId);
    return null;
  };
}

function useApiSource() {
  return async (username: string, schoolId: ID) => {
    try {
      await unwrap(api.POST("/v1/auth/password-help", { body: { username, school_id: schoolId } }));
      return null;
    } catch (e) {
      return e instanceof ApiError ? (e.fieldErrors().username ?? e.message) : "Something went wrong. Try again.";
    }
  };
}

function useDemoChoices(country: string | null): SchoolChoices {
  const all = useStore((s) => s.schools);
  return useMemo(() => {
    const open = all.filter((s) => s.kind !== "vacation" && s.status === "active");
    const chosen = country ?? DEFAULT_COUNTRY.toUpperCase();
    return {
      loading: false,
      failed: false,
      country: chosen,
      countries: COUNTRIES.filter((c) => open.some((s) => countryIdOf(s) === c.id)).map((c) => ({ code: c.id.toUpperCase(), name: c.name })),
      schools: open
        .filter((s) => countryIdOf(s) === chosen.toLowerCase())
        .map((s) => ({ id: s.id, name: s.name, place: [DISTRICTS.find((d) => d.id === s.districtId)?.name, REGIONS.find((r) => r.id === s.regionId)?.name].filter(Boolean).join(", ") }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }, [all, country]);
}

function useApiChoices(country: string | null): SchoolChoices {
  const query = useQuery({
    queryKey: ["school-choices", country],
    queryFn: async () => unwrap(api.GET("/v1/auth/schools", { params: { query: country ? { country } : {} } })),
    staleTime: 300_000,
  });
  return { loading: query.isPending, failed: query.isError, country: query.data?.meta.country ?? country, countries: query.data?.meta.countries ?? [], schools: query.data?.data ?? [] };
}
