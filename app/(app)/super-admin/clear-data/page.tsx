"use client";

import { ClearData } from "@/components/api/clear-data";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { usesApi } from "@/lib/api/mode";

/** Clear Data (spec section 4.2): the Super Administrator's only, with their password. */
export default function ClearDataPage() {
  return (
    <RequirePermission perm="schools.update">
      <PageHeader
        title="Clear Data"
        description="Delete the kinds of data you tick, for every school. This can't be undone."
        breadcrumbs={[{ label: "System" }, { label: "Settings", href: "/super-admin/settings" }, { label: "Clear Data" }]}
      />
      {usesApi("schools") ? (
        <ClearData />
      ) : (
        <EmptyState title="Nothing to clear in the demo" description="The demo's data lives in this browser. Use Reset demo data in Settings instead." action={<LinkButton href="/super-admin/settings">Open Settings</LinkButton>} />
      )}
    </RequirePermission>
  );
}
