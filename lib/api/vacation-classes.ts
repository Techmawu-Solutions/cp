"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused } from "@/lib/api/workspace";

/** The Super Administrator's Vacation Classes page on the server (spec section 49.1.0). */

type Paths = import("@/lib/api/schema").paths;
export type VacationCountryRow = Paths["/v1/platform/vacation-classes"]["get"]["responses"][200]["content"]["application/json"]["data"][number];

const KEY = ["platform", "vacation-classes"] as const;

/** `wanted` false skips the request, for people who may not read the list (country administrators). */
export function useServerVacationClasses(wanted = true) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: KEY,
    queryFn: async () => (await unwrap(api.GET("/v1/platform/vacation-classes"))).data,
    enabled: usesApi("schools") && wanted,
    retry: retryUnlessRefused,
  });
  const set = useMutation({
    mutationFn: async ({ countryId, enabled }: { countryId: string; enabled: boolean }) =>
      (await unwrap(api.PUT("/v1/countries/{country}/vacation-classes", { params: { path: { country: countryId } }, body: { enabled } }))).data,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: KEY });
    },
  });
  return { query, set };
}
