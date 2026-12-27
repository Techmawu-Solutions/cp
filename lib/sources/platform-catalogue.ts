"use client";

import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { importCatalogueProgrammes, importCatalogueSubjects, resolveCatalogueRequest } from "@/lib/actions";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { cpPlace, useApiCountries, type ApiCountry } from "@/lib/api/schools";
import { retryUnlessRefused } from "@/lib/api/workspace";
import { COUNTRIES, countryIdOf, inCatalogueOf, DEFAULT_COUNTRY } from "@/lib/data/geography";
import { uid } from "@/lib/helpers";
import { catalogueCode, withCodes } from "@/lib/catalogue-code";
import { filledCells, issuesByRow } from "@/lib/sources/import-rows";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import type { CatalogueItem, CatalogueKind } from "@/lib/sources/catalogue";
import { useStore } from "@/lib/store";
import type { CatalogueRequest, ID, SchoolType } from "@/lib/types";
import type { ImportIssue } from "@/components/tables/import-wizard";

/*
 * The platform's side of the catalogue (spec sections 17.1, 17.2 and 23.1):
 * one per country, the schools' requests, and adding entries from a file.
 * Everything here reads "countryId" as cp's own country id ("gh").
 */

const onServer = usesApi("schools") && usesApi("school");

/** The countries the platform works in. On the server, only those it has been set up for. */
export const useCountryChoices: () => { id: ID; name: string }[] = onServer ? useApiChoices : () => COUNTRIES;

function useApiChoices() {
  const { data } = useApiCountries();
  return useMemo(() => COUNTRIES.filter((c) => (data ? data.some((a) => a.code === c.code) : c.id === DEFAULT_COUNTRY)), [data]);
}

/** The server's id for one of cp's countries. */
const serverId = (countries: ApiCountry[] | undefined, countryId: ID | null) => countries?.find((c) => c.code === COUNTRIES.find((x) => x.id === countryId)?.code)?.id;

export interface CatalogueEntry extends CatalogueItem {
  /** How many schools offer it. */
  schools: number;
}

/** Every code of a country's catalogue. A made code is none of them. */
export const codesInUse = (programmes: { code: string }[], subjects: { code: string }[]) => [...programmes, ...subjects].map((x) => x.code);

/** An empty code is made from the name (spec section 17.1). */
export type EntryDraft = { name: string; code: string; description: string; active: boolean; category: "core" | "elective"; programmeCodes: string[]; schoolCategories: SchoolType[] };

export interface PlatformCatalogue {
  state: LoadState;
  programmes: CatalogueEntry[];
  subjects: CatalogueEntry[];
  /** Adds an entry, or changes the one named. */
  save: (kind: CatalogueKind, id: ID | null, draft: EntryDraft) => unknown;
}

export const usePlatformCatalogue: (countryId: ID | null) => PlatformCatalogue = onServer ? useApiCatalogue : useDemoCatalogue;

function useDemoCatalogue(countryId: ID | null): PlatformCatalogue {
  const allProgrammes = useStore((s) => s.catalogueProgrammes);
  const allSubjects = useStore((s) => s.catalogueSubjects);
  const offeredProgrammes = useStore((s) => s.programmes);
  const offeredSubjects = useStore((s) => s.subjects);
  return useMemo(() => {
    const offering = new Map<ID, Set<ID>>();
    for (const x of [...offeredProgrammes, ...offeredSubjects]) if (x.catalogueId) offering.set(x.catalogueId, (offering.get(x.catalogueId) ?? new Set()).add(x.schoolId));
    const mine = inCatalogueOf(countryId ?? DEFAULT_COUNTRY);
    const schools = (id: ID) => offering.get(id)?.size ?? 0;
    return {
      state: READY,
      programmes: allProgrammes.filter(mine).map((p) => ({ ...p, programmeCodes: [], schools: schools(p.id) })),
      subjects: allSubjects.filter(mine).map((s) => ({ ...s, schools: schools(s.id) })),
      save: (kind, id, { category, programmeCodes, schoolCategories, ...base }) => {
        const st = useStore.getState();
        base = { ...base, code: base.code || catalogueCode(base.name, codesInUse(allProgrammes.filter(mine), allSubjects.filter(mine))) };
        if (kind === "programme") {
          if (id) st.update("catalogueProgrammes", id, base);
          else st.insert("catalogueProgrammes", { id: uid("cat_p"), countryId: countryId ?? DEFAULT_COUNTRY, ...base });
        } else {
          const full = { ...base, category, programmeCodes, schoolCategories };
          if (id) st.update("catalogueSubjects", id, full);
          else st.insert("catalogueSubjects", { id: uid("cat_s"), countryId: countryId ?? DEFAULT_COUNTRY, ...full });
        }
        st.audit({ schoolId: null, action: `Catalogue ${kind} ${id ? "updated" : "added"}`, target: base.name, category: "academic" });
      },
    };
  }, [allProgrammes, allSubjects, offeredProgrammes, offeredSubjects, countryId]);
}

const KEY = "platform-catalogue";

function useApiCatalogue(countryId: ID | null): PlatformCatalogue {
  const client = useQueryClient();
  const countries = useApiCountries();
  const country = serverId(countries.data, countryId);
  const query = { params: { query: { country_id: country ?? "" } } };
  const programmes = useQuery({ queryKey: [KEY, country, "programme"], queryFn: async () => (await unwrap(api.GET("/v1/platform/catalogue/programmes", query))).data, enabled: !!country, retry: retryUnlessRefused });
  const subjects = useQuery({ queryKey: [KEY, country, "subject"], queryFn: async () => (await unwrap(api.GET("/v1/platform/catalogue/subjects", query))).data, enabled: !!country, retry: retryUnlessRefused });
  return {
    state: loadState(!!countryId, countries, programmes, subjects),
    programmes: (programmes.data ?? []).map((p) => ({ id: p.id, name: p.name, code: p.code, description: p.description ?? "", active: p.active, programmeCodes: [], schools: p.schools_count ?? 0 })),
    subjects: (subjects.data ?? []).map((s) => ({ id: s.id, name: s.name, code: s.code, description: s.description ?? "", active: s.active, category: s.category, programmeCodes: s.programmes.map((p) => p.code), schoolCategories: s.school_categories, schools: s.schools_count ?? 0 })),
    save: async (kind, id, d) => {
      const base = { name: d.name, code: d.code || null, description: d.description || null, active: d.active };
      if (kind === "programme") {
        if (id) await unwrap(api.PATCH("/v1/platform/catalogue/programmes/{catalogueProgramme}", { params: { path: { catalogueProgramme: id } }, body: base }));
        else await unwrap(api.POST("/v1/platform/catalogue/programmes", { body: { ...base, country_id: country! } }));
      } else {
        const body = { ...base, category: d.category, school_categories: d.schoolCategories, programme_ids: (programmes.data ?? []).filter((p) => d.programmeCodes.includes(p.code)).map((p) => p.id) };
        if (id) await unwrap(api.PATCH("/v1/platform/catalogue/subjects/{catalogueSubject}", { params: { path: { catalogueSubject: id } }, body }));
        else await unwrap(api.POST("/v1/platform/catalogue/subjects", { body: { ...body, country_id: country! } }));
      }
      await client.invalidateQueries({ queryKey: [KEY] });
    },
  };
}

// ------------------------------------------------------------------ schools' requests

export interface RequestRow extends CatalogueRequest {
  schoolName: string;
  requesterName: string;
  /** The school's country, whose catalogue it would join. */
  countryId: ID;
}

export interface RequestsSource {
  state: LoadState;
  /** Those waiting first, then newest first. */
  rows: RequestRow[];
  approve: (r: RequestRow, as: { existingId: ID } | { name: string; code: string; description: string }) => unknown;
  decline: (r: RequestRow, note: string) => unknown;
}

export const useCatalogueRequests: () => RequestsSource = onServer ? useApiRequests : useDemoRequests;

const waitingFirst = (a: CatalogueRequest, b: CatalogueRequest) => Number(a.status !== "pending") - Number(b.status !== "pending") || b.createdAt.localeCompare(a.createdAt);

function useDemoRequests(): RequestsSource {
  const requests = useStore((s) => s.catalogueRequests);
  const schools = useStore((s) => s.schools);
  const users = useStore((s) => s.users);
  return {
    state: READY,
    rows: requests
      .map((r): RequestRow => {
        const school = schools.find((s) => s.id === r.schoolId);
        return { ...r, schoolName: school?.name ?? "", requesterName: users.find((u) => u.id === r.requestedBy)?.name ?? "", countryId: school ? countryIdOf(school) : DEFAULT_COUNTRY };
      })
      .sort(waitingFirst),
    approve: (r, as) => {
      const st = useStore.getState();
      const existing = "existingId" in as ? (r.kind === "programme" ? st.catalogueProgrammes : st.catalogueSubjects).find((c) => c.id === as.existingId) : undefined;
      if (existing) resolveCatalogueRequest(r.id, { approve: true, existingId: existing.id, name: existing.name, code: existing.code, description: existing.description });
      else if (!("existingId" in as)) resolveCatalogueRequest(r.id, { approve: true, ...as });
    },
    decline: (r, note) => resolveCatalogueRequest(r.id, { approve: false, note }),
  };
}

/** Everyone waiting is read, however many; of those answered, the latest. */
async function readRequests() {
  const page = async (status: "pending" | "approved" | "declined", cursor?: string) => unwrap(api.GET("/v1/platform/catalogue/requests", { params: { query: { status, per_page: 100, ...(cursor ? { cursor } : {}) } } }));
  const waiting = [];
  let cursor: string | undefined;
  do {
    const next = await page("pending", cursor);
    waiting.push(...next.data);
    cursor = next.meta.next_cursor ?? undefined;
  } while (cursor);
  const [approved, declined] = await Promise.all([page("approved"), page("declined")]);
  return [...waiting, ...approved.data, ...declined.data];
}

function useApiRequests(): RequestsSource {
  const client = useQueryClient();
  const countries = useApiCountries();
  const requests = useQuery({ queryKey: [KEY, "requests"], queryFn: readRequests, retry: retryUnlessRefused });
  const refresh = () => client.invalidateQueries({ queryKey: [KEY] });
  return {
    state: loadState(true, requests),
    rows: (requests.data ?? [])
      .map(
        (r): RequestRow => ({
          id: r.id,
          kind: r.kind,
          name: r.name,
          code: r.code,
          description: r.description ?? "",
          reason: r.reason ?? "",
          schoolId: r.school.id,
          requestedBy: "",
          status: r.status,
          note: r.note ?? undefined,
          createdAt: r.created_at ?? "",
          resolvedAt: r.resolved_at ?? undefined,
          schoolName: r.school.name,
          requesterName: r.requested_by,
          countryId: cpPlace({ country: { code: countries.data?.find((c) => c.id === r.school.country_id)?.code ?? "" }, region: null, district: null }).countryId || DEFAULT_COUNTRY,
        }),
      )
      .sort(waitingFirst),
    approve: async (r, as) => {
      const body = "existingId" in as ? { existing_id: as.existingId } : { name: as.name, code: as.code, description: as.description || null };
      await unwrap(api.POST("/v1/platform/catalogue/requests/{catalogueRequest}/approve", { params: { path: { catalogueRequest: r.id } }, body }));
      await refresh();
    },
    decline: async (r, note) => {
      await unwrap(api.POST("/v1/platform/catalogue/requests/{catalogueRequest}/decline", { params: { path: { catalogueRequest: r.id } }, body: { note } }));
      await refresh();
    },
  };
}

// ------------------------------------------------------------------ from a file

export const PROGRAMME_COLUMNS = ["code", "name", "description"] as const;
export const SUBJECT_COLUMNS = ["code", "name", "category", "programme_codes", "description"] as const;
export type ProgrammeRow = Record<(typeof PROGRAMME_COLUMNS)[number], string>;
export type SubjectRow = Record<(typeof SUBJECT_COLUMNS)[number], string>;

/** Adding entries to one country's catalogue from a file (spec section 23.1). Both versions write all of it or none. */
export interface CatalogueImportSource<R> {
  validate?: (rows: R[]) => ImportIssue[][];
  check?: (rows: R[]) => Promise<ImportIssue[][]>;
  /** Answers how many were added. */
  run: (rows: R[]) => Promise<number>;
}

export const useProgrammeImport: (countryId: ID) => CatalogueImportSource<ProgrammeRow> = onServer ? useApiProgrammeImport : useDemoProgrammeImport;
export const useSubjectImport: (countryId: ID) => CatalogueImportSource<SubjectRow> = onServer ? useApiSubjectImport : useDemoSubjectImport;

const key = (s: string | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const codesOf = (r: SubjectRow) => (r.programme_codes ?? "").split(/[;,|]/).map((c) => c.trim().toUpperCase()).filter(Boolean);

/** Flags rows whose code or name repeats in the file, or is already in the catalogue. */
function catalogueIssues<R extends { code: string; name: string }>(rows: R[], existing: { code: string; name: string }[], inUse: string[], what: string): ImportIssue[][] {
  const seen = new Map<string, number>();
  const typed = rows;
  rows = withCodes(rows, inUse);
  // Codes and names each count on their own, as on the server.
  const names = new Map<string, number>();
  rows.forEach((r) => (seen.set(key(r.code), (seen.get(key(r.code)) ?? 0) + 1), names.set(key(r.name), (names.get(key(r.name)) ?? 0) + 1)));
  return rows.map((r, i) => {
    const issues: ImportIssue[] = [];
    if (!r.name) issues.push({ field: "name", message: "Missing name" });
    else if (!typed[i]!.code) issues.push({ field: "code", message: `Code made from the name: ${r.code}`, kind: "warning" });
    const hit = existing.find((c) => key(c.code) === key(r.code)) ?? existing.find((c) => key(c.name) === key(r.name));
    if (hit) issues.push({ field: "code", message: `Already in the catalogue as ${hit.name}`, kind: "duplicate" });
    else if ((r.code && seen.get(key(r.code))! > 1) || (r.name && names.get(key(r.name))! > 1)) issues.push({ field: "code", message: `Same ${what} twice in this file`, kind: "duplicate" });
    return issues;
  });
}

function useDemoProgrammeImport(countryId: ID): CatalogueImportSource<ProgrammeRow> {
  const { programmes, subjects } = useDemoCatalogue(countryId);
  const inUse = codesInUse(programmes, subjects);
  return {
    validate: (rows) => catalogueIssues(rows, programmes, inUse, "programme"),
    run: async (rows) => importCatalogueProgrammes(countryId, withCodes(rows, inUse).map((r) => ({ code: r.code.trim().toUpperCase(), name: r.name.trim(), description: r.description ?? "" }))).length,
  };
}

function useDemoSubjectImport(countryId: ID): CatalogueImportSource<SubjectRow> {
  const { programmes, subjects } = useDemoCatalogue(countryId);
  const inUse = codesInUse(programmes, subjects);
  return {
    validate: (rows) => {
      const known = new Set(programmes.map((p) => p.code.toUpperCase()));
      return catalogueIssues(rows, subjects, inUse, "subject").map((issues, i) => {
        const r = rows[i]!;
        if (r.category && !/^(core|elective)$/i.test(r.category)) issues.push({ field: "category", message: "Category must be core or elective" });
        const unknown = codesOf(r).filter((c) => !known.has(c));
        if (unknown.length) issues.push({ field: "programme_codes", message: `Not a programme in this country's catalogue: ${unknown.join(", ")}` });
        return issues;
      });
    },
    run: async (rows) => importCatalogueSubjects(countryId, withCodes(rows, inUse).map((r) => ({ code: r.code.trim().toUpperCase(), name: r.name.trim(), description: r.description ?? "", category: /^elective$/i.test(r.category ?? "") || codesOf(r).length ? "elective" : "core", programmeCodes: codesOf(r) }))).length,
  };
}

function useApiProgrammeImport(countryId: ID): CatalogueImportSource<ProgrammeRow> {
  const client = useQueryClient();
  const country = serverId(useApiCountries().data, countryId) ?? "";
  const body = (rows: ProgrammeRow[]) => ({ country_id: country, rows: filledCells(rows, PROGRAMME_COLUMNS) });
  return {
    check: async (rows) => issuesByRow((await unwrap(api.POST("/v1/platform/catalogue/programmes/import/check", { body: body(rows) }))).data.issues, rows.length),
    run: async (rows) => {
      const { data } = await unwrap(api.POST("/v1/platform/catalogue/programmes/import", { body: body(rows) }));
      await client.invalidateQueries({ queryKey: [KEY] });
      return data.created;
    },
  };
}

function useApiSubjectImport(countryId: ID): CatalogueImportSource<SubjectRow> {
  const client = useQueryClient();
  const country = serverId(useApiCountries().data, countryId) ?? "";
  const body = (rows: SubjectRow[]) => ({ country_id: country, rows: filledCells(rows, SUBJECT_COLUMNS) });
  return {
    check: async (rows) => issuesByRow((await unwrap(api.POST("/v1/platform/catalogue/subjects/import/check", { body: body(rows) }))).data.issues, rows.length),
    run: async (rows) => {
      const { data } = await unwrap(api.POST("/v1/platform/catalogue/subjects/import", { body: body(rows) }));
      await client.invalidateQueries({ queryKey: [KEY] });
      return data.created;
    },
  };
}
