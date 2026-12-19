"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused } from "@/lib/api/workspace";

/**
 * Each country's SMS partner (cpback GET, PUT platform/sms-providers): the
 * platform administrator picks Arkesel, Twilio or another partner per
 * country. Keys are write-only: the server says which are set and their last
 * four characters.
 */

type Paths = import("@/lib/api/schema").paths;
type Answer = Paths["/v1/platform/sms-providers"]["get"]["responses"][200]["content"]["application/json"];
export type CountrySms = Answer["data"][number];
export type SmsDriverInfo = Answer["meta"]["drivers"][number];
export type SmsProviderBody = NonNullable<Paths["/v1/platform/sms-providers/{country}"]["put"]["requestBody"]>["content"]["application/json"];

const KEY = ["platform", "sms-providers"] as const;

export function useSmsProviders() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: KEY,
    queryFn: () => unwrap(api.GET("/v1/platform/sms-providers")),
    enabled: usesApi("schools"),
    retry: retryUnlessRefused,
  });
  const save = useMutation({
    mutationFn: async ({ country, body }: { country: string; body: SmsProviderBody }) => (await unwrap(api.PUT("/v1/platform/sms-providers/{country}", { params: { path: { country } }, body }))).data,
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
  const test = useMutation({
    mutationFn: async ({ country, phone }: { country: string; phone: string }) => (await unwrap(api.POST("/v1/platform/sms-providers/{country}/test", { params: { path: { country } }, body: { phone } }))).data,
  });
  return { query, save, test };
}
