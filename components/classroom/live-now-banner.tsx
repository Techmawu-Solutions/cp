"use client";

import { Video } from "lucide-react";
import { LiveDot } from "@/components/classroom/live-badge";
import { LinkButton } from "@/components/common/link-button";
import { useLiveNow } from "@/lib/live";
import { chooseWorkspace } from "@/lib/workspace-choice";

/**
 * The student's classes running right now, at the top of the dashboard with a
 * way in (spec section 30.2). Nothing shows when there are none.
 */
export function LiveNowBanner() {
  const { sessions } = useLiveNow();
  if (sessions.length === 0) return null;
  return (
    <div role="status" className="mb-4 space-y-2">
      {sessions.map((l) => (
        <div key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border-2 border-red-600 bg-red-600/5 p-4">
          <div className="min-w-0 flex-1 basis-56">
            <p className="flex items-center gap-2 text-sm font-semibold text-red-700 dark:text-red-400">
              <LiveDot /> Live class in progress
            </p>
            <p className="mt-1 font-semibold break-words" data-no-translate>
              {l.subject}: {l.title}
            </p>
            <p className="text-sm text-muted-foreground" data-no-translate>
              {[l.teacher, l.elsewhere?.name].filter(Boolean).join(" · ")}
            </p>
          </div>
          <LinkButton href={`/classroom/${l.id}/lobby`} onClick={() => l.elsewhere && chooseWorkspace(l.elsewhere.id)} className="bg-red-600 text-white hover:bg-red-500 max-sm:w-full">
            <Video /> Join class
          </LinkButton>
        </div>
      ))}
    </div>
  );
}
