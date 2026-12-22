"use client";

import { Sun } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { RequirePermission } from "@/components/layout/app-shell";
import { useTenant } from "@/lib/session";
import { useStore } from "@/lib/store";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { countryById, countryIdOf } from "@/lib/data/geography";
import { vacationRunsIn } from "@/lib/vacation";
import { API_MODE } from "@/lib/api/mode";
import { useApiWorkspace } from "@/lib/api/workspace";

/** Vacation coordinator pages only make sense inside the Vacation Classes workspace. */
export function VacationGuard({ children }: { children: React.ReactNode }) {
  const { schoolId, school } = useTenant();
  const settings = useStore((s) => s.settings);
  const workspace = useApiWorkspace(schoolId);
  if (school?.kind !== "vacation")
    return <EmptyState icon={Sun} title="This page belongs to Vacation Classes" description="Open the Vacation Classes workspace to manage bundles, registrations and teacher matching." action={<LinkButton href="/super-admin/vacation">Go to Vacation Classes</LinkButton>} className="mt-10" />;
  const country = countryIdOf(school);
  const runs = API_MODE ? workspace.data == null || !!workspace.data.country.vacation_classes : vacationRunsIn(settings, country);
  return (
    <RequirePermission perm="vacation.view">
      {!runs && (
        <Alert className="mb-4">
          <Sun />
          <AlertDescription>{`Vacation Classes is off in ${countryById(country)?.name ?? "this country"}: it isn't on the public page and takes no new registrations. Batches already paid for run to the end. The platform administrator turns it back on.`}</AlertDescription>
        </Alert>
      )}
      {children}
    </RequirePermission>
  );
}
