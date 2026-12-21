"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { refreshSchool, retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { paths } from "@/lib/api/schema";
import type { ID } from "@/lib/types";

/**
 * A school's branding and who signs its documents, on the platform's server
 * (spec section 5.3): the colours, the logo, the head's name and title, and
 * the signature and stamp. Only for people who may change School Settings.
 */
export type ServerBranding = paths["/v1/workspace/branding"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type BrandingPictureKind = "logo" | "signature" | "stamp";

export function useServerBranding(schoolId: ID | null) {
  const client = useQueryClient();
  const key = schoolKey(schoolId, "branding");
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await unwrap(api.GET("/v1/workspace/branding", { headers: scope(schoolId!) }))).data,
    enabled: !!schoolId,
    retry: retryUnlessRefused,
    // A picture that is still being checked shows once it's ready.
    refetchInterval: (q) => ([q.state.data?.logo, q.state.data?.signature, q.state.data?.stamp].some((p) => p?.status === "checking") ? 5000 : false),
  });
  const done = async (data: ServerBranding) => {
    client.setQueryData(key, data);
    // The workspace carries the colours and the logo for everyone.
    await refreshSchool(client, schoolId!);
  };
  return {
    query,
    saveDetails: async (body: { primary?: string | null; sidebar?: string | null; head_user_id?: string | null; head_name?: string | null; head_title?: string | null }) =>
      done((await unwrap(api.PATCH("/v1/workspace/branding", { headers: scope(schoolId!), body }))).data),
    putPicture: async (picture: BrandingPictureKind, image: string) =>
      done((await unwrap(api.PUT("/v1/workspace/branding/{picture}", { headers: scope(schoolId!), params: { path: { picture } }, body: { image } }))).data),
    removePicture: async (picture: BrandingPictureKind) => done((await unwrap(api.DELETE("/v1/workspace/branding/{picture}", { headers: scope(schoolId!), params: { path: { picture } } }))).data),
  };
}
