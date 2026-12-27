import { personInitials } from "@/lib/helpers";
import type { Presence } from "@/lib/chat";
import { cn } from "@/lib/utils";

export const PRESENCE_LABEL: Record<Presence, string> = { online: "Online", away: "Away", offline: "Offline" };
const DOT: Record<Presence, string> = { online: "bg-emerald-500", away: "bg-amber-500", offline: "bg-slate-400" };
const SIZE = { sm: "size-8 text-[11px]", md: "size-9 text-xs", xl: "size-24 text-3xl" };

/** Initials on a light tint with the person's presence, as in Katon Chat. */
export function PersonAvatar({ name, presence, size = "md" }: { name: string; presence?: Presence; size?: "sm" | "md" | "xl" }) {
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center rounded-full bg-primary/12 font-sans font-semibold text-primary select-none", SIZE[size])} aria-hidden>
      {personInitials(name)}
      {presence && <span className={cn("absolute rounded-full ring-background", DOT[presence], size === "xl" ? "right-1 bottom-1 size-5 ring-4" : "-right-0.5 -bottom-0.5 size-3 ring-2")} />}
    </span>
  );
}
