"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { MapPin } from "lucide-react";
import { countryById } from "@/lib/data/geography";
import { storedVacationCountry, storeVacationCountry, useVacationCountries } from "@/lib/api/vacation-public";
import { useApiWorkspace } from "@/lib/api/workspace";
import { useCurrentUser } from "@/lib/session";
import { chooseCountry, countryOfTimeZone, visitorTimeZone } from "@/lib/visitor-country";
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

const never = () => () => {};

function pick(code: string) {
  storeVacationCountry(code);
  // The visitor's own choice replaces the country of the link they came by.
  const url = new URL(window.location.href);
  const link = url.searchParams.get("country");
  if (link && link.toUpperCase() !== code) {
    url.searchParams.delete("country");
    window.history.replaceState(null, "", url);
  }
  window.dispatchEvent(new Event(EVENT));
}

/**
 * The country the public Vacation Classes pages show (spec section 49.1.0): the
 * one in the link, else the one the visitor picked, their own school's, the one
 * they are in, or the first where it runs.
 */
export function useServerVacationCountry(): { country: Country | undefined; countries: Country[]; pick: (code: string) => void; pending: boolean } {
  const query = useVacationCountries();
  // The header may have the answers before a page is ready; the first paint must still match the server's (loading).
  const ready = useSyncExternalStore(never, () => true, () => false);
  const params = useSearchParams();
  const stored = useSyncExternalStore(subscribe, storedVacationCountry, () => null);
  const me = useCurrentUser();
  const home = useApiWorkspace(me?.user.schoolId || null);
  const countries = useMemo(() => (query.data?.countries ?? []).map((c) => countryById(c.code.toLowerCase())).filter((c): c is Country => !!c), [query.data]);
  const link = params.get("country");
  const country = chooseCountry(countries, [link, stored, home.data?.country.code, query.data?.detected, countryOfTimeZone(visitorTimeZone())]);
  return { country, countries, pick, pending: !ready || query.isPending || home.isLoading };
}

/** Keeps the country of a shared link such as /vacation?country=mz for the pages opened from it. */
export function useServerCountryFromLink() {
  const { countries } = useServerVacationCountry();
  const link = useSearchParams().get("country")?.toUpperCase();
  const known = !!link && countries.some((c) => c.code === link);
  useEffect(() => {
    if (known && storedVacationCountry() !== link) pick(link);
  }, [known, link]);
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
