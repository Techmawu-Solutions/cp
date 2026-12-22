import { CalendarRange } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";

/** Vacation Classes with no batch yet have no fees or registrations to show: say so instead of loading for ever. */
export function NoBatch() {
  return (
    <EmptyState
      icon={CalendarRange}
      title="No batch yet"
      description="Fees, bundles and registrations belong to a batch. Add the first batch, then they fill in here."
      action={<LinkButton href="/school/vacation/batches">Batches</LinkButton>}
    />
  );
}
