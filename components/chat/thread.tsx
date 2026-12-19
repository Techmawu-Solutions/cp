"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Bell, BellOff, CalendarClock, CalendarPlus, Clock, Ellipsis, Eye, EyeOff, Info, Languages, Phone, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { CallDialog } from "@/components/chat/call-dialog";
import { Composer } from "@/components/chat/composer";
import { DetailsPanel, type DetailsTab } from "@/components/chat/details-panel";
import { MeetingCard, MeetingDialog, MeetingHoursDialog, PHASE } from "@/components/chat/meetings";
import { CallCard, MessageRow } from "@/components/chat/message-row";
import { PersonAvatar, PRESENCE_LABEL } from "@/components/chat/person-avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { canStartCall, catchUp, isStaffRole, meetingPhase, plainText, startsGroup } from "@/lib/chat";
import { useChatBackend } from "@/lib/chat-backend";
import { canTranslate, translateText } from "@/lib/chat-translate";
import { sendMessage } from "@/lib/communication";
import { fmtDay, fmtTime } from "@/lib/helpers";
import { useStore } from "@/lib/store";
import type { ChatAttachment, ChatMeeting, Conversation, ID, Message, User } from "@/lib/types";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

const TRANSLATE_TO = [
  { code: "", label: "Original (no translation)" },
  { code: "en", label: "English" },
  { code: "fr", label: "Français" },
  { code: "pt", label: "Português" },
  { code: "es", label: "Español" },
];
/** The server has no meetings yet (5c part 2). */
const NO_MEETINGS: ChatMeeting[] = [];
/** Only the newest messages are translated; older ones stay as written. */
const TRANSLATE_LAST = 60;

/**
 * One conversation, laid out as Katon Chat lays it out: the person and their
 * tools across the top, the messages as rows with day markers, the composer
 * below, and the details panel to the right (a sheet where there is no room).
 */
export function Thread({
  me,
  others,
  conversation,
  messages,
  wide,
  detailsTab,
  onDetailsTab,
  allowDownload,
  older,
  onBack,
  onHidden,
}: {
  me: User;
  others: User[];
  conversation: Conversation;
  messages: Message[];
  /** Room for the details panel beside the messages. */
  wide: boolean;
  detailsTab: DetailsTab | null;
  onDetailsTab: (t: DetailsTab | null) => void;
  allowDownload: boolean;
  /** Reads earlier messages, when there are more than those shown. */
  older?: () => void;
  onBack: () => void;
  onHidden: () => void;
}) {
  const now = useNow();
  const backend = useChatBackend();
  const stored = useStore((s) => s.chatMeetings);
  const meetings = backend.meetings ? stored : NO_MEETINGS;
  const other = others[0]!;
  const presence = backend.presence(other, now, me.id);
  const role = backend.roleName(other);
  const calls = backend.calls && canStartCall(me.roleId);
  const muted = !!conversation.mutedBy?.includes(me.id);
  const hidden = !!conversation.hiddenBy?.includes(me.id);
  const mine = useMemo(() => meetings.filter((m) => m.conversationId === conversation.id), [meetings, conversation.id]);
  const waitingForMe = mine.filter((m) => m.awaitingId === me.id && meetingPhase(m, now) === "waiting").length;

  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [highlight, setHighlight] = useState<ID | null>(null);
  const [call, setCall] = useState<{ meeting?: ChatMeeting } | null>(null);
  const [planning, setPlanning] = useState<{ meeting?: ChatMeeting } | null>(null);
  const [hoursOpen, setHoursOpen] = useState(false);
  const [meetingsOpen, setMeetingsOpen] = useState(false);
  const [summary, setSummary] = useState(false);
  const [lang, setLang] = useState("");
  const [translated, setTranslated] = useState<Record<ID, string>>({});
  const scroller = useRef<HTMLDivElement>(null);

  const unread = messages.some((m) => !m.readBy.includes(me.id));
  useEffect(() => {
    if (unread) backend.markRead(conversation.id, me.id);
  }, [unread, conversation.id, me.id, backend]);

  // New messages scroll into view; jumping back up to an older one, or reading earlier ones, doesn't.
  const newest = messages[messages.length - 1]?.id;
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [newest]);

  // Translates the newest messages into the chosen language, on the device.
  useEffect(() => {
    if (!lang) return;
    let stop = false;
    const todo = messages.slice(-TRANSLATE_LAST).filter((m) => m.body.trim());
    void (async () => {
      for (const m of todo) {
        try {
          const t = await translateText(m.body, lang);
          if (stop) return;
          if (t) setTranslated((now) => ({ ...now, [m.id]: t }));
        } catch {
          if (stop) return;
          toast.error("These messages couldn't be translated on this device.");
          setLang("");
          return;
        }
      }
    })();
    return () => {
      stop = true;
    };
  }, [lang, messages]);

  const chooseLanguage = (code: string) => {
    setTranslated({});
    if (code && !canTranslate()) {
      toast.info("This browser can't translate messages on the device. In Katon Chat, Katon AI translates them on every device.");
      return setLang("");
    }
    setLang(code);
  };

  const jump = (id: ID) => {
    if (!wide) onDetailsTab(null);
    setSummary(false);
    requestAnimationFrame(() => document.getElementById(`m-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
    setHighlight(id);
    setTimeout(() => setHighlight((h) => (h === id ? null : h)), 2000);
  };

  const nameOf = (id: ID) => (id === me.id ? "You" : (backend.person(id)?.name ?? "Unknown"));
  // A meeting can be posted more than once (each new time); only the newest post shows the card.
  const latestPost = new Map(messages.filter((m) => m.meetingId).map((m) => [m.meetingId!, m.id]));
  const firstPost = new Map([...messages].reverse().filter((m) => m.meetingId).map((m) => [m.meetingId!, m.id]));
  const disabled = other.status === "disabled" ? "This account is no longer active, so it can't receive messages." : undefined;

  const send = (body: string, files: ChatAttachment[]) => {
    const sent = backend.send(conversation.id, me.id, body, files, replyTo?.id);
    setReplyTo(null);
    return sent;
  };

  const details = detailsTab && <DetailsPanel me={me} other={other} conversation={conversation} messages={messages} tab={detailsTab} onTab={onDetailsTab} allowDownload={allowDownload} onClose={() => onDetailsTab(null)} onJump={jump} onHidden={onHidden} />;
  const toggleDetails = () => onDetailsTab(detailsTab ? null : "about");
  const sortedMeetings = [...mine].sort((a, b) => {
    const live = (m: ChatMeeting) => ["waiting", "upcoming", "now"].includes(meetingPhase(m, now));
    return live(a) === live(b) ? (live(a) ? a.startsAt.localeCompare(b.startsAt) : b.startsAt.localeCompare(a.startsAt)) : live(a) ? -1 : 1;
  });

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <div className="@container flex min-w-0 flex-1 flex-col">
        {/* Who this is, and what can be done with them */}
        <div className="flex h-16 shrink-0 items-center gap-1.5 border-b px-2 sm:gap-2 sm:px-3">
          <Button variant="ghost" size="icon" className="shrink-0 md:hidden" onClick={onBack} aria-label="Back to chats">
            <ArrowLeft />
          </Button>
          <button type="button" onClick={() => onDetailsTab("about")} className="flex min-w-0 items-center gap-3 rounded-lg p-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <PersonAvatar name={other.name} presence={others.length === 1 ? presence : undefined} />
            <span className="min-w-0">
              <span className="block truncate font-semibold" data-no-translate>
                {others.map((o) => o.name).join(", ")}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {presence && PRESENCE_LABEL[presence]}
                {role && (presence ? ` · ${role}` : role)}
              </span>
            </span>
          </button>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {calls && (
              <Button variant="outline" size="sm" className="hidden border-emerald-600/50 text-emerald-700 hover:text-emerald-700 @md:inline-flex dark:text-emerald-400" onClick={() => setCall({})} disabled={!!disabled} title={`Call ${other.name}`}>
                <Phone /> <span className="hidden @2xl:inline">Audio</span>
              </Button>
            )}
            {backend.meetings && (
            <Popover open={meetingsOpen} onOpenChange={setMeetingsOpen}>
              <PopoverTrigger render={<Button variant="outline" size="sm" className="relative" title="Meetings" aria-label={waitingForMe ? `Meetings (${waitingForMe} waiting for your answer)` : "Meetings"} />}>
                <CalendarClock /> <span className="hidden @2xl:inline">Meetings</span>
                {waitingForMe > 0 && <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-amber-500 ring-2 ring-background" />}
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 max-w-[calc(100vw-1rem)] gap-0 p-0">
                <p className="border-b px-3 py-2.5 font-medium">Meetings</p>
                <div className="max-h-72 overflow-y-auto">
                  {sortedMeetings.length === 0 && <p className="p-5 text-center text-sm text-muted-foreground">No meetings yet.</p>}
                  {sortedMeetings.map((m) => {
                    const phase = meetingPhase(m, now);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        className="block w-full border-b px-3 py-2.5 text-left last:border-0 hover:bg-muted/60"
                        onClick={() => {
                          setMeetingsOpen(false);
                          const post = latestPost.get(m.id);
                          if (post) jump(post);
                        }}
                      >
                        <span className="block truncate text-sm font-medium" data-no-translate>
                          {m.title}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {fmtDay(m.startsAt)}, {fmtTime(m.startsAt)} · {m.minutes} min
                        </span>
                        <span className={cn("mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium", PHASE[phase].tone)}>{phase === "waiting" && m.awaitingId === me.id ? "Waiting for your answer" : PHASE[phase].label}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="grid gap-1 border-t p-2">
                  <Button
                    disabled={!!disabled}
                    onClick={() => {
                      setMeetingsOpen(false);
                      setPlanning({});
                    }}
                  >
                    <CalendarPlus /> Schedule a meeting
                  </Button>
                  {isStaffRole(me.roleId) && conversation.schoolId && (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setMeetingsOpen(false);
                        setHoursOpen(true);
                      }}
                    >
                      <Clock /> My meeting hours
                    </Button>
                  )}
                </div>
              </PopoverContent>
            </Popover>
            )}
            <Button variant={summary ? "secondary" : "ghost"} size="sm" className="hidden @md:inline-flex" onClick={() => setSummary(!summary)} aria-pressed={summary} title="Katon AI · Catch me up">
              <Sparkles className="text-primary" /> <span className="hidden @3xl:inline">Catch me up</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant={lang ? "secondary" : "ghost"} size="sm" className="hidden @md:inline-flex" title="Translate messages" aria-label="Translate messages" />}>
                <Languages /> <span className="hidden @5xl:inline">{TRANSLATE_TO.find((l) => l.code === lang)!.label}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel>Show messages in</DropdownMenuLabel>
                <LanguageChoices value={lang} onChange={chooseLanguage} />
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="ghost" size="icon-sm" className="hidden @md:inline-flex" onClick={() => backend.setMuted(conversation.id, me.id, !muted)} aria-pressed={muted} aria-label={muted ? "Unmute this chat" : "Mute this chat"} title={muted ? "Unmute this chat" : "Mute this chat"}>
              {muted ? <BellOff /> : <Bell />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="@md:hidden" aria-label="More" title="More" />}>
                <Ellipsis />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {calls && (
                  <DropdownMenuItem disabled={!!disabled} onClick={() => setCall({})}>
                    <Phone className="text-emerald-600" /> Audio call
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => setSummary(!summary)}>
                  <Sparkles className="text-primary" /> Katon AI · Catch me up
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <Languages /> Translate
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-56">
                    <LanguageChoices value={lang} onChange={chooseLanguage} />
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => backend.setMuted(conversation.id, me.id, !muted)}>
                  {muted ? <Bell /> : <BellOff />} {muted ? "Unmute this chat" : "Mute this chat"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant={detailsTab ? "secondary" : "ghost"} size="icon-sm" onClick={toggleDetails} aria-pressed={!!detailsTab} aria-label="Details" title="Details">
              <Info />
            </Button>
          </div>
        </div>
        {hidden && (
          <div className="flex shrink-0 items-center gap-3 border-b bg-muted/50 px-4 py-2 text-sm">
            <EyeOff className="size-4 shrink-0 text-muted-foreground" />
            <span className="flex-1 text-muted-foreground">You hid this chat, so it isn&apos;t in your chat list.</span>
            <Button variant="outline" size="sm" onClick={() => (backend.setHidden(conversation.id, me.id, false), toast.success("Back on your list"))}>
              <Eye /> Show in my list
            </Button>
          </div>
        )}

        {/* The conversation */}
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-2 py-3 sm:px-4">
          {summary && <CatchUpCard messages={messages} me={me} other={other} meetingsWaiting={waitingForMe} onJump={jump} onClose={() => setSummary(false)} />}
          {older && (
            <div className="flex justify-center pb-2">
              <Button variant="ghost" size="sm" onClick={older}>
                Show earlier messages
              </Button>
            </div>
          )}
          {messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
              <PersonAvatar name={other.name} presence={presence} size="xl" />
              <p className="mt-2 font-semibold" data-no-translate>
                {other.name}
              </p>
              <p className="max-w-xs text-sm text-muted-foreground">{backend.meetings ? "This is the start of your conversation. Say hello, or schedule a meeting." : "This is the start of your conversation. Say hello."}</p>
            </div>
          )}
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const newDay = !prev || new Date(prev.sentAt).toDateString() !== new Date(m.sentAt).toDateString();
            const sender = backend.person(m.senderId);
            return (
              <Fragment key={m.id}>
                {newDay && <DayMarker iso={m.sentAt} />}
                {m.call ? (
                  <div id={`m-${m.id}`} className={cn("flex rounded-lg px-1 py-1.5 transition-colors", m.senderId === me.id ? "justify-end" : "justify-start pl-11", highlight === m.id && "bg-accent")}>
                    <CallCard message={m} meId={me.id} onCall={calls && !disabled ? () => setCall({}) : undefined} onDetails={backend.calls ? () => onDetailsTab("calls") : undefined} />
                  </div>
                ) : m.meetingId ? (
                  <MeetingPost
                    message={m}
                    sender={sender}
                    first={firstPost.get(m.meetingId) === m.id}
                    latest={latestPost.get(m.meetingId) === m.id}
                    meeting={mine.find((x) => x.id === m.meetingId)}
                    me={me}
                    other={other}
                    highlighted={highlight === m.id}
                    onSeeLatest={() => jump(latestPost.get(m.meetingId!)!)}
                    onJoin={(meeting) => setCall({ meeting })}
                    onMove={(meeting) => setPlanning({ meeting })}
                  />
                ) : (
                  <MessageRow
                    message={m}
                    sender={sender}
                    meId={me.id}
                    heading={newDay || startsGroup(prev, m)}
                    showName={others.length > 1}
                    repliedTo={m.replyToId ? messages.find((x) => x.id === m.replyToId) : undefined}
                    repliedName={m.replyToId ? nameOf(messages.find((x) => x.id === m.replyToId)?.senderId ?? "") : undefined}
                    translated={lang ? translated[m.id] : undefined}
                    allowDownload={allowDownload}
                    highlighted={highlight === m.id}
                    onReply={() => setReplyTo(m)}
                    onJump={jump}
                  />
                )}
              </Fragment>
            );
          })}
        </div>

        <Composer key={conversation.id} conversationId={conversation.id} disabled={disabled} replyTo={replyTo ?? undefined} replyToName={replyTo ? nameOf(replyTo.senderId) : undefined} onCancelReply={() => setReplyTo(null)} onSend={send} onMeeting={backend.meetings ? () => setPlanning({}) : undefined} />
      </div>

      {wide ? (
        detailsTab && <aside className="w-80 shrink-0 border-l">{details}</aside>
      ) : (
        <Sheet open={!!detailsTab} onOpenChange={(o) => !o && onDetailsTab(null)}>
          <SheetContent side="right" showCloseButton={false} className="w-full gap-0 p-0 sm:max-w-sm">
            <SheetTitle className="sr-only">Details</SheetTitle>
            {details}
          </SheetContent>
        </Sheet>
      )}

      {call && (
        <CallDialog
          name={other.name}
          presence={presence ?? "offline"}
          meeting={call.meeting?.title}
          onEnd={(result) => {
            setCall(null);
            sendMessage(conversation.id, me.id, "", { call: result });
          }}
        />
      )}
      {planning && <MeetingDialog conversationId={conversation.id} schoolId={conversation.schoolId} me={me} other={other} meeting={planning.meeting} onClose={() => setPlanning(null)} />}
      {hoursOpen && conversation.schoolId && <MeetingHoursDialog me={me} schoolId={conversation.schoolId} onClose={() => setHoursOpen(false)} />}
    </div>
  );
}

function LanguageChoices({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  return (
    <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(String(v))}>
      {TRANSLATE_TO.map((l) => (
        <DropdownMenuRadioItem key={l.code || "original"} value={l.code}>
          {l.code ? <span data-no-translate>{l.label}</span> : l.label}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}

/** The day between messages, as a pill across the conversation. */
function DayMarker({ iso }: { iso: string }) {
  const d = new Date(iso);
  const label = fmtDay(iso);
  return (
    <div className="my-3 flex items-center gap-3" role="separator">
      <span className="h-px flex-1 bg-border" />
      <span className="rounded-full border bg-background px-3 py-0.5 text-xs font-medium text-muted-foreground">{["Today", "Yesterday", "Tomorrow"].includes(label) ? label : d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

/** A meeting posted in the conversation. Earlier posts of the same meeting point to the newest. */
function MeetingPost({
  message,
  sender,
  first,
  latest,
  meeting,
  me,
  other,
  highlighted,
  onSeeLatest,
  onJoin,
  onMove,
}: {
  message: Message;
  sender: User | undefined;
  first: boolean;
  latest: boolean;
  meeting: ChatMeeting | undefined;
  me: User;
  other: User;
  highlighted: boolean;
  onSeeLatest: () => void;
  onJoin: (m: ChatMeeting) => void;
  onMove: (m: ChatMeeting) => void;
}) {
  const name = sender?.name ?? "Unknown";
  const mine = message.senderId === me.id;
  return (
    <div id={`m-${message.id}`} className={cn("flex gap-2 rounded-lg px-1 pt-2 pb-1 transition-colors", mine ? "flex-row-reverse" : "flex-row", highlighted && "bg-accent")}>
      {!mine && <PersonAvatar name={name} size="sm" />}
      <div className={cn("flex max-w-[85%] min-w-0 flex-col gap-1.5 sm:max-w-[75%]", mine ? "items-end" : "items-start")}>
        <p className="text-xs text-muted-foreground">
          {mine ? "You" : <span data-no-translate>{name}</span>} · {first ? "Asked to meet" : "Suggested another time"} · {fmtTime(message.sentAt)}
        </p>
        {!meeting ? (
          <p className="text-xs text-muted-foreground">This meeting is no longer available.</p>
        ) : latest ? (
          <MeetingCard meeting={meeting} me={me} other={other} onJoin={() => onJoin(meeting)} onMove={() => onMove(meeting)} />
        ) : (
          <button type="button" onClick={onSeeLatest} className="text-xs text-primary hover:underline">
            See the latest time
          </button>
        )}
      </div>
    </div>
  );
}

/** Katon AI's "Catch me up": what came in since the reader last wrote. */
function CatchUpCard({ messages, me, other, meetingsWaiting, onJump, onClose }: { messages: Message[]; me: User; other: User; meetingsWaiting: number; onJump: (id: ID) => void; onClose: () => void }) {
  const s = catchUp(messages, me.id);
  return (
    <div className="sticky top-0 z-10 mx-auto mb-3 max-w-xl rounded-2xl border bg-card p-4 text-sm shadow-sm">
      <div className="flex items-center gap-2">
        <Sparkles className="size-4 text-primary" />
        <p className="font-semibold">Katon AI · Catch me up</p>
        <Button variant="ghost" size="icon-xs" className="ml-auto" onClick={onClose} aria-label="Close">
          <X />
        </Button>
      </div>
      <div className="mt-2 space-y-2.5">
        {messages.length === 0 ? (
          <p className="text-muted-foreground">Nothing to catch up on yet.</p>
        ) : (
          <p>
            <span className="text-muted-foreground">New since you last wrote: </span>
            <span className="font-semibold">{s.count}</span>
            {s.count === 0 && <span className="text-muted-foreground"> · These are the latest messages.</span>}
          </p>
        )}
        {meetingsWaiting > 0 && (
          <p>
            <span className="text-muted-foreground">Meetings waiting for your answer: </span>
            <span className="font-semibold">{meetingsWaiting}</span>
          </p>
        )}
        {s.questions.length > 0 && (
          <div>
            <p className="font-medium">
              Questions from <span data-no-translate>{other.name}</span>
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
              {s.questions.slice(0, 5).map((m) => (
                <SummaryLine key={m.id} m={m} onJump={onJump} />
              ))}
            </ul>
          </div>
        )}
        {s.dates.length > 0 && (
          <div>
            <p className="font-medium">Dates and deadlines</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
              {s.dates.slice(0, 5).map((m) => (
                <SummaryLine key={m.id} m={m} onJump={onJump} />
              ))}
            </ul>
          </div>
        )}
        {s.files > 0 && (
          <p>
            <span className="text-muted-foreground">Files shared: </span>
            <span className="font-semibold">{s.files}</span>
          </p>
        )}
        {s.last && (
          <div>
            <p className="font-medium">Latest</p>
            <ul className="mt-1 list-disc pl-5 text-muted-foreground">
              <SummaryLine m={s.last} onJump={onJump} />
            </ul>
          </div>
        )}
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">Prototype: a simple summary made on this device. Katon AI writes it in Katon Chat.</p>
    </div>
  );
}

function SummaryLine({ m, onJump }: { m: Message; onJump: (id: ID) => void }) {
  return (
    <li>
      <button type="button" onClick={() => onJump(m.id)} className="line-clamp-2 text-left hover:underline" data-no-translate>
        {plainText(m.body)}
      </button>
    </li>
  );
}
