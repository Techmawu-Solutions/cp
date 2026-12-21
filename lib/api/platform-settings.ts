"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { ME_KEY } from "@/lib/api/identity";
import { retryUnlessRefused } from "@/lib/api/workspace";
import type { PlatformSettings } from "@/lib/types";

/** Platform Settings on the server (spec section 4; cpback GET and PATCH platform/settings), the platform administrator's only. */

type Paths = import("@/lib/api/schema").paths;
type ApiSettings = Paths["/v1/platform/settings"]["get"]["responses"][200]["content"]["application/json"]["data"];
type ApiPatch = NonNullable<Paths["/v1/platform/settings"]["patch"]["requestBody"]>["content"]["application/json"];

/** The settings the page edits; Vacation Classes countries move with Phase 7. */
export type EditableSettings = Omit<PlatformSettings, "vacationCountries">;

const KEY = ["platform", "settings"] as const;

export function fromApi(s: ApiSettings): EditableSettings {
  return {
    platformName: s.platform_name,
    supportEmail: s.support_email,
    defaultSessionStructure: s.default_session_structure === "term" ? "term" : "semester",
    allowSelfRegistration: s.allow_self_registration,
    maintenanceMode: s.maintenance_mode,
    maxUploadMb: s.max_upload_mb,
    maxClassCapacity: s.max_class_capacity,
    maxVacationClassCapacity: s.max_vacation_class_capacity,
    recordingRetentionDays: s.recording_retention_days,
    moocRecommendations: s.mooc_recommendations,
  };
}

/** Only what changed, in the server's names. */
export function toPatch(before: EditableSettings, after: EditableSettings): ApiPatch {
  const names: Record<keyof EditableSettings, keyof ApiPatch> = {
    platformName: "platform_name",
    supportEmail: "support_email",
    defaultSessionStructure: "default_session_structure",
    allowSelfRegistration: "allow_self_registration",
    maintenanceMode: "maintenance_mode",
    maxUploadMb: "max_upload_mb",
    maxClassCapacity: "max_class_capacity",
    maxVacationClassCapacity: "max_vacation_class_capacity",
    recordingRetentionDays: "recording_retention_days",
    moocRecommendations: "mooc_recommendations",
  };
  const patch: Record<string, unknown> = {};
  for (const k of Object.keys(names) as (keyof EditableSettings)[]) {
    if (before[k] !== after[k]) patch[names[k]] = typeof after[k] === "string" ? (after[k] as string).trim() : after[k];
  }
  return patch as ApiPatch;
}

export function useServerPlatformSettings() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: KEY,
    queryFn: async () => fromApi((await unwrap(api.GET("/v1/platform/settings"))).data),
    enabled: usesApi("schools"),
    retry: retryUnlessRefused,
  });
  const save = useMutation({
    mutationFn: async ({ before, after }: { before: EditableSettings; after: EditableSettings }) => fromApi((await unwrap(api.PATCH("/v1/platform/settings", { body: toPatch(before, after) }))).data),
    onSuccess: (saved) => {
      client.setQueryData(KEY, saved);
      // The name, upload limit and banner every page reads come with the account.
      void client.invalidateQueries({ queryKey: ME_KEY });
    },
  });
  return { query, save };
}
