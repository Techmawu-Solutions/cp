import type { ID } from "@/lib/types";

/**
 * Group links for a vacation batch, on WhatsApp and Katon Chat (spec section
 * 49.1.4.5; cpback Vacation\Support\GroupLinks). For each app a class's own
 * link comes first, then its programme's, then the one for everyone.
 */
export const GROUP_APPS = { whatsapp: "WhatsApp", katon_chat: "Katon Chat" } as const;
export type GroupApp = keyof typeof GROUP_APPS;
export type GroupUrls = Record<GroupApp, string | null>;

/** A link as the student sees it. */
export type GroupLink = { app: GroupApp; name: string; url: string };

/** What a batch keeps: the everyone link has neither a programme nor a class. */
export type BatchGroupLink = { app: GroupApp; url: string; programmeId?: ID; classId?: ID };

/**
 * The link tidied, or null when it isn't one. WhatsApp's must be a group
 * invite; Katon Chat's can be any secure address until its format is fixed.
 */
export function cleanGroupLink(app: GroupApp, raw: string): string | null {
  const url = raw.trim();
  if (app === "katon_chat") return url.length <= 150 && /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s<>"]*)?$/i.test(url) && !url.toLowerCase().includes("whatsapp.com") ? url : null;
  const code = /^(?:https?:\/\/)?chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9_-]{10,60})\/?(?:[?#].*)?$/i.exec(url)?.[1];
  return code ? `https://chat.whatsapp.com/${code}` : null;
}

/** The links one student gets, at most one for each app. No class yet (waiting for a place) = only the everyone links. */
export function groupLinksFor(links: BatchGroupLink[], classId?: ID, programmeId?: ID): GroupLink[] {
  return (Object.keys(GROUP_APPS) as GroupApp[]).flatMap((app) => {
    const on = links.filter((l) => l.app === app);
    const link = (classId && on.find((l) => l.classId === classId)) || (classId && programmeId && on.find((l) => l.programmeId === programmeId)) || on.find((l) => !l.classId && !l.programmeId);
    return link ? [{ app, name: GROUP_APPS[app], url: link.url }] : [];
  });
}
