"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { Hourglass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtClock, fmtTime } from "@/lib/helpers";
import { chime, extraChoices, timeStage } from "@/lib/live/time-left";
import { cn } from "@/lib/utils";

export interface ClassTimeProps {
  /** When the class ends by itself. */
  endsAt: number;
  now: number;
  onBreak: boolean;
  isHost: boolean;
  planned: number;
  /** Minutes the teacher added so far. */
  added: number;
  /** The teacher adds minutes; false when that was refused. */
  onExtend: (minutes: number) => Promise<boolean> | boolean;
}

/** "+5 min", "+10 min"… for the teacher. */
export function AddTime({ planned, added, onExtend }: Pick<ClassTimeProps, "planned" | "added" | "onExtend">) {
  const [busy, setBusy] = useState(false);
  const choices = extraChoices(planned, added);
  if (!choices.length) return <span className="text-xs">This class is at its longest, 6 hours.</span>;
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {choices.map((m) => (
        <Button
          key={m}
          size="sm"
          variant="outline"
          className="px-2"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            if (await onExtend(m)) toast.success(`${m} minutes added to the class`);
            setBusy(false);
          }}
        >
          {`+${m} min`}
        </Button>
      ))}
    </div>
  );
}

/**
 * The bar everyone sees in the last five minutes of a live class (spec section
 * 33.1). The teacher also hears two soft notes at five minutes and at one, and can
 * add time there. When they do, the class is told the new end.
 */
export function ClassTimeBar({ endsAt, now, onBreak, isHost, planned, added, onExtend }: ClassTimeProps) {
  const left = Math.max(0, Math.round((endsAt - now) / 1000));
  const stage = timeStage(left, onBreak);
  const warn = useEffectEvent(() => {
    if (isHost) chime();
  });
  useEffect(() => {
    if (stage !== "none") warn();
  }, [stage]);

  // Students hear about added time from the class itself, which their page reads every few seconds.
  const seen = useRef(added);
  const tell = useEffectEvent(() => {
    const more = added - seen.current;
    seen.current = added;
    if (more > 0 && !isHost) toast.message(`The teacher added ${more} minutes`, { description: `The class now ends at ${fmtTime(new Date(endsAt).toISOString())}.`, duration: 10_000 });
  });
  useEffect(() => tell(), [added]);

  if (stage === "none") return null;
  return (
    <div role="status" className={cn("flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 py-2 text-sm", stage === "last" ? "bg-red-600 text-white" : "bg-amber-500/15 text-amber-200")}>
      <span className="flex items-center gap-2">
        <Hourglass className="size-4 shrink-0" />
        <span className="tabular-nums">{left > 0 ? `This class ends by itself in ${fmtClock(left)}.` : "Time is up. This class is about to end."}</span>
        {isHost && <span>Need more time?</span>}
      </span>
      {isHost && <AddTime planned={planned} added={added} onExtend={onExtend} />}
    </div>
  );
}
