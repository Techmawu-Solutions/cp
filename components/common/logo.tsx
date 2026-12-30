"use client";

import Image from "next/image";
import { cn } from "@/lib/utils";
import { usePlatformInfo } from "@/lib/sources/platform";

/** The platform name the wordmark spells out; a renamed platform shows its own name beside the emblem. */
const WORDMARK_NAME = "Katon360 Classroom";

/** The book in a ring, in its own colours. It never shows wider than 40 pixels; 64 leaves room for sharp screens. */
function Emblem({ className }: { className?: string }) {
  return <Image src="/brand/classroom-mark.png" alt="" width={64} height={64} className={className} priority />;
}

/**
 * The white plate the logo always sits on, so it shows well on a navy panel, in dark mode
 * and on a school's own sidebar colour. Inside it the letters are Katon navy and the emblem
 * keeps its own colours.
 */
const PLATE = "rounded-xl bg-white text-katon-navy shadow-xs ring-1 ring-black/5";

/**
 * The Katon Classroom logo, as on classroom.katon360eduapps.com: the wordmark with the emblem as its O,
 * or the emblem alone where space is short.
 */
export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  const name = usePlatformInfo().name;
  if (compact)
    return (
      <span role="img" aria-label={name} className={cn(PLATE, "flex size-10 shrink-0 items-center justify-center p-1", className)}>
        <Emblem className="size-full" />
      </span>
    );
  if (name !== WORDMARK_NAME)
    return (
      <div className={cn(PLATE, "inline-flex max-w-full items-center gap-2 px-2.5 py-1.5 font-semibold", className)}>
        <Emblem className="size-8 shrink-0" />
        <span className="text-[1.05rem] leading-tight tracking-tight">{name}</span>
      </div>
    );
  return (
    <div role="img" aria-label={name} className={cn(PLATE, "w-56 max-w-full shrink-0 px-3 py-2.5", className)}>
      <div className="relative aspect-[1029/100] w-full">
        <span className="absolute inset-0 bg-current [mask:url(/brand/classroom-letters.png)_center/100%_100%_no-repeat]" />
        <Emblem className="absolute top-0 left-[15.92%] h-auto w-[10.09%]" />
      </div>
    </div>
  );
}
