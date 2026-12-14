import { initials } from "@/lib/helpers";
import type { Presence } from "@/lib/chat";
import { cn } from "@/lib/utils";

export const PRESENCE_LABEL: Record<Presence, string> = { online: "Online", away: "Away", offline: "Offline" };
const DOT: Record<Presence, string> = { online: "bg-emerald-500", away: "bg-amber-500", offline: "bg-slate-400" };

/** Initials on a light tint with the person's presence, as in Katon Chat. */
export function PersonAvatar({ name, presence, size = "md" }: { name: string; presence?: Presence; size?: "md" | "xl" }) {
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center rounded-full bg-primary/12 font-semibold text-primary select-none", size === "xl" ? "size-24 text-3xl" : "size-9 text-xs")} aria-hidden>
      {initials(name)}
      {presence && <span className={cn("absolute rounded-full ring-background", DOT[presence], size === "xl" ? "right-1 bottom-1 size-5 ring-4" : "-right-0.5 -bottom-0.5 size-3 ring-2")} />}
    </span>
  );
}
