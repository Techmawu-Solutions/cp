"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MessagesSquare } from "lucide-react";
import { PageLoading } from "@/components/api/load-state";
import { ConversationList } from "@/components/chat/conversation-list";
import type { DetailsTab } from "@/components/chat/details-panel";
import { PersonAvatar } from "@/components/chat/person-avatar";
import { Thread } from "@/components/chat/thread";
import { InlineUsername } from "@/components/common/student-name";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ChatBackendProvider, useChatBackend } from "@/lib/chat-backend";
import { useCurrentUser, useTenant } from "@/lib/session";
import { useChats } from "@/lib/sources/chat";
import type { User } from "@/lib/types";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

/** Below this width the details panel opens as a sheet over the conversation. */
const WIDE = 1000;

export default function MessagesPage() {
  return (
    <Suspense>
      <Messages />
    </Suspense>
  );
}

const PICKER_HINT: Record<string, string> = {
  student: "You can message the teachers of your subjects.",
  parent: "You can message your children's teachers and the school's administrators.",
  teacher: "Your students, their parents and the staff of your school.",
};

function Messages() {
  const me = useCurrentUser();
  const params = useSearchParams();
  const router = useRouter();
  const { schoolId: workspaceId, school } = useTenant();
  const activeId = params.get("c");
  const [composeOpen, setComposeOpen] = useState(params.get("new") === "1");
  const [search, setSearch] = useState("");
  const chats = useChats(me, workspaceId, activeId, composeOpen ? search : null);
  const convos = chats.convos;
  const [detailsTab, setDetailsTab] = useState<DetailsTab | null>(null);
  const [wide, setWide] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const active = convos.find((c) => c.conversation.id === activeId);
  // On the server the card appears once the chats are read.
  const loading = chats.state.pending || !!chats.state.error;

  useEffect(() => {
    const el = card.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWide((e?.contentRect.width ?? 0) >= WIDE));
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading]);

  if (!me) return null;
  if (loading) return <PageLoading state={chats.state} />;
  // Students see files as the school's download rules allow; everyone else can download what was shared with them.
  const allowDownload = me.portal !== "student" || school?.contentProtection?.documentDownloads !== false;
  const open = (id: string) => router.replace(`/messages?c=${id}`);

  return (
    <ChatBackendProvider value={chats.backend}>
      {/* On phones the chat fills the screen under the top bar, edge to edge, as in WhatsApp. */}
      <Card ref={card} className="h-[calc(100dvh-6.5rem)] min-h-[480px] flex-row gap-0 overflow-hidden p-0 max-sm:-mx-4 max-sm:-my-6 max-sm:h-[calc(100dvh-3.5rem)] max-sm:min-h-0 max-sm:rounded-none max-sm:ring-0">
        <div className={cn("w-full border-r md:w-80 md:shrink-0", active ? "hidden md:block" : "block")}>
          <ConversationList convos={convos} meId={me.user.id} activeId={activeId} onOpen={open} onNew={() => setComposeOpen(true)} />
        </div>
        {active && active.others.length > 0 ? (
          <Thread
            key={active.conversation.id}
            me={chats.self ?? me.user}
            others={active.others}
            conversation={active.conversation}
            messages={chats.messages}
            meetings={chats.meetings}
            older={chats.older}
            wide={wide}
            detailsTab={detailsTab}
            onDetailsTab={setDetailsTab}
            allowDownload={allowDownload}
            onBack={() => router.replace("/messages")}
            onHidden={() => {
              setDetailsTab(null);
              router.replace("/messages");
            }}
          />
        ) : (
          <div className="hidden flex-1 flex-col items-center justify-center gap-3 p-6 text-center md:flex">
            <span className="flex size-14 items-center justify-center rounded-full bg-primary/12 text-primary">
              <MessagesSquare className="size-7" />
            </span>
            <p className="font-semibold">Pick a chat</p>
            <p className="max-w-xs text-sm text-muted-foreground">{chats.backend.meetings ? "Choose a conversation on the left, or start a new message. You can schedule a meeting from any chat." : "Choose a conversation on the left, or start a new message."}</p>
          </div>
        )}
      </Card>

      <Dialog open={composeOpen} onOpenChange={setComposeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New message</DialogTitle>
            <DialogDescription>{PICKER_HINT[me.portal] ?? "Staff and parents at your school."}</DialogDescription>
          </DialogHeader>
          <ContactPicker
            contacts={chats.contacts}
            meId={me.user.id}
            roleLabel={chats.roleName}
            q={search}
            onSearch={setSearch}
            onPick={async (u) => {
              const id = await chats.open(u);
              if (!id) return;
              setComposeOpen(false);
              open(id);
            }}
          />
        </DialogContent>
      </Dialog>
    </ChatBackendProvider>
  );
}

function ContactPicker({ contacts, meId, roleLabel, q, onSearch, onPick }: { contacts: User[]; meId: string; roleLabel: (u: User) => string; q: string; onSearch: (q: string) => void; onPick: (u: User) => void }) {
  const now = useNow();
  const backend = useChatBackend();
  // The server searches for the reader; the demo has everyone in the browser.
  const shown = (backend.server ? contacts : contacts.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()))).slice(0, 50);
  return (
    <div className="space-y-2">
      <Input autoFocus value={q} onChange={(e) => onSearch(e.target.value)} placeholder="Search people" aria-label="Search people" />
      <div className="max-h-72 overflow-y-auto rounded-lg border">
        {shown.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">{contacts.length || q.trim() ? "No one found." : "There is no one you can message yet."}</p>}
        {shown.map((c) => (
          <button key={c.id} type="button" onClick={() => onPick(c)} className="flex w-full items-center gap-3 border-b px-3 py-2 text-left last:border-0 hover:bg-muted/60">
            <PersonAvatar name={c.name} presence={backend.presence(c, now, meId)} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">
                <span data-no-translate>{c.name}</span>
                {backend.username ? backend.username(c) && <span className="tabular-nums text-[11px] text-muted-foreground"> · {backend.username(c)}</span> : <InlineUsername userId={c.id} />}
              </span>
              <span className="block truncate text-xs text-muted-foreground">{roleLabel(c)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
