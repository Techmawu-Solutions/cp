"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

export type VacationOverviewPage = {
  session_id: string;
  session_name: string;
  currency: string;
  unmatched: number;
  registrations: number;
  paid: number;
  awaiting_payment: number;
  revenue_minor: number;
  new_students: number;
  existing_students: number;
  revenue_by_day: { date: string; label: string; amount_minor: number }[];
  payment_methods: { method: string; amount_minor: number }[];
  enrolments_by_subject: { subject_id: string; name: string; students: number }[];
  bundles: { id: string; name: string; sold: number }[];
  individual_sold: number;
  latest: { id: string; name: string; class_name: string | null; home_school_name: string | null; amount_minor: number; status: string; created_at: string }[];
};

export type GuardianAlertsPage = {
  enabled: boolean;
  late_after_minutes: number;
  away_minutes: number;
  texts: { id: string; kind: string; to: string; body: string; status: string; sent_at: string; student_name: string | null; live_title: string | null }[];
};

export function useServerVacationOverview(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "vacation-overview", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/overview", { headers: scope(schoolId!, sessionId) }))).data as VacationOverviewPage,
    enabled: !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
}

export function useServerGuardianAlerts(schoolId: ID | null) {
  const client = useQueryClient();
  const key = schoolKey(schoolId, "vacation-guardian-alerts");
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/guardian-alerts", { headers: scope(schoolId!) }))).data as GuardianAlertsPage,
    enabled: !!schoolId,
    retry: retryUnlessRefused,
  });
  return {
    query,
    save: async (body: { enabled: boolean; late_after_minutes: number; away_minutes: number }) => {
      await unwrap(api.PATCH("/v1/vacation/guardian-alerts", { headers: scope(schoolId!), body }));
      await client.invalidateQueries({ queryKey: key });
    },
  };
}
