"use client";

import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { sendBytes } from "@/lib/api/courses";
import { useApiCountries } from "@/lib/api/schools";
import { retryUnlessRefused } from "@/lib/api/workspace";
import { CATALOGUE_SUBJECTS } from "@/lib/data/catalogue";
import { COUNTRIES } from "@/lib/data/geography";
import { registerUpload } from "@/lib/file-registry";
import { uid } from "@/lib/helpers";
import { levelLabel, libraryKey } from "@/lib/library";
import { usePlatformCatalogue } from "@/lib/sources/platform-catalogue";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { useCurrentUser } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { ID, LibraryMaterial, LibraryTopic } from "@/lib/types";
import { usePlatformInfo } from "@/lib/sources/platform";

/*
 * The Super Administrator's Learning Materials page (spec section 25.3): the
 * class library, by catalogue subject and level. A subject is named by its
 * catalogue code in the demo and by the server's id on the server.
 */

export type TopicDraft = { title: string; description: string; published: boolean };
export type MaterialDraft = Omit<LibraryMaterial, "id" | "topicId" | "order" | "createdAt" | "createdBy">;

export interface LibrarySource {
  state: LoadState;
  /** The catalogue subjects that can have materials. */
  subjects: { id: ID; name: string }[];
  /** The subject and level's topics in order, hidden ones included. */
  topics: LibraryTopic[];
  materialsOf: (topicId: ID) => LibraryMaterial[];
  reach: { schools: number; classes: number; students: number };
  /** Materials per subject and level, for the overview. `countryId` is cp's own ("gh"). */
  coverage: { subjectId: ID; subjectName: string; countryId: ID | null; level: string; n: number }[];
  /** The demo's upload limit; the server applies its own. */
  maxUploadMb: number | null;
  saveTopic: (existing: LibraryTopic | null, v: TopicDraft) => Promise<void>;
  showTopic: (t: LibraryTopic, published: boolean) => Promise<void>;
  /** Swaps the topic with its neighbour. */
  moveTopic: (t: LibraryTopic, dir: -1 | 1) => Promise<void>;
  removeTopic: (t: LibraryTopic) => Promise<void>;
  saveMaterial: (topicId: ID, existing: LibraryMaterial | undefined, v: MaterialDraft, file: File | null, onProgress?: (share: number) => void) => Promise<void>;
  moveMaterial: (topicId: ID, m: LibraryMaterial, dir: -1 | 1) => Promise<void>;
  removeMaterial: (m: LibraryMaterial) => Promise<void>;
}

const onServer = usesApi("schools") && usesApi("school");

export const useLibrarySource: (countryId: ID | null, subject: ID, level: string) => LibrarySource = onServer ? useApiLibrary : useDemoLibrary;

/** The neighbour to swap with, or null at the ends. */
function neighbour<T extends { id: ID }>(list: T[], item: T, dir: -1 | 1): T | null {
  return list[list.findIndex((x) => x.id === item.id) + dir] ?? null;
}

function useDemoLibrary(_countryId: ID | null, subject: ID, level: string): LibrarySource {
  const db = useStore();
  const me = useCurrentUser();
  return useMemo(() => {
    const st = useStore.getState;
    const topics = db.libraryTopics.filter((t) => t.subjectCode === subject && t.level === level).sort((a, b) => a.order - b.order);
    const materialsOf = (topicId: ID) => db.libraryMaterials.filter((m) => m.topicId === topicId).sort((a, b) => a.order - b.order);
    const subjectName = CATALOGUE_SUBJECTS.find((c) => c.code === subject)?.name ?? subject;
    // Who this reaches: classes in active sessions at this level with a course for this subject.
    const active = new Set(db.academicSessions.filter((s) => s.status === "active").map((s) => s.id));
    const courses = db.courses.filter((c) => active.has(c.sessionId)).filter((c) => {
      const key = libraryKey(db.subjects.find((s) => s.id === c.subjectId), db.classes.find((k) => k.id === c.classId));
      return key?.subjectCode === subject && key.level === level;
    });
    const classIds = new Set(courses.map((c) => c.classId));
    const students = new Set(db.enrollments.filter((e) => classIds.has(e.classId) && courses.some((c) => c.classId === e.classId && c.subjectId === e.subjectId)).map((e) => e.studentId));
    const counts = new Map<string, number>();
    for (const t of db.libraryTopics) counts.set(`${t.subjectCode}:${t.level}`, (counts.get(`${t.subjectCode}:${t.level}`) ?? 0) + db.libraryMaterials.filter((x) => x.topicId === t.id).length);
    const swap = (table: "libraryTopics" | "libraryMaterials", a: { id: ID; order: number }, b: { id: ID; order: number } | null) => {
      if (!b) return;
      st().update(table, a.id, { order: b.order });
      st().update(table, b.id, { order: a.order });
    };
    return {
      state: READY,
      subjects: CATALOGUE_SUBJECTS.filter((c) => c.active).map((c) => ({ id: c.code, name: c.name })),
      topics,
      materialsOf,
      reach: { classes: classIds.size, schools: new Set(courses.map((c) => c.schoolId)).size, students: students.size },
      coverage: [...counts.entries()]
        .map(([k, n]) => {
          const [code, lvl] = k.split(":") as [string, string];
          return { subjectId: code, subjectName: CATALOGUE_SUBJECTS.find((x) => x.code === code)?.name ?? code, countryId: null, level: lvl, n };
        })
        .sort((a, b) => a.subjectId.localeCompare(b.subjectId) || a.level.localeCompare(b.level)),
      maxUploadMb: db.settings.maxUploadMb,
      saveTopic: async (existing, v) => {
        if (existing) return st().update("libraryTopics", existing.id, v);
        st().insert("libraryTopics", { id: uid("libt"), subjectCode: subject, level, ...v, order: topics.length ? Math.max(...topics.map((t) => t.order)) + 1 : 0, createdAt: new Date().toISOString() });
        st().audit({ schoolId: null, action: "Library topic added", target: `${v.title} (${subjectName} ${levelLabel(level)})`, category: "lms" });
      },
      showTopic: async (t, published) => st().update("libraryTopics", t.id, { published }),
      moveTopic: async (t, dir) => swap("libraryTopics", t, neighbour(topics, t, dir)),
      removeTopic: async (t) => {
        st().removeWhere("libraryMaterials", (m) => m.topicId === t.id);
        st().remove("libraryTopics", t.id);
        st().audit({ schoolId: null, action: "Library topic deleted", target: t.title, category: "lms" });
      },
      saveMaterial: async (topicId, existing, v, file) => {
        const id = existing?.id ?? uid("libm");
        const url = file ? registerUpload(id, file) : v.url;
        const patch = { ...v, url, fileName: file?.name ?? v.fileName, fileSize: file?.size ?? v.fileSize };
        if (existing) return st().update("libraryMaterials", id, patch);
        const siblings = materialsOf(topicId);
        st().insert("libraryMaterials", { ...patch, id, topicId, order: siblings.length ? Math.max(...siblings.map((m) => m.order)) + 1 : 0, createdAt: new Date().toISOString(), createdBy: me?.user.id });
        st().audit({ schoolId: null, action: "Library material added", target: `${v.title} (${subjectName} ${levelLabel(level)})`, category: "lms" });
      },
      moveMaterial: async (topicId, m, dir) => swap("libraryMaterials", m, neighbour(materialsOf(topicId), m, dir)),
      removeMaterial: async (m) => {
        st().remove("libraryMaterials", m.id);
        st().audit({ schoolId: null, action: "Library material deleted", target: m.title, category: "lms" });
      },
    };
  }, [db, me, subject, level]);
}

const KEY = "library";

function useApiLibrary(countryId: ID | null, subject: ID, level: string): LibrarySource {
  const { maxUploadMb } = usePlatformInfo();
  const client = useQueryClient();
  const catalogue = usePlatformCatalogue(countryId);
  const countries = useApiCountries();
  const picked = !!subject && catalogue.subjects.some((s) => s.id === subject);
  const list = useQuery({
    queryKey: [KEY, subject, level],
    queryFn: async () => unwrap(api.GET("/v1/platform/library", { params: { query: { catalogue_subject_id: subject, level_code: level as "SHS1" } } })),
    enabled: picked,
    retry: retryUnlessRefused,
  });
  const coverage = useQuery({ queryKey: [KEY, "coverage"], queryFn: async () => (await unwrap(api.GET("/v1/platform/library/coverage"))).data, retry: retryUnlessRefused });

  return useMemo(() => {
    const raw = list.data?.data ?? [];
    const topics: LibraryTopic[] = raw.map((t, order) => ({ id: t.id, subjectCode: subject, level, title: t.title, description: t.description ?? "", order, published: t.published, createdAt: "" }));
    const materials = new Map<ID, LibraryMaterial[]>(
      raw.map((t) => [
        t.id,
        t.materials.map((m, order) => ({
          id: m.id,
          topicId: t.id,
          type: m.type,
          title: m.title,
          description: m.description ?? "",
          body: m.body ?? undefined,
          url: m.url ?? undefined,
          fileName: m.file?.name,
          fileSize: m.file?.size_bytes,
          durationMinutes: m.duration_minutes ?? undefined,
          order,
          published: m.published,
          createdAt: m.created_at ?? "",
        })),
      ]),
    );
    const materialsOf = (topicId: ID) => materials.get(topicId) ?? [];
    const refresh = async (all = false) => {
      await client.invalidateQueries({ queryKey: all ? [KEY] : [KEY, subject, level] });
      if (!all) void client.invalidateQueries({ queryKey: [KEY, "coverage"] });
    };
    const cpCountry = (serverId: string) => COUNTRIES.find((c) => c.code === countries.data?.find((x) => x.id === serverId)?.code)?.id ?? null;
    const body = (v: MaterialDraft, fileId: ID | null) => ({
      title: v.title,
      description: v.description || null,
      body: v.type === "text" ? (v.body ?? null) : null,
      url: v.type === "video" || v.type === "link" ? (v.url ?? null) : null,
      file_id: fileId,
      duration_minutes: v.type === "text" || v.type === "video" ? (v.durationMinutes ?? null) : null,
      published: v.published,
    });
    return {
      state: loadState(true, ...(picked ? [list] : []), coverage),
      subjects: catalogue.subjects.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name })),
      topics,
      materialsOf,
      reach: list.data?.reach ?? { schools: 0, classes: 0, students: 0 },
      coverage: (coverage.data ?? []).map((r) => ({ subjectId: r.catalogue_subject.id, subjectName: r.catalogue_subject.name, countryId: cpCountry(r.catalogue_subject.country_id), level: r.level_code, n: r.materials })),
      maxUploadMb,
      saveTopic: async (existing, v) => {
        const draft = { title: v.title, description: v.description || null, published: v.published };
        if (existing) await unwrap(api.PATCH("/v1/platform/library/topics/{libraryTopic}", { params: { path: { libraryTopic: existing.id } }, body: draft }));
        else await unwrap(api.POST("/v1/platform/library/topics", { body: { ...draft, catalogue_subject_id: subject, level_code: level as "SHS1" } }));
        await refresh();
      },
      showTopic: async (t, published) => {
        await unwrap(api.PUT("/v1/platform/library/topics/{libraryTopic}/visibility", { params: { path: { libraryTopic: t.id } }, body: { published } }));
        await refresh();
      },
      moveTopic: async (t, dir) => {
        const other = neighbour(topics, t, dir);
        if (!other) return;
        const ids = topics.map((x) => (x.id === t.id ? other.id : x.id === other.id ? t.id : x.id));
        try {
          await unwrap(api.PUT("/v1/platform/library/topic-order", { body: { catalogue_subject_id: subject, level_code: level as "SHS1", ids } }));
        } finally {
          await refresh();
        }
      },
      removeTopic: async (t) => {
        await unwrap(api.DELETE("/v1/platform/library/topics/{libraryTopic}", { params: { path: { libraryTopic: t.id } } }));
        await refresh();
      },
      saveMaterial: async (topicId, existing, v, file, onProgress) => {
        let fileId: ID | null = null;
        if (file) {
          // The platform's own upload, then the bytes straight to storage.
          const { data } = await unwrap(api.POST("/v1/platform/library/files", { body: { name: file.name, size_bytes: file.size } }));
          await sendBytes(data.upload.url, data.upload.headers, file, onProgress);
          await unwrap(api.POST("/v1/platform/library/files/{file}/complete", { params: { path: { file: data.id } } }));
          fileId = data.id;
        }
        if (existing) await unwrap(api.PATCH("/v1/platform/library/materials/{libraryMaterial}", { params: { path: { libraryMaterial: existing.id } }, body: body(v, fileId) }));
        else await unwrap(api.POST("/v1/platform/library/topics/{libraryTopic}/materials", { params: { path: { libraryTopic: topicId } }, body: { ...body(v, fileId), type: v.type } }));
        await refresh();
      },
      moveMaterial: async (topicId, m, dir) => {
        const list = materialsOf(topicId);
        const other = neighbour(list, m, dir);
        if (!other) return;
        const ids = list.map((x) => (x.id === m.id ? other.id : x.id === other.id ? m.id : x.id));
        try {
          await unwrap(api.PUT("/v1/platform/library/topics/{libraryTopic}/material-order", { params: { path: { libraryTopic: topicId } }, body: { ids } }));
        } finally {
          await refresh();
        }
      },
      removeMaterial: async (m) => {
        await unwrap(api.DELETE("/v1/platform/library/materials/{libraryMaterial}", { params: { path: { libraryMaterial: m.id } } }));
        await refresh();
      },
    };
  }, [list, coverage, catalogue.subjects, countries.data, picked, client, subject, level, maxUploadMb]);
}
