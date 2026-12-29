"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

/** Vacation coordinator prices and bundles on the server (spec section 49.1.3). */

type Paths = import("@/lib/api/schema").paths;
export type VacationPricingPage = Paths["/v1/vacation/pricing"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type VacationPriceRow = VacationPricingPage["prices"][number];
export type VacationBundleRow = VacationPricingPage["bundles"][number];

export function useServerVacationPricing(schoolId: ID | null, sessionId: ID | null) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: schoolKey(schoolId, "vacation-pricing", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/pricing", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  const refresh = () => {
    if (schoolId) {
      void client.invalidateQueries({ queryKey: schoolKey(schoolId, "vacation-pricing") });
      void refreshSchool(client, schoolId);
    }
  };
  const savePrice = useMutation({
    mutationFn: async ({ subjectId, body }: { subjectId: string; body: NonNullable<Paths["/v1/vacation/prices/{subject}"]["put"]["requestBody"]>["content"]["application/json"] }) =>
      (await unwrap(api.PUT("/v1/vacation/prices/{subject}", { params: { path: { subject: subjectId } }, headers: scope(schoolId!, sessionId), body }))).data,
    onSuccess: refresh,
  });
  const createBundle = useMutation({
    mutationFn: async (body: Paths["/v1/vacation/bundles"]["post"]["requestBody"]["content"]["application/json"]) =>
      (await unwrap(api.POST("/v1/vacation/bundles", { headers: scope(schoolId!, sessionId), body }))).data,
    onSuccess: refresh,
  });
  const updateBundle = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Paths["/v1/vacation/bundles/{bundle}"]["patch"]["requestBody"]["content"]["application/json"] }) =>
      (await unwrap(api.PATCH("/v1/vacation/bundles/{bundle}", { params: { path: { bundle: id } }, headers: scope(schoolId!, sessionId), body }))).data,
    onSuccess: refresh,
  });
  const deleteBundle = useMutation({
    mutationFn: async (id: string) => void (await unwrap(api.DELETE("/v1/vacation/bundles/{bundle}", { params: { path: { bundle: id } }, headers: scope(schoolId!, sessionId) }))),
    onSuccess: refresh,
  });
  const saveRules = useMutation({
    mutationFn: async (min_subjects: number) => (await unwrap(api.PUT("/v1/vacation/registration-rules", { headers: scope(schoolId!, sessionId), body: { min_subjects } }))).data,
    onSuccess: refresh,
  });
  const saveMarkup = useMutation({
    mutationFn: async (markup_percent: number) => (await unwrap(api.PUT("/v1/vacation/markup", { headers: scope(schoolId!, sessionId), body: { markup_percent } }))).data,
    onSuccess: refresh,
  });
  const saveBundlePlan = useMutation({
    mutationFn: async (body: Paths["/v1/vacation/bundle-plans"]["put"]["requestBody"]["content"]["application/json"]) => (await unwrap(api.PUT("/v1/vacation/bundle-plans", { headers: scope(schoolId!, sessionId), body }))).data,
    onSuccess: refresh,
  });
  const savePriceBy = useMutation({
    mutationFn: async (price_by: "subject" | "bundle") => (await unwrap(api.PUT("/v1/vacation/price-by", { headers: scope(schoolId!, sessionId), body: { price_by } }))).data,
    onSuccess: refresh,
  });
  return { query, savePrice, createBundle, updateBundle, deleteBundle, saveRules, saveMarkup, saveBundlePlan, savePriceBy };
}
