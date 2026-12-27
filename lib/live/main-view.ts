/** What the main view needs to know about each person in the room. */
export interface OnStage {
  identity: string;
  role: string;
  isLocal: boolean;
  screen: boolean;
}

/**
 * What fills the main view (spec section 32): the person this viewer pinned, a
 * shared screen, else the teacher. Someone talking never takes it over; their
 * tile shows it instead. With no teacher there (a breakout group), the first other person.
 */
export function mainOf<P extends OnStage>(people: P[], pinned: string | null): { person: P; screen: boolean } | null {
  const pin = pinned ? people.find((p) => p.identity === pinned) : undefined;
  if (pin) return { person: pin, screen: false };
  const sharing = people.find((p) => p.screen);
  if (sharing) return { person: sharing, screen: true };
  const pick = people.find((p) => p.role === "host") ?? people.find((p) => !p.isLocal) ?? people[0];
  return pick ? { person: pick, screen: false } : null;
}
