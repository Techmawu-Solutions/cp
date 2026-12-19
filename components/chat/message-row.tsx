"use client";

import { CheckCheck, Copy, Ellipsis, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Pin, PinOff, Reply } from "lucide-react";
import { toast } from "sonner";
import { ChatFile } from "@/components/chat/chat-files";
import { ChatText } from "@/components/chat/chat-text";
import { PersonAvatar } from "@/components/chat/person-avatar";
import { InlineUsername } from "@/components/common/student-name";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { callLabel, plainText } from "@/lib/chat";
import { useChatBackend } from "@/lib/chat-backend";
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

/**
 * One message as a bubble, the way WhatsApp lays them out: the reader's own
 * messages on the right, the other person's on the left with their initials on
 * the first of a run. Time and read ticks sit at the bottom of the bubble.
 */
export function MessageRow({
  message,
  sender,
  meId,
  heading,
  showName,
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
  /** Group chats name the sender on the first bubble of a run. */
  showName?: boolean;
  repliedTo?: Message;
  repliedName?: string;
  translated?: string;
  allowDownload: boolean;
  highlighted: boolean;
  onReply: () => void;
  onJump: (messageId: string) => void;
}) {
  const backend = useChatBackend();
  const mine = message.senderId === meId;
  const read = message.readBy.some((x) => x !== message.senderId);
  const name = sender?.name ?? "Unknown";
  const emoji = [...new Set(message.reactions?.map((r) => r.emoji))];
  return (
    <div id={`m-${message.id}`} className={cn("group flex gap-2 rounded-lg px-1 transition-colors", mine ? "flex-row-reverse" : "flex-row", heading ? "pt-2" : "pt-0.5", highlighted && "bg-accent")}>
      {!mine && <div className="w-8 shrink-0 self-start">{heading && <PersonAvatar name={name} size="sm" />}</div>}
      <div className={cn("flex max-w-[85%] min-w-0 flex-col sm:max-w-[75%]", mine ? "items-end" : "items-start")}>
        <div className={cn("flex max-w-full items-start gap-1", mine ? "flex-row-reverse" : "flex-row")}>
          <div
            className={cn(
              "min-w-0 rounded-2xl px-3 py-1.5 shadow-xs",
              mine ? "bg-primary/12 dark:bg-primary/25" : "border bg-card",
              heading && (mine ? "rounded-tr-sm" : "rounded-tl-sm"),
            )}
          >
            {!mine && showName && heading && (
              <p className="text-xs font-semibold text-primary" data-no-translate>
                {name}
                <InlineUsername userId={message.senderId} />
              </p>
            )}
            {repliedTo && (
              <button type="button" onClick={() => onJump(repliedTo.id)} className="my-1 flex w-full max-w-full items-center gap-1.5 rounded-md border-l-2 border-primary/60 bg-background/60 px-2 py-1 text-left text-xs text-muted-foreground hover:bg-background">
                <Reply className="size-3 shrink-0" />
                <span className="truncate">
                  <span className="font-medium">{repliedName}</span> <span data-no-translate>{plainText(repliedTo.body) || repliedTo.attachments?.[0]?.name}</span>
                </span>
              </button>
            )}
            {!!message.attachments?.length && (
              <div className="my-1 flex flex-wrap gap-2">
                {message.attachments.map((f) => (
                  <ChatFile key={f.id} file={f} allowDownload={allowDownload} />
                ))}
              </div>
            )}
            {message.body && <ChatText body={translated ?? message.body} />}
            <p className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-muted-foreground">
              {translated && <span>Translated ·</span>}
              {message.pinnedAt && <Pin className="size-3" aria-label="Pinned" />}
              <span>{fmtTime(message.sentAt)}</span>
              {mine && <Ticks read={read} />}
            </p>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" className="mt-1 shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 pointer-coarse:opacity-60" aria-label="Message options" title="Message options" />}>
              <Ellipsis />
            </DropdownMenuTrigger>
            <DropdownMenuContent align={mine ? "end" : "start"} className="w-52">
              <div className="flex items-center justify-between px-1 py-1">
                {QUICK.map((x) => (
                  <DropdownMenuItem key={x} className="justify-center px-1.5 text-base" onClick={() => backend.react(message, meId, x)} aria-label={`React with ${x}`}>
                    {x}
                  </DropdownMenuItem>
                ))}
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onReply}>
                <Reply /> Reply
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => backend.setPinned(message.id, !message.pinnedAt)}>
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
        {emoji.length > 0 && (
          <div className={cn("-mt-1 flex flex-wrap gap-1", mine ? "mr-2 justify-end" : "ml-2")}>
            {emoji.map((x) => {
              const by = message.reactions!.filter((r) => r.emoji === x);
              const own = by.some((r) => r.userId === meId);
              return (
                <button key={x} type="button" onClick={() => backend.react(message, meId, x)} aria-pressed={own} className={cn("rounded-full border bg-background px-1.5 py-0.5 text-xs shadow-xs", own && "border-primary/50 bg-primary/10")}>
                  {x} {by.length}
                </button>
              );
            })}
          </div>
        )}
      </div>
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
