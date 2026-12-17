"use client";

import { useQueryClient } from "@tanstack/react-query";
import { toProgramme, useApiProgrammes } from "@/lib/api/academic";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, scope } from "@/lib/api/workspace";
import { useSchoolData } from "@/lib/queries";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { Programme } from "@/lib/types";
import type { ProgrammeValues } from "@/components/academic/forms";

/** The Programmes page (spec section 17). */
export interface ProgrammesSource {
  state: LoadState;
  rows: (Programme & { classCount: number; studentCount: number })[];
  save: (p: Programme, v: ProgrammeValues) => unknown;
  remove: (p: Programme) => unknown;
}

export const useProgrammesSource: () => ProgrammesSource = usesApi("school") ? useApiSource : useDemoSource;

function useDemoSource(): ProgrammesSource {
  const d = useSchoolData();
  return {
    state: READY,
    rows: d.programmes.map((p) => ({
      ...p,
      classCount: d.classes.filter((c) => c.programmeId === p.id).length,
      studentCount: d.placements.filter((x) => d.byId.class.get(x.classId)?.programmeId === p.id).length,
    })),
    save: (p, v) => {
      const st = useStore.getState();
      st.update("programmes", p.id, { ...v, code: v.code.toUpperCase() });
      st.audit({ schoolId: d.schoolId, action: "Programme updated", target: v.name, category: "academic" });
    },
    remove: (p) => {
      const st = useStore.getState();
      st.remove("programmes", p.id);
      st.audit({ schoolId: d.schoolId, action: "Programme deleted", target: p.name, category: "academic" });
    },
  };
}

function useApiSource(): ProgrammesSource {
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  const programmes = useApiProgrammes(schoolId, sessionId);
  const headers = schoolId ? scope(schoolId, sessionId) : {};
  return {
    state: loadState(!!sessionId, programmes),
    rows: (programmes.data ?? []).map((p) => ({ ...toProgramme({ schoolId: schoolId!, sessionId: sessionId! }, p), classCount: p.counts?.classes ?? 0, studentCount: p.counts?.students ?? 0 })),
    // The name and code are the catalogue's.
    save: async (p, v) => {
      await unwrap(api.PATCH("/v1/programmes/{programme}", { params: { path: { programme: p.id } }, headers, body: { description: v.description || null, status: v.status } }));
      await refreshSchool(client, schoolId!);
    },
    remove: async (p) => {
      await unwrap(api.DELETE("/v1/programmes/{programme}", { params: { path: { programme: p.id } }, headers }));
      await refreshSchool(client, schoolId!);
    },
  };
}
