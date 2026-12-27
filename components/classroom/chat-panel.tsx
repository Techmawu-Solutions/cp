"use client";

import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ClassChatLines } from "@/components/classroom/chat-lines";
import type { ClassroomApi } from "@/components/classroom/use-classroom";

/** Live chat (spec section 32 communication); hosts can post announcements. */
export function ChatPanel({ room, selfId, isHost }: { room: ClassroomApi; selfId: string; isHost: boolean }) {
  const [text, setText] = useState("");
  const [announce, setAnnounce] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [room.chat.length]);
  const send = () => {
    if (!text.trim()) return;
    if (announce) room.announce(text.trim());
    else room.sendChat(text.trim());
    setText("");
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex-1 overflow-y-auto p-3">
        <ClassChatLines lines={room.chat.map((m) => ({ ...m, from: m.authorId, at: new Date(m.at).getTime() }))} meId={selfId} />
        <div ref={bottom} />
      </div>
      <form
        className="border-t border-slate-700 p-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        {isHost && (
          <label className="mb-1.5 flex items-center gap-1.5 text-[11px] text-slate-400">
            <input type="checkbox" checked={announce} onChange={(e) => setAnnounce(e.target.checked)} className="accent-amber-400" /> Send as announcement
          </label>
        )}
        <div className="flex gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Message everyone…" className="border-slate-600 bg-slate-800 text-slate-100 placeholder:text-slate-500" />
          <Button type="submit" size="icon" disabled={!text.trim()} aria-label="Send">
            <Send />
          </Button>
        </div>
        <p className="mt-1 text-[10px] text-slate-500">Private chat is coming soon.</p>
      </form>
    </div>
  );
}
