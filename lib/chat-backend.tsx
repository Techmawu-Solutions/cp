"use client";

import { createContext, useContext } from "react";
import { canSeeContact, presenceOf, type Presence } from "@/lib/chat";
import { answerMeeting, cancelMeeting, markConversationRead, reactToMessage, requestMeeting, saveMeetingHours, sendMessage, setConversationHidden, setConversationMuted, setMessagePinned, suggestMeetingTime } from "@/lib/communication";
import { registerUpload } from "@/lib/file-registry";
import { uid } from "@/lib/helpers";
import { useStore } from "@/lib/store";
import type { ChatAttachment, ChatMeeting, ID, MeetingHours, Message, User } from "@/lib/types";

export type MeetingInput = Pick<ChatMeeting, "title" | "note" | "studentId" | "startsAt" | "minutes" | "place">;

/** Done, or false when it wasn't (the person has been told why). */
type Outcome = void | Promise<boolean>;

/**
 * What the chat components (components/chat) need from wherever the chats
 * live: who people are, and the things a person does in a chat. The demo
 * keeps them in the browser's store; on the server (lib/sources/chat.ts)
 * they go through the chat API. Without a provider the components run on
 * the demo, exactly as before.
 */
export interface ChatBackend {
  /** On the server: no presence or calls yet (they need live connections, Phase 6). */
  server: boolean;
  person(id: ID): User | undefined;
  roleName(user: User): string | undefined;
  /** Undefined where it isn't known. */
  presence(user: User | undefined, now: number, meId: ID): Presence | undefined;
  /** Whether email and phone may be shown. The server leaves out what may not be. */
  showContact(me: User, other: User): boolean;
  /** The server names each person's username; the demo looks it up (usernameForUser). */
  username?(user: User): string | undefined;
  /** The server names the school a chat belongs to; the demo looks it up. */
  workspace?(schoolId: ID | null): string | undefined;
  calls: boolean;
  meetings: boolean;
  /** Answers false when the message couldn't be sent, so the composer keeps it. */
  send(conversationId: ID, meId: ID, body: string, files: ChatAttachment[], replyToId?: ID): void | Promise<boolean>;
  markRead(conversationId: ID, meId: ID): void;
  setMuted(conversationId: ID, meId: ID, on: boolean): void;
  setHidden(conversationId: ID, meId: ID, on: boolean): void;
  setPinned(messageId: ID, on: boolean): void;
  react(message: Message, meId: ID, emoji: string): void;
  /** Takes a file picked to send: kept in this browser in the demo, uploaded on the server. */
  attach(conversationId: ID, file: File): Promise<ChatAttachment>;
  /** Where a shared file opens. Undefined when it can't. */
  fileUrl?(file: ChatAttachment): Promise<string | undefined>;
  /** Meetings (spec section 41.2.2): asking for one, answering, another time, calling it off. */
  requestMeeting(conversationId: ID, me: User, other: User, input: MeetingInput): Outcome;
  answerMeeting(meeting: ChatMeeting, me: User, otherId: ID, accept: boolean, reason?: string): Outcome;
  suggestMeetingTime(meeting: ChatMeeting, me: User, otherId: ID, startsAt: string, minutes: number): Outcome;
  cancelMeeting(meeting: ChatMeeting, me: User, otherId: ID, reason?: string): Outcome;
  saveMeetingHours(schoolId: ID, userId: ID, windows: MeetingHours["windows"], minutes: number): Outcome;
}

const store = () => useStore.getState();

export const DEMO_CHAT: ChatBackend = {
  server: false,
  person: (id) => store().users.find((u) => u.id === id),
  roleName: (user) => store().roles.find((r) => r.id === user.roleId)?.name,
  presence: (user, now, meId) => presenceOf(user, now, meId),
  showContact: (me, other) => canSeeContact(me.roleId, other.roleId),
  calls: true,
  meetings: true,
  send: (conversationId, meId, body, files, replyToId) => sendMessage(conversationId, meId, body, { attachments: files.length ? files : undefined, replyToId }),
  markRead: markConversationRead,
  setMuted: setConversationMuted,
  setHidden: setConversationHidden,
  setPinned: setMessagePinned,
  react: reactToMessage,
  attach: async (_conversationId, f) => {
    const id = uid("chat");
    registerUpload(id, f);
    return { id, name: f.name || "Picture.png", mime: f.type || "application/octet-stream", size: f.size };
  },
  requestMeeting: (conversationId, me, other, input) => void requestMeeting(conversationId, me, other, input),
  answerMeeting,
  suggestMeetingTime,
  cancelMeeting,
  saveMeetingHours,
};

const ChatBackendContext = createContext<ChatBackend>(DEMO_CHAT);

export const ChatBackendProvider = ChatBackendContext.Provider;

export const useChatBackend = () => useContext(ChatBackendContext);
