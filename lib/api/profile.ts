"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { ME_KEY, type Me } from "@/lib/api/identity";
import type { ID } from "@/lib/types";

export async function saveMyProfile(body: { first_name: string; middle_name?: string | null; last_name: string; phone?: string | null; avatar_color?: string }): Promise<Me> {
  return (await unwrap(api.PATCH("/v1/me", { body }))).data;
}

/** A student gives the contacts listed in `missing_contacts`; the server leaves the rest as they are. */
export async function saveMyContacts(body: { phone: string | null; use_guardian_phone: boolean; guardian_name: string | null; guardian_phone: string | null }): Promise<Me> {
  return (await unwrap(api.PUT("/v1/me/contacts", { body }))).data;
}

export async function saveMyPhoto(image: string): Promise<Me> {
  return (await unwrap(api.PUT("/v1/me/photo", { body: { image } }))).data;
}

export async function removeMyPhoto(): Promise<Me> {
  return (await unwrap(api.DELETE("/v1/me/photo"))).data;
}

export function usePersonProfile(id: ID | null) {
  return useQuery({
    queryKey: ["profile", id],
    queryFn: async () => (await unwrap(api.GET("/v1/users/{user}/profile", { params: { path: { user: id! } } }))).data,
    enabled: !!id,
  });
}

export function rememberMe(client: ReturnType<typeof useQueryClient>, me: Me) {
  client.setQueryData(ME_KEY, me);
}
