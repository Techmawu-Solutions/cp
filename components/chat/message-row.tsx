"use client";

import { CheckCheck, Copy, Ellipsis, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Pin, PinOff, Reply } from "lucide-react";
import { toast } from "sonner";
import { ChatFile } from "@/components/chat/chat-files";
import { ChatText } from "@/components/chat/chat-text";
import { PersonAvatar } from "@/components/chat/person-avatar";
import { InlineUsername } from "@/components/common/student-name";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { reactToMessage, setMessagePinned } from "@/lib/communication";
import { callLabel, plainText } from "@/lib/chat";
import { fmtClock, fmtTime } from "@/lib/helpers";
import type { Message, User } from "@/lib/types";
import { cn } from "@/lib/utils";

const QUICK = ["👍", "❤️", "😂", "👏", "🙏", "✅"];

export { callLabel };

/** A call in the conversation, with a button to ring back where this person may call. */
export function CallCard({ message, meId, onCall, onDetails }: { message: Message; meId: string; onCall?: () => void; onDetails?: () => void }) {
  const missed = message.call?.status === "missed";
  const Icon = missed ? PhoneMissed : message.senderId === meId ? PhoneOutgoing : PhoneIncoming;
  return (
    <div className="flex w-full max-w-md items-center gap-3 rounded-2xl border bg-card px-3 py-2.5">
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", missed ? "bg-red-500/12 text-red-600 dark:text-red-400" : "bg-primary/12 text-primary")}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm">{callLabel(message, meId)}</p>
        <p className="text-xs text-muted-foreground">
          {fmtTime(message.sentAt)}
          {!missed && ` · ${fmtClock(message.call!.seconds)}`}
        </p>
      </div>
      {onDetails && (
        <Button variant="ghost" size="sm" onClick={onDetails}>
          Details
        </Button>
      )}
      {onCall && (
        <Button variant="outline" size="icon" className="rounded-full border-emerald-600/50 text-emerald-700 hover:text-emerald-700 dark:text-emerald-400" onClick={onCall} aria-label="Call again" title="Call again">
          <Phone />
        </Button>
      )}
    </div>
  );
}

/** One message, laid out as a row: the sender's picture, name and time, then what they wrote. */
export function MessageRow({
  message,
  sender,
  meId,
  heading,
  repliedTo,
  repliedName,
  translated,
  allowDownload,
  highlighted,
  onReply,
  onJump,
}: {
  message: Message;
  sender: User | undefined;
  meId: string;
  /** First of a run by the same person. */
  heading: boolean;
  repliedTo?: Message;
  repliedName?: string;
  translated?: string;
  allowDownload: boolean;
  highlighted: boolean;
  onReply: () => void;
  onJump: (messageId: string) => void;
}) {
  const mine = message.senderId === meId;
  const read = message.readBy.some((x) => x !== message.senderId);
  const name = sender?.name ?? "Unknown";
  const emoji = [...new Set(message.reactions?.map((r) => r.emoji))];
  return (
    <div id={`m-${message.id}`} className={cn("group relative flex gap-3 rounded-lg px-2 transition-colors hover:bg-muted/50", heading ? "pt-2 pb-1" : "py-0.5", highlighted && "bg-accent")}>
      <div className="w-9 shrink-0">{heading && <PersonAvatar name={name} />}</div>
      <div className="min-w-0 flex-1 pr-8">
        {heading && (
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm leading-tight">
            <span className="font-semibold" data-no-translate>
              {name}
            </span>
            <InlineUsername userId={message.senderId} />
            <span className="text-xs text-muted-foreground">{fmtTime(message.sentAt)}</span>
            {mine && <Ticks read={read} />}
          </p>
        )}
        <div className="mt-0.5 space-y-1.5">
          {repliedTo && (
            <button type="button" onClick={() => onJump(repliedTo.id)} className="flex max-w-full items-center gap-1.5 rounded-md border-l-2 border-primary/60 bg-muted/60 px-2 py-1 text-left text-xs text-muted-foreground hover:bg-muted">
              <Reply className="size-3 shrink-0" />
              <span className="truncate">
                <span className="font-medium">{repliedName}</span> <span data-no-translate>{plainText(repliedTo.body) || repliedTo.attachments?.[0]?.name}</span>
              </span>
            </button>
          )}
          {message.body && <ChatText body={translated ?? message.body} />}
          {translated && <p className="text-[11px] text-muted-foreground">Translated</p>}
          {!!message.attachments?.length && (
            <div className="flex flex-wrap gap-2">
              {message.attachments.map((f) => (
                <ChatFile key={f.id} file={f} allowDownload={allowDownload} />
              ))}
            </div>
          )}
          {(emoji.length > 0 || message.pinnedAt) && (
            <div className="flex flex-wrap items-center gap-1">
              {emoji.map((x) => {
                const by = message.reactions!.filter((r) => r.emoji === x);
                const own = by.some((r) => r.userId === meId);
                return (
                  <button key={x} type="button" onClick={() => reactToMessage(message, meId, x)} aria-pressed={own} className={cn("rounded-full border px-1.5 py-0.5 text-xs", own ? "border-primary/50 bg-primary/10" : "bg-muted/50 hover:bg-muted")}>
                    {x} {by.length}
                  </button>
                );
              })}
              {message.pinnedAt && (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Pin className="size-3" /> Pinned
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      {!heading && mine && (
        <span className="absolute right-2 bottom-1 group-hover:hidden">
          <Ticks read={read} />
        </span>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon-xs" className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 pointer-coarse:opacity-70" aria-label="Message options" title="Message options" />}>
          <Ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <div className="flex items-center justify-between px-1 py-1">
            {QUICK.map((x) => (
              <DropdownMenuItem key={x} className="justify-center px-1.5 text-base" onClick={() => reactToMessage(message, meId, x)} aria-label={`React with ${x}`}>
                {x}
              </DropdownMenuItem>
            ))}
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onReply}>
            <Reply /> Reply
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setMessagePinned(message.id, !message.pinnedAt)}>
            {message.pinnedAt ? <PinOff /> : <Pin />} {message.pinnedAt ? "Unpin" : "Pin"}
          </DropdownMenuItem>
          {message.body && (
            <DropdownMenuItem onClick={() => void navigator.clipboard.writeText(message.body).then(() => toast.success("Copied"))}>
              <Copy /> Copy text
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function Ticks({ read }: { read: boolean }) {
  return (
    <span title={read ? "Read" : "Sent"}>
      <CheckCheck className={cn("size-3.5", read ? "text-sky-500" : "text-muted-foreground/60")} aria-label={read ? "Read" : "Sent"} />
    </span>
  );
}
