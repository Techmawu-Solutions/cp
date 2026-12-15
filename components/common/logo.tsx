"use client";

import Image from "next/image";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";

/** The platform name the wordmark spells out; a renamed platform shows its own name beside the emblem. */
const WORDMARK_NAME = "Katon360 Classroom";

/** The book in a ring, always in colour: its own purple on light backgrounds, a brighter shade on dark ones (`--logo-emblem` in globals.css). */
function Emblem({ className }: { className?: string }) {
  return <Image src="/brand/classroom-mark.png" alt="" width={256} height={256} className={cn("[filter:var(--logo-emblem,none)]", className)} priority />;
}

/**
 * The Katon Classroom logo, as on classroom.katon360eduapps.com: the wordmark with the emblem as its O,
 * or the emblem alone where space is short. The letters take the text colour, so they read on any background.
 */
export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  const name = useStore((s) => s.settings.platformName);
  if (compact) return <Emblem className={cn("size-9", className)} />;
  if (name !== WORDMARK_NAME)
    return (
      <div className={cn("flex items-center gap-2 font-semibold text-foreground", className)}>
        <Emblem className="size-9 shrink-0" />
        <span className="text-[1.05rem] leading-tight tracking-tight">{name}</span>
      </div>
    );
  return (
    <div role="img" aria-label={name} className={cn("relative aspect-[1029/100] w-52 max-w-full shrink-0 text-foreground", className)}>
      <span className="absolute inset-0 bg-current [mask:url(/brand/classroom-letters.png)_center/100%_100%_no-repeat]" />
      <Emblem className="absolute top-0 left-[15.92%] h-auto w-[10.09%]" />
    </div>
  );
}
