"use client";

import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

/** Promotion and graduation on the server (cp spec section 22.4). */

export interface PromotionSession {
  id: ID;
  academic_year_id: ID;
  year_name: string;
  year_start: string;
  name: string;
  start_date: string;
  end_date: string;
  status: "active" | "upcoming" | "closed";
  students: number;
  classes: number;
}

export interface PromotionRunRow {
  id: ID;
  from_session_id: ID;
  to_session_id: ID;
  from_label: string;
  to_label: string;
  status: "applied" | "undone";
  counts: { promote: number; repeat: number; graduate: number; leave: number };
  created_at: string | null;
  created_by: string;
  can_undo: boolean;
}

export interface PromotionOverview {
  kind: string;
  progression: string;
  levels: string[];
  sessions: PromotionSession[];
  runs: PromotionRunRow[];
}

export interface PromotionClass {
  id: ID;
  name: string;
  level: string;
  programme_id: ID;
  programme_code: string;
  capacity: number;
}

export interface PromotionStudent {
  id: ID;
  first_name: string;
  last_name: string;
  student_number: string;
  class_id: ID;
}

export interface PromotionPlan {
  from_classes: PromotionClass[];
  to_classes: PromotionClass[];
  students: PromotionStudent[];
}

const on = (schoolId: ID | null) => usesApi("school") && !!schoolId;

export function useApiPromotion(schoolId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "promotion"),
    queryFn: async () => (await unwrap(api.GET("/v1/promotion", { headers: scope(schoolId!) }))).data as unknown as PromotionOverview,
    enabled: on(schoolId),
    retry: retryUnlessRefused,
  });
}

export function useApiPromotionPlan(schoolId: ID | null, fromId: ID, toId: ID) {
  return useQuery({
    queryKey: schoolKey(schoolId, "promotion", "plan", fromId, toId),
    queryFn: async () =>
      (await unwrap(api.GET("/v1/promotion/plan", { params: { query: { from_session_id: fromId, to_session_id: toId } }, headers: scope(schoolId!) }))).data as unknown as PromotionPlan,
    enabled: on(schoolId) && !!fromId && !!toId,
    retry: retryUnlessRefused,
  });
}
