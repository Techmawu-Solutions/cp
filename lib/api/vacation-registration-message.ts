"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

/** The coordinator's own registration email and text, on the server (spec section 49.1.4.7). */

export type RegistrationMessagePage = import("@/lib/api/schema").paths["/v1/vacation/registration-message"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type RegistrationMessageWords = Pick<RegistrationMessagePage, "email_text" | "sms_text">;

export function useServerRegistrationMessage(schoolId: ID | null) {
  const client = useQueryClient();
  const key = schoolKey(schoolId, "vacation-registration-message");
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/registration-message", { headers: scope(schoolId!) }))).data,
    enabled: usesApi("school") && !!schoolId,
    retry: retryUnlessRefused,
  });
  const save = useMutation({
    mutationFn: async (body: RegistrationMessageWords) => (await unwrap(api.PUT("/v1/vacation/registration-message", { headers: scope(schoolId!), body }))).data,
    onSuccess: (data) => client.setQueryData(key, data),
  });
  return { query, save };
}
