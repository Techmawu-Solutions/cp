"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

/** Vacation coordinator batches on the server (spec section 49.1.7). */

type Paths = import("@/lib/api/schema").paths;
export type VacationBatchRow = Paths["/v1/vacation/batches"]["get"]["responses"][200]["content"]["application/json"]["data"][number];
export type VacationBatchRecord = Paths["/v1/vacation/batches/{batch}/record"]["get"]["responses"][200]["content"]["application/json"]["data"];

export function useServerVacationBatches(schoolId: ID | null) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: schoolKey(schoolId, "vacation-batches"),
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/batches", { headers: scope(schoolId!) }))).data,
    enabled: usesApi("school") && !!schoolId,
    retry: retryUnlessRefused,
  });
  const refresh = () => {
    if (schoolId) {
      void client.invalidateQueries({ queryKey: schoolKey(schoolId, "vacation-batches") });
      void refreshSchool(client, schoolId);
    }
  };
  const create = useMutation({
    mutationFn: async (body: Paths["/v1/vacation/batches"]["post"]["requestBody"]["content"]["application/json"]) =>
      (await unwrap(api.POST("/v1/vacation/batches", { headers: scope(schoolId!), body }))).data,
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Paths["/v1/vacation/batches/{batch}"]["patch"]["requestBody"]["content"]["application/json"] }) =>
      (await unwrap(api.PATCH("/v1/vacation/batches/{batch}", { params: { path: { batch: id } }, headers: scope(schoolId!), body }))).data,
    onSuccess: refresh,
  });
  const close = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Paths["/v1/vacation/batches/{batch}/close"]["post"]["requestBody"]["content"]["application/json"] }) =>
      (await unwrap(api.POST("/v1/vacation/batches/{batch}/close", { params: { path: { batch: id } }, headers: scope(schoolId!), body }))).data,
    onSuccess: refresh,
  });
  const certificates = useMutation({
    mutationFn: async (id: string) => (await unwrap(api.POST("/v1/vacation/batches/{batch}/certificates", { params: { path: { batch: id } }, headers: scope(schoolId!) }))).data.given,
    onSuccess: () => {
      refresh();
      void client.invalidateQueries({ queryKey: schoolKey(schoolId, "certificates") });
    },
  });
  return { query, create, update, close, certificates };
}

export async function loadBatchRecord(schoolId: ID, batchId: string): Promise<VacationBatchRecord> {
  return (await unwrap(api.GET("/v1/vacation/batches/{batch}/record", { params: { path: { batch: batchId } }, headers: scope(schoolId) }))).data;
}
