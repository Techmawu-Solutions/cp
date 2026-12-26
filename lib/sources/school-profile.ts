"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { offerUsernameGeneration } from "@/components/school/username-banner";
import { setSchoolLevels, updateOwnSchoolProfile } from "@/lib/actions";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { apiCodes, apiPlace, toSchool, useApiCountries } from "@/lib/api/schools";
import { refreshSchool, retryUnlessRefused, schoolKey, scope, useApiWorkspace } from "@/lib/api/workspace";
import { takenSchoolCodes, type TakenCodes } from "@/lib/school-codes";
import { missingProfileFields } from "@/lib/school-profile";
import { loadState, READY, Refused, type LoadState } from "@/lib/sources/load";
import { useTenant } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { School } from "@/lib/types";
import type { SchoolValues } from "@/components/forms/school-form";

/** A school's own details, as its administrator keeps them (spec sections 5.2 and 5.3). */
export interface SchoolProfileSource {
  state: LoadState;
  school: School | null;
  takenCodes: TakenCodes;
  save: (v: SchoolValues, action: string, target?: string) => unknown;
  /** The year groups, lowest first (spec section 22.4). `renames`: from the old name to the new. */
  saveLevels: (levels: string[], renames: Record<string, string>) => unknown;
}

export const useSchoolProfile: () => SchoolProfileSource = usesApi("school") ? useApiSource : useDemoSource;

/** Whether the school's administrator has to complete its profile before anything else. */
export const useProfileIncomplete: () => boolean = usesApi("school") ? useApiIncomplete : useDemoIncomplete;

function useDemoIncomplete() {
  const { school } = useTenant();
  return !!school && missingProfileFields(school).length > 0;
}

function useApiIncomplete() {
  return (useApiWorkspace(useTenant().schoolId).data?.missing_profile.length ?? 0) > 0;
}

function useDemoSource(): SchoolProfileSource {
  const { school } = useTenant();
  const schools = useStore((s) => s.schools);
  return {
    state: READY,
    school,
    takenCodes: takenSchoolCodes(schools, school?.id),
    save: (v, action, target) => {
      updateOwnSchoolProfile(school!.id, v, action, target);
      offerUsernameGeneration(school!.id);
    },
    saveLevels: (levels, renames) => {
      const res = setSchoolLevels(school!.id, levels, renames);
      if (!res.ok) throw new Refused(res.error);
    },
  };
}

const NONE: TakenCodes = { waec: new Set(), emis: new Set() };

function useApiSource(): SchoolProfileSource {
  const { schoolId, school } = useTenant();
  const client = useQueryClient();
  const countries = useApiCountries();
  const headers = schoolId ? scope(schoolId) : {};
  const profile = useQuery({
    queryKey: schoolKey(schoolId, "profile"),
    queryFn: async () => (await unwrap(api.GET("/v1/workspace/profile", { headers }))).data,
    enabled: !!schoolId,
    retry: retryUnlessRefused,
  });
  return {
    state: loadState(!!schoolId, profile, countries),
    school: profile.data ? { ...toSchool(profile.data), levels: school?.levels } : null,
    // The server checks them against every school.
    takenCodes: NONE,
    save: async (v) => {
      const place = apiPlace(countries.data ?? [], v);
      const country = countries.data?.find((c) => c.code === profile.data?.country.code);
      await unwrap(
        api.PATCH("/v1/workspace/profile", {
          headers,
          body: { region_id: place?.region_id ?? null, district_id: place?.district_id ?? null, address: v.address.trim(), phone: v.phone.trim(), email: v.email.trim(), website: v.website.trim() || null, exam_number_name: v.examNumberName.trim() || null, codes: apiCodes(country, v.waecCode, v.emisCode) },
        }),
      );
      await refreshSchool(client, schoolId!);
    },
    saveLevels: async (levels, renames) => {
      const before = new Map(Object.entries(renames).map(([from, to]) => [to, from]));
      await unwrap(api.PUT("/v1/class-levels", { headers, body: { levels: levels.map((name) => ({ name, previous_name: before.get(name) ?? null })) } }));
      await refreshSchool(client, schoolId!);
    },
  };
}

/** For the note that school administrators sign in with the code from now on (spec section 10.1). */
export const gainsSignInCode = (school: School, v: SchoolValues): string | null => (!school.waecCode && !school.emisCode && (v.waecCode || v.emisCode)) || null;

