"use client";

import { useMemo, useState } from "react";
import { Clock, Copy, Eye, EyeOff, Link2, Mail, Phone, PinOff, Search, X } from "lucide-react";
import { toast } from "sonner";
import { ChatFile } from "@/components/chat/chat-files";
import { callLabel } from "@/components/chat/message-row";
import { PersonAvatar, PRESENCE_LABEL } from "@/components/chat/person-avatar";
import { usernameForUser } from "@/components/common/student-name";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isImage, linksIn, plainText } from "@/lib/chat";
import { useChatBackend } from "@/lib/chat-backend";
import { countryOf } from "@/lib/data/geography";
import { fmtClock, fmtDate, fmtDateTime, fmtDay, fmtTime } from "@/lib/helpers";
import { useStore } from "@/lib/store";
import type { Conversation, ID, Message, User } from "@/lib/types";
import { useNow } from "@/lib/use-now";

export type DetailsTab = "about" | "pins" | "files" | "calls";

/** The right-hand panel: who this is, and everything pinned, shared or called in the conversation. */
export function DetailsPanel({ me, other, conversation, messages, tab, onTab, allowDownload, onClose, onJump, onHidden }: { me: User; other: User; conversation: Conversation; messages: Message[]; tab: DetailsTab; onTab: (t: DetailsTab) => void; allowDownload: boolean; onClose: () => void; onJump: (messageId: ID) => void; onHidden: () => void }) {
  const { calls } = useChatBackend();
  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex h-16 shrink-0 items-center justify-between border-b px-4">
        <h2 className="font-semibold">Details</h2>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close details">
          <X />
        </Button>
      </div>
      <Tabs value={tab} onValueChange={(v) => onTab(v as DetailsTab)} className="min-h-0 flex-1 gap-0">
        <div className="p-3 pb-0">
          <TabsList className="h-9! w-full">
            <TabsTrigger value="about">About</TabsTrigger>
            <TabsTrigger value="pins">Pins</TabsTrigger>
            <TabsTrigger value="files">Files</TabsTrigger>
            {calls && <TabsTrigger value="calls">Calls</TabsTrigger>}
          </TabsList>
        </div>
        <TabsContent value="about" className="overflow-y-auto p-4">
          <About me={me} other={other} conversation={conversation} onHidden={onHidden} />
        </TabsContent>
        <TabsContent value="pins" className="overflow-y-auto p-4">
          <Pins messages={messages} me={me} other={other} onJump={onJump} />
        </TabsContent>
        <TabsContent value="files" className="overflow-y-auto p-4">
          <Files messages={messages} me={me} other={other} allowDownload={allowDownload} onJump={onJump} />
        </TabsContent>
        <TabsContent value="calls" className="overflow-y-auto p-4">
          <Calls messages={messages} me={me} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** What links this person to the reader: the subjects they teach them or their child, their class, or their children. */
function useConnection(me: User, other: User, schoolId: ID | null): { label: string; value: string } | null {
  const db = useStore();
  return useMemo(() => {
    const session = db.academicSessions.find((s) => s.schoolId === schoolId && s.status === "active")?.id;
    const classOf = (studentId: ID) => db.classes.find((c) => c.id === db.placements.find((p) => p.studentId === studentId && p.sessionId === session)?.classId)?.name;
    const named = (id: ID) => {
      const s = db.students.find((x) => x.id === id);
      return s ? [`${s.firstName} ${s.lastName}`, classOf(id)].filter(Boolean).join(", ") : "";
    };
    const wards = (userId: ID) => db.guardianLinks.filter((l) => l.guardianUserId === userId && l.schoolId === schoolId).map((l) => l.studentId);
    if (other.roleId === "role_guardian") return { label: "Parent of", value: wards(other.id).map(named).join(" · ") };
    const student = db.students.find((s) => s.userId === other.id && s.schoolId === schoolId);
    if (student) return { label: "Class", value: classOf(student.id) ?? "" };
    const teacher = db.teachers.find((t) => t.userId === other.id && t.schoolId === schoolId);
    if (!teacher) return null;
    const pupils = new Set([...db.students.filter((s) => s.userId === me.id && s.schoolId === schoolId).map((s) => s.id), ...wards(me.id)]);
    const taken = new Set(db.enrollments.filter((e) => pupils.has(e.studentId) && e.sessionId === session).map((e) => `${e.classId}:${e.subjectId}`));
    const courses = db.courses.filter((c) => c.teacherId === teacher.id && c.sessionId === session && (!pupils.size || taken.has(`${c.classId}:${c.subjectId}`)));
    return { label: "Teaches", value: [...new Set(courses.map((c) => [db.subjects.find((s) => s.id === c.subjectId)?.name, db.classes.find((x) => x.id === c.classId)?.name].filter(Boolean).join(", ")))].slice(0, 6).join(" · ") };
  }, [db, me, other, schoolId]);
}

function About({ me, other, conversation, onHidden }: { me: User; other: User; conversation: Conversation; onHidden: () => void }) {
  const now = useNow();
  const backend = useChatBackend();
  const schools = useStore((s) => s.schools);
  const users = useStore((s) => s.users);
  const students = useStore((s) => s.students);
  // The server names the chat's school; the demo has the school's record, and with it the local time.
  const school = backend.workspace ? undefined : schools.find((s) => s.id === (conversation.schoolId ?? other.schoolId));
  const workspace = backend.workspace ? backend.workspace(conversation.schoolId) : school?.name;
  const linked = useConnection(me, other, school?.id ?? null);
  const connection = backend.server ? null : linked;
  const presence = backend.presence(other, now, me.id);
  const contact = backend.showContact(me, other);
  const timezone = school ? countryOf(school).timezone : null;
  const username = backend.username ? backend.username(other) : usernameForUser({ users, students }, other.id, school?.id);
  const hidden = !!conversation.hiddenBy?.includes(me.id);
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => toast.success("Copied"));

  const rows: { label: string; value: React.ReactNode; icon?: typeof Mail; copy?: string }[] = [
    ...(contact && other.email ? [{ label: "Email", value: other.email, icon: Mail, copy: other.email }] : []),
    ...(contact && other.phone ? [{ label: "Phone", value: other.phone, icon: Phone, copy: other.phone }] : []),
    ...(connection?.value ? [connection] : []),
    ...(username ? [{ label: "Username", value: username, copy: username }] : []),
    ...(workspace ? [{ label: "Workspace", value: workspace }] : []),
    ...(other.createdAt ? [{ label: "Joined", value: fmtDate(other.createdAt) }] : []),
    ...(other.lastActive && presence && presence !== "online" ? [{ label: "Last seen", value: `${fmtDay(other.lastActive)}, ${fmtTime(other.lastActive)}` }] : []),
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center text-center">
        <PersonAvatar name={other.name} presence={presence} size="xl" />
        <p className="mt-3 text-lg font-semibold" data-no-translate>
          {other.name}
        </p>
        <p className="text-sm text-muted-foreground">
          <span>{backend.roleName(other)}</span>
          {presence && (
            <>
              {" "}
              · <span>{PRESENCE_LABEL[presence]}</span>
            </>
          )}
        </p>
      </div>
      <dl className="divide-y rounded-xl border">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-3 px-3 py-2.5">
            {r.icon && <r.icon className="size-4 shrink-0 text-muted-foreground" />}
            <div className="min-w-0 flex-1">
              <dt className="text-xs text-muted-foreground">{r.label}</dt>
              <dd className="text-sm break-words">{r.value}</dd>
            </div>
            {r.copy && (
              <Button variant="ghost" size="icon-sm" onClick={() => copy(r.copy!)} aria-label={`Copy ${r.label}`} title="Copy">
                <Copy />
              </Button>
            )}
          </div>
        ))}
        {timezone && (
          <div className="flex items-center gap-3 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <dt className="text-xs text-muted-foreground">Local time</dt>
              <dd className="text-sm">
                <Clock className="mr-1.5 inline size-3.5 text-muted-foreground" />
                {new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: timezone }).format(now).toUpperCase()} <span className="text-muted-foreground" data-no-translate>({timezone})</span>
              </dd>
            </div>
          </div>
        )}
      </dl>
      <div>
        <Button
          variant="outline"
          className="w-full"
          onClick={() => {
            backend.setHidden(conversation.id, me.id, !hidden);
            if (hidden) toast.success("Back on your list");
            else {
              toast.success("Chat hidden", { description: "Find it again under Hidden chats at the bottom of your chat list.", action: { label: "Undo", onClick: () => backend.setHidden(conversation.id, me.id, false) } });
              onHidden();
            }
          }}
        >
          {hidden ? <Eye /> : <EyeOff />} {hidden ? "Show this chat again" : "Hide this chat"}
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">It disappears from your list only. The full history stays. It returns when they message you again, or from Hidden chats at the bottom of your chat list.</p>
      </div>
    </div>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

function Pins({ messages, me, other, onJump }: { messages: Message[]; me: User; other: User; onJump: (id: ID) => void }) {
  const backend = useChatBackend();
  const pins = messages.filter((m) => m.pinnedAt).sort((a, b) => b.pinnedAt!.localeCompare(a.pinnedAt!));
  if (!pins.length) return <Empty>No pinned messages yet. Open a message&apos;s options and choose Pin.</Empty>;
  return (
    <ul className="space-y-2">
      {pins.map((m) => (
        <li key={m.id} className="flex items-start gap-1 rounded-xl border p-1">
          <button type="button" onClick={() => onJump(m.id)} className="min-w-0 flex-1 rounded-lg p-2 text-left hover:bg-muted/60">
            <span className="block text-xs text-muted-foreground">
              <span data-no-translate>{m.senderId === me.id ? me.name : other.name}</span> · {fmtDateTime(m.sentAt)}
            </span>
            <span className="mt-0.5 line-clamp-3 text-sm" data-no-translate>
              {plainText(m.body) || m.attachments?.map((f) => f.name).join(", ")}
            </span>
          </button>
          <Button variant="ghost" size="icon-sm" onClick={() => backend.setPinned(m.id, false)} aria-label="Unpin" title="Unpin">
            <PinOff />
          </Button>
        </li>
      ))}
    </ul>
  );
}

function Files({ messages, me, other, allowDownload, onJump }: { messages: Message[]; me: User; other: User; allowDownload: boolean; onJump: (id: ID) => void }) {
  const [q, setQ] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const from = [...messages].reverse().filter((m) => !onlyMine || m.senderId === me.id);
  const has = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  const shared = from.flatMap((m) => (m.attachments ?? []).map((file) => ({ file, m }))).filter((x) => has(x.file.name));
  const files = shared.filter((x) => !isImage(x.file));
  const images = shared.filter((x) => isImage(x.file));
  const links = from.flatMap((m) => linksIn(m.body).map((l) => ({ ...l, m }))).filter((l) => has(l.text) || has(l.href));
  const by = (m: Message) => `${m.senderId === me.id ? me.name : other.name} · ${fmtDate(m.sentAt)}`;
  return (
    <Tabs defaultValue="files" className="gap-3">
      <TabsList className="h-9! w-full">
        <TabsTrigger value="files">Files</TabsTrigger>
        <TabsTrigger value="images">Images</TabsTrigger>
        <TabsTrigger value="links">Links</TabsTrigger>
      </TabsList>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search file names" aria-label="Search file names" className="pl-8" />
      </div>
      <label className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-sm">
        Only what I shared
        <Switch checked={onlyMine} onCheckedChange={setOnlyMine} />
      </label>
      <TabsContent value="files" className="space-y-2">
        {files.length === 0 && <Empty>No files shared yet.</Empty>}
        {files.map(({ file, m }) => (
          <ChatFile key={file.id} file={file} allowDownload={allowDownload} caption={by(m)} wide />
        ))}
      </TabsContent>
      <TabsContent value="images">
        {images.length === 0 && <Empty>No images shared yet.</Empty>}
        <div className="grid grid-cols-3 gap-2">
          {images.map(({ file }) => (
            <ChatFile key={file.id} file={file} allowDownload={allowDownload} wide />
          ))}
        </div>
      </TabsContent>
      <TabsContent value="links" className="space-y-2">
        {links.length === 0 && <Empty>No links shared yet.</Empty>}
        {links.map((l, i) => (
          <div key={i} className="rounded-xl border p-2.5 text-sm">
            <a href={l.href} target="_blank" rel="noreferrer noopener" className="flex items-center gap-2 text-primary hover:underline">
              <Link2 className="size-4 shrink-0" />
              <span className="truncate" data-no-translate>
                {l.text}
              </span>
            </a>
            <button type="button" onClick={() => onJump(l.m.id)} className="mt-1 text-xs text-muted-foreground hover:underline" data-no-translate>
              {by(l.m)}
            </button>
          </div>
        ))}
      </TabsContent>
    </Tabs>
  );
}

function Calls({ messages, me }: { messages: Message[]; me: User }) {
  const calls = messages.filter((m) => m.call).reverse();
  if (!calls.length) return <Empty>No calls yet.</Empty>;
  return (
    <ul className="divide-y rounded-xl border">
      {calls.map((m) => (
        <li key={m.id} className="px-3 py-2.5">
          <p className="text-sm">{callLabel(m, me.id)}</p>
          <p className="text-xs text-muted-foreground">
            {fmtDateTime(m.sentAt)}
            {m.call!.status === "completed" && ` · ${fmtClock(m.call!.seconds)}`}
          </p>
        </li>
      ))}
    </ul>
  );
}
