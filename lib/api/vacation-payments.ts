"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

/**
 * The payments audit, unfinished payments and reminders on the server (spec
 * section 49.1.4.4): a workspace's own, and the platform administrator's across countries.
 */

type Paths = import("@/lib/api/schema").paths;
export type PaymentsPage = Paths["/v1/vacation/payments"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type PaymentRow = PaymentsPage["rows"][number];
export type PaymentTimeline = Paths["/v1/vacation/payments/{payment}/events"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type PaymentEventRow = PaymentTimeline["events"][number];
export type UnpaidPage = Paths["/v1/vacation/unpaid"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type UnpaidRow = UnpaidPage["rows"][number];
export type PaystackReport = Paths["/v1/platform/payments/paystack-check"]["post"]["responses"][200]["content"]["application/json"]["data"];
export type FollowUpOutcome = "called" | "no_answer" | "will_pay" | "not_interested" | "other";

export interface PaymentFilters {
  status?: string;
  method?: string;
  search?: string;
  from?: string;
  to?: string;
  flagged?: boolean;
  /** Staff member who took a cash payment (user id). */
  recordedBy?: string;
  page: number;
  country?: string;
}

const clean = (f: PaymentFilters) => ({
  ...(f.status ? { status: f.status as "pending" | "succeeded" | "failed" | "refunded" } : {}),
  ...(f.method ? { method: f.method } : {}),
  ...(f.search?.trim() ? { search: f.search.trim() } : {}),
  ...(f.from ? { from: f.from } : {}),
  ...(f.to ? { to: f.to } : {}),
  ...(f.flagged ? { flagged: "1" } : {}),
  ...(f.recordedBy ? { recorded_by: f.recordedBy } : {}),
  page: f.page,
});

/** A workspace's payments in the batch on screen. */
export function useVacationPayments(schoolId: ID | null, sessionId: ID | null, filters: PaymentFilters) {
  return useQuery({
    queryKey: schoolKey(schoolId, "vacation-payments", sessionId, JSON.stringify(filters)),
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/payments", { headers: scope(schoolId!, sessionId), params: { query: clean(filters) as never } }))).data as PaymentsPage,
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
    placeholderData: (prev) => prev,
  });
}

/** Payments across Vacation Classes, for the platform administrator. */
export function usePlatformPayments(filters: PaymentFilters) {
  return useQuery({
    queryKey: ["platform-payments", JSON.stringify(filters)],
    queryFn: async () => (await unwrap(api.GET("/v1/platform/payments", { params: { query: { ...clean(filters), ...(filters.country ? { country: filters.country } : {}) } as never } }))).data as PaymentsPage,
    enabled: usesApi("schools"),
    retry: retryUnlessRefused,
    placeholderData: (prev) => prev,
  });
}

/** One payment's timeline: the workspace's, or the platform's when schoolId is null. */
export function usePaymentEvents(paymentId: string | null, schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: ["payment-events", schoolId ?? "platform", paymentId],
    queryFn: async () =>
      schoolId
        ? ((await unwrap(api.GET("/v1/vacation/payments/{payment}/events", { headers: scope(schoolId, sessionId), params: { path: { payment: paymentId! } } }))).data as PaymentTimeline)
        : ((await unwrap(api.GET("/v1/platform/payments/{payment}/events", { params: { path: { payment: paymentId! } } }))).data as PaymentTimeline),
    enabled: !!paymentId,
    retry: retryUnlessRefused,
  });
}

/** Registrations awaiting payment, reminders and follow-ups. */
export function useUnpaid(schoolId: ID | null, sessionId: ID | null) {
  const client = useQueryClient();
  const key = schoolKey(schoolId, "vacation-unpaid", sessionId);
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/unpaid", { headers: scope(schoolId!, sessionId) }))).data as UnpaidPage,
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  const refresh = () => void client.invalidateQueries({ queryKey: key });
  const remind = useMutation({
    mutationFn: async (body: { registration_ids: string[]; channels: ("sms" | "email")[] }) => (await unwrap(api.POST("/v1/vacation/reminders", { headers: scope(schoolId!, sessionId), body }))).data,
    onSuccess: refresh,
  });
  const setAuto = useMutation({
    mutationFn: async (enabled: boolean) => (await unwrap(api.PATCH("/v1/vacation/payment-reminders", { headers: scope(schoolId!, sessionId), body: { enabled } }))).data,
    onSuccess: refresh,
  });
  const followUp = useMutation({
    mutationFn: async ({ id, outcome, note }: { id: string; outcome: FollowUpOutcome; note: string | null }) =>
      (await unwrap(api.POST("/v1/vacation/registrations/{registration}/follow-ups", { headers: scope(schoolId!, sessionId), params: { path: { registration: id } }, body: { outcome, note } }))).data,
    onSuccess: refresh,
  });
  return { query, remind, setAuto, followUp };
}

/** Our payments against Paystack's own list, for up to 31 days. */
export function usePaystackCheck() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: { from: string; to: string }) => (await unwrap(api.POST("/v1/platform/payments/paystack-check", { body }))).data as PaystackReport,
    onSuccess: () => void client.invalidateQueries({ queryKey: ["platform-payments"] }),
  });
}
