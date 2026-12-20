"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { MapPin } from "lucide-react";
import { countryById } from "@/lib/data/geography";
import { storedVacationCountry, storeVacationCountry, useVacationCountries } from "@/lib/api/vacation-public";
import type { Country } from "@/lib/types";
import { cn } from "@/lib/utils";

const PILL = {
  dark: { on: "bg-white text-katon-navy ring-white", off: "text-white ring-white/40 hover:bg-white/10" },
  light: { on: "bg-primary text-primary-foreground ring-primary", off: "ring-border hover:bg-muted" },
};

const EVENT = "vacation-country";

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(EVENT, onStoreChange);
  };
}

/** The country the public Vacation Classes pages show, from the server's list. */
export function useServerVacationCountry(): { country: Country | undefined; countries: Country[]; pick: (code: string) => void; pending: boolean } {
  const query = useVacationCountries();
  const params = useSearchParams();
  const stored = useSyncExternalStore(subscribe, storedVacationCountry, () => null);
  const picked = params.get("country")?.toUpperCase() || stored;
  const countries = useMemo(() => (query.data ?? []).map((c) => countryById(c.code.toLowerCase())).filter((c): c is Country => !!c), [query.data]);
  const country = countries.find((c) => c.code === picked) ?? countries[0];
  const pick = (code: string) => {
    storeVacationCountry(code);
    window.dispatchEvent(new Event(EVENT));
  };
  return { country, countries, pick, pending: query.isPending };
}

export function ServerCountryPicker({ tone = "light", className }: { tone?: "light" | "dark"; className?: string }) {
  const { country, countries, pick } = useServerVacationCountry();
  if (countries.length < 2) return null;
  return (
    <div role="radiogroup" aria-label="Country" className={cn("flex flex-wrap items-center gap-1.5", className)}>
      <MapPin className={cn("size-4", tone === "dark" ? "text-white/80" : "text-muted-foreground")} aria-hidden />
      {countries.map((c) => {
        const on = c.id === country?.id;
        return (
          <button key={c.id} type="button" role="radio" aria-checked={on} onClick={() => pick(c.code)} className={cn("rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset transition-colors", PILL[tone][on ? "on" : "off"])}>
            {c.name}
          </button>
        );
      })}
    </div>
  );
}
