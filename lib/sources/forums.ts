"use client";

import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useRecordSessionOpen } from "@/components/academic/session-banner";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, scope } from "@/lib/api/workspace";
import { createThread, forumRoleFor, markThreadRead, replyToThread, useMyForums, type ForumRole } from "@/lib/communication";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { useCurrentUser, useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { ForumThread, ID } from "@/lib/types";

/**
 * Class and subject forums (spec section 41.3): the forums someone belongs
 * to, one forum's threads, and one thread with its replies. The demo keeps
 * them in the browser; on the server each is read when the page opens and
 * every half minute while it stays open.
 */

export interface ForumCard {
  courseId: ID;
  /** "ICT — SHS 1A": what the forum list searches. */
  title: string;
  subjectName: string;
  subjectColor?: string;
  classId?: ID;
  className: string;
  role: ForumRole;
  threads: number;
  posts: number;
  unread: number;
  lastActivity: string | null;
}

export interface ForumAuthor {
  id: ID;
  name: string;
  avatarColor?: string;
  /** The server names it; the demo looks it up. */
  username?: string;
  teacher: boolean;
}

export interface ForumThreadRow {
  id: ID;
  title: string;
  excerpt: string;
  author: ForumAuthor;
  pinned: boolean;
  locked: boolean;
  isQuestion: boolean;
  answered: boolean;
  replies: number;
  unread: boolean;
  createdAt: string;
  lastActivityAt: string;
}

export interface ForumView {
  state: LoadState;
  /** The reader may not open this forum, or it doesn't exist. */
  denied: boolean;
  courseId: ID;
  schoolId: ID | null;
  subjectName: string;
  className: string;
  teacherName: string;
  members: number;
  role: ForumRole | null;
  /** The session still takes posts and changes. */
  writable: boolean;
  canPost: boolean;
  threads: ForumThreadRow[];
  /** Starts a thread and answers its id, or undefined when it wasn't posted (the reason has been shown). */
  start(input: { title: string; body: string; isQuestion: boolean }): Promise<ID | undefined>;
}

export interface ForumPostRow {
  id: ID;
  body: string;
  author: ForumAuthor;
  createdAt: string;
}

export interface ThreadView {
  state: LoadState;
  denied: boolean;
  /** Not there (removed, or never was). */
  missing: boolean;
  courseId: ID;
  schoolId: ID | null;
  subjectName: string;
  className: string;
  thread?: { id: ID; title: string; body: string; author: ForumAuthor; pinned: boolean; locked: boolean; isQuestion: boolean; acceptedPostId?: ID; createdAt: string };
  posts: ForumPostRow[];
  writable: boolean;
  canReply: boolean;
  canModerate: boolean;
  /** Marks a reply as the answer: a moderator, or whoever asked. */
  canAccept: boolean;
  canDelete(authorId: ID): boolean;
  markRead(): void;
  reply(body: string): Promise<boolean>;
  setPinned(on: boolean): Promise<boolean>;
  setLocked(on: boolean): Promise<boolean>;
  accept(postId: ID): Promise<boolean>;
  deleteThread(): Promise<boolean>;
  deletePost(postId: ID): Promise<boolean>;
}

const SERVER = usesApi("school");

export const useForums: () => { state: LoadState; forums: ForumCard[] } = SERVER ? useApiForums : useDemoForums;
export const useForum: (courseId: ID) => ForumView = SERVER ? useApiForum : useDemoForum;
export const useForumThread: (courseId: ID, threadId: ID) => ThreadView = SERVER ? useApiThread : useDemoThread;

// ------------------------------------------------------------------ the demo

function useDemoForums() {
  const forums = useMyForums();
  return {
    state: READY,
    forums: forums.map(
      (f): ForumCard => ({
        courseId: f.course.id,
        title: f.course.title,
        subjectName: f.subject?.name ?? "",
        subjectColor: f.subject?.color,
        classId: f.course.classId,
        className: f.cls?.name ?? "",
        role: f.role,
        threads: f.threads,
        posts: f.posts,
        unread: f.unread,
        lastActivity: f.lastActivity,
      }),
    ),
  };
}

const ok = async (run: () => void) => {
  run();
  return true;
};

function useDemoAuthor() {
  const users = useStore((s) => s.users);
  return (id: ID): ForumAuthor => {
    const u = users.find((x) => x.id === id);
    return { id, name: u?.name ?? "?", avatarColor: u?.avatarColor, teacher: u?.roleId === "role_teacher" };
  };
}

function useDemoForum(courseId: ID): ForumView {
  const db = useStore();
  const me = useCurrentUser();
  const author = useDemoAuthor();
  const course = db.courses.find((c) => c.id === courseId);
  const role = forumRoleFor(db, me, course);
  // A closed session's forums stay readable but take no new threads (spec section 6.5).
  const writable = useRecordSessionOpen(course?.sessionId);
  const teacher = db.teachers.find((t) => t.id === course?.teacherId);
  return {
    state: READY,
    denied: !course || !role,
    courseId,
    schoolId: course?.schoolId ?? null,
    subjectName: db.subjects.find((s) => s.id === course?.subjectId)?.name ?? "",
    className: db.classes.find((c) => c.id === course?.classId)?.name ?? "",
    teacherName: teacher ? `${teacher.title} ${teacher.lastName}` : "",
    members: course ? db.enrollments.filter((e) => e.classId === course.classId && e.subjectId === course.subjectId).length : 0,
    role,
    writable,
    canPost: writable && !!role && role !== "observer",
    threads: db.forumThreads
      .filter((t) => t.courseId === courseId)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.lastActivityAt.localeCompare(a.lastActivityAt))
      .map((t) => ({
        id: t.id,
        title: t.title,
        excerpt: t.body,
        author: author(t.authorId),
        pinned: t.pinned,
        locked: t.locked,
        isQuestion: t.isQuestion,
        answered: !!t.acceptedPostId,
        replies: db.forumPosts.filter((p) => p.threadId === t.id).length,
        unread: !!me && !t.readBy.includes(me.user.id),
        createdAt: t.createdAt,
        lastActivityAt: t.lastActivityAt,
      })),
    start: async (input) => (course && me ? createThread(course, me.user.id, input).id : undefined),
  };
}

function useDemoThread(courseId: ID, threadId: ID): ThreadView {
  const db = useStore();
  const me = useCurrentUser();
  const author = useDemoAuthor();
  const course = db.courses.find((c) => c.id === courseId);
  const thread = db.forumThreads.find((t) => t.id === threadId && t.courseId === courseId);
  const role = forumRoleFor(db, me, course);
  // A closed session's forums stay readable but take no new posts or changes (spec section 6.5).
  const writable = useRecordSessionOpen(course?.sessionId);
  const moderator = writable && (role === "moderator" || (role === "observer" && !!me?.can("courses.update")));
  const update = (patch: Partial<ForumThread>) => thread && useStore.getState().update("forumThreads", thread.id, patch);
  return {
    state: READY,
    denied: !course || !role,
    missing: !thread,
    courseId,
    schoolId: course?.schoolId ?? null,
    subjectName: db.subjects.find((s) => s.id === course?.subjectId)?.name ?? "",
    className: db.classes.find((c) => c.id === course?.classId)?.name ?? "",
    thread: thread && { id: thread.id, title: thread.title, body: thread.body, author: author(thread.authorId), pinned: thread.pinned, locked: thread.locked, isQuestion: thread.isQuestion, acceptedPostId: thread.acceptedPostId, createdAt: thread.createdAt },
    posts: db.forumPosts
      .filter((p) => p.threadId === threadId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((p) => ({ id: p.id, body: p.body, author: author(p.authorId), createdAt: p.createdAt })),
    writable,
    canReply: writable && !!role && role !== "observer" && !thread?.locked,
    canModerate: moderator,
    canAccept: !!thread?.isQuestion && writable && (moderator || thread.authorId === me?.user.id),
    canDelete: (authorId) => writable && (moderator || authorId === me?.user.id),
    markRead: () => {
      if (thread && me && role) markThreadRead(thread, me.user.id);
    },
    reply: (body) => ok(() => thread && me && replyToThread(thread, me.user.id, body)),
    setPinned: (on) => ok(() => update({ pinned: on })),
    setLocked: (on) => ok(() => update({ locked: on })),
    accept: (postId) => ok(() => update({ acceptedPostId: postId })),
    deleteThread: () =>
      ok(() => {
        const st = useStore.getState();
        st.removeWhere("forumPosts", (p) => p.threadId === threadId);
        st.remove("forumThreads", threadId);
      }),
    deletePost: (postId) =>
      ok(() => {
        const st = useStore.getState();
        st.remove("forumPosts", postId);
        if (thread?.acceptedPostId === postId) st.update("forumThreads", threadId, { acceptedPostId: undefined });
      }),
  };
}

// ------------------------------------------------------------------ the server

const FORUMS = ["forums"] as const;
const POLL = 30_000;

type Person = { id: string; name: string; username: string; avatar_color: string; teacher: boolean };
const toAuthor = (p: Person): ForumAuthor => ({ id: p.id, name: p.name, avatarColor: p.avatar_color, username: p.username, teacher: p.teacher });

/** The server's reason, or the fallback. Field errors carry the clearer message. */
function refused(e: unknown, fallback: string) {
  const why = e instanceof ApiError ? (e.details[0]?.messages?.[0] ?? e.message) : undefined;
  toast.error(why || fallback);
}

/** A 403 or 404 means the reader can't open it: the page says so instead of an error. */
const closedTo = (e: Error | null) => e instanceof ApiError && (e.status === 403 || e.status === 404);

function useApiForums() {
  const { schoolId, sessionId } = useScope();
  const q = useQuery({
    queryKey: [...FORUMS, "list", schoolId, sessionId],
    queryFn: async () => (await unwrap(api.GET("/v1/forums", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: !!schoolId && !!sessionId,
    // As with announcements: a dashboard asks before the card appears.
    staleTime: 2_000,
    refetchInterval: POLL,
    retry: retryUnlessRefused,
  });
  const forums = useMemo(
    () =>
      (q.data ?? []).map(
        (f): ForumCard => ({
          courseId: f.course.id,
          title: f.course.title,
          subjectName: f.subject.name,
          subjectColor: f.subject.color,
          classId: f.class.id,
          className: f.class.name,
          role: f.role as ForumRole,
          threads: f.threads,
          posts: f.posts,
          unread: f.unread,
          lastActivity: f.last_activity_at,
        }),
      ),
    [q.data],
  );
  return { state: loadState(!!schoolId && !!sessionId, q), forums };
}

function useApiForum(courseId: ID): ForumView {
  const client = useQueryClient();
  const { schoolId } = useScope();
  const headers = schoolId ? scope(schoolId) : undefined;
  const q = useQuery({
    queryKey: [...FORUMS, "course", courseId],
    queryFn: async () => (await unwrap(api.GET("/v1/forums/{course}", { params: { path: { course: courseId } }, headers }))).data,
    enabled: !!schoolId,
    refetchInterval: POLL,
    retry: retryUnlessRefused,
  });
  const d = q.data;
  const denied = closedTo(q.error);
  return {
    state: denied ? READY : loadState(!!schoolId, q),
    denied: denied || (!!d && !d.role),
    courseId,
    schoolId,
    subjectName: d?.subject.name ?? "",
    className: d?.class.name ?? "",
    teacherName: d?.teacher.name ?? "",
    members: d?.members ?? 0,
    role: (d?.role as ForumRole | undefined) ?? null,
    writable: d?.writable ?? true,
    canPost: d?.can_post ?? false,
    threads: (d?.threads ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      excerpt: t.excerpt,
      author: toAuthor(t.author),
      pinned: t.pinned,
      locked: t.locked,
      isQuestion: t.is_question,
      answered: t.answered,
      replies: t.replies,
      unread: t.unread,
      createdAt: t.created_at,
      lastActivityAt: t.last_activity_at,
    })),
    start: async (input) => {
      try {
        const { data } = await unwrap(api.POST("/v1/forums/{course}/threads", { params: { path: { course: courseId } }, headers, body: { title: input.title, body: input.body, is_question: input.isQuestion } }));
        void client.invalidateQueries({ queryKey: FORUMS });
        return data.id;
      } catch (e) {
        refused(e, "Your thread wasn't posted. Try again.");
        return undefined;
      }
    },
  };
}

function useApiThread(courseId: ID, threadId: ID): ThreadView {
  const client = useQueryClient();
  const me = useCurrentUser();
  const { schoolId } = useScope();
  const headers = schoolId ? scope(schoolId) : undefined;
  const path = { params: { path: { forumThread: threadId } }, headers };
  const q = useQuery({
    queryKey: [...FORUMS, "thread", threadId],
    queryFn: async () => (await unwrap(api.GET("/v1/forum-threads/{forumThread}", path))).data,
    enabled: !!schoolId,
    refetchInterval: POLL,
    retry: retryUnlessRefused,
  });
  const d = q.data;
  const gone = q.error instanceof ApiError && q.error.status === 404;
  const denied = q.error instanceof ApiError && q.error.status === 403;
  const step = async (run: () => Promise<unknown>, fallback = "That didn't work. Try again.") => {
    try {
      await run();
      void client.invalidateQueries({ queryKey: FORUMS });
      return true;
    } catch (e) {
      refused(e, fallback);
      return false;
    }
  };
  return {
    state: gone || denied ? READY : loadState(!!schoolId, q),
    denied,
    missing: gone || (!!d && d.course.id !== courseId),
    courseId,
    schoolId,
    subjectName: d?.course.subject ?? "",
    className: d?.course.class ?? "",
    thread: d && {
      id: d.thread.id,
      title: d.thread.title,
      body: d.thread.body,
      author: toAuthor(d.thread.author),
      pinned: d.thread.pinned,
      locked: d.thread.locked,
      isQuestion: d.thread.is_question,
      acceptedPostId: d.thread.accepted_post_id ?? undefined,
      createdAt: d.thread.created_at,
    },
    posts: (d?.posts ?? []).map((p) => ({ id: p.id, body: p.body, author: toAuthor(p.author), createdAt: p.created_at })),
    writable: d?.writable ?? true,
    canReply: d?.can_reply ?? false,
    canModerate: d?.can_moderate ?? false,
    canAccept: d?.can_accept ?? false,
    canDelete: (authorId) => !!d && d.writable && (d.can_moderate || authorId === me?.user.id),
    markRead: () =>
      void unwrap(api.POST("/v1/forum-threads/{forumThread}/read", path)).then(
        () => void client.invalidateQueries({ queryKey: [...FORUMS, "list"] }),
        () => undefined,
      ),
    reply: (body) => step(() => unwrap(api.POST("/v1/forum-threads/{forumThread}/posts", { ...path, body: { body } })), "Your reply wasn't posted. Try again."),
    setPinned: (on) => step(() => unwrap(api.PATCH("/v1/forum-threads/{forumThread}", { ...path, body: { pinned: on } }))),
    setLocked: (on) => step(() => unwrap(api.PATCH("/v1/forum-threads/{forumThread}", { ...path, body: { locked: on } }))),
    accept: (postId) => step(() => unwrap(api.PUT("/v1/forum-threads/{forumThread}/answer", { ...path, body: { post_id: postId } }))),
    deleteThread: () => step(() => unwrap(api.DELETE("/v1/forum-threads/{forumThread}", path))),
    deletePost: (postId) => step(() => unwrap(api.DELETE("/v1/forum-posts/{forumPost}", { params: { path: { forumPost: postId } }, headers }))),
  };
}
