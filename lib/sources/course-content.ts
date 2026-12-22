"use client";

import { useQueryClient } from "@tanstack/react-query";
import { notifyCourseStudents } from "@/lib/actions";
import { api, unwrap } from "@/lib/api/client";
import { courseKey, toItem, toSection, uploadFile, useApiCourse, type ApiCourse } from "@/lib/api/courses";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, scope } from "@/lib/api/workspace";
import { registerUpload } from "@/lib/file-registry";
import { fmtDateTime, placed, sectionTerm, uid } from "@/lib/helpers";
import { REFUSED_COPY, isAssessmentItem, isAssessmentItemType, itemTypeFor } from "@/lib/assessment-items";
import { isLesson, toLines } from "@/lib/outcomes";
import { isLive, publishState } from "@/lib/publishing";
import { followScormGradeItem, linkScormToGradebook, unlinkScormFromGradebook } from "@/lib/scorm/attempts";
import { ScormPackageError } from "@/lib/scorm/manifest";
import { ensureScormServer, installPackage, readPackage } from "@/lib/scorm/package";
import { loadState, READY, Refused, type LoadState } from "@/lib/sources/load";
import { useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { Assessment, ContentItem, ContentType, Course, CourseModule, ID, SectionLabel } from "@/lib/types";
import { contentMeta } from "@/components/course/content-meta";
import type { Visibility } from "@/components/course/publish-control";
import { usePlatformInfo } from "@/lib/sources/platform";

export interface SectionValues {
  title: string;
  description: string;
  visibility: Visibility;
}

export interface ItemValues {
  /** The section a new item goes into, or NEW_SECTION for one made to hold it. */
  sectionId: ID;
  type: ContentType;
  title: string;
  description: string;
  body: string;
  url: string;
  durationMinutes?: number;
  /** A new file, or none to keep the one there. */
  file: File | null;
  visibility: Visibility;
  outcomes: string[];
  indicators: string[];
  /** SCORM: the best score counts in the gradebook. */
  graded: boolean;
  /** A new assignment, quiz or assessment item: the course's assessment it places (spec section 26). */
  assessmentId?: ID;
}

/** A section made to hold a SCORM package, for a course that has none. */
export const NEW_SECTION = "__new__";

/**
 * One course's sections and what's in them, for the content builder (cp spec
 * sections 25 and 26). Every change answers when it has been saved; a
 * refusal is thrown, for the page to show.
 */
export interface CourseContentSource {
  state: LoadState;
  sections: CourseModule[];
  items: (sectionId: ID) => ContentItem[];
  /** Questions on a video lesson's published version (spec section 26.3). */
  questionsOn: (itemId: ID) => number;
  /** An assignment, quiz or assessment item whose assessment is still a draft: students can't see it yet (spec section 26). */
  assessmentDraft: (item: ContentItem) => boolean;
  /** Students hear when something becomes visible. The server doesn't send notifications yet. */
  notifies: boolean;
  /** Can a video lesson get questions here (spec section 26.3)? */
  videoQuestions: boolean;
  /** The largest upload in MB, when the page knows it; the server checks it either way. */
  maxUploadMb: number | null;
  setLabel: (label: SectionLabel) => Promise<void>;
  saveSection: (section: CourseModule | null, v: SectionValues) => Promise<void>;
  setSectionVisibility: (section: CourseModule, v: Visibility, withContent: boolean) => Promise<void>;
  setItemVisibility: (item: ContentItem, v: Visibility) => Promise<void>;
  /** Puts a section before another, or last. */
  placeSection: (sectionId: ID, beforeId: ID | null) => Promise<void>;
  /** Puts an item in a section, before another item or last. */
  placeItem: (itemId: ID, sectionId: ID, beforeId: ID | null) => Promise<void>;
  removeSection: (section: CourseModule) => Promise<void>;
  removeItem: (item: ContentItem) => Promise<void>;
  /** Adds an item, or changes `existing`. `progress` hears how much of a file has gone. */
  saveItem: (existing: ContentItem | undefined, v: ItemValues, progress?: (share: number) => void) => Promise<void>;
}

export const useCourseContentSource: (course: Course) => CourseContentSource = usesApi("school") ? useApiCourseContentSource : useDemoCourseContentSource;

// ------------------------------------------------------------------ the demo

function useDemoCourseContentSource(course: Course): CourseContentSource {
  const allModules = useStore((s) => s.modules);
  const allContents = useStore((s) => s.contents);
  const videoSets = useStore((s) => s.videoInteractionSets);
  const videoInteractions = useStore((s) => s.videoInteractions);
  const assessments = useStore((s) => s.assessments);
  const maxUploadMb = useStore((s) => s.settings.maxUploadMb);
  const sections = allModules.filter((m) => m.courseId === course.id).sort((a, b) => a.order - b.order);
  const items = (sectionId: ID) => allContents.filter((c) => c.moduleId === sectionId).sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
  const term = sectionTerm(course);
  const audit = (action: string, target: string) => useStore.getState().audit({ schoolId: course.schoolId, action, target, category: "lms" });
  const material = (body: string, href: string) => notifyCourseStudents(course, { kind: "material", title: "New course material", body, href });

  return {
    state: READY,
    sections,
    items,
    questionsOn: (itemId) => {
      const set = videoSets.find((x) => x.contentId === itemId && x.status === "published");
      return set ? videoInteractions.filter((i) => i.setId === set.id).length : 0;
    },
    assessmentDraft: (item) => isAssessmentItem(item) && assessments.find((a) => a.id === item.refId)?.status === "draft",
    notifies: true,
    videoQuestions: true,
    maxUploadMb,
    setLabel: async (label) => useStore.getState().update("courses", course.id, { sectionLabel: label }),
    saveSection: async (section, v) => {
      const st = useStore.getState();
      const fields = { title: v.title.trim(), description: v.description.trim(), published: v.visibility.published, availableFrom: v.visibility.availableFrom };
      if (section) return st.update("modules", section.id, fields);
      st.insert("modules", { id: uid("mod"), courseId: course.id, order: (sections[sections.length - 1]?.order ?? -1) + 1, ...fields });
      audit(`${term.one} created`, `${fields.title} (${course.title})`);
    },
    setSectionVisibility: async (m, v, withContent) => {
      const st = useStore.getState();
      st.update("modules", m.id, { published: v.published, availableFrom: v.availableFrom });
      if (withContent) st.mutate((db) => ({ contents: db.contents.map((c) => (c.moduleId === m.id ? { ...c, published: v.published, availableFrom: v.availableFrom } : c)) }));
      const state = publishState(v);
      if (state === "published") material(`${m.title} is now available in ${course.title}.`, `/learn/${course.id}`);
      audit(`${term.one} ${state === "published" ? "published" : state === "scheduled" ? "scheduled" : "unpublished"}`, `${m.title}${withContent ? " (with its content)" : ""}`);
    },
    setItemVisibility: async (it, v) => {
      useStore.getState().update("contents", it.id, { published: v.published, availableFrom: v.availableFrom });
      followScormGradeItem({ ...it, published: v.published });
      const section = sections.find((x) => x.id === it.moduleId);
      if (publishState(v) === "published" && section && isLive(section)) material(`${it.title} was added to ${course.title}.`, `/learn/${course.id}/${it.id}`);
    },
    placeSection: async (sectionId, beforeId) => {
      const order = new Map(placed(sections.map((m) => m.id), sectionId, beforeId).map((id, i) => [id, i]));
      useStore.getState().mutate((db) => ({ modules: db.modules.map((m) => (order.has(m.id) ? { ...m, order: order.get(m.id)! } : m)) }));
    },
    placeItem: async (itemId, sectionId, beforeId) => {
      const order = new Map(placed(items(sectionId).map((c) => c.id), itemId, beforeId).map((id, i) => [id, i]));
      useStore.getState().mutate((db) => ({ contents: db.contents.map((c) => (order.has(c.id) ? { ...c, moduleId: sectionId, order: order.get(c.id)! } : c)) }));
    },
    removeSection: async (m) => {
      const st = useStore.getState();
      // A package's grade item and its grades go with it (spec section 26.2).
      for (const c of st.contents.filter((x) => x.moduleId === m.id && x.type === "scorm")) unlinkScormFromGradebook(c);
      st.removeWhere("contents", (c) => c.moduleId === m.id);
      st.remove("modules", m.id);
      audit(`${term.one} deleted`, m.title);
    },
    removeItem: async (it) => {
      if (it.type === "scorm") unlinkScormFromGradebook(it);
      useStore.getState().remove("contents", it.id);
      audit("Content deleted", it.title);
    },
    saveItem: async (existing, v) => {
      const st = useStore.getState();
      const id = existing?.id ?? uid("cnt");
      const needsUrl = v.type === "video" || v.type === "link";
      // SCORM: read and check the package's imsmanifest.xml, then unpack it for the player (spec section 26.2).
      let scorm = existing?.scorm;
      if (v.type === "scorm" && v.file) {
        try {
          const { manifest, files } = readPackage(new Uint8Array(await v.file.arrayBuffer()));
          scorm = { version: manifest.version, versionLabel: manifest.versionLabel, identifier: manifest.identifier, scos: manifest.scos };
          await ensureScormServer();
          await installPackage(id, files);
        } catch (e) {
          throw new Refused(e instanceof ScormPackageError ? e.message : "That package couldn't be read. Upload a SCORM 1.2 or 2004 .zip file.");
        }
      }
      // An assignment, quiz or assessment item places one of the course's own assessments, once (as cpback checks).
      const kind = v.type;
      const placing = !existing && isAssessmentItemType(kind);
      if (!existing && isAssessmentItemType(kind)) {
        const a = v.assessmentId ? st.assessments.find((x) => x.id === v.assessmentId && x.courseId === course.id && !x.scormContentId) : undefined;
        if (!a || itemTypeFor(a.type) !== kind) throw new Refused(REFUSED_COPY[kind].label);
        const already = st.contents.find((c) => c.refId === a.id && isAssessmentItemType(c.type));
        if (already) throw new Refused(`“${a.title}” is already in the course, in “${st.modules.find((m) => m.id === already.moduleId)?.title ?? "another section"}”.`);
      }
      const fileUrl = v.file ? registerUpload(id, v.file) : undefined;
      // Learning outcomes and indicators (spec section 25.2): staff only, never shown to students.
      const lesson = isLesson({ type: v.type });
      const changed = toLines(v.outcomes) !== toLines(existing?.learningOutcomes) || toLines(v.indicators) !== toLines(existing?.learningIndicators);
      const patch: Partial<ContentItem> = {
        type: v.type,
        title: v.title.trim(),
        description: v.description.trim(),
        body: v.type === "text" ? v.body : undefined,
        url: needsUrl ? v.url.trim() : (fileUrl ?? (v.url.trim() || existing?.url)),
        fileName: v.file?.name ?? existing?.fileName,
        fileSize: v.file?.size ?? existing?.fileSize,
        durationMinutes: v.durationMinutes,
        scorm: v.type === "scorm" ? scorm : undefined,
        learningOutcomes: lesson && v.outcomes.length ? v.outcomes : undefined,
        learningIndicators: lesson && v.indicators.length ? v.indicators : undefined,
        ...(lesson && changed ? { outcomesUpdatedAt: new Date().toISOString(), outcomesUpdatedBy: st.userId ?? undefined } : {}),
        published: v.visibility.published,
        availableFrom: v.visibility.availableFrom,
        ...(placing ? { refId: v.assessmentId } : {}),
      };
      if (existing) st.update("contents", id, patch);
      else {
        // A course with no sections yet gets one to hold the package.
        let target = v.sectionId;
        if (target === NEW_SECTION) {
          target = uid("mod");
          st.insert("modules", { id: target, courseId: course.id, title: "Interactive lessons", description: "", order: 0, published: true });
        }
        const nextOrder = useStore.getState().contents.filter((c) => c.moduleId === target).length;
        st.insert("contents", { id, moduleId: target, courseId: course.id, order: nextOrder, createdAt: new Date().toISOString(), ...(patch as Omit<ContentItem, "id" | "moduleId" | "courseId" | "order" | "createdAt">) });
        audit("Content created", `${v.title.trim()} (${contentMeta({ type: v.type, fileName: v.file?.name }).label})`);
        // An assessment tells students itself when it's published.
        if (!placing && publishState(v.visibility) === "published") material(`${v.title.trim()} was added to ${course.title}.`, `/learn/${course.id}/${id}`);
      }
      // SCORM scores can count towards grades through a linked grade item (spec section 26.2).
      if (v.type === "scorm") {
        const saved = useStore.getState().contents.find((c) => c.id === id);
        if (saved && v.graded) followScormGradeItem({ ...saved, refId: linkScormToGradebook(saved, course) });
        else if (saved) unlinkScormFromGradebook(saved);
      }
    },
  };
}

// ------------------------------------------------------------------ the server

const visibilityBody = (v: Visibility) => ({ published: v.published, available_from: v.published ? (v.availableFrom ?? null) : null });

function useApiCourseContentSource(course: Course): CourseContentSource {
  const { maxUploadMb } = usePlatformInfo();
  // The course's own school: the Super Administrator adds SCORM packages from outside it (spec section 26.2).
  const here = useScope();
  const schoolId = course.schoolId || here.schoolId;
  const sessionId = here.schoolId === schoolId ? here.sessionId : course.sessionId;
  const client = useQueryClient();
  const q = useApiCourse(schoolId, sessionId, course.id);
  const key = courseKey(schoolId, sessionId, course.id);
  const headers = scope(schoolId!, sessionId);
  const data = q.data;
  const sections = (data?.sections ?? []).map((s, i) => toSection(course.id, s, i));
  const bySection = new Map((data?.sections ?? []).map((s) => [s.id, (s.items ?? []).map((it, i) => toItem(it, i))]));
  const counts = new Map((data?.sections ?? []).flatMap((s) => (s.items ?? []).map((it) => [it.id, it.counts.questions] as const)));
  const drafts = new Set((data?.sections ?? []).flatMap((s) => (s.items ?? []).filter((it) => it.assessment_status === "draft").map((it) => it.id)));
  const items = (sectionId: ID) => bySection.get(sectionId) ?? [];

  /** Saves, then reads the school's pages again; the course list's counts change too. */
  const write = async (call: () => Promise<unknown>) => {
    try {
      await call();
    } finally {
      await refreshSchool(client, schoolId!);
    }
  };
  /** Shows a new order at once, while it's saved. */
  const optimistic = (change: (c: ApiCourse) => ApiCourse) => {
    void client.cancelQueries({ queryKey: key });
    client.setQueryData<ApiCourse>(key, (c) => (c ? change(c) : c));
  };

  /** A SCORM package: uploaded, then read and checked by the server, which unpacks it for the player. */
  const saveScorm = async (existing: ContentItem | undefined, v: ItemValues, progress?: (share: number) => void) => {
    const lesson = { learning_outcomes: v.outcomes, learning_indicators: v.indicators };
    if (existing) {
      if (v.file) throw new Refused("A package can't be replaced. Add the new package as another item, then delete this one.");
      const body = { title: v.title.trim(), description: v.description.trim() || null, ...visibilityBody(v.visibility), ...lesson, counts_in_gradebook: v.graded };
      return write(() => unwrap(api.PATCH("/v1/content-items/{item}", { params: { path: { item: existing.id } }, headers, body })));
    }
    if (!v.file) throw new Refused("Choose the package's .zip file.");
    const fileId = await uploadFile(schoolId!, sessionId, v.file, progress, "scorm");
    const body = {
      file_id: fileId,
      ...(v.sectionId === NEW_SECTION ? {} : { section_id: v.sectionId }),
      title: v.title.trim(),
      description: v.description.trim() || null,
      ...visibilityBody(v.visibility),
      counts_in_gradebook: v.graded,
      ...lesson,
    };
    await write(() => unwrap(api.POST("/v1/courses/{course}/scorm", { params: { path: { course: course.id } }, headers, body })));
  };

  return {
    state: loadState(!!sessionId, q),
    sections,
    items,
    questionsOn: (itemId) => counts.get(itemId) ?? 0,
    assessmentDraft: (item) => drafts.has(item.id),
    notifies: false,
    videoQuestions: true,
    maxUploadMb,
    setLabel: (label) => write(() => unwrap(api.PATCH("/v1/courses/{course}", { params: { path: { course: course.id } }, headers, body: { section_label: label } }))),
    saveSection: (section, v) => {
      const body = { title: v.title.trim(), description: v.description.trim() || null, ...visibilityBody(v.visibility) };
      return write(() =>
        section
          ? unwrap(api.PATCH("/v1/sections/{section}", { params: { path: { section: section.id } }, headers, body }))
          : unwrap(api.POST("/v1/courses/{course}/sections", { params: { path: { course: course.id } }, headers, body })),
      );
    },
    setSectionVisibility: (m, v, withContent) => write(() => unwrap(api.PUT("/v1/sections/{section}/visibility", { params: { path: { section: m.id } }, headers, body: { ...visibilityBody(v), with_content: withContent } }))),
    setItemVisibility: (it, v) => write(() => unwrap(api.PUT("/v1/content-items/{item}/visibility", { params: { path: { item: it.id } }, headers, body: visibilityBody(v) }))),
    placeSection: (sectionId, beforeId) => {
      const ids = placed(sections.map((m) => m.id), sectionId, beforeId);
      optimistic((c) => ({ ...c, sections: ids.map((id) => c.sections!.find((s) => s.id === id)!) }));
      return write(() => unwrap(api.PUT("/v1/courses/{course}/section-order", { params: { path: { course: course.id } }, headers, body: { section_ids: ids } })));
    },
    placeItem: (itemId, sectionId, beforeId) => {
      const ids = placed(items(sectionId).map((c) => c.id), itemId, beforeId);
      optimistic((c) => {
        const all = new Map(c.sections!.flatMap((s) => s.items ?? []).map((it) => [it.id, it]));
        return {
          ...c,
          sections: c.sections!.map((s) => (s.id === sectionId ? { ...s, items: ids.map((id) => ({ ...all.get(id)!, section_id: sectionId })) } : { ...s, items: (s.items ?? []).filter((it) => it.id !== itemId) })),
        };
      });
      return write(() => unwrap(api.PUT("/v1/sections/{section}/item-order", { params: { path: { section: sectionId } }, headers, body: { item_ids: ids } })));
    },
    removeSection: (m) => write(() => unwrap(api.DELETE("/v1/sections/{section}", { params: { path: { section: m.id } }, headers }))),
    removeItem: (it) => write(() => unwrap(api.DELETE("/v1/content-items/{item}", { params: { path: { item: it.id } }, headers }))),
    saveItem: async (existing, v, progress) => {
      if (v.type === "scorm") return saveScorm(existing, v, progress);
      const type = v.type;
      if (type === "live" || type === "recording") throw new Refused("That kind of content can't be added here yet.");
      // The file goes first; the item points at it once it has arrived.
      const fileId = v.file ? await uploadFile(schoolId!, sessionId, v.file, progress) : undefined;
      const lesson = isLesson({ type: v.type });
      const body = {
        title: v.title.trim(),
        description: v.description.trim() || null,
        body: v.type === "text" ? v.body : null,
        url: v.type === "video" || v.type === "link" ? v.url.trim() : null,
        ...(fileId ? { file_id: fileId } : {}),
        duration_minutes: v.durationMinutes ?? null,
        ...visibilityBody(v.visibility),
        learning_outcomes: lesson ? v.outcomes : [],
        learning_indicators: lesson ? v.indicators : [],
      };
      await write(() =>
        existing
          ? unwrap(api.PATCH("/v1/content-items/{item}", { params: { path: { item: existing.id } }, headers, body }))
          : unwrap(api.POST("/v1/sections/{section}/items", { params: { path: { section: v.sectionId } }, headers, body: { type, ...body, assessment_id: isAssessmentItemType(type) ? (v.assessmentId ?? null) : null } })),
      );
    },
  };
}

/** The message after a section's visibility changes. */
export function sectionVisibilityMessage(term: { one: string }, v: Visibility, withContent: boolean, notifies: boolean): string {
  const state = publishState(v);
  if (state === "scheduled") return `${term.one} scheduled for ${fmtDateTime(v.availableFrom!)}`;
  if (state === "draft") return withContent ? `${term.one} unpublished with all its content` : `${term.one} unpublished`;
  if (!notifies) return withContent ? `${term.one} published with all its content` : `${term.one} published`;
  return withContent ? `${term.one} published with all its content — students notified` : `${term.one} published — students notified`;
}

/**
 * A new assessment made from Add content goes into the section the teacher
 * started from (spec section 26), shown to students once the assessment is
 * published. On the server the caller reads the school's pages again after.
 */
export async function placeNewAssessment(at: { schoolId: ID | null; sessionId: ID | null }, sectionId: ID, a: Pick<Assessment, "id" | "title" | "type" | "courseId">): Promise<void> {
  const type = itemTypeFor(a.type);
  if (usesApi("school")) {
    const body = { type, title: a.title, description: null, body: null, url: null, duration_minutes: null, published: true, available_from: null, learning_outcomes: [], learning_indicators: [], assessment_id: a.id };
    await unwrap(api.POST("/v1/sections/{section}/items", { params: { path: { section: sectionId } }, headers: scope(at.schoolId!, at.sessionId), body }));
    return;
  }
  const st = useStore.getState();
  const section = st.modules.find((m) => m.id === sectionId && m.courseId === a.courseId);
  if (!section || st.contents.some((c) => c.refId === a.id && isAssessmentItemType(c.type))) return;
  const order = st.contents.filter((c) => c.moduleId === sectionId).length;
  st.insert("contents", { id: uid("cnt"), moduleId: sectionId, courseId: a.courseId, type, title: a.title, description: "", refId: a.id, order, published: true, createdAt: new Date().toISOString() });
}
