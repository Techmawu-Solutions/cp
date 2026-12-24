"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

/** A batch's group links on WhatsApp and Katon Chat, on the server (spec section 49.1.4.5). */

type Paths = import("@/lib/api/schema").paths;
export type GroupLinksPage = Paths["/v1/vacation/group-links"]["get"]["responses"][200]["content"]["application/json"]["data"];
type Body = Paths["/v1/vacation/group-links"]["put"]["requestBody"]["content"]["application/json"];

export function useServerGroupLinks(schoolId: ID | null, sessionId: ID | null) {
  const client = useQueryClient();
  const key = schoolKey(schoolId, "vacation-group-links", sessionId);
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/group-links", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  const save = useMutation({
    mutationFn: async (body: Body) => (await unwrap(api.PUT("/v1/vacation/group-links", { headers: scope(schoolId!, sessionId), body }))).data,
    onSuccess: (data) => client.setQueryData(key, data),
  });
  return { query, save };
}
