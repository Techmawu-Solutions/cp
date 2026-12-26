"use client";

import { realClasses } from "@/lib/teaching-groups";
import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { sendBytes, uploadFile } from "@/lib/api/courses";
import { useApiCountries } from "@/lib/api/schools";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { useSessionEditable } from "@/components/academic/session-banner";
import { COUNTRIES, countryIdOf, districtById, inCatalogueOf } from "@/lib/data/geography";
import { registerUpload, useUploadUrl } from "@/lib/file-registry";
import { uid } from "@/lib/helpers";
import { loadState, READY, Refused, type LoadState } from "@/lib/sources/load";
import { useCurrentUser, useMyStudent, useMyTeacher, useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import { subjectCode } from "@/lib/mooc";
import type { ClassMaterial, ClassMaterialType, ID, Subject } from "@/lib/types";
import { usePlatformInfo } from "@/lib/sources/platform";

/*
 * Class materials (spec section 25.4): videos, documents and links for chosen
 * classes, from a school's administrators or its country office. One shape for
 * the demo store and the server, chosen once by the data source.
 */

export const CLASS_MATERIALS_PERMISSION = "class_materials.manage";

export interface MaterialClass {
  id: ID;
  name: string;
  level: string;
  schoolId: ID;
  schoolName: string;
}

export interface ClassMaterialView {
  id: ID;
  type: ClassMaterialType;
  title: string;
  description: string;
  url?: string;
  fileName?: string;
  fileSize?: number;
  subject: { id: ID; name: string } | null;
  from: "school" | "country";
  countryName: string;
  addedBy: string | null;
  /** The classes it reaches that the viewer may see. */
  classes: MaterialClass[];
  /** The viewer may change its details and classes. */
  canChange: boolean;
  /** The viewer may delete it, or take it off their school's classes. */
  canRemove: boolean;
  createdAt: string;
}

export interface MaterialDraft {
  type: ClassMaterialType;
  title: string;
  description: string;
  url: string;
  /** "" for no subject. */
  subjectId: ID;
  classIds: ID[];
}

/** Where a document opens for now, or why it can't. */
export interface OpenedFile {
  url?: string;
  canDownload: boolean;
  problem?: string;
}

export interface SchoolMaterialsSource {
  state: LoadState;
  /** Adds and removes materials in this school. */
  manager: boolean;
  /** The session can still be changed. */
  editable: boolean;
  materials: ClassMaterialView[];
  /** The session's classes to choose from. */
  classes: { id: ID; name: string; level: string }[];
  subjects: { id: ID; name: string }[];
  maxUploadMb: number | null;
  save: (existing: ClassMaterialView | null, d: MaterialDraft, file: File | null, onProgress?: (share: number) => void) => Promise<void>;
  /** Which of the school's classes have it. A country material can only lose classes. */
  setClasses: (m: ClassMaterialView, classIds: ID[]) => Promise<void>;
  /** Deletes the school's own; takes a country material off all the school's classes. */
  remove: (m: ClassMaterialView) => Promise<void>;
}

export interface CountryMaterialsSource {
  state: LoadState;
  materials: ClassMaterialView[];
  subjects: { id: ID; name: string }[];
  schools: { id: ID; name: string; district: string | null }[];
  maxUploadMb: number | null;
  save: (existing: ClassMaterialView | null, d: MaterialDraft, file: File | null, onProgress?: (share: number) => void) => Promise<void>;
  remove: (m: ClassMaterialView) => Promise<void>;
}

const onServer = usesApi("school");
const onServerPlatform = usesApi("schools") && usesApi("school");

export const useSchoolMaterials: () => SchoolMaterialsSource = onServer ? useApiSchoolMaterials : useDemoSchoolMaterials;
/** `countryId` is cp's own ("gh"). */
export const useCountryMaterials: (countryId: ID) => CountryMaterialsSource = onServerPlatform ? useApiCountryMaterials : useDemoCountryMaterials;
/** The chosen schools' classes in each one's active session. */
export const useCountryClasses: (countryId: ID, schoolIds: ID[]) => { state: LoadState; classes: MaterialClass[] } = onServerPlatform ? useApiCountryClasses : useDemoCountryClasses;
/** A document's address, once `wanted`. `where` is the page it opens from. */
export const useMaterialFile: (m: ClassMaterialView, where: "school" | "country", wanted: boolean) => OpenedFile = onServer ? useApiMaterialFile : useDemoMaterialFile;

const byClass = (a: MaterialClass, b: MaterialClass) => a.schoolName.localeCompare(b.schoolName) || a.level.localeCompare(b.level) || a.name.localeCompare(b.name);
const newestFirst = (a: { createdAt: string }, b: { createdAt: string }) => b.createdAt.localeCompare(a.createdAt);

// ---------------------------------------------------------------------------
// The demo store
// ---------------------------------------------------------------------------

type Db = ReturnType<typeof useStore.getState>;

function demoView(db: Db, m: ClassMaterial, classes: MaterialClass[], canChange: boolean, canRemove: boolean): ClassMaterialView {
  const subject = m.subjectCode ? db.catalogueSubjects.find((s) => s.code === m.subjectCode && inCatalogueOf(m.countryId)(s)) : undefined;
  return {
    id: m.id,
    type: m.type,
    title: m.title,
    description: m.description,
    url: m.url,
    fileName: m.fileName,
    fileSize: m.fileSize,
    subject: subject ? { id: subject.code, name: subject.name } : null,
    from: m.ownerSchoolId ? "school" : "country",
    countryName: COUNTRIES.find((c) => c.id === m.countryId)?.name ?? "",
    addedBy: db.users.find((u) => u.id === m.createdBy)?.name ?? null,
    classes: [...classes].sort(byClass),
    canChange,
    canRemove,
    createdAt: m.createdAt,
  };
}

function demoClassRows(db: Db, ids: Iterable<ID>): MaterialClass[] {
  const want = new Set(ids);
  return db.classes
    .filter((c) => want.has(c.id))
    .map((c) => ({ id: c.id, name: c.name, level: c.level, schoolId: c.schoolId, schoolName: db.schools.find((s) => s.id === c.schoolId)?.name ?? "" }));
}

const demoSubjects = (db: Db, countryId: ID) =>
  db.catalogueSubjects
    .filter((s) => s.active && inCatalogueOf(countryId)(s))
    .map((s) => ({ id: s.code, name: s.name }))
    .sort((a, b) => a.name.localeCompare(b.name));

function useDemoSchoolMaterials(): SchoolMaterialsSource {
  const db = useStore();
  const me = useCurrentUser();
  const { schoolId, school, sessionId } = useScope();
  const teacher = useMyTeacher();
  const student = useMyStudent();
  const editable = useSessionEditable();
  return useMemo(() => {
    const st = useStore.getState;
    const manager = !!me?.can(CLASS_MATERIALS_PERMISSION) && !teacher && !student;
    const schoolClassIds = new Set(db.classes.filter((c) => c.schoolId === schoolId).map((c) => c.id));
    // What the viewer sees: a student their classes, a teacher the classes they teach; staff everything.
    let mine: Set<ID> | null = null;
    if (student) mine = new Set([...db.placements.filter((p) => p.studentId === student.id && p.sessionId === sessionId).map((p) => p.classId), ...db.enrollments.filter((e) => e.studentId === student.id && e.sessionId === sessionId).map((e) => e.classId)]);
    else if (teacher) mine = new Set([...db.teachingAssignments.filter((a) => a.teacherId === teacher.id && a.sessionId === sessionId).map((a) => db.classes.find((c) => c.id === a.classId)?.groupOf ?? a.classId), ...db.classes.filter((c) => c.classTeacherId === teacher.id && c.sessionId === sessionId).map((c) => c.id)]);
    const visible = (id: ID) => (mine ? mine.has(id) : schoolClassIds.has(id));
    const materials = db.classMaterials
      .filter((m) => (!mine && m.ownerSchoolId === schoolId) || m.classIds.some(visible))
      .map((m) => demoView(db, m, demoClassRows(db, m.classIds.filter(visible)), manager && m.ownerSchoolId === schoolId, manager))
      .sort(newestFirst);
    const countryId = school ? countryIdOf(school) : "gh";
    const ours = (ids: ID[]) => ids.filter((id) => schoolClassIds.has(id));
    const audit = (action: string, title: string, n: number) => st().audit({ schoolId, action, target: n ? `${title} (${n} ${n === 1 ? "class" : "classes"})` : title, category: "lms" });
    return {
      state: READY,
      manager,
      editable,
      materials,
      classes: realClasses(db.classes)
        .filter((c) => c.schoolId === schoolId && c.sessionId === sessionId && c.status === "active")
        .map((c) => ({ id: c.id, name: c.name, level: c.level }))
        .sort((a, b) => a.level.localeCompare(b.level) || a.name.localeCompare(b.name)),
      subjects: demoSubjects(db, countryId),
      maxUploadMb: db.settings.maxUploadMb,
      save: async (existing, d, file) => {
        if (!d.classIds.length) throw new Refused("Choose at least one class");
        const id = existing?.id ?? uid("cmat");
        const fields = {
          title: d.title,
          description: d.description,
          url: d.type === "document" ? undefined : d.url,
          subjectCode: d.subjectId || undefined,
          ...(file ? { fileName: file.name, fileSize: file.size, url: registerUpload(id, file) } : {}),
        };
        if (existing) {
          const m = st().classMaterials.find((x) => x.id === id);
          if (!m || m.ownerSchoolId !== schoolId) throw new Refused("This material is from the country office: only they can change it.");
          st().update("classMaterials", id, { ...fields, classIds: [...m.classIds.filter((c) => !schoolClassIds.has(c)), ...d.classIds] });
          return audit("Class material updated", d.title, d.classIds.length);
        }
        st().insert("classMaterials", { id, countryId, ownerSchoolId: schoolId, type: d.type, ...fields, classIds: d.classIds, createdAt: new Date().toISOString(), createdBy: me?.user.id });
        audit("Class material added", d.title, d.classIds.length);
      },
      setClasses: async (v, classIds) => {
        const m = st().classMaterials.find((x) => x.id === v.id);
        if (!m) return;
        if (m.ownerSchoolId === schoolId) {
          if (!classIds.length) throw new Refused("Choose at least one class");
          st().update("classMaterials", m.id, { classIds: [...m.classIds.filter((c) => !schoolClassIds.has(c)), ...classIds] });
          return audit("Class material classes changed", m.title, classIds.length);
        }
        const have = ours(m.classIds);
        if (classIds.some((c) => !have.includes(c))) throw new Refused("You can only take your classes off a material from the country office, not add more.");
        st().update("classMaterials", m.id, { classIds: m.classIds.filter((c) => !schoolClassIds.has(c) || classIds.includes(c)) });
        audit(classIds.length ? "Country class material taken off classes" : "Country class material removed from the school", m.title, classIds.length);
      },
      remove: async (v) => {
        const m = st().classMaterials.find((x) => x.id === v.id);
        if (!m) return;
        if (m.ownerSchoolId === schoolId) {
          st().remove("classMaterials", m.id);
          return audit("Class material deleted", m.title, 0);
        }
        st().update("classMaterials", m.id, { classIds: m.classIds.filter((c) => !schoolClassIds.has(c)) });
        audit("Country class material removed from the school", m.title, 0);
      },
    };
  }, [db, me, schoolId, school, sessionId, teacher, student, editable]);
}

function useDemoCountryMaterials(countryId: ID): CountryMaterialsSource {
  const db = useStore();
  const me = useCurrentUser();
  return useMemo(() => {
    const st = useStore.getState;
    const schools = db.schools.filter((s) => s.kind !== "vacation" && countryIdOf(s) === countryId && (s.status === "active" || s.status === "pending"));
    const audit = (action: string, title: string, n: number) => st().audit({ schoolId: null, action, target: n ? `${title} (${n} ${n === 1 ? "class" : "classes"})` : title, category: "lms" });
    return {
      state: READY,
      materials: db.classMaterials
        .filter((m) => m.countryId === countryId && !m.ownerSchoolId)
        .map((m) => demoView(db, m, demoClassRows(db, m.classIds), true, true))
        .sort(newestFirst),
      subjects: demoSubjects(db, countryId),
      schools: schools.map((s) => ({ id: s.id, name: s.name, district: districtById(s.districtId)?.name ?? null })).sort((a, b) => a.name.localeCompare(b.name)),
      maxUploadMb: db.settings.maxUploadMb,
      save: async (existing, d, file) => {
        if (!d.classIds.length) throw new Refused("Choose at least one class");
        const id = existing?.id ?? uid("cmat");
        const fields = {
          title: d.title,
          description: d.description,
          url: d.type === "document" ? undefined : d.url,
          subjectCode: d.subjectId || undefined,
          classIds: d.classIds,
          ...(file ? { fileName: file.name, fileSize: file.size, url: registerUpload(id, file) } : {}),
        };
        if (existing) {
          st().update("classMaterials", id, fields);
          return audit("Class material updated", d.title, d.classIds.length);
        }
        st().insert("classMaterials", { id, countryId, ownerSchoolId: null, type: d.type, ...fields, createdAt: new Date().toISOString(), createdBy: me?.user.id });
        audit("Class material added for schools", d.title, d.classIds.length);
      },
      remove: async (m) => {
        st().remove("classMaterials", m.id);
        audit("Class material deleted from schools", m.title, 0);
      },
    };
  }, [db, me, countryId]);
}

function useDemoCountryClasses(_countryId: ID, schoolIds: ID[]): { state: LoadState; classes: MaterialClass[] } {
  const db = useStore();
  const key = schoolIds.join(",");
  return useMemo(() => {
    const picked = new Set(key ? key.split(",") : []);
    const active = new Set(db.academicSessions.filter((s) => s.status === "active" && picked.has(s.schoolId)).map((s) => s.id));
    return { state: READY, classes: demoClassRows(db, realClasses(db.classes).filter((c) => active.has(c.sessionId) && c.status === "active").map((c) => c.id)).sort(byClass) };
  }, [db, key]);
}

function useDemoMaterialFile(m: ClassMaterialView): OpenedFile {
  const stored = useUploadUrl(m.id);
  const me = useCurrentUser();
  const { school } = useScope();
  const student = useMyStudent();
  const url = stored ?? (m.url?.startsWith("blob:") ? undefined : m.url);
  return { url, canDownload: !student || school?.contentProtection?.documentDownloads !== false, problem: url || !me ? undefined : "The file for this material hasn't been uploaded in this browser. In production it opens here from storage." };
}

// ---------------------------------------------------------------------------
// The server
// ---------------------------------------------------------------------------

type ApiMaterial = {
  id: string;
  type: ClassMaterialType;
  title: string;
  description: string | null;
  url: string | null;
  file: { name: string; size_bytes: number } | null;
  subject: { id: string; name: string } | null;
  from: "school" | "country";
  country: { name: string };
  added_by: string | null;
  classes: { id: string; name: string; level: string; school_id: string; school_name: string }[];
  can_change: boolean;
  can_remove: boolean;
  created_at: string | null;
};

const fromApi = (m: ApiMaterial): ClassMaterialView => ({
  id: m.id,
  type: m.type,
  title: m.title,
  description: m.description ?? "",
  url: m.url ?? undefined,
  fileName: m.file?.name,
  fileSize: m.file?.size_bytes,
  subject: m.subject,
  from: m.from,
  countryName: m.country.name,
  addedBy: m.added_by,
  classes: m.classes.map((c) => ({ id: c.id, name: c.name, level: c.level, schoolId: c.school_id, schoolName: c.school_name })),
  canChange: m.can_change,
  canRemove: m.can_remove,
  createdAt: m.created_at ?? "",
});

const body = (d: MaterialDraft, fileId: ID | null) => ({
  title: d.title,
  description: d.description || null,
  url: d.type === "document" ? null : d.url,
  file_id: fileId,
  catalogue_subject_id: d.subjectId || null,
  class_ids: d.classIds,
});

function useApiSchoolMaterials(): SchoolMaterialsSource {
  const { maxUploadMb } = usePlatformInfo();
  const client = useQueryClient();
  const { schoolId, sessionId } = useScope();
  const editable = useSessionEditable();
  const key = schoolKey(schoolId, "class-materials", sessionId);
  const list = useQuery({
    queryKey: key,
    queryFn: async () => unwrap(api.GET("/v1/class-materials", { headers: scope(schoolId!, sessionId) })),
    enabled: !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  return useMemo(() => {
    const headers = scope(schoolId!, sessionId);
    const refresh = () => client.invalidateQueries({ queryKey: schoolKey(schoolId, "class-materials") });
    const data = list.data;
    return {
      state: loadState(!!schoolId && !!sessionId, list),
      manager: !!data?.manager,
      editable,
      materials: (data?.data ?? []).map((m) => fromApi(m as ApiMaterial)),
      classes: data?.classes ?? [],
      subjects: data?.subjects ?? [],
      maxUploadMb,
      save: async (existing, d, file, onProgress) => {
        const fileId = file ? await uploadFile(schoolId!, sessionId, file, onProgress) : null;
        if (existing) await unwrap(api.PATCH("/v1/class-materials/{classMaterial}", { params: { path: { classMaterial: existing.id } }, headers, body: body(d, fileId) }));
        else await unwrap(api.POST("/v1/class-materials", { headers, body: { ...body(d, fileId), type: d.type } }));
        await refresh();
      },
      setClasses: async (m, classIds) => {
        await unwrap(api.PUT("/v1/class-materials/{classMaterial}/classes", { params: { path: { classMaterial: m.id } }, headers, body: { class_ids: classIds } }));
        await refresh();
      },
      remove: async (m) => {
        await unwrap(api.DELETE("/v1/class-materials/{classMaterial}", { params: { path: { classMaterial: m.id } }, headers }));
        await refresh();
      },
    };
  }, [list, client, schoolId, sessionId, editable, maxUploadMb]);
}

/** The server's id for one of cp's countries. */
function useServerCountry(countryId: ID): ID | undefined {
  const countries = useApiCountries();
  const code = COUNTRIES.find((c) => c.id === countryId)?.code;
  return countries.data?.find((c) => c.code === code)?.id;
}

const COUNTRY_KEY = "class-materials";

function useApiCountryMaterials(countryId: ID): CountryMaterialsSource {
  const { maxUploadMb } = usePlatformInfo();
  const client = useQueryClient();
  const country = useServerCountry(countryId);
  const list = useQuery({
    queryKey: [COUNTRY_KEY, country],
    queryFn: async () => unwrap(api.GET("/v1/platform/class-materials", { params: { query: { country_id: country! } } })),
    enabled: !!country,
    retry: retryUnlessRefused,
  });
  const schools = useQuery({
    queryKey: [COUNTRY_KEY, country, "schools"],
    queryFn: async () => (await unwrap(api.GET("/v1/platform/class-materials/schools", { params: { query: { country_id: country! } } }))).data,
    enabled: !!country,
    retry: retryUnlessRefused,
  });
  return useMemo(() => {
    const refresh = () => client.invalidateQueries({ queryKey: [COUNTRY_KEY, country] });
    return {
      state: loadState(true, list, schools),
      materials: (list.data?.data ?? []).map((m) => fromApi(m as ApiMaterial)),
      subjects: list.data?.subjects ?? [],
      schools: schools.data ?? [],
      maxUploadMb,
      save: async (existing, d, file, onProgress) => {
        let fileId: ID | null = null;
        if (file) {
          // The platform's own upload, then the bytes straight to storage.
          const { data } = await unwrap(api.POST("/v1/platform/class-materials/files", { body: { country_id: country!, name: file.name, size_bytes: file.size } }));
          await sendBytes(data.upload.url, data.upload.headers, file, onProgress);
          await unwrap(api.POST("/v1/platform/class-materials/files/{file}/complete", { params: { path: { file: data.id } } }));
          fileId = data.id;
        }
        if (existing) await unwrap(api.PATCH("/v1/platform/class-materials/{classMaterial}", { params: { path: { classMaterial: existing.id } }, body: body(d, fileId) }));
        else await unwrap(api.POST("/v1/platform/class-materials", { body: { ...body(d, fileId), type: d.type, country_id: country! } }));
        await refresh();
      },
      remove: async (m) => {
        await unwrap(api.DELETE("/v1/platform/class-materials/{classMaterial}", { params: { path: { classMaterial: m.id } } }));
        await refresh();
      },
    };
  }, [list, schools, client, country, maxUploadMb]);
}

function useApiCountryClasses(countryId: ID, schoolIds: ID[]): { state: LoadState; classes: MaterialClass[] } {
  const country = useServerCountry(countryId);
  const key = [...schoolIds].sort().join(",");
  const q = useQuery({
    queryKey: [COUNTRY_KEY, country, "classes", key],
    queryFn: async () => (await unwrap(api.GET("/v1/platform/class-materials/classes", { params: { query: { country_id: country!, "school_ids[]": key.split(",") } } }))).data,
    enabled: !!country && key !== "",
    // Keeps the classes shown while another school's are fetched.
    placeholderData: (previous) => previous,
    retry: retryUnlessRefused,
  });
  return useMemo(() => ({ state: loadState(!!country && key !== "", q), classes: (q.data ?? []).map((c) => ({ id: c.id, name: c.name, level: c.level, schoolId: c.school_id, schoolName: c.school_name })) }), [q, country, key]);
}

function useApiMaterialFile(m: ClassMaterialView, where: "school" | "country", wanted: boolean): OpenedFile {
  const { schoolId, sessionId } = useScope();
  const run = wanted && m.type === "document";
  const q = useQuery({
    queryKey: where === "school" ? schoolKey(schoolId, "class-material-file", sessionId, m.id) : [COUNTRY_KEY, "file", m.id],
    queryFn: async () =>
      where === "school"
        ? (await unwrap(api.GET("/v1/class-materials/{classMaterial}/file", { params: { path: { classMaterial: m.id } }, headers: scope(schoolId!, sessionId) }))).data
        : (await unwrap(api.GET("/v1/platform/class-materials/{classMaterial}/file", { params: { path: { classMaterial: m.id } } }))).data,
    enabled: run && (where === "country" || (!!schoolId && !!sessionId)),
    // A new address would load the document again; this one lasts 15 minutes.
    staleTime: 10 * 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    retry: retryUnlessRefused,
  });
  if (q.data) return { url: q.data.url, canDownload: q.data.can_download };
  return { canDownload: false, problem: q.error ? q.error.message : undefined };
}

// ---------------------------------------------------------------------------
// Inside a course
// ---------------------------------------------------------------------------

/** The demo's class materials with a course's subject that reach its class (spec section 25.4), newest first. */
export function demoCourseMaterials(materials: ClassMaterial[], subject: Pick<Subject, "catalogueId" | "code"> | undefined, classId: ID): ClassMaterialView[] {
  if (!subject) return [];
  const code = subjectCode(subject);
  const db = useStore.getState();
  return materials
    .filter((m) => m.subjectCode === code && m.classIds.includes(classId))
    .map((m) => demoView(db, m, [], false, false))
    .sort(newestFirst);
}

/** A course's class materials as the server sends them. */
export function courseMaterialsFromApi(list: { id: string; type: ClassMaterialType; title: string; description: string | null; url: string | null; file: { name: string; size_bytes: number } | null; from: "school" | "country"; country_name: string; created_at: string | null }[]): ClassMaterialView[] {
  return list.map((m) => ({
    id: m.id,
    type: m.type,
    title: m.title,
    description: m.description ?? "",
    url: m.url ?? undefined,
    fileName: m.file?.name,
    fileSize: m.file?.size_bytes,
    subject: null,
    from: m.from,
    countryName: m.country_name,
    addedBy: null,
    classes: [],
    canChange: false,
    canRemove: false,
    createdAt: m.created_at ?? "",
  }));
}
