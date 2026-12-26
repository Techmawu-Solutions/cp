"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { VacationAddable, VacationRefundRow, VacationRegistrationRow } from "@/lib/api/vacation-public";
import type { ID } from "@/lib/types";

/** Coordinator registrations and payments on the server (spec section 49.1.6). */

export function useServerVacationRegistrations(schoolId: ID | null, sessionId: ID | null) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: schoolKey(schoolId, "vacation-registrations", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/registrations", { headers: scope(schoolId!, sessionId) }))).data as VacationRegistrationRow[],
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  const refresh = () => {
    if (schoolId) {
      void client.invalidateQueries({ queryKey: schoolKey(schoolId, "vacation-registrations") });
      void refreshSchool(client, schoolId);
    }
  };
  const cancel = useMutation({
    mutationFn: async (id: string) => (await unwrap(api.POST("/v1/vacation/registrations/{registration}/cancel", { params: { path: { registration: id } }, headers: scope(schoolId!, sessionId) }))).data,
    onSuccess: refresh,
  });
  const cash = useMutation({
    mutationFn: async (id: string) => (await unwrap(api.POST("/v1/vacation/registrations/{registration}/cash", { params: { path: { registration: id } }, headers: scope(schoolId!, sessionId) }))).data as VacationRegistrationRow,
    onSuccess: refresh,
  });
  const refund = useMutation({
    mutationFn: async ({ id, grant }: { id: string; grant: boolean }) =>
      (await unwrap(api.POST("/v1/vacation/registrations/{registration}/refund", { params: { path: { registration: id } }, headers: scope(schoolId!, sessionId), body: { grant } }))).data,
    onSuccess: refresh,
  });
  const joinCode = useMutation({
    mutationFn: async (id: string) => (await unwrap(api.POST("/v1/vacation/registrations/{registration}/join-code", { params: { path: { registration: id } }, headers: scope(schoolId!, sessionId) }))).data as VacationRegistrationRow,
    onSuccess: refresh,
  });
  const programme = useMutation({
    mutationFn: async ({ id, programmeId }: { id: string; programmeId: string | null }) =>
      (await unwrap(api.PATCH("/v1/vacation/registrations/{registration}/programme", { params: { path: { registration: id } }, headers: scope(schoolId!, sessionId), body: { programme_id: programmeId } }))).data,
    onSuccess: refresh,
  });
  const retryRefund = useMutation({
    mutationFn: async (id: string) => (await unwrap(api.POST("/v1/vacation/refunds/{refund}/retry", { params: { path: { refund: id } }, headers: scope(schoolId!, sessionId) }))).data as VacationRefundRow,
    onSuccess: refresh,
  });
  const refundByHand = useMutation({
    mutationFn: async ({ id, reference, note }: { id: string; reference?: string; note?: string }) =>
      (await unwrap(api.POST("/v1/vacation/refunds/{refund}/paid-by-hand", { params: { path: { refund: id } }, headers: scope(schoolId!, sessionId), body: { reference: reference || null, note: note || null } }))).data as VacationRefundRow,
    onSuccess: refresh,
  });
  const addable = async (id: string) => (await unwrap(api.GET("/v1/vacation/registrations/{registration}/addable-by-staff", { params: { path: { registration: id } }, headers: scope(schoolId!, sessionId) }))).data as VacationAddable;
  const addSubjects = useMutation({
    mutationFn: async ({ id, subjectIds }: { id: string; subjectIds: string[] }) =>
      (await unwrap(api.POST("/v1/vacation/registrations/{registration}/additions/cash", { params: { path: { registration: id } }, headers: scope(schoolId!, sessionId), body: { subject_ids: subjectIds } }))).data,
    onSuccess: refresh,
  });
  return { addable, addSubjects, query, programme, cancel, cash, refund, joinCode, retryRefund, refundByHand };
}
