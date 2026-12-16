"use client";

import { Suspense } from "react";
import { RequirePermission } from "@/components/layout/app-shell";
import { UsersDirectory } from "@/components/admin/users-directory";

/** Country administrators (spec section 9.2): added by the platform administrator, one country each. */
export default function CountryAdministratorsPage() {
  return (
    <RequirePermission perm="users.create">
      <Suspense>
        <UsersDirectory
          onlyRole="country_admin"
          title="Country Administrators"
          description="Each country administrator sets up and looks after the schools in one country: adding schools and their first administrator, keeping official details up to date, and activating or suspending schools. Other countries and platform-wide settings stay with you."
        />
      </Suspense>
    </RequirePermission>
  );
}
