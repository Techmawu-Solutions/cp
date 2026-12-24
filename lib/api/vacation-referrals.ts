"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { API_MODE, usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { cleanCode, type CodeRow } from "@/lib/referrals";
import type { ID } from "@/lib/types";

/** Referral codes on the server (spec section 49.1.4.6). */

export function useServerReferrals(schoolId: ID | null, sessionId: ID | null) {
  const client = useQueryClient();
  const key = schoolKey(schoolId, "vacation-referrals", sessionId);
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/referrals", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  const onSuccess = () => client.invalidateQueries({ queryKey: key });
  const add = useMutation({
    mutationFn: async (body: { name: string; code: string | null }) => (await unwrap(api.POST("/v1/vacation/referral-codes", { headers: scope(schoolId!, sessionId), body }))).data,
    onSuccess,
  });
  const setActive = useMutation({
    mutationFn: async ({ id, active }: { id: ID; active: boolean }) => (await unwrap(api.PATCH("/v1/vacation/referral-codes/{code}", { headers: scope(schoolId!, sessionId), params: { path: { code: id } }, body: { active } }))).data,
    onSuccess,
  });
  /** Only a code the coordinator made that nobody registered with. */
  const remove = useMutation({
    mutationFn: async (id: ID) => unwrap(api.DELETE("/v1/vacation/referral-codes/{code}", { headers: scope(schoolId!, sessionId), params: { path: { code: id } } })),
    onSuccess,
  });
  /** Many codes from a file. With check_only it only says what is wrong. */
  const upload = useMutation({
    mutationFn: async (body: { check_only: boolean; rows: CodeRow[] }) => (await unwrap(api.POST("/v1/vacation/referral-codes/import", { headers: scope(schoolId!, sessionId), body }))).data,
    onSuccess: (_, body) => (body.check_only ? undefined : onSuccess()),
  });
  return { query, add, setActive, remove, upload };
}

/** Whether a typed code can be used, once typing stops. Null while it isn't known: registering checks it again. */
export function useReferralCheck(country: string | undefined, typed: string): boolean | null {
  const code = cleanCode(typed);
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setSettled(code), 600);
    return () => clearTimeout(t);
  }, [code]);
  const query = useQuery({
    queryKey: ["vacation-referral-check", country, settled],
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/referral-check", { params: { query: { country: country!, code: settled } } }))).data.valid,
    enabled: API_MODE && !!country && settled.length >= 4,
    retry: false,
    staleTime: 60_000,
  });
  return settled === code && code.length >= 4 ? (query.data ?? null) : null;
}
