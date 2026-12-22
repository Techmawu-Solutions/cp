"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID, TeacherPayMethod } from "@/lib/types";
import type { ServerTeacherPay } from "@/lib/vacation-pay";

/** Vacation teacher pay for one batch (spec section 49.1.5). Amounts are minor units. */
export function useServerTeacherPay(schoolId: ID | null, sessionId: ID | null) {
  const client = useQueryClient();
  const key = schoolKey(schoolId, "vacation-teacher-pay", sessionId);
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/batches/{batch}/teacher-pay", { headers: scope(schoolId!, sessionId), params: { path: { batch: sessionId! } } }))).data as ServerTeacherPay,
    enabled: !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  const put = (page: unknown) => client.setQueryData(key, page as ServerTeacherPay);
  const batch = { path: { batch: sessionId! } };
  return {
    query,
    setDefaultRate: async (rateMinor: number | null) => {
      put((await unwrap(api.PUT("/v1/vacation/batches/{batch}/teacher-pay/rate", { headers: scope(schoolId!, sessionId), params: batch, body: { hourly_rate_minor: rateMinor } }))).data);
    },
    setTeacherRate: async (teacherId: string, rateMinor: number | null) => {
      put((await unwrap(api.PUT("/v1/vacation/batches/{batch}/teacher-pay/teachers/{teacher}/rate", { headers: scope(schoolId!, sessionId), params: { path: { batch: sessionId!, teacher: teacherId } }, body: { hourly_rate_minor: rateMinor } }))).data);
    },
    pay: async (teacherId: string, body: { amount_minor: number; method: TeacherPayMethod; reference?: string | null; note?: string | null; paid_on: string }) => {
      put((await unwrap(api.POST("/v1/vacation/batches/{batch}/teacher-pay/teachers/{teacher}/payouts", { headers: scope(schoolId!, sessionId), params: { path: { batch: sessionId!, teacher: teacherId } }, body }))).data);
    },
    remove: async (payoutId: string) => {
      await unwrap(api.DELETE("/v1/vacation/teacher-payouts/{payout}", { headers: scope(schoolId!, sessionId), params: { path: { payout: payoutId } } }));
      await client.invalidateQueries({ queryKey: key });
    },
  };
}
