"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { API_MODE, usesApi } from "@/lib/api/mode";
import { refreshSchool, retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { VacationRegistrationRow } from "@/lib/api/vacation-public";
import type { PaymentMethod } from "@/lib/types";
import type { ID } from "@/lib/types";

/** Vacation Classes bulk registration (spec section 49.1.4.1). */

export type BulkRow = Record<string, string>;
export type BulkPreview = {
  country: string;
  currency: string;
  student_count: number;
  amount_minor: number;
  ready: { line: number; username: string | null; name: string; class_name: string; programme_name?: string | null; bundle_name: string | null; subject_codes: string[]; amount_minor: number; source: string; referral_code?: string | null; heard_from?: string | null; heard_from_other?: string | null }[];
  /** column: the heading to correct. Older servers leave it out. */
  problems: { line: number; column?: string; reason: string }[];
};
export type BulkSlip = { name: string; username: string; code: string; class: string };
export type VacationBulkOrderRow = {
  id: string;
  session_id: string;
  country: string;
  payer_name: string;
  payer_phone: string;
  payer_email: string | null;
  payer_organisation: string | null;
  file_name: string;
  student_count: number;
  amount_minor: number;
  currency: string;
  status: string;
  created_at: string;
  payment: { method: string; reference: string; status: string; phone: string | null; last4: string | null; paid_at: string | null } | null;
  students: VacationRegistrationRow[];
  slips: BulkSlip[];
  payment_status?: string;
  checkout_url?: string | null;
  payment_display?: string | null;
};

const idempotency = () => ({ "Idempotency-Key": crypto.randomUUID() });

export async function previewVacationBulk(country: string, rows: BulkRow[], school: boolean): Promise<BulkPreview> {
  const path = school ? "/v1/vacation/school-bulk/preview" : "/v1/vacation/bulk/preview";
  return (await unwrap(api.POST(path, { body: { country, rows } }))).data as BulkPreview;
}

export async function createVacationBulk(
  school: boolean,
  body: { country: string; file_name: string; payer_name: string; payer_phone: string; payer_email?: string | null; payer_organisation?: string | null; rows: BulkRow[] },
): Promise<VacationBulkOrderRow> {
  const path = school ? "/v1/vacation/school-bulk" : "/v1/vacation/bulk-orders";
  return (await unwrap(api.POST(path, { headers: idempotency(), body }))).data as VacationBulkOrderRow;
}

export async function getVacationBulkOrder(id: string): Promise<VacationBulkOrderRow> {
  return (await unwrap(api.GET("/v1/vacation/bulk-orders/{order}", { params: { path: { order: id } } }))).data as VacationBulkOrderRow;
}

export async function payVacationBulk(id: string, body: { method: Exclude<PaymentMethod, "cash">; phone?: string | null; card_last4?: string | null }): Promise<VacationBulkOrderRow> {
  return (await unwrap(api.POST("/v1/vacation/bulk-orders/{order}/pay", { params: { path: { order: id } }, headers: idempotency(), body }))).data as VacationBulkOrderRow;
}

export async function cancelVacationBulk(id: string): Promise<VacationBulkOrderRow> {
  return (await unwrap(api.POST("/v1/vacation/bulk-orders/{order}/cancel", { params: { path: { order: id } } }))).data as VacationBulkOrderRow;
}

export function useVacationBulkOrder(id: string | null) {
  return useQuery({
    queryKey: ["vacation-bulk", id],
    queryFn: () => getVacationBulkOrder(id!),
    enabled: API_MODE && !!id,
    retry: retryUnlessRefused,
  });
}

export function useServerVacationBulkOrders(schoolId: ID | null, sessionId: ID | null) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: schoolKey(schoolId, "vacation-bulk-orders", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/bulk-orders", { headers: scope(schoolId!, sessionId) }))).data as VacationBulkOrderRow[],
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  const refresh = () => {
    if (schoolId) {
      void client.invalidateQueries({ queryKey: schoolKey(schoolId, "vacation-bulk-orders") });
      void client.invalidateQueries({ queryKey: schoolKey(schoolId, "vacation-registrations") });
      void refreshSchool(client, schoolId);
    }
  };
  const cash = useMutation({
    mutationFn: async (id: string) => (await unwrap(api.POST("/v1/vacation/bulk-orders/{order}/cash", { params: { path: { order: id } }, headers: scope(schoolId!, sessionId) }))).data as VacationBulkOrderRow,
    onSuccess: refresh,
  });
  const cancel = useMutation({
    mutationFn: async (id: string) => (await unwrap(api.POST("/v1/vacation/bulk-orders/{order}/coordinator-cancel", { params: { path: { order: id } }, headers: scope(schoolId!, sessionId) }))).data as VacationBulkOrderRow,
    onSuccess: refresh,
  });
  return { query, cash, cancel };
}
