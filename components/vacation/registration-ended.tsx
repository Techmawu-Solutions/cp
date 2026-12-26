"use client";

import { CalendarX2 } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { endedText } from "@/lib/vacation-registration";
import type { VacationCataloguePage } from "@/lib/api/vacation-public";

/** In place of the registration forms once registration has ended (spec section 49.1.2). */
export function RegistrationEnded({ page, signIn, className }: { page: VacationCataloguePage; signIn?: boolean; className?: string }) {
  return (
    <EmptyState
      icon={CalendarX2}
      title={endedText(page)}
      description={signIn ? "No new students can register for this batch. If you registered but haven't paid yet, sign in to finish paying." : "No new students can register for this batch."}
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <LinkButton href="/vacation">See the classes and prices</LinkButton>
          {signIn && (
            <LinkButton href="/login?next=/vacation/register" variant="outline">
              Sign in
            </LinkButton>
          )}
        </div>
      }
      className={className}
    />
  );
}
