import type { AppNotification, ID } from "@/lib/types";

/** The demo's copy of the server's rule (spec section 41.1): a person's own notifications are removed; whole-school ones are only hidden from them. */
export function withoutNotifications(all: AppNotification[], ids: ID[], userId: ID): AppNotification[] {
  const gone = new Set(ids);
  return all
    .filter((n) => !(gone.has(n.id) && n.userId === userId))
    .map((n) => (gone.has(n.id) && n.userId === null && !n.hiddenBy?.includes(userId) ? { ...n, hiddenBy: [...(n.hiddenBy ?? []), userId] } : n));
}
