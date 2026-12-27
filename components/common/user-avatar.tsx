"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { personInitials, schoolInitials } from "@/lib/helpers";

export function UserAvatar({ name, color = "#2563eb", src, size = "md", className }: { name: string; color?: string; src?: string; size?: "xs" | "sm" | "md" | "lg" | "xl"; className?: string }) {
  const sizes = { xs: "size-6 text-[10px]", sm: "size-8 text-xs", md: "size-9 text-sm", lg: "size-12 text-base", xl: "size-20 text-2xl" };
  const [broken, setBroken] = useState<string | null>(null);
  if (src && broken !== src)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- the person's own photo, from the platform or a data URL in the demo
      <img src={src} alt="" onError={() => setBroken(src)} className={cn("inline-flex shrink-0 rounded-full object-cover", sizes[size], className)} aria-hidden />
    );
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-sans font-semibold text-white select-none", sizes[size], className)}
      style={{ backgroundColor: color }}
      aria-hidden
    >
      {personInitials(name)}
    </span>
  );
}

/** A school's uploaded logo, or its initials on the school colour when it has none (or it can't be loaded). */
export function SchoolLogo({ name, color, src, size = "md", className }: { name: string; color: string; src?: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const sizes = { sm: "size-8 text-xs", md: "size-10 text-sm", lg: "size-14 text-lg" };
  const [broken, setBroken] = useState<string | null>(null);
  if (src && broken !== src)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- the school's own logo, from the platform or a data URL in the demo
      <img src={src} alt="" onError={() => setBroken(src)} className={cn("inline-flex shrink-0 rounded-lg bg-white object-contain", sizes[size], className)} aria-hidden />
    );
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-lg font-sans font-bold text-white", sizes[size], className)} style={{ backgroundColor: color }} aria-hidden>
      {schoolInitials(name.replace(/Senior High( Technical)? School|Secondary School|Community SHS/g, "").trim() || name)}
    </span>
  );
}

