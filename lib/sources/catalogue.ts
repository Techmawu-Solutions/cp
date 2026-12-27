"use client";

import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { addProgrammesFromCatalogue, addSubjectsFromCatalogue, submitCatalogueRequest } from "@/lib/actions";
import { toCatalogueRequest, useApiCatalogue, useApiCatalogueRequests } from "@/lib/api/academic";
import { api, unwrap } from "@/lib/api/client";
import { catalogueCode } from "@/lib/catalogue-code";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, scope } from "@/lib/api/workspace";
import { DEFAULT_COUNTRY, countryIdOf, inCatalogueOf } from "@/lib/data/geography";
import { useCurrentUser } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { CatalogueRequest, ID, SchoolType } from "@/lib/types";

export type CatalogueKind = "programme" | "subject";

export interface CatalogueItem {
  id: ID;
  name: string;
  code: string;
  description: string;
  active: boolean;
  /** Subjects only. */
  category?: "core" | "elective";
  programmeCodes: string[];
  /** Subjects only: the kinds of school that teach it; empty or missing for every kind. */
  schoolCategories?: SchoolType[];
}

/** Choosing from the platform catalogue, and asking for what it lacks (spec sections 17.1 and 17.2). */
export interface CatalogueSource {
  pending: boolean;
  /** The school's own country's entries. */
  items: CatalogueItem[];
  /** The school's requests, newest first. */
  requests: CatalogueRequest[];
  /** Offers the entries in a session; answers how many were new. */
  offer: (sessionId: ID, ids: ID[]) => Promise<number>;
  /** Without a code, one is made from the name. */
  request: (r: { name: string; code: string; description: string; reason: string }) => unknown;
}

export const useCatalogueSource: (kind: CatalogueKind, schoolId: ID) => CatalogueSource = usesApi("school") ? useApiSource : useDemoSource;

const newestFirst = (a: CatalogueRequest, b: CatalogueRequest) => b.createdAt.localeCompare(a.createdAt);

function useDemoSource(kind: CatalogueKind, schoolId: ID): CatalogueSource {
  const me = useCurrentUser();
  // Schools choose from their own country's catalogue (spec section 17.1).
  const school = useStore((s) => s.schools.find((x) => x.id === schoolId));
  const countryId = school ? countryIdOf(school) : DEFAULT_COUNTRY;
  const programmes = useStore((s) => s.catalogueProgrammes);
  const subjects = useStore((s) => s.catalogueSubjects);
  const requests = useStore((s) => s.catalogueRequests);
  const items = useMemo(
    (): CatalogueItem[] => (kind === "programme" ? programmes.filter(inCatalogueOf(countryId)).map((p) => ({ ...p, programmeCodes: [] })) : subjects.filter(inCatalogueOf(countryId))),
    [kind, programmes, subjects, countryId],
  );
  return {
    pending: false,
    items,
    requests: requests.filter((r) => r.kind === kind && r.schoolId === schoolId).sort(newestFirst),
    offer: async (sessionId, ids) => (kind === "programme" ? addProgrammesFromCatalogue(schoolId, sessionId, ids) : addSubjectsFromCatalogue(schoolId, sessionId, ids)).length,
    request: (r) => submitCatalogueRequest({ kind, ...r, code: r.code || catalogueCode(r.name, items.map((i) => i.code)), schoolId, requestedBy: me!.user.id }),
  };
}

function useApiSource(kind: CatalogueKind, schoolId: ID): CatalogueSource {
  const client = useQueryClient();
  const { data: catalogue, isPending } = useApiCatalogue(schoolId);
  const { data: requests } = useApiCatalogueRequests(schoolId);
  const items = useMemo(
    (): CatalogueItem[] =>
      kind === "programme"
        ? (catalogue?.programmes ?? []).map((p) => ({ id: p.id, name: p.name, code: p.code, description: p.description ?? "", active: p.active, programmeCodes: [] }))
        : (catalogue?.subjects ?? []).map((s) => ({ id: s.id, name: s.name, code: s.code, description: s.description ?? "", active: s.active, category: s.category, programmeCodes: s.programmes.map((p) => p.code), schoolCategories: s.school_categories })),
    [kind, catalogue],
  );
  return {
    pending: isPending,
    items,
    requests: (requests ?? []).map(toCatalogueRequest).filter((r) => r.kind === kind).sort(newestFirst),
    offer: async (sessionId, ids) => {
      const call = { headers: scope(schoolId, sessionId), body: { ids } };
      const { data } = await unwrap(kind === "programme" ? api.POST("/v1/programmes/from-catalogue", call) : api.POST("/v1/subjects/from-catalogue", call));
      await refreshSchool(client, schoolId);
      return data.added;
    },
    request: async (r) => {
      await unwrap(api.POST("/v1/catalogue-requests", { headers: scope(schoolId), body: { kind, name: r.name, code: r.code || null, description: r.description || null, reason: r.reason } }));
      await refreshSchool(client, schoolId);
    },
  };
}
