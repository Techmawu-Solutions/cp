import type { paths } from "@/lib/api/schema";
import type { ChatAttachment, Conversation, ID, Message, User } from "@/lib/types";

/** The server's chats (spec section 41.2) in cp's shapes, so the chat components show them as they show the demo's. */
export interface ChatEntry {
  conversation: Conversation;
  /** The demo has them all; on the server only the open chat's are read. */
  messages: Message[];
  last?: Message;
  others: User[];
  unread: number;
}

type Json<P extends keyof paths, M extends "get" | "post"> = paths[P][M] extends { responses: { 200: { content: { "application/json": infer T } } } } ? T : never;
type ApiPerson = Json<"/v1/chat/contacts", "get">["data"][number];
type ApiChat = Json<"/v1/chat/conversations", "get">["data"][number];
type ApiMessage = Json<"/v1/chat/conversations/{conversationId}/messages", "get">["data"][number];

/** lib/chat's rules (who is staff, who may call) go by the demo's role ids, role_ and the role's key. */
export function toChatUser(p: ApiPerson, schoolId: ID | null): User {
  return { id: p.id, name: p.name, username: p.username ?? undefined, roleId: `role_${p.role.key}`, schoolId, status: "active", avatarColor: p.avatar_color ?? "", email: p.email ?? undefined, phone: p.phone ?? undefined };
}

export function toChatEntry(c: ApiChat, meId: ID): ChatEntry {
  const schoolId = c.school?.id ?? null;
  const others = c.others.map((p) => toChatUser(p, schoolId));
  // Files have no names in the list; the paperclip and how many say it in every language.
  const last: Message | undefined = c.last ? { id: c.last.id, conversationId: c.id, senderId: c.last.sender_id, body: c.last.body, sentAt: c.last.sent_at, readBy: [c.last.sender_id], attachments: c.last.files ? [{ id: "", name: `📎 ${c.last.files}`, mime: "", size: 0 }] : undefined } : undefined;
  return {
    conversation: { id: c.id, schoolId, participantIds: [meId, ...others.map((o) => o.id)], createdAt: c.last_message_at, lastMessageAt: c.last_message_at, mutedBy: c.muted ? [meId] : [], hiddenBy: c.hidden ? [meId] : [] },
    messages: [],
    last,
    others,
    unread: c.unread,
  };
}

/** `read` is the reader's view: their own message read by everyone else, or someone else's read by them. */
export function toChatMessage(m: ApiMessage, conversationId: ID, meId: ID, otherIds: ID[]): Message {
  const readBy = m.sender_id === meId ? (m.read ? [meId, ...otherIds] : [meId]) : m.read ? [m.sender_id, meId] : [m.sender_id];
  return {
    id: m.id,
    conversationId,
    senderId: m.sender_id,
    body: m.body,
    sentAt: m.sent_at,
    readBy,
    attachments: m.files.length ? m.files.map((f): ChatAttachment => ({ id: f.id, name: f.name, mime: f.mime_type, size: f.size_bytes, messageId: m.id })) : undefined,
    replyToId: m.reply_to_id ?? undefined,
    reactions: m.reactions.length ? m.reactions.map((r) => ({ userId: r.user_id, emoji: r.emoji })) : undefined,
    pinnedAt: m.pinned_at ?? undefined,
    meetingId: m.meeting_id ?? undefined,
    call: m.call ? { status: m.call.status === "missed" ? "missed" : "completed", seconds: m.call.seconds } : undefined,
  };
}
