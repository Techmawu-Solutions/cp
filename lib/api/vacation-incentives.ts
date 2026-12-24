"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

export type ServerIncentive = {
  id: string;
  session_id: string;
  name: string;
  kind: string;
  quantity: number | null;
  unit: string | null;
  description: string | null;
  active: boolean;
  pending: number;
  issued: number;
  awards: {
    id: string;
    incentive_id: string;
    incentive_name: string;
    kind: string;
    quantity: number | null;
    unit: string | null;
    registration_id: string;
    student_id: string;
    name: string;
    status: string;
    reference: string | null;
    note: string | null;
    issued_at: string | null;
  }[];
};

export function useServerIncentives(schoolId: ID | null, sessionId: ID | null) {
  const client = useQueryClient();
  const key = schoolKey(schoolId, "vacation-incentives", sessionId);
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/incentives", { headers: scope(schoolId!) }))).data as ServerIncentive[],
    enabled: !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  const refresh = () => client.invalidateQueries({ queryKey: key });
  return {
    query,
    create: async (body: { name: string; kind: "data" | "other"; quantity?: number | null; unit?: string | null; description?: string | null }) => {
      await unwrap(api.POST("/v1/vacation/incentives", { headers: scope(schoolId!), body }));
      await refresh();
    },
    /** Stopped, students who pay from now on don't get it; started again, everyone who has paid does. */
    setActive: async (id: string, active: boolean) => {
      const name = query.data?.find((i) => i.id === id)?.name ?? "";
      await unwrap(api.PATCH("/v1/vacation/incentives/{incentive}", { headers: scope(schoolId!), params: { path: { incentive: id } }, body: { name, active } }));
      await refresh();
    },
    /** Only while nobody has received it. */
    remove: async (id: string) => {
      await unwrap(api.DELETE("/v1/vacation/incentives/{incentive}", { headers: scope(schoolId!), params: { path: { incentive: id } } }));
      await refresh();
    },
    issue: async (awardId: string, body: { reference?: string | null; note?: string | null }) => {
      await unwrap(api.POST("/v1/vacation/incentive-awards/{award}/issue", { headers: scope(schoolId!), params: { path: { award: awardId } }, body }));
      await refresh();
    },
  };
}

export function useMyIncentives(enabled: boolean) {
  return useQuery({
    queryKey: ["vacation-incentives-mine"],
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/incentives/mine"))).data as ServerIncentive["awards"],
    enabled,
    retry: retryUnlessRefused,
  });
}
