"use client";

import { ServerVacationMine } from "@/components/vacation/server-mine";
import { API_MODE } from "@/lib/api/mode";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";

/** A student's own vacation registrations and refund requests. */
export default function VacationMinePage() {
  if (!API_MODE)
    return (
      <div className="m-8 flex flex-col items-center gap-4">
        <EmptyState title="Your vacation registrations" description="In the demo, open the student dashboard after you register." />
        <LinkButton href="/student/dashboard">Go to dashboard</LinkButton>
      </div>
    );
  return <ServerVacationMine />;
}
