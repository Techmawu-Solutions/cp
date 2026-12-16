"use client";

import { loadUpload } from "@/lib/file-registry";
import { readPackage } from "@/lib/scorm/package";
import { packageText } from "@/lib/tutor/package-text";
import type { ContentItem } from "@/lib/types";

const cache = new Map<string, Promise<string>>();

/**
 * The text of a SCORM lesson's package for the tutor (spec section 30.3): from the
 * upload kept in this browser, or the package's URL for seeded samples. Read once
 * per item and page load; an empty string when the package can't be read.
 */
export function scormLessonText(item: Pick<ContentItem, "id" | "url" | "scorm">): Promise<string> {
  if (!item.scorm) return Promise.resolve("");
  let text = cache.get(item.id);
  if (!text) {
    text = (async () => {
      try {
        const src = (await loadUpload(item.id)) ?? item.url;
        if (!src) return "";
        const zip = new Uint8Array(await (await fetch(src)).arrayBuffer());
        return packageText(readPackage(zip).files, item.scorm!.scos);
      } catch {
        return "";
      }
    })();
    cache.set(item.id, text);
  }
  return text;
}
