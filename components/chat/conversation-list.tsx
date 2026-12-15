"use client";

import { useState } from "react";
import { format, isThisWeek, isToday } from "date-fns";
import { BellOff, Eye, EyeOff, ListFilter, MessageSquarePlus, Search } from "lucide-react";
import { toast } from "sonner";
import { setConversationHidden } from "@/lib/communication";
import { PersonAvatar } from "@/components/chat/person-avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { presenceOf, previewOf } from "@/lib/chat";
import type { useMyConversations } from "@/lib/communication";
import type { ID } from "@/lib/types";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

export type ListFilter = "all" | "unread" | "muted" | "hidden";
type Convo = ReturnType<typeof useMyConversations>[number];

const FILTERS: { value: ListFilter; label: string; empty: string }[] = [
  { value: "all", label: "All chats", empty: "No conversations yet." },
  { value: "unread", label: "Unread", empty: "Nothing unread." },
  { value: "muted", label: "Muted", empty: "No muted chats." },
  { value: "hidden", label: "Hidden", empty: "No hidden chats." },
];

/** Today's messages show their time, this week's their day, older ones their date. */
const when = (iso: string) => {
  const d = new Date(iso);
  return isToday(d) ? format(d, "h:mm a") : isThisWeek(d) ? format(d, "EEE") : format(d, "d MMM");
};

export const isMuted = (c: Convo, meId: ID) => !!c.conversation.mutedBy?.includes(meId);
export const isHidden = (c: Convo, meId: ID) => !!c.conversation.hiddenBy?.includes(meId);

/** The left column: the person's chats, newest first, with search and the Katon Chat filters. */
export function ConversationList({ convos, meId, activeId, onOpen, onNew }: { convos: Convo[]; meId: ID; activeId: ID | null; onOpen: (id: ID) => void; onNew: () => void }) {
  const now = useNow();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ListFilter>("all");
  const q = query.trim().toLowerCase();
  const shown = convos.filter((c) => {
    // A hidden chat stays reachable from a link or a notification while it is open.
    const hidden = isHidden(c, meId) && c.conversation.id !== activeId;
    if (filter === "hidden" ? !isHidden(c, meId) : hidden) return false;
    if (filter === "unread" && !c.unread) return false;
    if (filter === "muted" && !isMuted(c, meId)) return false;
    return !q || c.others.some((o) => o.name.toLowerCase().includes(q)) || !!c.conversation.subject?.toLowerCase().includes(q);
  });
  const current = FILTERS.find((f) => f.value === filter)!;
  const hiddenCount = convos.filter((c) => isHidden(c, meId)).length;

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 border-b p-3">
        <div className="px-1">
          <h1 className="text-lg font-semibold">Messages</h1>
          <p className="text-xs text-muted-foreground">Powered by Katon Chat</p>
        </div>
        <Button className="w-full" onClick={onNew}>
          <MessageSquarePlus /> New message
        </Button>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search chats" aria-label="Search chats" className="pl-8" />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant={filter === "all" ? "outline" : "secondary"} size="icon" aria-label={`Filter: ${current.label}`} title="Filter" />}>
              <ListFilter />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuLabel>Show</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={filter} onValueChange={(v) => setFilter(v as ListFilter)}>
                {FILTERS.map((f) => (
                  <DropdownMenuRadioItem key={f.value} value={f.value}>
                    {f.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {filter !== "all" && (
          <p className="flex items-center justify-between px-1 text-xs text-muted-foreground">
            <span>{current.label}</span>
            <button type="button" className="text-primary hover:underline" onClick={() => setFilter("all")}>
              Show all
            </button>
          </p>
        )}
      </div>
      <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {shown.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">{q ? "No chats match your search." : current.empty}</p>}
        {shown.map((c) => {
          const { conversation, others, last, unread } = c;
          const muted = isMuted(c, meId);
          const preview = previewOf(last, meId);
          const one = others.length === 1 ? others[0] : undefined;
          const hidden = isHidden(c, meId);
          return (
            <div key={conversation.id} className={cn("flex items-center rounded-lg hover:bg-muted/60", conversation.id === activeId && "bg-accent hover:bg-accent")}>
            <button
              type="button"
              onClick={() => onOpen(conversation.id)}
              aria-current={conversation.id === activeId ? "true" : undefined}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2.5 py-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <PersonAvatar name={others.map((o) => o.name).join(", ") || "?"} presence={one ? presenceOf(one, now, meId) : undefined} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className={cn("truncate text-sm", unread > 0 && !muted ? "font-semibold" : "font-medium")} data-no-translate>
                    {others.map((o) => o.name).join(", ") || "Only you"}
                  </span>
                  {muted && <BellOff className="size-3 shrink-0 self-center text-muted-foreground" aria-label="Muted" />}
                  {last && <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{when(last.sentAt)}</span>}
                </span>
                {conversation.subject && (
                  <span className="block truncate text-xs font-medium text-muted-foreground" data-no-translate>
                    {conversation.subject}
                  </span>
                )}
                <span className="flex items-center gap-2">
                  <span className="line-clamp-1 flex-1 text-xs text-muted-foreground">
                    {last?.senderId === meId && !last.call && "You: "}
                    {preview.own ? <span data-no-translate>{preview.text}</span> : preview.text}
                  </span>
                  {unread > 0 && <span className={cn("rounded-full px-1.5 text-[10px] leading-4 font-semibold", muted ? "bg-muted-foreground/25 text-foreground" : "bg-primary text-primary-foreground")}>{unread}</span>}
                </span>
              </span>
            </button>
            {hidden && (
              <Button variant="ghost" size="sm" className="mr-1.5 shrink-0" onClick={() => (setConversationHidden(conversation.id, meId, false), toast.success("Back on your list"))} aria-label={`Show the chat with ${others.map((o) => o.name).join(", ") || "yourself"} in your list again`} title="Show in my list again">
                <Eye /> Show
              </Button>
            )}
            </div>
          );
        })}
      </div>
      {/* Hidden chats are one tap away, so a hidden chat is never lost. */}
      {filter !== "hidden" && hiddenCount > 0 && (
        <button type="button" onClick={() => setFilter("hidden")} className="flex w-full shrink-0 items-center justify-center gap-1.5 border-t px-3 py-2.5 text-xs text-muted-foreground hover:bg-muted/60 hover:text-foreground">
          <EyeOff className="size-3.5" /> {`Hidden chats (${hiddenCount})`}
        </button>
      )}
    </div>
  );
}
