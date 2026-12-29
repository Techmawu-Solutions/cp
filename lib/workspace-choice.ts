"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { API_MODE } from "@/lib/api/mode";
import { useStore } from "@/lib/store";
import type { ID } from "@/lib/types";

/**
 * Which workspace someone in both a school and Vacation Classes is working in
 * (spec section 49.1.1). On the server the choice belongs to the browser tab:
 * it survives a refresh, and a new tab starts in their own school, which is
 * where a link that names no workspace belongs.
 */
export const useChosenWorkspace = create<{ id: ID | null }>()(
  persist((): { id: ID | null } => ({ id: null }), { name: "katon360-classroom:workspace", storage: createJSONStorage(() => sessionStorage) }),
);

/** Works in this workspace from now on; null is the person's own school. */
export function chooseWorkspace(id: ID | null) {
  if (API_MODE) useChosenWorkspace.setState({ id });
  else useStore.getState().setWorkspace(id);
}

/** What a link says about its workspace (`?workspace=`; "home" and nothing mean the person's own school), and the link without it. */
export function splitWorkspace(href: string): { href: string; workspace: ID | null } {
  const at = href.indexOf("?");
  if (at < 0) return { href, workspace: null };
  const hash = href.indexOf("#", at);
  const query = new URLSearchParams(href.slice(at + 1, hash < 0 ? undefined : hash));
  const named = query.get("workspace");
  if (named === null) return { href, workspace: null };
  query.delete("workspace");
  const rest = query.toString();
  return { href: href.slice(0, at) + (rest ? `?${rest}` : "") + (hash < 0 ? "" : href.slice(hash)), workspace: named && named !== "home" ? named : null };
}

/** Opens a notification's link in the workspace it is about. */
export function openInWorkspace(href: string, push: (href: string) => void) {
  if (!API_MODE) return push(href);
  const link = splitWorkspace(href);
  chooseWorkspace(link.workspace);
  push(link.href);
}

// A link opened from an email or a device notification: chosen before the first page asks for anything, and kept through signing in.
if (API_MODE && typeof window !== "undefined" && new URLSearchParams(window.location.search).has("workspace")) chooseWorkspace(splitWorkspace(window.location.search).workspace);
