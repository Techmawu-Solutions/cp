"use client";

import { useEffect } from "react";
import { MapPin } from "lucide-react";
import { useVacationCountry } from "@/lib/vacation";
import { cn } from "@/lib/utils";

const PILL = {
  dark: { on: "bg-white text-katon-navy ring-white", off: "text-white ring-white/40 hover:bg-white/10" },
  light: { on: "bg-primary text-primary-foreground ring-primary", off: "ring-border hover:bg-muted" },
};

/**
 * Chooses the country on the public Vacation Classes pages (spec section 49.1.0).
 * Only countries where it runs are offered; each has its own batches and prices.
 */
export function VacationCountryPicker({ tone = "light", className }: { tone?: "light" | "dark"; className?: string }) {
  const { country, countries, pick } = useVacationCountry();
  if (countries.length < 2) return null;
  return (
    <div role="radiogroup" aria-label="Country" className={cn("flex flex-wrap items-center gap-1.5", className)}>
      <MapPin className={cn("size-4", tone === "dark" ? "text-white/80" : "text-muted-foreground")} aria-hidden />
      {countries.map((c) => {
        const on = c.id === country?.id;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => pick(c.id)}
            className={cn(
              "rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset transition-colors",
              PILL[tone][on ? "on" : "off"],
            )}
          >
            {c.name}
          </button>
        );
      })}
    </div>
  );
}

/** A shared link such as /vacation?country=mz opens on that country, if it runs there. */
export function useCountryFromLink() {
  const { countries, pick } = useVacationCountry();
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("country")?.toLowerCase();
    if (code && countries.some((c) => c.id === code)) pick(code);
  }, [countries, pick]);
}
