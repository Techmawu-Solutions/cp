"use client";

import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { ServerBulkRegister } from "@/components/vacation/server-bulk-register";
import { EmptyState } from "@/components/common/empty-state";
import { API_MODE } from "@/lib/api/mode";

/** A school administrator registers that school's students for Vacation Classes (spec section 49.1.4.1). */
export default function SchoolVacationRegisterPage() {
  return (
    <RequirePermission perm="students.view">
      <PageHeader title="Register students for Vacation Classes" description="Upload a list of this school's students, see the amount for each and the total, and pay once for the group." breadcrumbs={[{ label: "Students", href: "/school/students" }, { label: "Vacation Classes" }]} />
      {API_MODE ? <ServerBulkRegister school /> : <EmptyState title="Group registration is on the working version" description="In the demo, students register themselves on the Vacation Classes pages." />}
    </RequirePermission>
  );
}
