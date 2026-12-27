import { Megaphone } from "lucide-react";
import { ChatText } from "@/components/chat/chat-text";
import { PersonAvatar } from "@/components/chat/person-avatar";
import { fmtTime } from "@/lib/helpers";
import { cn } from "@/lib/utils";

export interface ClassChatLine {
  id: string;
  from: string;
  name: string;
  text: string;
  /** When it was sent, in milliseconds. */
  at: number;
  announcement?: boolean;
  system?: boolean;
}

/** A pause this long starts a new run by the same person, as in Messages. */
const RUN_MS = 5 * 60_000;

/**
 * The live class's chat (spec section 32), laid out like Messages: the reader's
 * own on the right, everyone else's on the left with their initials and name on
 * the first of a run, and the time at the bottom of each bubble.
 */
export function ClassChatLines({ lines, meId }: { lines: ClassChatLine[]; meId: string }) {
  return (
    <div>
      {lines.map((m, i) => {
        if (m.system)
          return (
            <p key={m.id} className="py-1.5 text-center text-[11px] text-slate-400">
              {m.text}
            </p>
          );
        if (m.announcement)
          return (
            <div key={m.id} className="my-2 rounded-lg border border-amber-400/40 bg-amber-400/10 p-2 text-amber-100">
              <p className="mb-0.5 flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                <Megaphone className="size-3 shrink-0" /> Announcement · <span data-no-translate>{m.name}</span>
              </p>
              <ChatText body={m.text} />
              <p className="mt-0.5 text-right text-[11px] text-amber-200/80">{fmtTime(new Date(m.at).toISOString())}</p>
            </div>
          );
        const mine = m.from === meId;
        const before = lines[i - 1];
        const heading = !before || before.system || before.announcement || before.from !== m.from || m.at - before.at > RUN_MS;
        return (
          <div key={m.id} className={cn("flex gap-2", mine ? "flex-row-reverse" : "flex-row", heading ? "pt-2" : "pt-0.5")}>
            {!mine && <div className="w-8 shrink-0">{heading && <PersonAvatar name={m.name} size="sm" />}</div>}
            <div className={cn("max-w-[85%] min-w-0 rounded-2xl px-3 py-1.5 shadow-xs", mine ? "bg-primary/25" : "border bg-card", heading && (mine ? "rounded-tr-sm" : "rounded-tl-sm"))}>
              {!mine && heading && (
                <p className="text-xs font-semibold text-primary" data-no-translate>
                  {m.name}
                </p>
              )}
              <ChatText body={m.text} />
              <p className="mt-0.5 text-right text-[11px] text-muted-foreground">{fmtTime(new Date(m.at).toISOString())}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
