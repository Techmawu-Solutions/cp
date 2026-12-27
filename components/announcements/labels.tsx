"use client";

import { Badge } from "@/components/ui/badge";
import { GROUPS, GROUP_LABEL, type Group } from "@/lib/announcements";
import { useNow } from "@/lib/use-now";

/** The groups an announcement is for. */
export function GroupNames({ to }: { to: readonly Group[] }) {
  if (to.length === GROUPS.length) return <Badge variant="secondary">Everyone</Badge>;
  return GROUPS.filter((g) => to.includes(g)).map((g) => (
    <Badge key={g} variant="secondary">
      {GROUP_LABEL[g]}
    </Badge>
  ));
}

/** Waiting for its time, going out, or not sent; one that was sent says nothing. */
export function AnnouncementStatus({ status, at, sending }: { status: "scheduled" | "sent" | "failed"; at: string; sending?: boolean }) {
  const now = useNow();
  if (status === "failed") return <Badge variant="destructive">Not sent</Badge>;
  if (sending || (status === "scheduled" && Date.parse(at) <= now)) return <Badge variant="outline">Sending…</Badge>;
  return status === "scheduled" ? (
    <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">
      Scheduled
    </Badge>
  ) : null;
}
