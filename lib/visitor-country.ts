/**
 * Which country the public Vacation Classes pages open on (spec section
 * 49.1.0). The working version is told the country of the visitor's connection
 * by the server; the clock's time zone is the fallback, and all the demo has.
 */

const BY_TIME_ZONE: Record<string, string> = {
  "Africa/Accra": "gh",
  "Africa/Maputo": "mz",
  "Africa/Lagos": "ng",
  "Africa/Abidjan": "ci",
};

/** The served country a time zone belongs to ("gh"), or undefined for any other zone. */
export const countryOfTimeZone = (timeZone: string | undefined): string | undefined => (timeZone ? BY_TIME_ZONE[timeZone] : undefined);

export function visitorTimeZone(): string | undefined {
  try {
    return new Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/** The first wish that is on offer, else the first country offered. Codes may be in capitals or not. */
export function chooseCountry<T extends { id: string }>(offered: T[], wishes: (string | null | undefined)[]): T | undefined {
  for (const wish of wishes) {
    const match = wish && offered.find((c) => c.id === wish.toLowerCase());
    if (match) return match;
  }
  return offered[0];
}
