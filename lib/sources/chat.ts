"use client";

import { useDeferredValue, useMemo } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { sendBytes } from "@/lib/api/courses";
import { API_MODE } from "@/lib/api/mode";
import { toChatEntry, toChatMeeting, toChatMessage, toChatUser, type ChatEntry } from "@/lib/api/chat";
import { retryUnlessRefused, scope } from "@/lib/api/workspace";
import { DEMO_CHAT, type ChatBackend } from "@/lib/chat-backend";
import { messageableUsers, openConversation, useMyConversations } from "@/lib/communication";
import type { CurrentUser } from "@/lib/session";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { useStore } from "@/lib/store";
import { HOURS, PLANNER } from "@/lib/sources/meetings";
import type { ChatMeeting, ID, Message, User } from "@/lib/types";

/**
 * Messages (spec section 41.2): the person's chats, the open chat's messages,
 * the people they may start a chat with, and what they do in a chat (the
 * ChatBackend the chat components use), with the open chat's meetings. The
 * demo keeps chats in the browser;
 * on the server they are read every few seconds, since live updates wait for
 * Phase 6.
 */
export type { ChatEntry };

export interface Chats {
  state: LoadState;
  convos: ChatEntry[];
  /** The open chat's messages, oldest first. */
  messages: Message[];
  /** Reads the messages before the earliest shown, when there are more. */
  older?: () => void;
  /** The open chat's meetings. */
  meetings: ChatMeeting[];
  /** The reader as the chat components know people: by the demo's role ids (role_ and the role's key). */
  self: User | null;
  contacts: User[];
  /** Opens the chat with this person, starting it if there is none. */
  open(other: User): ID | Promise<ID | undefined>;
  backend: ChatBackend;
  roleName(user: User): string;
}

/** `search`: what the person typed in New message, or null while it is closed. */
export const useChats: (me: CurrentUser | null, workspaceId: ID | null, activeId: ID | null, search: string | null) => Chats = API_MODE ? useApiChats : useDemoChats;

function useDemoChats(me: CurrentUser | null, workspaceId: ID | null, activeId: ID | null): Chats {
  const db = useStore();
  const convos = useMyConversations();
  const contacts = useMemo(() => (me ? messageableUsers(db, me, workspaceId ?? me.user.schoolId) : []), [db, me, workspaceId]);
  const meetings = useMemo(() => db.chatMeetings.filter((m) => m.conversationId === activeId), [db.chatMeetings, activeId]);
  return {
    state: READY,
    convos,
    messages: convos.find((c) => c.conversation.id === activeId)?.messages ?? [],
    meetings,
    self: me?.user ?? null,
    contacts,
    open: (other) => openConversation(me!.user, other),
    backend: DEMO_CHAT,
    roleName: (u) => db.roles.find((r) => r.id === u.roleId)?.name ?? "",
  };
}

// ------------------------------------------------------------------ the server

const LIST = ["chat", "conversations"] as const;
const UNREAD = ["chat", "unread"] as const;
const threadKey = (id: ID | null) => ["chat", "messages", id] as const;
const MEETINGS = ["chat", "meetings"] as const;
/** The server sends this many messages at a time. */
const PAGE = 50;

const failed = (e: unknown, fallback: string) => toast.error(e instanceof Error && e.message ? e.message : fallback);
/** A refused meeting says why: the time taken, a past date, and so on. */
const refused = (e: unknown, fallback: string) => {
  const why = e instanceof ApiError ? e.details[0]?.messages?.[0] : undefined;
  if (why) toast.error(why);
  else failed(e, fallback);
};

function useApiChats(me: CurrentUser | null, workspaceId: ID | null, activeId: ID | null, search: string | null): Chats {
  const client = useQueryClient();
  const meId = me?.user.id ?? "";
  // Who someone may write to depends on the school they are working in; platform staff outside one write to school administrators.
  const headers = workspaceId ? scope(workspaceId) : undefined;
  const q = useDeferredValue(search?.trim() ?? null);

  const list = useQuery({
    queryKey: LIST,
    queryFn: async () => unwrap(api.GET("/v1/chat/conversations")),
    enabled: !!me,
    refetchInterval: 15_000,
    retry: retryUnlessRefused,
  });
  const convos = useMemo(() => (list.data?.data ?? []).map((c) => toChatEntry(c, meId)), [list.data, meId]);
  const active = convos.find((c) => c.conversation.id === activeId);

  const pages = useInfiniteQuery({
    queryKey: threadKey(activeId),
    queryFn: async ({ pageParam }) => unwrap(api.GET("/v1/chat/conversations/{conversationId}/messages", { params: { path: { conversationId: activeId! }, query: pageParam ? { before: pageParam } : {} } })),
    initialPageParam: "",
    getNextPageParam: (last) => (last.data.length >= PAGE ? last.data[0]?.id : undefined),
    enabled: !!me && !!activeId,
    refetchInterval: 5_000,
    retry: retryUnlessRefused,
  });
  const otherIds = useMemo(() => active?.others.map((o) => o.id) ?? [], [active]);
  // Read again whenever a meeting is posted, and every so often for answers, which post nothing.
  const posted = pages.data?.pages[0]?.data.findLast((m) => m.meeting_id)?.id ?? "";
  const meetingList = useQuery({
    queryKey: [...MEETINGS, activeId, posted],
    queryFn: async () => unwrap(api.GET("/v1/chat/conversations/{conversationId}/meetings", { params: { path: { conversationId: activeId! } } })),
    enabled: !!me && !!activeId,
    refetchInterval: 15_000,
    placeholderData: (previous, query) => (query?.queryKey[2] === activeId ? previous : undefined),
    retry: retryUnlessRefused,
  });
  const meetings = useMemo(() => (meetingList.data?.data ?? []).map((m) => toChatMeeting(m, active?.conversation.schoolId ?? null)), [meetingList.data, active]);
  const self = useMemo(() => (me ? { ...me.user, roleId: me.roles[0] ? `role_${me.roles[0].key}` : me.user.roleId } : null), [me]);
  const messages = useMemo(
    () => [...(pages.data?.pages ?? [])].reverse().flatMap((p) => p.data.map((m) => toChatMessage(m, activeId!, meId, otherIds))),
    [pages.data, activeId, meId, otherIds],
  );

  const contacts = useQuery({
    queryKey: ["chat", "contacts", workspaceId, q],
    queryFn: async () => unwrap(api.GET("/v1/chat/contacts", { params: { query: { per_page: 100, ...(q ? { q } : {}) } }, headers })),
    enabled: !!me && q !== null,
    placeholderData: (previous) => previous,
    retry: retryUnlessRefused,
  });
  const contactUsers = useMemo(() => (contacts.data?.data ?? []).map((p) => toChatUser(p, workspaceId)), [contacts.data, workspaceId]);

  // Everyone the reader has a chat with or may write to, by id, with their role's name.
  const people = useMemo(() => {
    const found = new Map<ID, { user: User; role: string }>();
    if (me) found.set(me.user.id, { user: me.user, role: me.roles[0]?.name ?? "" });
    for (const c of list.data?.data ?? []) for (const p of c.others) found.set(p.id, { user: toChatUser(p, c.school?.id ?? null), role: p.role.name });
    for (const p of contacts.data?.data ?? []) if (!found.has(p.id)) found.set(p.id, { user: toChatUser(p, workspaceId), role: p.role.name });
    return found;
  }, [me, list.data, contacts.data, workspaceId]);
  const schools = useMemo(() => new Map((list.data?.data ?? []).flatMap((c) => (c.school ? [[c.school.id, c.school.name] as const] : []))), [list.data]);

  const backend = useMemo((): ChatBackend => {
    const refresh = (conversationId?: ID) => {
      void client.invalidateQueries({ queryKey: LIST });
      void client.invalidateQueries({ queryKey: UNREAD });
      if (conversationId) void client.invalidateQueries({ queryKey: threadKey(conversationId) });
    };
    const path = (conversationId: ID) => ({ params: { path: { conversationId } } });
    const meetingPath = (meeting: ChatMeeting) => ({ params: { path: { meetingId: meeting.id } } });
    const afterMeeting = (conversationId: ID) => {
      refresh(conversationId);
      void client.invalidateQueries({ queryKey: MEETINGS });
      void client.invalidateQueries({ queryKey: PLANNER });
    };
    const meetingStep = async (conversationId: ID, step: () => Promise<unknown>) => {
      try {
        await step();
        afterMeeting(conversationId);
        return true;
      } catch (e) {
        refused(e, "That didn't work. Try again.");
        return false;
      }
    };
    return {
      server: true,
      person: (id) => people.get(id)?.user,
      roleName: (user) => people.get(user.id)?.role,
      presence: () => undefined,
      // The server sends email and phone only to those who may see them.
      showContact: () => true,
      username: (user) => user.username,
      workspace: (schoolId) => (schoolId ? schools.get(schoolId) : undefined),
      calls: false,
      meetings: true,
      send: async (conversationId, _meId, body, files, replyToId) => {
        try {
          await unwrap(api.POST("/v1/chat/conversations/{conversationId}/messages", { ...path(conversationId), body: { body, reply_to_id: replyToId ?? null, file_ids: files.map((f) => f.id) } }));
          refresh(conversationId);
          return true;
        } catch (e) {
          failed(e, "Your message wasn't sent. Try again.");
          return false;
        }
      },
      markRead: (conversationId) => void unwrap(api.POST("/v1/chat/conversations/{conversationId}/read", path(conversationId))).then(() => refresh(conversationId), () => undefined),
      setMuted: (conversationId, _meId, on) => void unwrap(api.PATCH("/v1/chat/conversations/{conversationId}", { ...path(conversationId), body: { muted: on } })).then(() => refresh(), (e) => failed(e, "That didn't work. Try again.")),
      setHidden: (conversationId, _meId, on) => void unwrap(api.PATCH("/v1/chat/conversations/{conversationId}", { ...path(conversationId), body: { hidden: on } })).then(() => refresh(), (e) => failed(e, "That didn't work. Try again.")),
      setPinned: (messageId, on) => void unwrap(api.PUT("/v1/chat/messages/{messageId}/pin", { params: { path: { messageId } }, body: { pinned: on } })).then(() => refresh(activeId ?? undefined), (e) => failed(e, "That didn't work. Try again.")),
      react: (message, _meId, emoji) => void unwrap(api.PUT("/v1/chat/messages/{messageId}/reaction", { params: { path: { messageId: message.id } }, body: { emoji } })).then(() => refresh(message.conversationId), (e) => failed(e, "That didn't work. Try again.")),
      attach: async (conversationId, file) => {
        const { data } = await unwrap(api.POST("/v1/chat/conversations/{conversationId}/files", { ...path(conversationId), body: { name: file.name || "Picture.png", size_bytes: file.size } }));
        await sendBytes(data.upload.url, data.upload.headers, file);
        const done = await unwrap(api.POST("/v1/chat/files/{fileId}/complete", { params: { path: { fileId: data.id } } }));
        return { id: data.id, name: done.data.name, mime: done.data.mime_type, size: done.data.size_bytes };
      },
      fileUrl: async (file) => (file.messageId ? (await unwrap(api.GET("/v1/chat/messages/{messageId}/files/{fileId}", { params: { path: { messageId: file.messageId, fileId: file.id } } }))).data.url : undefined),
      requestMeeting: (conversationId, _me, _other, input) =>
        meetingStep(conversationId, () =>
          unwrap(
            api.POST("/v1/chat/conversations/{conversationId}/meetings", {
              ...path(conversationId),
              body: { title: input.title, note: input.note || null, student_id: input.studentId || null, starts_at: input.startsAt, minutes: input.minutes, place: input.place },
            }),
          ),
        ),
      answerMeeting: (meeting, _me, _otherId, accept, reason) => meetingStep(meeting.conversationId, () => unwrap(api.POST("/v1/chat/meetings/{meetingId}/answer", { ...meetingPath(meeting), body: { accept, reason: reason || null } }))),
      suggestMeetingTime: (meeting, _me, _otherId, startsAt, minutes) => meetingStep(meeting.conversationId, () => unwrap(api.POST("/v1/chat/meetings/{meetingId}/time", { ...meetingPath(meeting), body: { starts_at: startsAt, minutes } }))),
      cancelMeeting: (meeting, _me, _otherId, reason) => meetingStep(meeting.conversationId, () => unwrap(api.POST("/v1/chat/meetings/{meetingId}/cancel", { ...meetingPath(meeting), body: { reason: reason || null } }))),
      saveMeetingHours: async (schoolId, _userId, windows, minutes) => {
        try {
          await unwrap(api.PUT("/v1/chat/meeting-hours", { body: { windows, minutes }, headers: scope(schoolId) }));
          void client.invalidateQueries({ queryKey: HOURS });
          return true;
        } catch (e) {
          refused(e, "Your meeting hours weren't saved. Try again.");
          return false;
        }
      },
    };
  }, [client, people, schools, activeId]);

  return {
    state: loadState(!!me, list),
    convos,
    messages,
    older: pages.hasNextPage ? () => void pages.fetchNextPage() : undefined,
    meetings,
    self,
    contacts: contactUsers,
    open: async (other) => {
      try {
        const { data } = await unwrap(api.POST("/v1/chat/conversations", { body: { user_id: other.id }, headers }));
        // Shown at once, before the list is read again.
        client.setQueryData(LIST, (now: typeof list.data) => (now && !now.data.some((c) => c.id === data.id) ? { ...now, data: [data, ...now.data] } : now));
        void client.invalidateQueries({ queryKey: LIST });
        return data.id;
      } catch (e) {
        failed(e, "That chat couldn't be opened. Try again.");
        return undefined;
      }
    },
    backend,
    roleName: (u) => people.get(u.id)?.role ?? "",
  };
}

/** The message icon's count: unread messages in chats the reader hasn't muted. */
export function useApiUnreadMessages(enabled: boolean): number {
  const unread = useQuery({
    queryKey: UNREAD,
    queryFn: async () => unwrap(api.GET("/v1/chat/unread")),
    enabled,
    refetchInterval: 30_000,
    retry: retryUnlessRefused,
  });
  return unread.data?.data.unread ?? 0;
}
