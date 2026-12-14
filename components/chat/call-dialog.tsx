"use client";

import { useEffect, useState } from "react";
import { Mic, MicOff, PhoneOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PersonAvatar } from "@/components/chat/person-avatar";
import type { Presence } from "@/lib/chat";
import { fmtClock } from "@/lib/helpers";

/**
 * An audio call or online meeting. The prototype plays the other side: they pick
 * up after a few seconds unless they are offline. Katon Chat carries the real call.
 */
export function CallDialog({ name, presence, meeting, onEnd }: { name: string; presence: Presence; meeting?: string; onEnd: (call: { status: "completed" | "missed"; seconds: number }) => void }) {
  const [elapsed, setElapsed] = useState(0);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setElapsed((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  // Someone joining a meeting is expected; an offline person's phone just rings.
  const answersAt = meeting ? 2 : presence === "offline" ? Infinity : 4;
  const talking = elapsed >= answersAt;
  const unanswered = !talking && elapsed >= 20;
  const seconds = talking ? elapsed - answersAt : 0;
  const end = () => onEnd({ status: talking ? "completed" : "missed", seconds });
  return (
    <Dialog open onOpenChange={end}>
      <DialogContent className="sm:max-w-sm" showCloseButton={false}>
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <PersonAvatar name={name} size="xl" />
          <DialogTitle className="text-lg" data-no-translate>
            {name}
          </DialogTitle>
          <DialogDescription render={<div />} role="status">
            {meeting && <p data-no-translate>{meeting}</p>}
            <p>{talking ? <span className="font-mono tabular-nums">{fmtClock(seconds)}</span> : unanswered ? "No answer" : "Calling…"}</p>
          </DialogDescription>
          <div className="mt-2 flex gap-3">
            <Button variant="outline" size="icon-lg" className="size-12 rounded-full" onClick={() => setMuted(!muted)} aria-pressed={muted} aria-label={muted ? "Unmute" : "Mute"} title={muted ? "Unmute" : "Mute"}>
              {muted ? <MicOff /> : <Mic />}
            </Button>
            <Button size="icon-lg" className="size-12 rounded-full bg-red-600 text-white hover:bg-red-700" onClick={end} aria-label="End call" title="End call">
              <PhoneOff />
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Prototype: the other side of the call is simulated.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
