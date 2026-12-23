import { CalendarRange } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";

/** Vacation Classes with no batch yet have no fees or registrations to show: say so instead of loading for ever. */
export function NoBatch() {
  return (
    <EmptyState
      icon={CalendarRange}
      title="No batch yet"
      description="Prices, registrations, teachers and incentives all belong to a batch. Add the first batch, then this page fills in."
      action={<LinkButton href="/school/vacation/batches">Batches</LinkButton>}
    />
  );
}
